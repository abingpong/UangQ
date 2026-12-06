// Pure UX helpers for live Rupiah formatting, quick-amount chips, daily net summaries,
// frequent categories, quick notes, and smart alerts. No RN or Firebase imports.

import { debtDue, summarizeBudgets } from './moneyTools.ts';
import type { BudgetTone } from './moneyTools.ts';
import { dueInfo } from './recurring.ts';

const MAX_RUPIAH_DIGITS = 14;

/**
 * Formats user typing into grouped Indonesian thousands (`"150000"` -> `"150.000"`).
 * Strips invalid characters safely while preserving empty input as `""`.
 */
export function formatLiveRupiahInput(raw: string, allowNegative = false): string {
  const trimmed = raw.trim();
  const negative = allowNegative && trimmed.startsWith('-');
  const digitsOnly = trimmed.replace(/\D/g, '').slice(0, MAX_RUPIAH_DIGITS);
  if (!digitsOnly) return negative ? '-' : '';
  const stripped = digitsOnly.replace(/^0+(?=\d)/, '');
  const grouped = stripped.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return negative ? `-${grouped}` : grouped;
}

function digitsToNumber(raw: string): number {
  const digits = raw.replace(/\D/g, '').slice(0, MAX_RUPIAH_DIGITS);
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : 0;
}

/** Adds a quick Rupiah delta (`+10.000`, `+25.000`, etc.) and returns grouped string. */
export function addQuickRupiah(currentRaw: string, delta: number): string {
  const next = Math.max(0, digitsToNumber(currentRaw) + delta);
  if (next === 0) return '';
  return formatLiveRupiahInput(String(next));
}

/** Multiplies current positive Rupiah input by 1,000 (`25` -> `25.000`). */
export function appendThousands(currentRaw: string): string {
  const current = digitsToNumber(currentRaw);
  if (current <= 0) return '';
  if (current > 999_999_999_99) return formatLiveRupiahInput(String(current));
  return formatLiveRupiahInput(String(current * 1000));
}

export interface DayTotalSummary {
  income: number;
  expense: number;
  net: number;
}

/** Aggregates daily income, expense, and net per `YYYY-MM-DD` key. */
export function summarizeDayNet(
  items: readonly { dayKey: string; type?: 'income' | 'expense'; amount: number }[],
): Record<string, DayTotalSummary> {
  const out: Record<string, DayTotalSummary> = {};
  for (const item of items) {
    const val = Math.abs(Number(item.amount));
    if (!Number.isFinite(val) || !item.dayKey) continue;
    const bucket = out[item.dayKey] ?? { income: 0, expense: 0, net: 0 };
    if (item.type === 'income') {
      bucket.income += val;
      bucket.net += val;
    } else if (item.type === 'expense') {
      bucket.expense += val;
      bucket.net -= val;
    }
    out[item.dayKey] = bucket;
  }
  return out;
}

export interface SmartAlert {
  id: string;
  route: 'Budgets' | 'Debts' | 'Recurring';
  severity: 'danger' | 'warn';
  title: string;
  subtitle: string;
}

function severityRank(severity: 'danger' | 'warn'): number {
  return severity === 'danger' ? 0 : 1;
}

/**
 * Picks up to 3 high-signal notifications for Home: budgets >=80% / over limit,
 * unsettled debts overdue or due within 3 days, and recurring schedules overdue or due soon.
 */
export function buildSmartAlerts(input: {
  budgets: readonly { category: string; limit: number }[];
  spending: Record<string, number>;
  debts: readonly { id: string; kind: 'lend' | 'borrow'; person: string; amount: number; dueDate: string | null; settledAt: string | null }[];
  recurring?: readonly { id: string; title: string; amount: number; nextDue: string }[];
  nowMs: number;
}): SmartAlert[] {
  const alerts: SmartAlert[] = [];

  const budgetSummary = summarizeBudgets(input.budgets, input.spending);
  for (const item of budgetSummary.items) {
    const tone: BudgetTone = item.tone;
    if (tone === 'over') {
      alerts.push({
        id: `budget-${item.category}`,
        route: 'Budgets',
        severity: 'danger',
        title: `Anggaran ${item.category} terlampaui (${item.percent}%)`,
        subtitle: 'Ketuk untuk lihat rincian & sisa anggaran bulan ini',
      });
    } else if (tone === 'warn') {
      alerts.push({
        id: `budget-${item.category}`,
        route: 'Budgets',
        severity: 'warn',
        title: `Anggaran ${item.category} hampir habis (${item.percent}%)`,
        subtitle: 'Pantau pengeluaran kategori ini sebelum lewat batas',
      });
    }
  }

  for (const debt of input.debts) {
    if (debt.settledAt || !debt.dueDate) continue;
    const dueMs = new Date(debt.dueDate).getTime();
    if (!Number.isFinite(dueMs)) continue;
    const dueInfo = debtDue(dueMs, input.nowMs);
    if (dueInfo.tone === 'overdue') {
      alerts.push({
        id: `debt-${debt.id}`,
        route: 'Debts',
        severity: 'danger',
        title: `${debt.kind === 'lend' ? 'Piutang' : 'Utang'} ${debt.person} lewat tempo`,
        subtitle: dueInfo.label,
      });
    } else if (dueInfo.tone === 'soon') {
      alerts.push({
        id: `debt-${debt.id}`,
        route: 'Debts',
        severity: 'warn',
        title: `${debt.kind === 'lend' ? 'Piutang' : 'Utang'} ${debt.person} segera jatuh tempo`,
        subtitle: dueInfo.label,
      });
    }
  }

  for (const item of input.recurring ?? []) {
    const dueMs = new Date(item.nextDue).getTime();
    if (!Number.isFinite(dueMs)) continue;
    const status = dueInfo(dueMs, input.nowMs);
    if (status.tone === 'overdue') {
      alerts.push({
        id: `recurring-${item.id}`,
        route: 'Recurring',
        severity: 'danger',
        title: `Tagihan ${item.title} lewat tempo`,
        subtitle: 'Ketuk untuk catat sekarang',
      });
    } else if (status.tone === 'today' || status.tone === 'soon') {
      alerts.push({
        id: `recurring-${item.id}`,
        route: 'Recurring',
        severity: 'warn',
        title: `${item.title} ${status.tone === 'today' ? 'jatuh tempo hari ini' : 'segera jatuh tempo'}`,
        subtitle: status.tone === 'today' ? 'Ketuk untuk catat sekarang' : `${status.days} hari lagi`,
      });
    }
  }

  return alerts.sort((a, b) => severityRank(a.severity) - severityRank(b.severity)).slice(0, 3);
}

/** Returns top `limit` most frequently recorded category names for `kind` inside `available`. */
export function frequentCategories(
  transactions: readonly { categories?: { name?: string; type?: string } | null }[],
  kind: 'income' | 'expense',
  available: readonly string[],
  limit = 4,
): string[] {
  const allowed = new Set(available);
  const counts = new Map<string, number>();
  for (const tx of transactions) {
    const name = tx.categories?.name;
    if (!name || tx.categories?.type !== kind || !allowed.has(name)) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name]) => name);
}

export const QUICK_NOTES: Record<'expense' | 'income', readonly string[]> = {
  expense: ['Makan siang', 'Kopi', 'Parkir', 'Bensin', 'Jajan', 'Belanja'],
  income: ['Gaji', 'Transfer masuk', 'Bonus', 'Freelance'],
};
