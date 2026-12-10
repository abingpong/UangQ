import {
  Timestamp, collection, deleteDoc, doc, getDocs, limit as take, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import type { DocumentData } from 'firebase/firestore';
import { requireDb } from './firebase';
import { StaleDataError, fetchAllTransactions, fetchWallets, invalidateFinanceCache, saveTransaction } from './financeData';
import type { Transaction, TransactionKind } from './financeData';
import { SETTLE_CATEGORY, settlementType } from './moneyTools';
import type { DebtKind } from './moneyTools';
import { nextDueAfterPaid, recurringTxId } from './recurring';
import type { Frequency } from './recurring';

const col = (uid: string, name: string) => collection(requireDb(), 'users', uid, name);
const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const whole = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** Category name the admin fee of a transfer is reported under. */
export const TRANSFER_FEE_CATEGORY = 'Biaya Admin';

/* --------------------------------- Transfers ---------------------------------- */

export interface Transfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  fromName: string;
  toName: string;
  amount: number;
  fee: number;
  notes: string | null;
  date: string | null;
}

function toTransfer(id: string, data: DocumentData): Transfer {
  return {
    id,
    fromAccountId: text(data.fromAccountId),
    toAccountId: text(data.toAccountId),
    fromName: text(data.fromName),
    toName: text(data.toName),
    amount: whole(data.amount),
    fee: whole(data.fee),
    notes: typeof data.notes === 'string' && data.notes ? data.notes : null,
    date: iso(data.date),
  };
}

export async function fetchTransfers(uid: string, count = 20): Promise<Transfer[]> {
  const snapshot = await getDocs(query(col(uid, 'transfers'), orderBy('date', 'desc'), take(count)));
  return snapshot.docs.map((item) => toTransfer(item.id, item.data()));
}

/**
 * Admin fees of transfers inside a period, shaped like expense transactions so reports and the
 * month totals count them. The transferred amount itself is never income or expense.
 */
export async function fetchTransferFees(uid: string, range: { from: Date; to: Date; accountId?: string | null }): Promise<Transaction[]> {
  const snapshot = await getDocs(query(
    col(uid, 'transfers'),
    where('date', '>=', Timestamp.fromDate(range.from)),
    where('date', '<', Timestamp.fromDate(range.to)),
    orderBy('date', 'desc'),
  ));
  return snapshot.docs
    .map((item) => toTransfer(item.id, item.data()))
    .filter((item) => item.fee > 0 && (!range.accountId || item.fromAccountId === range.accountId))
    .map((item) => ({
      id: `fee-${item.id}`,
      account_id: item.fromAccountId,
      transaction_date: item.date,
      notes: `Biaya transfer ke ${item.toName}`,
      amount: item.fee,
      categories: { name: TRANSFER_FEE_CATEGORY, type: 'expense' as TransactionKind },
      accounts: { name: item.fromName },
    }));
}

export interface TransferRequest {
  /** Fresh UUID kept across retries, so a repeat is a no-op. */
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  fee: number;
  notes: string | null;
  date: Date;
}

/** Moves money between two wallets and records the transfer, in one atomic Firestore transaction. */
export async function createTransfer(uid: string, request: TransferRequest) {
  const ref = doc(col(uid, 'transfers'), request.id);
  const fromRef = doc(col(uid, 'accounts'), request.fromId);
  const toRef = doc(col(uid, 'accounts'), request.toId);
  await runTransaction(requireDb(), async (tx) => {
    if ((await tx.get(ref)).exists()) return;
    const [fromSnap, toSnap] = [await tx.get(fromRef), await tx.get(toRef)];
    if (!fromSnap.exists() || !toSnap.exists()) throw new StaleDataError('Dompet tidak ditemukan.');
    if (fromSnap.data().archivedAt || toSnap.data().archivedAt) throw new StaleDataError('Dompet sudah diarsipkan.');
    tx.update(fromRef, { balance: Number(fromSnap.data().balance) - request.amount - request.fee });
    tx.update(toRef, { balance: Number(toSnap.data().balance) + request.amount });
    tx.set(ref, {
      fromAccountId: request.fromId,
      toAccountId: request.toId,
      fromName: String(fromSnap.data().name ?? ''),
      toName: String(toSnap.data().name ?? ''),
      amount: request.amount,
      fee: request.fee,
      notes: request.notes,
      date: Timestamp.fromDate(request.date),
      createdAt: serverTimestamp(),
    });
  });
  invalidateFinanceCache(uid);
}

