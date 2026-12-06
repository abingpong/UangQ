export const DEFAULT_AI_DAILY_LIMIT = 15;
export const DEFAULT_AI_RPM_LIMIT = 3;
export const AI_RPM_WINDOW_MS = 60_000;
export const AI_COOLDOWN_MS = 5_000;

export type AiQuotaBlockReason = 'daily_limit' | 'rpm_limit' | 'cooldown';

export interface AiQuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  date: string;
  allowed: boolean;
  reason?: AiQuotaBlockReason;
  waitSeconds?: number;
  rpmLimit?: number;
}

export class AiQuotaError extends Error {
  readonly reason: AiQuotaBlockReason;
  readonly status: AiQuotaStatus;

  constructor(reason: AiQuotaBlockReason, status: AiQuotaStatus) {
    const message = reason === 'daily_limit'
      ? `Batas AI harian (${status.limit}×) tercapai. Gunakan tulis/dikte kalimat lokal di bawah (0 kuota AI).`
      : reason === 'rpm_limit'
        ? `Terlalu cepat (maks. ${status.rpmLimit ?? DEFAULT_AI_RPM_LIMIT}× per menit). Tunggu ${status.waitSeconds ?? 15} detik atau pakai tulis kalimat lokal di bawah.`
        : `Tunggu ${status.waitSeconds ?? 5} detik sebelum memindai lagi.`;
    super(message);
    this.name = 'AiQuotaError';
    this.reason = reason;
    this.status = status;
  }
}

export function parseDailyLimit(raw?: string): number {
  const parsed = Number(raw?.trim());
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_AI_DAILY_LIMIT;
  return Math.min(DEFAULT_AI_DAILY_LIMIT, Math.floor(parsed));
}

export function parseRpmLimit(raw?: string): number {
  const parsed = Number(raw?.trim());
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_AI_RPM_LIMIT;
  return Math.min(10, Math.floor(parsed));
}

export function evaluateAiQuota(
  used: number,
  limit: number,
  lastCallAt: number | null,
  nowMs: number,
  date: string,
  recentCalls: readonly number[] = [],
  rpmLimit: number = DEFAULT_AI_RPM_LIMIT,
): AiQuotaStatus {
  const safeUsed = Math.max(0, Math.floor(used));
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeRpmLimit = Math.max(1, Math.floor(rpmLimit));
  const remaining = Math.max(0, safeLimit - safeUsed);

  if (remaining === 0) {
    return {
      used: safeUsed,
      limit: safeLimit,
      remaining: 0,
      date,
      allowed: false,
      reason: 'daily_limit',
      rpmLimit: safeRpmLimit,
    };
  }

  const inWindow = recentCalls
    .filter((ts) => Number.isFinite(ts) && ts <= nowMs && nowMs - ts < AI_RPM_WINDOW_MS)
    .sort((a, b) => a - b);
  if (inWindow.length >= safeRpmLimit) {
    const waitSeconds = Math.max(1, Math.ceil((AI_RPM_WINDOW_MS - (nowMs - inWindow[0])) / 1000));
    return {
      used: safeUsed,
      limit: safeLimit,
      remaining,
      date,
      allowed: false,
      reason: 'rpm_limit',
      waitSeconds,
      rpmLimit: safeRpmLimit,
    };
  }

  if (lastCallAt !== null && nowMs - lastCallAt < AI_COOLDOWN_MS) {
    const waitSeconds = Math.max(1, Math.ceil((AI_COOLDOWN_MS - (nowMs - lastCallAt)) / 1000));
    return {
      used: safeUsed,
      limit: safeLimit,
      remaining,
      date,
      allowed: false,
      reason: 'cooldown',
      waitSeconds,
      rpmLimit: safeRpmLimit,
    };
  }

  return { used: safeUsed, limit: safeLimit, remaining, date, allowed: true, rpmLimit: safeRpmLimit };
}
