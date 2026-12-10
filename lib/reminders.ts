// Pure daily reminder schedule evaluation helpers.
// Zero React Native or Firebase imports.

import { localDateKey } from './transactionInput.ts';

export interface ReminderConfig {
  enabled: boolean;
  /** "HH:MM" in 24-hour local time */
  time: string;
}

export const REMINDER_TIMES = ['19:00', '20:30', '21:30', '22:00'] as const;

export const DEFAULT_REMINDER_CONFIG: ReminderConfig = {
  enabled: false,
  time: '20:30',
};

export function parseReminderTime(time: string): { hour: number; minute: number } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

/**
 * Returns true when daily reminder is enabled, current local time has reached `config.time`,
 * and no transaction has been recorded today yet.
 */
export function shouldShowDailyReminder(
  config: ReminderConfig,
  lastTxDateKey: string | null,
  now: Date = new Date(),
): boolean {
  if (!config.enabled) return false;
  const parsed = parseReminderTime(config.time);
  if (!parsed) return false;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = parsed.hour * 60 + parsed.minute;
  if (nowMinutes < targetMinutes) return false;
  const todayKey = localDateKey(now);
  return lastTxDateKey !== todayKey;
}
