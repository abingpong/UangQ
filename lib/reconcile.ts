// Wallet balance reconciliation. No imports.

/** Category the adjustment transaction is filed under. */
export const RECONCILE_CATEGORY = 'Penyesuaian Saldo';

export interface Adjustment {
  type: 'income' | 'expense';
  amount: number;
}

/** The transaction that moves a wallet from its recorded balance to the real one, or null when equal. */
export function reconcileAdjustment(recorded: number, actual: number): Adjustment | null {
  if (!Number.isSafeInteger(recorded) || !Number.isSafeInteger(actual)) return null;
  const diff = actual - recorded;
  if (diff === 0 || !Number.isSafeInteger(diff)) return null;
  return { type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff) };
}