/** Deletes a transfer and puts both wallets back, atomically. Deleting twice is a no-op. */
export async function deleteTransfer(uid: string, id: string) {
  const ref = doc(col(uid, 'transfers'), id);
  await runTransaction(requireDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data();
    const fromRef = doc(col(uid, 'accounts'), String(data.fromAccountId));
    const toRef = doc(col(uid, 'accounts'), String(data.toAccountId));
    const [fromSnap, toSnap] = [await tx.get(fromRef), await tx.get(toRef)];
    if (!fromSnap.exists() || !toSnap.exists()) throw new StaleDataError('Dompet tidak ditemukan.');
    tx.update(fromRef, { balance: Number(fromSnap.data().balance) + whole(data.amount) + whole(data.fee) });
    tx.update(toRef, { balance: Number(toSnap.data().balance) - whole(data.amount) });
    tx.delete(ref);
  });
  invalidateFinanceCache(uid);
}

/* ---------------------------------- Budgets ----------------------------------- */

export interface Budget {
  category: string;
  limit: number;
}

export async function fetchBudgets(uid: string): Promise<Budget[]> {
  const snapshot = await getDocs(col(uid, 'budgets'));
  return snapshot.docs
    .map((item) => ({ category: text(item.data().category), limit: whole(item.data().limit) }))
    .filter((item) => item.category && item.limit > 0);
}

const budgetId = (category: string) => encodeURIComponent(category);

export async function saveBudget(uid: string, category: string, limit: number) {
  await setDoc(doc(col(uid, 'budgets'), budgetId(category)), { category, limit, updatedAt: serverTimestamp() });
}

export async function deleteBudget(uid: string, category: string) {
  await deleteDoc(doc(col(uid, 'budgets'), budgetId(category)));
}

/* ----------------------------------- Goals ------------------------------------ */

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline: string | null;
}

export async function fetchGoals(uid: string): Promise<Goal[]> {
  const snapshot = await getDocs(query(col(uid, 'goals'), orderBy('createdAt', 'asc')));
  return snapshot.docs.map((item) => ({
    id: item.id,
    name: text(item.data().name),
    target: whole(item.data().target),
    saved: whole(item.data().saved),
    deadline: iso(item.data().deadline),
  }));
}

