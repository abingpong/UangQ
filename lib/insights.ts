// Pure period-over-period comparison helpers for the report screen. No imports.

export interface TxLite {
  type: 'income' | 'expense';
  amount: number;
  category: string;
}

export interface CategoryMove {
  category: string;
  delta: number;
}

export interface PeriodComparison {
  incomeCurrent: number;
  incomePrev: number;
  expenseCurrent: number;
  expensePrev: number;
  /** Rounded percent change, or null when the previous period had nothing to compare against. */
  incomePct: number | null;
  expensePct: number | null;
  biggestRise: CategoryMove | null;
  biggestDrop: CategoryMove | null;
}

export function pctChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function totals(rows: readonly TxLite[]) {
  let income = 0;
  let expense = 0;
  const byCategory = new Map<string, number>();
  for (const row of rows) {
    if (!Number.isFinite(row.amount)) continue;
    if (row.type === 'income') {
      income += row.amount;
    } else {
      expense += row.amount;
      byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount);
    }
  }
  return { income, expense, byCategory };
}

export function comparePeriods(current: readonly TxLite[], previous: readonly TxLite[]): PeriodComparison {
  const cur = totals(current);
  const prev = totals(previous);

  let biggestRise: CategoryMove | null = null;
  let biggestDrop: CategoryMove | null = null;
  const names = new Set([...cur.byCategory.keys(), ...prev.byCategory.keys()]);
  for (const category of names) {
    const delta = (cur.byCategory.get(category) ?? 0) - (prev.byCategory.get(category) ?? 0);
    if (delta > 0 && (!biggestRise || delta > biggestRise.delta)) biggestRise = { category, delta };
    if (delta < 0 && (!biggestDrop || delta < biggestDrop.delta)) biggestDrop = { category, delta };
  }

  return {
    incomeCurrent: cur.income,
    incomePrev: prev.income,
    expenseCurrent: cur.expense,
    expensePrev: prev.expense,
    incomePct: pctChange(cur.income, prev.income),
    expensePct: pctChange(cur.expense, prev.expense),
    biggestRise,
    biggestDrop,
  };
}
