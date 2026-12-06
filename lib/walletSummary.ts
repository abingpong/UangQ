// Pure helpers for summarising where money is stored across active wallets. No RN/Firebase imports.

export const WALLET_KIND_LABELS: Record<string, string> = {
  bank: 'Bank',
  ewallet: 'E-wallet',
  cash: 'Tunai',
  investment: 'Investasi',
};

export interface WalletLike {
  id: string;
  name: string;
  type: string;
  current_balance: number;
  archived_at: string | null;
}

export interface WalletLocationItem<T extends WalletLike = WalletLike> {
  wallet: T;
  colorIndex: number;
  balance: number;
  share: number;
}

export interface WalletTypeSummary {
  type: string;
  label: string;
  balance: number;
  count: number;
  share: number;
}

export interface WalletSummary<T extends WalletLike = WalletLike> {
  total: number;
  positiveTotal: number;
  items: WalletLocationItem<T>[];
  segments: WalletLocationItem<T>[];
  byType: WalletTypeSummary[];
}

/**
 * Computes total active balance, per-wallet share sorted largest-first (keeping stable colour indices
 * from `allWallets`), positive distribution segments, and subtotals per wallet type.
 */
export function summarizeWallets<T extends WalletLike>(allWallets: readonly T[]): WalletSummary<T> {
  const active: { wallet: T; colorIndex: number; balance: number }[] = [];
  let total = 0;
  let positiveTotal = 0;

  allWallets.forEach((wallet, colorIndex) => {
    if (wallet.archived_at) return;
    const balance = Number(wallet.current_balance) || 0;
    total += balance;
    if (balance > 0) positiveTotal += balance;
    active.push({ wallet, colorIndex, balance });
  });

  const items: WalletLocationItem<T>[] = active
    .map(({ wallet, colorIndex, balance }) => ({
      wallet,
      colorIndex,
      balance,
      share: positiveTotal > 0 && balance > 0 ? Math.round((balance / positiveTotal) * 100) : 0,
    }))
    .sort((a, b) => b.balance - a.balance || a.colorIndex - b.colorIndex);

  const segments = items.filter((item) => item.balance > 0);

  const typeMap = new Map<string, { balance: number; count: number }>();
  for (const { wallet, balance } of active) {
    const entry = typeMap.get(wallet.type) ?? { balance: 0, count: 0 };
    entry.balance += balance;
    entry.count += 1;
    typeMap.set(wallet.type, entry);
  }

  const byType: WalletTypeSummary[] = [...typeMap.entries()]
    .map(([type, { balance, count }]) => ({
      type,
      label: WALLET_KIND_LABELS[type] ?? 'Dompet',
      balance,
      count,
      share: positiveTotal > 0 && balance > 0 ? Math.round((balance / positiveTotal) * 100) : 0,
    }))
    .sort((a, b) => b.balance - a.balance);

  return { total, positiveTotal, items, segments, byType };
}
