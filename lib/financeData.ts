import {
  Timestamp, collection, doc, getDoc, getDocs, limit as take, orderBy, query, runTransaction, serverTimestamp,
  startAfter, updateDoc, where,
} from 'firebase/firestore';
import type { DocumentData, QueryConstraint, QueryDocumentSnapshot } from 'firebase/firestore';
import { requireDb } from './firebase';

export type TransactionKind = 'income' | 'expense';
export type WalletKind = 'bank' | 'ewallet' | 'cash' | 'investment';

export interface Wallet {
  id: string;
  name: string;
  type: string;
  provider_code: string | null;
  current_balance: number;
  archived_at: string | null;
}

export interface Transaction {
  id: string;
  account_id: string | null;
  transaction_date: string | null;
  notes: string | null;
  amount: number;
  categories: { name: string; type: TransactionKind } | null;
  accounts: { name: string } | null;
}

/** Opaque position in a transaction list, for loading the next page. */
export type PageCursor = QueryDocumentSnapshot<DocumentData>;

const accountsOf = (uid: string) => collection(requireDb(), 'users', uid, 'accounts');
const transactionsOf = (uid: string) => collection(requireDb(), 'users', uid, 'transactions');
const iso = (value: unknown) => value instanceof Timestamp ? value.toDate().toISOString() : null;

const CACHE_TTL_MS = 30_000;

type TxPageResult = { rows: Transaction[]; next: PageCursor | null };

interface UserFinanceCache {
  wallets?: { data: Wallet[]; at: number };
  walletsInFlight?: Promise<Wallet[]>;
  txPages: Map<string, { data: TxPageResult; at: number }>;
  txPagesInFlight: Map<string, Promise<TxPageResult>>;
  allTx: Map<string, { data: Transaction[]; at: number }>;
  allTxInFlight: Map<string, Promise<Transaction[]>>;
}

const financeCache = new Map<string, UserFinanceCache>();

function cacheFor(uid: string): UserFinanceCache {
  let entry = financeCache.get(uid);
  if (!entry) {
    entry = {
      txPages: new Map(),
      txPagesInFlight: new Map(),
      allTx: new Map(),
      allTxInFlight: new Map(),
    };
    financeCache.set(uid, entry);
  }
  return entry;
}

function filterCacheKey(filter: TransactionFilter): string {
  return `${filter.accountId ?? ''}|${filter.kind ?? ''}|${filter.from?.getTime() ?? ''}|${filter.to?.getTime() ?? ''}`;
}

export function invalidateFinanceCache(uid?: string) {
  if (uid) financeCache.delete(uid);
  else financeCache.clear();
}

export function getCachedWallets(uid?: string): Wallet[] | null {
  if (!uid) return null;
  return financeCache.get(uid)?.wallets?.data ?? null;
}

export function getCachedTransactions(uid: string | undefined, filter: TransactionFilter, pageSize: number): TxPageResult | null {
  if (!uid) return null;
  const key = `${filterCacheKey(filter)}|${pageSize}`;
  return financeCache.get(uid)?.txPages.get(key)?.data ?? null;
}

export function getCachedAllTransactions(uid: string | undefined, filter: TransactionFilter): Transaction[] | null {
  if (!uid) return null;
  return financeCache.get(uid)?.allTx.get(filterCacheKey(filter))?.data ?? null;
}

export interface FetchOptions {
  force?: boolean;
}

function toWallet(snapshot: QueryDocumentSnapshot<DocumentData>): Wallet {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    name: String(data.name ?? ''),
    type: String(data.type ?? 'cash'),
    provider_code: typeof data.providerCode === 'string' ? data.providerCode : null,
    current_balance: Number(data.balance ?? 0),
    archived_at: iso(data.archivedAt),
  };
}

function toTransaction(id: string, data: DocumentData): Transaction {
  const type: TransactionKind = data.type === 'income' ? 'income' : 'expense';
  return {
    id,
    account_id: typeof data.accountId === 'string' ? data.accountId : null,
    transaction_date: iso(data.date),
    notes: typeof data.notes === 'string' && data.notes ? data.notes : null,
    amount: Number(data.amount ?? 0),
    categories: typeof data.category === 'string' ? { name: data.category, type } : null,
    accounts: typeof data.accountName === 'string' ? { name: data.accountName } : null,
  };
}

