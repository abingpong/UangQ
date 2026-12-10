// Pure helpers for transfers, budgets, savings goals, debts, custom categories and the PIN lock.
// No React Native or Firebase imports, so Node can test them directly.

import { localDateKey, parseInitialBalance } from './transactionInput.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/* ---------------------------------- Transfers --------------------------------- */

/** An optional admin fee: empty means none, anything else must be a whole non-negative Rupiah amount. */
export function parseOptionalFee(input: string): number | null {
  if (!input.trim()) return 0;
  const value = parseInitialBalance(input);
  return value !== null && value >= 0 ? value : null;
}

export function validateTransfer(input: { fromId: string; toId: string; amount: number | null; fee: number | null }): string | null {
  if (!input.fromId) return 'Pilih dompet asal.';
  if (!input.toId) return 'Pilih dompet tujuan.';
  if (input.fromId === input.toId) return 'Dompet asal dan tujuan harus berbeda.';
  if (input.amount === null || input.amount <= 0) return 'Masukkan nominal transfer dalam Rupiah bulat yang lebih besar dari nol.';
  if (input.fee === null) return 'Biaya admin harus berupa Rupiah bulat, atau kosongkan jika tidak ada.';
  return null;
}

/** Balances after the transfer, so the form can preview them before saving. */
export function transferPreview(fromBalance: number, toBalance: number, amount: number, fee: number) {
  return { from: fromBalance - amount - fee, to: toBalance + amount };
}

/* ----------------------------------- Budgets ---------------------------------- */

export type BudgetTone = 'safe' | 'warn' | 'over';

export interface BudgetStatus {
  category: string;
  limit: number;
  spent: number;
  remaining: number;
  /** spent / limit, uncapped (1.2 means 20% over). */
  ratio: number;
  /** Whole percent, capped at 999 for display. */
  percent: number;
  tone: BudgetTone;
}

export function budgetTone(ratio: number): BudgetTone {
  return ratio >= 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'safe';
}

export function budgetStatus(category: string, limit: number, spent: number): BudgetStatus {
  const ratio = limit > 0 ? spent / limit : 0;
  return {
    category,
    limit,
    spent,
    remaining: limit - spent,
    ratio,
    percent: Math.min(999, Math.round(ratio * 100)),
    tone: budgetTone(ratio),
  };
}

/** Sums this period's expenses per category name. Income and unreadable rows are ignored. */
export function spendingByCategory(rows: ReadonlyArray<{ amount: number; categories: { name: string; type: string } | null }>): Record<string, number> {
  const result: Record<string, number> = {};
  for (const row of rows) {
    if (row.categories?.type !== 'expense' || !Number.isFinite(row.amount)) continue;
    result[row.categories.name] = (result[row.categories.name] ?? 0) + row.amount;
  }
  return result;
}

export function summarizeBudgets(budgets: ReadonlyArray<{ category: string; limit: number }>, spending: Record<string, number>) {
  const items = budgets
    .map((budget) => budgetStatus(budget.category, budget.limit, spending[budget.category] ?? 0))
    .sort((a, b) => b.ratio - a.ratio || a.category.localeCompare(b.category, 'id-ID'));
  const totalLimit = items.reduce((sum, item) => sum + item.limit, 0);
  const totalSpent = items.reduce((sum, item) => sum + item.spent, 0);
  return { items, totalLimit, totalSpent, totalRemaining: totalLimit - totalSpent, overCount: items.filter((item) => item.tone === 'over').length };
}

/* ------------------------------------ Goals ----------------------------------- */

export interface GoalProgress {
  /** 0..1, capped. */
  ratio: number;
  percent: number;
  remaining: number;
  done: boolean;
  daysLeft: number | null;
  overdue: boolean;
  /** Rupiah to set aside per month to arrive on the deadline; null when not applicable. */
  perMonth: number | null;
}

export function goalProgress(target: number, saved: number, deadlineMs: number | null, nowMs: number): GoalProgress {
  const remaining = Math.max(0, target - saved);
  const ratio = target > 0 ? Math.min(1, Math.max(0, saved / target)) : 0;
  const done = target > 0 && saved >= target;
  let daysLeft: number | null = null;
  if (deadlineMs !== null) {
    const startOfToday = new Date(nowMs);
    startOfToday.setHours(0, 0, 0, 0);
    daysLeft = Math.round((deadlineMs - startOfToday.getTime()) / DAY_MS);
  }
  const overdue = !done && daysLeft !== null && daysLeft < 0;
  const perMonth = !done && daysLeft !== null && daysLeft > 0 ? Math.ceil(remaining / Math.max(1, daysLeft / 30)) : null;
  return { ratio, percent: Math.round(ratio * 100), remaining, done, daysLeft, overdue, perMonth };
}

