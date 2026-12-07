export type NativeUpdateStatus = 'unsupported' | 'up-to-date' | 'downloaded' | 'error';

export function canCheckNativeUpdates(params: {
  platform: string;
  isDev: boolean;
  updatesEnabled: boolean;
}): boolean {
  return params.platform !== 'web' && !params.isDev && params.updatesEnabled;
}

export function shouldThrottleUpdateCheck(
  lastCheckedAt: number,
  now: number,
  intervalMs = 300_000,
): boolean {
  if (lastCheckedAt <= 0) return false;
  return now - lastCheckedAt < intervalMs;
}
