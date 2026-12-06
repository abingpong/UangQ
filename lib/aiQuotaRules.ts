export const DEFAULT_AI_DAILY_LIMIT = 15;
export const AI_COOLDOWN_MS = 5_000;

export interface AiQuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  date: string;
  allowed: boolean;
  reason?: 'daily_limit' | 'cooldown';
  waitSeconds?: number;
}

export class AiQuotaError extends Error {
  readonly reason: 'daily_limit' | 'cooldown';
  readonly status: AiQuotaStatus;

  constructor(reason: 'daily_limit' | 'cooldown', status: AiQuotaStatus) {
    const message = reason === 'daily_limit'
      ? `Batas AI harian (${status.limit}×) tercapai. Gunakan tulis/dikte kalimat lokal di bawah (0 kuota AI).`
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

export function evaluateAiQuota(
  used: number,
  limit: number,
  lastCallAt: number | null,
  nowMs: number,
  date: string,
): AiQuotaStatus {
  const safeUsed = Math.max(0, Math.floor(used));
  const safeLimit = Math.max(1, Math.floor(limit));
  const remaining = Math.max(0, safeLimit - safeUsed);

  if (remaining === 0) {
    return { used: safeUsed, limit: safeLimit, remaining: 0, date, allowed: false, reason: 'daily_limit' };
  }

  if (lastCallAt !== null && nowMs - lastCallAt < AI_COOLDOWN_MS) {
    const waitSeconds = Math.max(1, Math.ceil((AI_COOLDOWN_MS - (nowMs - lastCallAt)) / 1000));
    return { used: safeUsed, limit: safeLimit, remaining, date, allowed: false, reason: 'cooldown', waitSeconds };
  }

  return { used: safeUsed, limit: safeLimit, remaining, date, allowed: true };
}