/** Every wallet, archived included, oldest first so each keeps a stable colour. */
export async function fetchWallets(uid: string, _signal?: AbortSignal, options?: FetchOptions): Promise<Wallet[]> {
  const entry = cacheFor(uid);
  if (!options?.force && entry.wallets && Date.now() - entry.wallets.at < CACHE_TTL_MS) {
    return entry.wallets.data;
  }
  if (!options?.force && entry.walletsInFlight) {
    return entry.walletsInFlight;
  }
  const pending = getDocs(query(accountsOf(uid), orderBy('createdAt', 'asc')))
    .then((snapshot) => {
      const data = snapshot.docs.map(toWallet);
      entry.wallets = { data, at: Date.now() };
      return data;
    })
    .finally(() => {
      if (entry.walletsInFlight === pending) entry.walletsInFlight = undefined;
    });
  entry.walletsInFlight = pending;
  return pending;
}

/** Creates a wallet under a client-made id, so a retried request never makes two. */
export async function createWallet(uid: string, wallet: { id: string; name: string; type: WalletKind; providerCode: string | null; balance: number }) {
  const ref = doc(accountsOf(uid), wallet.id);
  await runTransaction(requireDb(), async (tx) => {
    if ((await tx.get(ref)).exists()) return;
    tx.set(ref, { name: wallet.name, type: wallet.type, providerCode: wallet.providerCode, balance: wallet.balance, archivedAt: null, createdAt: serverTimestamp() });
  });
  invalidateFinanceCache(uid);
}

export async function setWalletArchived(uid: string, id: string, archived: boolean) {
  await updateDoc(doc(accountsOf(uid), id), { archivedAt: archived ? Timestamp.now() : null });
  invalidateFinanceCache(uid);
}

export async function updateWallet(
  uid: string,
  id: string,
  patch: { name: string; type: WalletKind; providerCode: string | null },
) {
  await updateDoc(doc(accountsOf(uid), id), {
    name: patch.name,
    type: patch.type,
    providerCode: patch.providerCode,
  });
  invalidateFinanceCache(uid);
}

export async function fetchTransaction(uid: string, id: string): Promise<Transaction | null> {
  const snapshot = await getDoc(doc(transactionsOf(uid), id));
  return snapshot.exists() ? toTransaction(snapshot.id, snapshot.data()) : null;
}

export interface TransactionFilter {
  accountId?: string | null;
  kind?: TransactionKind | null;
  /** Inclusive start and exclusive end of the transaction date. */
  from?: Date;
  to?: Date;
}

async function queryTransactionsPage(uid: string, filter: TransactionFilter, pageSize: number, after?: PageCursor | null): Promise<TxPageResult> {
  const constraints: QueryConstraint[] = [];
  if (filter.accountId) constraints.push(where('accountId', '==', filter.accountId));
  if (filter.kind) constraints.push(where('type', '==', filter.kind));
  if (filter.from) constraints.push(where('date', '>=', Timestamp.fromDate(filter.from)));
  if (filter.to) constraints.push(where('date', '<', Timestamp.fromDate(filter.to)));
  constraints.push(orderBy('date', 'desc'));
  if (after) constraints.push(startAfter(after));
  constraints.push(take(pageSize + 1));
  const snapshot = await getDocs(query(transactionsOf(uid), ...constraints));
  const docs = snapshot.docs.slice(0, pageSize);
  return {
    rows: docs.map((item) => toTransaction(item.id, item.data())),
    next: snapshot.docs.length > pageSize ? docs[docs.length - 1] : null,
  };
}

/** Newest first. Returns one page and the cursor for the next one (null at the end). */
export async function fetchTransactions(uid: string, filter: TransactionFilter, pageSize: number, after?: PageCursor | null, options?: FetchOptions): Promise<TxPageResult> {
  if (after) {
    return queryTransactionsPage(uid, filter, pageSize, after);
  }
  const entry = cacheFor(uid);
  const key = `${filterCacheKey(filter)}|${pageSize}`;
  const cached = entry.txPages.get(key);
  if (!options?.force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data;
  }
  if (!options?.force) {
    const inflight = entry.txPagesInFlight.get(key);
    if (inflight) return inflight;
  }
  const pending = queryTransactionsPage(uid, filter, pageSize, null)
    .then((data) => {
      entry.txPages.set(key, { data, at: Date.now() });
      return data;
    })
    .finally(() => {
      if (entry.txPagesInFlight.get(key) === pending) entry.txPagesInFlight.delete(key);
    });
  entry.txPagesInFlight.set(key, pending);
  return pending;
}