/** Parses a YYYY-MM-DD deadline typed by the person. Empty means no deadline; past days are rejected. */
export function parseDeadline(input: string, now: Date = new Date()): { ok: true; date: Date | null } | { ok: false } {
  const value = input.trim();
  if (!value) return { ok: true, date: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false };
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (localDateKey(date) !== value || value < localDateKey(now)) return { ok: false };
  return { ok: true, date };
}

/* ------------------------------------ Debts ----------------------------------- */

/** "lend": someone owes me (piutang). "borrow": I owe someone (utang). */
export type DebtKind = 'lend' | 'borrow';

export const SETTLE_CATEGORY = { income: 'Pelunasan Piutang', expense: 'Bayar Utang' } as const;

/** Settling a receivable brings money in; settling a debt sends money out. */
export function settlementType(kind: DebtKind): 'income' | 'expense' {
  return kind === 'lend' ? 'income' : 'expense';
}

export type DueTone = 'none' | 'ok' | 'soon' | 'overdue';

export function debtDue(dueMs: number | null, nowMs: number): { tone: DueTone; label: string } {
  if (dueMs === null) return { tone: 'none', label: 'Tanpa jatuh tempo' };
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.round((dueMs - startOfToday.getTime()) / DAY_MS);
  if (days < 0) return { tone: 'overdue', label: `Terlambat ${-days} hari` };
  if (days === 0) return { tone: 'soon', label: 'Jatuh tempo hari ini' };
  if (days <= 3) return { tone: 'soon', label: `${days} hari lagi` };
  return { tone: 'ok', label: `${days} hari lagi` };
}

export function debtRemaining(amount: number, paidAmount = 0): number {
  return Math.max(0, Math.round(amount) - Math.max(0, Math.round(paidAmount)));
}

export function nextDebtPaymentState(
  amount: number,
  paidAmount: number,
  payAmount: number,
): { newPaidAmount: number; settled: boolean; remaining: number } | null {
  const total = Math.round(amount);
  const currentPaid = Math.max(0, Math.round(paidAmount));
  const pay = Math.round(payAmount);
  if (!Number.isFinite(pay) || pay <= 0) return null;
  const remainingBefore = total - currentPaid;
  if (remainingBefore <= 0 || pay > remainingBefore) return null;
  const newPaidAmount = currentPaid + pay;
  return {
    newPaidAmount,
    settled: newPaidAmount >= total,
    remaining: total - newPaidAmount,
  };
}

export function summarizeDebts(items: ReadonlyArray<{ kind: DebtKind; amount: number; paidAmount?: number; settled: boolean }>) {
  let owedToMe = 0;
  let iOwe = 0;
  for (const item of items) {
    if (item.settled) continue;
    const rem = debtRemaining(item.amount, item.paidAmount ?? 0);
    if (item.kind === 'lend') owedToMe += rem;
    else iOwe += rem;
  }
  return { owedToMe, iOwe, net: owedToMe - iOwe };
}

/* --------------------------------- Categories --------------------------------- */

export const CATEGORY_NAME_MAX = 24;

export const CATEGORY_ICON_KEYS = ['tag', 'coffee', 'heart', 'paw', 'home', 'gamepad', 'gift', 'book', 'music', 'briefcase', 'car', 'plane'] as const;
export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export const cleanCategoryName = (value: string) => value.replace(/\s+/g, ' ').trim().slice(0, CATEGORY_NAME_MAX);

export function validateCategoryName(name: string, existing: readonly string[]): string | null {
  if (!name) return 'Masukkan nama kategori.';
  const lowered = name.toLocaleLowerCase('id-ID');
  if (existing.some((item) => item.toLocaleLowerCase('id-ID') === lowered)) return 'Nama kategori ini sudah ada.';
  return null;
}

const CATEGORY_COLORS = ['#E8730C', '#0284C7', '#7C3AED', '#DB2777', '#0D9488', '#2563EB', '#CA8A04', '#E11D48', '#4F46E5', '#C026D3', '#16A34A', '#0891B2'];

/** A stable colour per category name, so a custom category looks the same on every screen. */
export function colorForCategory(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return CATEGORY_COLORS[hash % CATEGORY_COLORS.length];
}

/* ----------------------------------- PIN lock --------------------------------- */

export const PIN_LENGTH = 6;
export const PIN_GRACE_MS = 30_000;

export const isValidPin = (pin: string) => /^\d{6}$/.test(pin);

/** No delay for the first four mistakes, then 30 s doubling each time, capped at 5 minutes. */
export function pinLockoutMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  return Math.min(5 * 60_000, 30_000 * 2 ** (failedAttempts - 5));
}

/** The app locks again when it comes back after being away longer than the grace period. */
export function shouldRelock(leftAtMs: number | null, nowMs: number, graceMs: number = PIN_GRACE_MS): boolean {
  return leftAtMs !== null && nowMs - leftAtMs > graceMs;
}
