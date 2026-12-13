import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { localDateKey } from './transactionInput';
import {
  AI_COOLDOWN_MS,
  AI_RPM_WINDOW_MS,
  AiQuotaError,
  DEFAULT_AI_DAILY_LIMIT,
  DEFAULT_AI_RPM_LIMIT,
  evaluateAiQuota,
  parseDailyLimit,
  parseRpmLimit,
} from './aiQuotaRules';
import type { AiQuotaBlockReason, AiQuotaStatus } from './aiQuotaRules';

export {
  AI_COOLDOWN_MS,
  AI_RPM_WINDOW_MS,
  AiQuotaError,
  DEFAULT_AI_DAILY_LIMIT,
  DEFAULT_AI_RPM_LIMIT,
  evaluateAiQuota,
  parseDailyLimit,
  parseRpmLimit,
};
export type { AiQuotaBlockReason, AiQuotaStatus };

export const AI_DAILY_LIMIT = parseDailyLimit(process.env.EXPO_PUBLIC_AI_DAILY_LIMIT);
export const AI_RPM_LIMIT = parseRpmLimit(process.env.EXPO_PUBLIC_AI_RPM_LIMIT);

interface QuotaCacheEntry {
  date: string;
  used: number;
  lastCallAt: number | null;
  recentCalls: number[];
  synced: boolean;
}

const memoryCache = new Map<string, QuotaCacheEntry>();

function storageKey(uidKey: string, date: string): string {
  return `uangq_ai_quota:${uidKey}:${date}`;
}

function pruneRecent(calls: unknown, nowMs: number): number[] {
  if (!Array.isArray(calls)) return [];
  return calls
    .filter((ts): ts is number => typeof ts === 'number' && Number.isFinite(ts) && ts <= nowMs && nowMs - ts < AI_RPM_WINDOW_MS)
    .sort((a, b) => a - b);
}

async function readLocalEntry(uidKey: string, date: string): Promise<QuotaCacheEntry> {
  const nowMs = Date.now();
  const cached = memoryCache.get(uidKey);
  if (cached && cached.date === date) {
    return { ...cached, recentCalls: pruneRecent(cached.recentCalls, nowMs) };
  }

  const entry: QuotaCacheEntry = { date, used: 0, lastCallAt: null, recentCalls: [], synced: false };
  try {
    const raw = await AsyncStorage.getItem(storageKey(uidKey, date));
    if (raw) {
      const parsed = JSON.parse(raw) as { used?: unknown; lastCallAt?: unknown; recentCalls?: unknown };
      if (typeof parsed.used === 'number' && Number.isFinite(parsed.used)) {
        entry.used = Math.max(0, Math.floor(parsed.used));
      }
      if (typeof parsed.lastCallAt === 'number' && Number.isFinite(parsed.lastCallAt)) {
        entry.lastCallAt = parsed.lastCallAt;
      }
      entry.recentCalls = pruneRecent(parsed.recentCalls, nowMs);
    }
  } catch {
    // Ignore storage read failures.
  }
  memoryCache.set(uidKey, entry);
  return entry;
}

function persistLocalEntry(uidKey: string, entry: QuotaCacheEntry) {
  memoryCache.set(uidKey, entry);
  AsyncStorage.setItem(
    storageKey(uidKey, entry.date),
    JSON.stringify({ used: entry.used, lastCallAt: entry.lastCallAt, recentCalls: entry.recentCalls }),
  ).catch(() => {});
}

async function syncOncePerDay(entry: QuotaCacheEntry, uidKey: string, userId?: string): Promise<QuotaCacheEntry> {
  if (entry.synced || !userId || !db) return entry;
  try {
    const ref = doc(db, 'users', userId, 'aiQuota', entry.date);
    const snap = await getDoc(ref);
    const serverUsed = snap.exists() ? Math.max(0, Number(snap.data()?.count ?? 0) || 0) : 0;
    const next: QuotaCacheEntry = {
      ...entry,
      used: Math.max(entry.used, serverUsed),
      synced: true,
    };
    persistLocalEntry(uidKey, next);
    return next;
  } catch {
    return entry;
  }
}

export async function getAiQuotaStatus(userId?: string): Promise<AiQuotaStatus> {
  const date = localDateKey(new Date());
  const uidKey = userId || 'anon';
  const entry = await readLocalEntry(uidKey, date);
  const synced = await syncOncePerDay(entry, uidKey, userId);
  return evaluateAiQuota(synced.used, AI_DAILY_LIMIT, synced.lastCallAt, Date.now(), date, synced.recentCalls, AI_RPM_LIMIT);
}

export async function consumeAiQuota(userId?: string): Promise<AiQuotaStatus> {
  const date = localDateKey(new Date());
  const uidKey = userId || 'anon';
  const entry = await syncOncePerDay(await readLocalEntry(uidKey, date), uidKey, userId);
  const nowMs = Date.now();
  const initialStatus = evaluateAiQuota(entry.used, AI_DAILY_LIMIT, entry.lastCallAt, nowMs, date, entry.recentCalls, AI_RPM_LIMIT);
  if (!initialStatus.allowed && initialStatus.reason) {
    throw new AiQuotaError(initialStatus.reason, initialStatus);
  }

  if (!userId || !db) {
    throw new Error('Masuk ke akun terlebih dahulu untuk menggunakan fitur baca AI.');
  }

  let nextUsed = entry.used + 1;
  const ref = doc(db, 'users', userId, 'aiQuota', date);
  try {
    nextUsed = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists() ? Math.max(0, Number(snap.data()?.count ?? 0) || 0) : 0;
      if (current >= AI_DAILY_LIMIT) {
        const exhausted = evaluateAiQuota(current, AI_DAILY_LIMIT, entry.lastCallAt, Date.now(), date, entry.recentCalls, AI_RPM_LIMIT);
        const updatedEntry: QuotaCacheEntry = { ...entry, used: current, synced: true };
        persistLocalEntry(uidKey, updatedEntry);
        throw new AiQuotaError('daily_limit', exhausted);
      }
      const target = current + 1;
      if (!snap.exists()) {
        tx.set(ref, { count: 1, date, updatedAt: serverTimestamp() });
      } else {
        tx.update(ref, { count: target, date, updatedAt: serverTimestamp() });
      }
      return target;
    });
  } catch (error) {
    if (error instanceof AiQuotaError) throw error;
    const code = (error as { code?: string })?.code;
    if (code === 'permission-denied') {
      const exhausted = evaluateAiQuota(AI_DAILY_LIMIT, AI_DAILY_LIMIT, entry.lastCallAt, Date.now(), date, entry.recentCalls, AI_RPM_LIMIT);
      persistLocalEntry(uidKey, { ...entry, used: AI_DAILY_LIMIT, synced: true });
      throw new AiQuotaError('daily_limit', exhausted);
    }
    throw new Error('Kuota AI tidak dapat diverifikasi saat ini. Periksa koneksi lalu coba lagi atau pakai mode lokal.');
  }

  const completedAt = Date.now();
  const recentCalls = [...pruneRecent(entry.recentCalls, completedAt), completedAt];
  const updatedEntry: QuotaCacheEntry = {
    date,
    used: nextUsed,
    lastCallAt: completedAt,
    recentCalls,
    synced: Boolean(userId && db),
  };
  persistLocalEntry(uidKey, updatedEntry);
  return evaluateAiQuota(updatedEntry.used, AI_DAILY_LIMIT, updatedEntry.lastCallAt, completedAt, date, updatedEntry.recentCalls, AI_RPM_LIMIT);
}