export async function createGoal(uid: string, goal: { id: string; name: string; target: number; deadline: Date | null }) {
  await setDoc(doc(col(uid, 'goals'), goal.id), {
    name: goal.name,
    target: goal.target,
    saved: 0,
    deadline: goal.deadline ? Timestamp.fromDate(goal.deadline) : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/** Adds (or, when negative, takes back) money set aside for a goal. Never goes below zero. */
export async function adjustGoalSaved(uid: string, id: string, delta: number) {
  const ref = doc(col(uid, 'goals'), id);
  await runTransaction(requireDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new StaleDataError('Target sudah dihapus.');
    tx.update(ref, { saved: Math.max(0, whole(snap.data().saved) + delta), updatedAt: serverTimestamp() });
  });
}

export async function updateGoal(
  uid: string,
  id: string,
  patch: { name: string; target: number; deadline: Date | null },
) {
  await updateDoc(doc(col(uid, 'goals'), id), {
    name: patch.name,
    target: patch.target,
    deadline: patch.deadline ? Timestamp.fromDate(patch.deadline) : null,
    updatedAt: serverTimestamp(),
  });
}

export async function adjustGoalWithOptionalWallet(
  uid: string,
  goal: Pick<Goal, 'id' | 'name'>,
  delta: number,
  txId: string,
  walletId?: string | null,
) {
  await adjustGoalSaved(uid, goal.id, delta);
  if (walletId && delta !== 0) {
    await saveTransaction(uid, {
      id: txId,
      isNew: true,
      accountId: walletId,
      category: 'Lainnya',
      type: delta > 0 ? 'expense' : 'income',
      amount: Math.abs(delta),
      notes: delta > 0 ? `Setor target: ${goal.name}` : `Tarik target: ${goal.name}`,
      date: new Date(),
    });
  }
}

export async function deleteGoal(uid: string, id: string) {
  await deleteDoc(doc(col(uid, 'goals'), id));
}

/* ----------------------------------- Debts ------------------------------------ */

export interface Debt {
  id: string;
  kind: DebtKind;
  person: string;
  amount: number;
  paidAmount: number;
  note: string | null;
  dueDate: string | null;
  createdAt: string | null;
  settledAt: string | null;
}

export async function fetchDebts(uid: string): Promise<Debt[]> {
  const snapshot = await getDocs(query(col(uid, 'debts'), orderBy('createdAt', 'desc')));
  return snapshot.docs.map((item) => {
    const data = item.data();
    return {
      id: item.id,
      kind: data.kind === 'borrow' ? 'borrow' : 'lend',
      person: text(data.person),
      amount: whole(data.amount),
      paidAmount: whole(data.paidAmount),
      note: typeof data.note === 'string' && data.note ? data.note : null,
      dueDate: iso(data.dueDate),
      createdAt: iso(data.createdAt),
      settledAt: iso(data.settledAt),
    };
  });
}

export async function createDebt(uid: string, debt: { id: string; kind: DebtKind; person: string; amount: number; note: string | null; dueDate: Date | null }) {
  await setDoc(doc(col(uid, 'debts'), debt.id), {
    kind: debt.kind,
    person: debt.person,
    amount: debt.amount,
    paidAmount: 0,
    note: debt.note,
    dueDate: debt.dueDate ? Timestamp.fromDate(debt.dueDate) : null,
    createdAt: serverTimestamp(),
    settledAt: null,
    settledAccountId: null,
  });
}

export async function updateDebt(
  uid: string,
  id: string,
  patch: { person: string; amount: number; note: string | null; dueDate: Date | null },
) {
  await updateDoc(doc(col(uid, 'debts'), id), {
    person: patch.person,
    amount: patch.amount,
    note: patch.note,
    dueDate: patch.dueDate ? Timestamp.fromDate(patch.dueDate) : null,
  });
}

/**
 * Pays a partial installment or settles the remaining balance of a debt atomically,
 * creating the matching wallet transaction and updating the wallet balance in one commit.
 */
export async function payDebtPartial(
  uid: string,
  debt: Pick<Debt, 'id' | 'kind' | 'person' | 'amount' | 'paidAmount'>,
  payAmount: number,
  accountId: string,
) {
  const debtRef = doc(col(uid, 'debts'), debt.id);
  const accountRef = doc(col(uid, 'accounts'), accountId);
  const type = settlementType(debt.kind);
  await runTransaction(requireDb(), async (tx) => {
    const debtSnap = await tx.get(debtRef);
    if (!debtSnap.exists()) throw new StaleDataError('Catatan sudah dihapus.');
    const raw = debtSnap.data();
    if (raw.settledAt) return;
    const total = whole(raw.amount);
    const prevPaid = whole(raw.paidAmount);
    const remaining = Math.max(0, total - prevPaid);
    if (payAmount <= 0 || payAmount > remaining) throw new StaleDataError('Nominal melebihi sisa catatan.');
    const newPaid = prevPaid + payAmount;
    const isFull = newPaid >= total;

    const accountSnap = await tx.get(accountRef);
    if (!accountSnap.exists()) throw new StaleDataError('Dompet tidak ditemukan.');
    if (accountSnap.data().archivedAt) throw new StaleDataError('Dompet sudah diarsipkan.');

    const txRef = doc(col(uid, 'transactions'), isFull && prevPaid === 0 ? `debt-${debt.id}` : `debt-${debt.id}-${newPaid}`);
    const change = type === 'income' ? payAmount : -payAmount;
    const now = Timestamp.now();

    tx.update(accountRef, { balance: Number(accountSnap.data().balance) + change });
    tx.set(txRef, {
      accountId,
      accountName: String(accountSnap.data().name ?? ''),
      category: SETTLE_CATEGORY[type],
      type,
      amount: payAmount,
      notes: isFull
        ? (debt.kind === 'lend' ? `Pelunasan piutang dari ${debt.person}` : `Pelunasan utang ke ${debt.person}`)
        : (debt.kind === 'lend' ? `Cicilan piutang dari ${debt.person}` : `Cicilan utang ke ${debt.person}`),
      date: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (isFull) {
      tx.update(debtRef, { paidAmount: total, settledAt: now, settledAccountId: accountId });
    } else {
      tx.update(debtRef, { paidAmount: newPaid });
    }
  });
  invalidateFinanceCache(uid);
}

/**
 * Marks a debt as paid and moves the chosen wallet's balance, in one atomic transaction: a settled
 * receivable adds money, a settled debt takes it out. The settlement is also logged as a normal
 * transaction (id derived from the debt, so a retry records it once).
 */
export async function settleDebt(uid: string, debt: Pick<Debt, 'id' | 'kind' | 'person' | 'amount' | 'paidAmount'>, accountId: string) {
  const remaining = Math.max(0, debt.amount - (debt.paidAmount ?? 0));
  await payDebtPartial(uid, debt, remaining > 0 ? remaining : debt.amount, accountId);
}

export async function deleteDebt(uid: string, id: string) {
  await deleteDoc(doc(col(uid, 'debts'), id));
}

/* -------------------------------- Custom categories --------------------------- */

export interface CustomCategory {
  id: string;
  name: string;
  type: TransactionKind;
  icon: string | null;
}

export async function fetchCustomCategories(uid: string): Promise<CustomCategory[]> {
  const snapshot = await getDocs(query(col(uid, 'categories'), orderBy('createdAt', 'asc')));
  return snapshot.docs.map((item): CustomCategory => ({
    id: item.id,
    name: text(item.data().name),
    type: item.data().type === 'income' ? 'income' : 'expense',
    icon: typeof item.data().icon === 'string' ? item.data().icon : null,
  })).filter((item) => item.name);
}

export async function createCustomCategory(uid: string, category: CustomCategory) {
  await setDoc(doc(col(uid, 'categories'), category.id), {
    name: category.name,
    type: category.type,
    icon: category.icon,
    createdAt: serverTimestamp(),
  });
}

export async function deleteCustomCategory(uid: string, id: string) {
  await deleteDoc(doc(col(uid, 'categories'), id));
}

/* ---------------------------------- Recurring --------------------------------- */

export interface RecurringItem {
  id: string;
  title: string;
  type: TransactionKind;
  amount: number;
  category: string;
  accountId: string;
  frequency: Frequency;
  nextDue: string;
  lastPaidAt: string | null;
}

export async function fetchRecurring(uid: string): Promise<RecurringItem[]> {
  const snapshot = await getDocs(query(col(uid, 'recurring'), orderBy('nextDue', 'asc')));
  return snapshot.docs.map((item): RecurringItem => {
    const data = item.data();
    return {
      id: item.id,
      title: text(data.title),
      type: data.type === 'income' ? 'income' : 'expense',
      amount: whole(data.amount),
      category: text(data.category),
      accountId: text(data.accountId),
      frequency: data.frequency === 'weekly' ? 'weekly' : 'monthly',
      nextDue: iso(data.nextDue) ?? new Date().toISOString(),
      lastPaidAt: iso(data.lastPaidAt),
    };
  }).filter((item) => item.title && item.amount > 0);
}

export async function createRecurring(
  uid: string,
  item: {
    id: string;
    title: string;
    type: TransactionKind;
    amount: number;
    category: string;
    accountId: string;
    frequency: Frequency;
    nextDue: Date;
  },
) {
  await setDoc(doc(col(uid, 'recurring'), item.id), {
    title: item.title,
    type: item.type,
    amount: item.amount,
    category: item.category,
    accountId: item.accountId,
    frequency: item.frequency,
    nextDue: Timestamp.fromDate(item.nextDue),
    lastPaidAt: null,
    createdAt: serverTimestamp(),
  });
}

/**
 * Logs one occurrence as a real transaction (idempotent per due date via `recurringTxId`),
 * then advances `nextDue` and stamps `lastPaidAt` matching `firestore.rules`.
 */
export async function logRecurringNow(uid: string, item: RecurringItem, nowMs = Date.now()): Promise<number> {
  const parsedDue = new Date(item.nextDue).getTime();
  const dueMs = Number.isFinite(parsedDue) ? parsedDue : nowMs;
  await saveTransaction(uid, {
    id: recurringTxId(item.id, dueMs),
    isNew: true,
    accountId: item.accountId,
    category: item.category,
    type: item.type,
    amount: item.amount,
    notes: item.title,
    date: new Date(nowMs),
  });
  const nextMs = nextDueAfterPaid(dueMs, item.frequency, nowMs);
  await updateDoc(doc(col(uid, 'recurring'), item.id), {
    nextDue: Timestamp.fromMillis(nextMs),
    lastPaidAt: serverTimestamp(),
  });
  invalidateFinanceCache(uid);
  return nextMs;
}

export async function updateRecurring(
  uid: string,
  id: string,
  patch: {
    title: string;
    type: TransactionKind;
    amount: number;
    category: string;
    accountId: string;
    frequency: Frequency;
    nextDue: Date;
  },
) {
  await updateDoc(doc(col(uid, 'recurring'), id), {
    title: patch.title,
    type: patch.type,
    amount: patch.amount,
    category: patch.category,
    accountId: patch.accountId,
    frequency: patch.frequency,
    nextDue: Timestamp.fromDate(patch.nextDue),
  });
}

export async function deleteRecurring(uid: string, id: string) {
  await deleteDoc(doc(col(uid, 'recurring'), id));
}

export async function fetchFullBackupData(uid: string) {
  const [wallets, transactions, budgets, goals, debts] = await Promise.all([
    fetchWallets(uid, undefined, { force: true }),
    fetchAllTransactions(uid, {}, { force: true }),
    fetchBudgets(uid),
    fetchGoals(uid),
    fetchDebts(uid),
  ]);
  return {
    wallets,
    transactions: transactions.map((tx) => ({
      id: tx.id,
      account_id: tx.account_id,
      transaction_date: tx.transaction_date,
      notes: tx.notes,
      amount: tx.amount,
      category: tx.categories?.name ?? 'Lainnya',
      type: tx.categories?.type ?? ('expense' as TransactionKind),
      accountName: tx.accounts?.name ?? '',
    })),
    budgets,
    goals,
    debts,
  };
}
