// Pure helpers for voice capture metering, recording timers, receipt preview rotation, and permission modal states.

export type RotationDegrees = 0 | 90 | 180 | 270;
export type PermissionModalState = 'granted' | 'ask' | 'settings';

const MIN_DB = -56;
const MAX_DB = -6;
const SILENCE_THRESHOLD = 0.16;
const SILENCE_MIN_MS = 2400;
const SILENCE_WINDOW = 8;

/** Maps dBFS (-56..-6) to a normalized 0.1..1.0 bar height with gentle perceptual easing. */
export function normalizeMeteringDb(db: number | undefined | null): number {
  if (typeof db !== 'number' || !Number.isFinite(db)) return 0.12;
  if (db <= MIN_DB) return 0.1;
  if (db >= MAX_DB) return 1;
  const linear = (db - MIN_DB) / (MAX_DB - MIN_DB);
  const eased = Math.pow(linear, 0.78);
  return Math.max(0.1, Math.min(1, Number((0.1 + eased * 0.9).toFixed(3))));
}

/** Appends a normalized metering sample and trims the history to `maxBars`. */
export function pushMeteringSample(
  history: readonly number[],
  db: number | undefined | null,
  maxBars = 24,
): number[] {
  const limit = Math.max(1, Math.floor(maxBars));
  const next = [...history, normalizeMeteringDb(db)];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/** Detects sustained silence after 2.4s so the UI can gently prompt the user to speak closer. */
export function isSilenceWarning(samples: readonly number[], durationMillis: number): boolean {
  if (!Number.isFinite(durationMillis) || durationMillis < SILENCE_MIN_MS) return false;
  if (samples.length < SILENCE_WINDOW) return false;
  const recent = samples.slice(-SILENCE_WINDOW);
  return recent.every((value) => value < SILENCE_THRESHOLD);
}

/** Formats milliseconds into m:ss (clamped >= 0). */
export function formatRecordingClock(durationMillis: number): string {
  const totalSeconds = Math.max(0, Math.floor((Number.isFinite(durationMillis) ? durationMillis : 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Flags tiny receipt images (<400px on the shortest edge) that may hurt OCR accuracy. */
export function checkReceiptResolution(width: number, height: number): 'ok' | 'low' {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'ok';
  }
  return Math.min(width, height) < 400 ? 'low' : 'ok';
}

/** Advances rotation in 90-degree clockwise steps. */
export function nextRotationDeg(current: number): RotationDegrees {
  const normalized = ((Math.round(current / 90) * 90) % 360 + 360) % 360;
  const next = (normalized + 90) % 360;
  return next as RotationDegrees;
}

/** Resolves an Expo PermissionResponse into whether to proceed, prompt, or direct to OS settings. */
export function resolvePermissionModalState(res: {
  granted: boolean;
  canAskAgain?: boolean;
  status?: string;
}): PermissionModalState {
  if (res.granted) return 'granted';
  if (res.canAskAgain === false) return 'settings';
  return 'ask';
}
