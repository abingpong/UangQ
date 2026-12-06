// Pure calendar grid, date parsing, shifting, and formatting helpers.
// No React Native or Firebase imports, so Node tests can validate directly.

export interface CalendarCell {
  key: string;
  day: number;
  inMonth: boolean;
}

/** Parses `YYYY-MM-DD` strictly in local calendar terms; returns 0-indexed `month` (0..11) or null if invalid. */
export function parseDateKey(raw: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const check = new Date(year, month, day);
  if (check.getFullYear() !== year || check.getMonth() !== month || check.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function toDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function shiftDateKey(key: string, deltaDays: number): string {
  const parsed = parseDateKey(key);
  if (!parsed) return key;
  const next = new Date(parsed.year, parsed.month, parsed.day + deltaDays);
  return toDateKey(next.getFullYear(), next.getMonth(), next.getDate());
}

/** Monday-first 6x7 (42-cell) calendar grid covering leading/trailing days seamlessly. */
export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstDay = new Date(year, month, 1);
  // JS getDay(): Sunday=0..Saturday=6 -> Monday-first offset: Monday=0..Sunday=6
  const leadCount = (firstDay.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(year, month, 1 - leadCount + i);
    cells.push({
      key: toDateKey(d.getFullYear(), d.getMonth(), d.getDate()),
      day: d.getDate(),
      inMonth: d.getFullYear() === year && d.getMonth() === month,
    });
  }
  return cells;
}

export function isDateDisabled(key: string, minDate?: string, maxDate?: string): boolean {
  if (minDate && key < minDate) return true;
  if (maxDate && key > maxDate) return true;
  return false;
}

export function formatDisplayDate(key: string, locale: string): string {
  const parsed = parseDateKey(key);
  if (!parsed) return key;
  const date = new Date(parsed.year, parsed.month, parsed.day);
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return key;
  }
}

export function localizedWeekdays(locale: string): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  // 2024-01-01 is a Monday.
  return Array.from({ length: 7 }, (_, i) => formatter.format(new Date(2024, 0, 1 + i)));
}