/** Every transaction matching the filter, page by page. For month totals and reports. */
export async function fetchAllTransactions(uid: string, filter: TransactionFilter, options?: FetchOptions) {
  const entry = cacheFor(uid);
  const key = filterCacheKey(filter);
  const cached = entry.allTx.get(key);
  if (!options?.force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data;
  }
  if (!options?.force) {
    const inflight = entry.allTxInFlight.get(key);
    if (inflight) return inflight;
  }
  const pending = (async () => {
    const rows: Transaction[] = [];
    let cursor: PageCursor | null = null;
    do {
      const page: TxPageResult = await queryTransactionsPage(uid, filter, 500, cursor);
      rows.push(...page.rows);
      cursor = page.next;
    } while (cursor);
    entry.allTx.set(key, { data: rows, at: Date.now() });
    return rows;
  })().finally(() => {
    if (entry.allTxInFlight.get(key) === pending) entry.allTxInFlight.delete(key);
  });
  entry.allTxInFlight.set(key, pending);
  return pending;
}

export interface SaveRequest {
  /** Document id: a fresh UUID for a new transaction (kept across retries), or the id being edited. */
  id: string;
  isNew: boolean;
  accountId: string;
  category: string;
  type: TransactionKind;
  amount: number;
  notes: string | null;
  date: Date;
}

const signed = (type: unknown, amount: unknown) => (type === 'income' ? 1 : -1) * Number(amount);

export class StaleDataError extends Error {}

/**
 * Writes the transaction and moves wallet balances in one atomic Firestore transaction.
 * Safe to retry: a new transaction reuses its id (a repeat is a no-op), and an edit sets values rather than adding.
 */
export async function saveTransaction(uid: string, request: SaveRequest) {
  const ref = doc(transactionsOf(uid), request.id);
  const nextAccount = doc(accountsOf(uid), request.accountId);
  await runTransaction(requireDb(), async (tx) => {
    const existing = await tx.get(ref);
    if (request.isNew && existing.exists()) return;
    if (!request.isNew && !existing.exists()) throw new StaleDataError('Transaksi sudah dihapus.');
    const old = existing.data();
    const prevAccount = old ? doc(accountsOf(uid), String(old.accountId)) : null;
    const nextSnap = await tx.get(nextAccount);
    if (!nextSnap.exists()) throw new StaleDataError('Dompet tidak ditemukan.');
    const sameAccount = !prevAccount || prevAccount.id === nextAccount.id;
    const prevSnap = prevAccount && !sameAccount ? await tx.get(prevAccount) : null;
    if (prevAccount && !sameAccount && !prevSnap?.exists()) throw new StaleDataError('Dompet lama tidak ditemukan.');
    if (nextSnap.data().archivedAt && (!old || !sameAccount)) throw new StaleDataError('Dompet sudah diarsipkan.');

    const change = signed(request.type, request.amount);
    const undo = old ? -signed(old.type, old.amount) : 0;
    if (sameAccount) {
      const delta = change + undo;
      if (delta !== 0) tx.update(nextAccount, { balance: Number(nextSnap.data().balance) + delta });
    } else {
      tx.update(prevAccount!, { balance: Number(prevSnap!.data()!.balance) + undo });
      tx.update(nextAccount, { balance: Number(nextSnap.data().balance) + change });
    }
    tx.set(ref, {
      accountId: request.accountId,
      accountName: String(nextSnap.data().name ?? ''),
      category: request.category,
      type: request.type,
      amount: request.amount,
      notes: request.notes,
      date: Timestamp.fromDate(request.date),
      createdAt: old?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  invalidateFinanceCache(uid);
}

/** Deletes the transaction and reverses its effect on the wallet, atomically. Deleting twice is a no-op. */
export async function deleteTransaction(uid: string, id: string) {
  const ref = doc(transactionsOf(uid), id);
  await runTransaction(requireDb(), async (tx) => {
    const existing = await tx.get(ref);
    if (!existing.exists()) return;
    const data = existing.data();
    const account = doc(accountsOf(uid), String(data.accountId));
    const accountSnap = await tx.get(account);
    if (accountSnap.exists()) tx.update(account, { balance: Number(accountSnap.data().balance) - signed(data.type, data.amount) });
    tx.delete(ref);
  });
  invalidateFinanceCache(uid);
}
