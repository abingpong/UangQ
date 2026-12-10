import { localDateKey } from './transactionInput.ts';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';
export type ReportRange = { start: Date; end: Date };
type CashFlow = { income: number; expense: number };

export type RawReportTransaction = {
  id: string;
  transaction_date: string;
  amount: number | string | null;
  notes: string | null;
  accounts: { name: string } | null;
  categories: { name: string; type: string } | null;
};

export type ReportTransaction = {
  id: string;
  date: Date;
  amount: number;
  notes: string;
  account: string;
  category: string;
  type: keyof CashFlow;
};

const formatters = (locale: string) => ({
  fullDate: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
  dayMonth: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }),
  monthYear: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }),
  weekday: new Intl.DateTimeFormat(locale, { weekday: 'short' }),
});

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  result.setHours(0, 0, 0, 0);
  return result;
}

function calendarDays(range: ReportRange) {
  const dayNumber = (date: Date) =>
    new Date(0).setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  return dayNumber(range.end) - dayNumber(range.start);
}

export function getReportRange(period: Exclude<ReportPeriod, 'custom'>, date: Date): ReportRange {
  let start = addDays(date, 0);
  if (period === 'monthly') {
    start.setDate(1);
    const end = new Date(start);
    end.setMonth(end.getMonth() + 1);
    end.setHours(0, 0, 0, 0);
    return { start: addDays(start, 0), end };
  }
  if (period === 'weekly') {
    start = addDays(start, -((start.getDay() + 6) % 7));
    return { start, end: addDays(start, 7) };
  }
  return { start, end: addDays(start, 1) };
}

export function getCustomReportRange(from: string, to: string): ReportRange | null {
  const parseDate = (value: string) => {
    const text = value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const date = new Date(`${text}T00:00:00`);
    return localDateKey(date) === text ? date : null;
  };
  const start = parseDate(from);
  const lastDay = parseDate(to);
  if (!start || !lastDay || lastDay < start) return null;
  return { start, end: addDays(lastDay, 1) };
}

export function reportDateFields(range: ReportRange) {
  return { from: localDateKey(range.start), to: localDateKey(addDays(range.end, -1)) };
}

export function shiftReportRange(period: ReportPeriod, range: ReportRange, direction: -1 | 1): ReportRange {
  if (period === 'monthly') {
    const next = new Date(range.start);
    next.setMonth(next.getMonth() + direction);
    return getReportRange(period, next);
  }
  const offset = direction * calendarDays(range);
  return { start: addDays(range.start, offset), end: addDays(range.end, offset) };
}

export function reportRangeLabel(period: ReportPeriod, range: ReportRange, locale = 'id-ID') {
  const fmt = formatters(locale);
  if (period === 'monthly') return fmt.monthYear.format(range.start);
  const lastDay = addDays(range.end, -1);
  if (localDateKey(lastDay) === localDateKey(range.start)) return fmt.fullDate.format(range.start);
  return `${fmt.fullDate.format(range.start)} – ${fmt.fullDate.format(lastDay)}`;
}

/** Returns false when advancing would move strictly beyond the current period. */
export function canAdvanceReportPeriod(period: ReportPeriod, range: ReportRange, now = new Date()): boolean {
  if (period === 'custom') return false;
  const current = getReportRange(period, now);
  return range.end.getTime() < current.end.getTime();
}

function makeBuckets(period: ReportPeriod, range: ReportRange, locale = 'id-ID') {
  const fmt = formatters(locale);
  const days = calendarDays(range);
  if (period === 'daily' || (period === 'custom' && days === 1)) {
    const clock = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
    return Array.from({ length: 6 }, (_, index) => {
      const hour = index * 4;
      const end = new Date(range.start);
      end.setHours(hour + 4, 0, 0, 0);
      return { label: `${clock(hour)}–${clock(hour + 4)}`, end, income: 0, expense: 0 };
    });
  }

  const step = period === 'weekly' ? 1 : period === 'monthly' ? 7 : Math.ceil(days / 7);
  const buckets = [];
  for (let start = range.start; start < range.end;) {
    const limit = addDays(start, step);
    const end = limit < range.end ? limit : range.end;
    const lastDay = addDays(end, -1);
    let label = fmt.dayMonth.format(start);
    if (period === 'weekly') label = `${fmt.weekday.format(start)}, ${label}`;
    if (lastDay > start) label = `${label} – ${fmt.dayMonth.format(lastDay)}`;
    buckets.push({ label, end, income: 0, expense: 0 });
    start = end;
  }
  return buckets;
}

export function buildReport(rows: RawReportTransaction[], period: ReportPeriod, range: ReportRange, locale = 'id-ID') {
  const buckets = makeBuckets(period, range, locale);
  const transactions = rows.flatMap((row): ReportTransaction[] => {
    const type = row.categories?.type;
    if (!row.accounts || !row.categories || (type !== 'income' && type !== 'expense')) return [];
    if (row.amount === null || (typeof row.amount === 'string' && !row.amount.trim())) return [];
    const amount = Number(row.amount);
    const date = new Date(row.transaction_date);
    if (!Number.isFinite(amount) || !Number.isFinite(date.getTime()) || date < range.start || date >= range.end) return [];
    return [{
      id: row.id,
      date,
      amount,
      notes: row.notes ?? '',
      account: row.accounts.name,
      category: row.categories.name,
      type,
    }];
  }).sort((a, b) => a.date.getTime() - b.date.getTime());

  const totals: CashFlow = { income: 0, expense: 0 };
  let bucketIndex = 0;
  for (const { date, type, amount } of transactions) {
    while (bucketIndex < buckets.length - 1 && date >= buckets[bucketIndex].end) bucketIndex++;
    buckets[bucketIndex][type] += amount;
    totals[type] += amount;
  }
  return { ...totals, buckets, transactions };
}

function csvText(text: string) {
  const cell = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(text) ? `'${text}` : text;
  return `"${cell.replace(/"/g, '""')}"`;
}

export function reportCsv(transactions: ReportTransaction[]) {
  const lines = ['Waktu transaksi (UTC),Dompet,Kategori,Jenis,Jumlah (IDR),Catatan'];
  for (const tx of transactions) {
    const type = tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran';
    lines.push([
      csvText(tx.date.toISOString()),
      csvText(tx.account),
      csvText(tx.category),
      csvText(type),
      tx.amount,
      csvText(tx.notes),
    ].join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export async function readReportPages<T extends { id: string }>(fetchPage: (afterId?: string) => Promise<T[]>) {
  const rows: T[] = [];
  let cursor: string | undefined;
  while (true) {
    const page = await fetchPage(cursor);
    if (page.length === 0) return rows;
    rows.push(...page);
    cursor = page[page.length - 1].id;
  }
}
