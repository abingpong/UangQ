// Pure scheduling helpers for recurring transactions. No imports.

export type Frequency = 'weekly' | 'monthly';
export type DueTone = 'overdue' | 'today' | 'soon' | 'later';

const DAY_MS = 86_400_000;

export function startOfLocalDay(ms: number): number {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** One period after `dueMs`. Monthly keeps the day of month, clamped to the end of shorter months. */
export function advanceDue(dueMs: number, frequency: Frequency): number {
  const date = new Date(dueMs);
  if (frequency === 'weekly') {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7, date.getHours(), date.getMinutes(), date.getSeconds()).getTime();
  }
  const day = date.getDate();
  const target = new Date(date.getFullYear(), date.getMonth() + 1, 1, date.getHours(), date.getMinutes(), date.getSeconds());
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return target.getTime();
}

/** Next due date after paying: one period later, skipping any periods that are already in the past. */
export function nextDueAfterPaid(dueMs: number, frequency: Frequency, nowMs: number): number {
  const today = startOfLocalDay(nowMs);
  let next = advanceDue(dueMs, frequency);
  for (let guard = 0; guard < 800 && next < today; guard += 1) next = advanceDue(next, frequency);
  return next;
}

export function dueInfo(dueMs: number, nowMs: number): { tone: DueTone; days: number } {
  const days = Math.round((startOfLocalDay(dueMs) - startOfLocalDay(nowMs)) / DAY_MS);
  if (days < 0) return { tone: 'overdue', days };
  if (days === 0) return { tone: 'today', days };
  if (days <= 3) return { tone: 'soon', days };
  return { tone: 'later', days };
}

/** Deterministic transaction id per due date, so a retried or double-tapped "log now" records once. */
export function recurringTxId(recurringId: string, dueMs: number): string {
  return `rec-${recurringId}-${dueMs}`;
}
