import assert from 'node:assert/strict';
import test from 'node:test';
import {
  budgetStatus, colorForCategory, cleanCategoryName, debtDue, debtRemaining, goalProgress, isValidPin, nextDebtPaymentState, parseDeadline, parseOptionalFee,
  pinLockoutMs, settlementType, shouldRelock, spendingByCategory, summarizeBudgets, summarizeDebts, transferPreview,
  validateCategoryName, validateTransfer,
} from '../lib/moneyTools.ts';

test('validates a transfer and previews both balances', () => {
  assert.equal(validateTransfer({ fromId: 'a', toId: 'b', amount: 100_000, fee: 0 }), null);
  assert.match(validateTransfer({ fromId: '', toId: 'b', amount: 1, fee: 0 }) ?? '', /asal/);
  assert.match(validateTransfer({ fromId: 'a', toId: '', amount: 1, fee: 0 }) ?? '', /tujuan/);
  assert.match(validateTransfer({ fromId: 'a', toId: 'a', amount: 1, fee: 0 }) ?? '', /berbeda/);
  assert.match(validateTransfer({ fromId: 'a', toId: 'b', amount: null, fee: 0 }) ?? '', /nominal/);
  assert.match(validateTransfer({ fromId: 'a', toId: 'b', amount: 10, fee: null }) ?? '', /admin/);
  assert.deepEqual(transferPreview(500_000, 20_000, 100_000, 2_500), { from: 397_500, to: 120_000 });
});

test('parses an optional admin fee', () => {
  assert.equal(parseOptionalFee(''), 0);
  assert.equal(parseOptionalFee('  '), 0);
  assert.equal(parseOptionalFee('2.500'), 2500);
  assert.equal(parseOptionalFee('2500'), 2500);
  assert.equal(parseOptionalFee('-5'), null);
  assert.equal(parseOptionalFee('abc'), null);
});

test('classifies budget progress and sorts the most used first', () => {
  assert.equal(budgetStatus('Makan', 1000, 500).tone, 'safe');
  assert.equal(budgetStatus('Makan', 1000, 800).tone, 'warn');
  assert.equal(budgetStatus('Makan', 1000, 1000).tone, 'over');
  const over = budgetStatus('Makan', 1000, 1250);
  assert.equal(over.remaining, -250);
  assert.equal(over.percent, 125);

  const summary = summarizeBudgets(
    [{ category: 'Jajan', limit: 300_000 }, { category: 'Makan', limit: 1_000_000 }, { category: 'Hiburan', limit: 200_000 }],
    { Jajan: 350_000, Makan: 400_000 },
  );
  assert.deepEqual(summary.items.map((item) => item.category), ['Jajan', 'Makan', 'Hiburan']);
  assert.equal(summary.totalLimit, 1_500_000);
  assert.equal(summary.totalSpent, 750_000);
  assert.equal(summary.overCount, 1);
});

test('sums only expenses per category', () => {
  const rows = [
    { amount: 20_000, categories: { name: 'Makan', type: 'expense' } },
    { amount: 30_000, categories: { name: 'Makan', type: 'expense' } },
    { amount: 5_000_000, categories: { name: 'Gaji', type: 'income' } },
    { amount: 9_000, categories: null },
  ];
  assert.deepEqual(spendingByCategory(rows), { Makan: 50_000 });
});

test('computes goal progress, days left and the monthly amount needed', () => {
  const now = new Date(2026, 11, 6, 15, 0).getTime();
  const deadline = new Date(2027, 0, 5).getTime(); // 30 days later
  const progress = goalProgress(3_000_000, 1_000_000, deadline, now);
  assert.equal(progress.percent, 33);
  assert.equal(progress.remaining, 2_000_000);
  assert.equal(progress.daysLeft, 30);
  assert.equal(progress.perMonth, 2_000_000);
  assert.equal(progress.done, false);

  assert.equal(goalProgress(100, 150, null, now).done, true);
  assert.equal(goalProgress(100, 150, null, now).ratio, 1);
  assert.equal(goalProgress(100, 0, new Date(2026, 11, 1).getTime(), now).overdue, true);
  assert.equal(goalProgress(100, 0, null, now).perMonth, null);
});

test('parses goal deadlines', () => {
  const now = new Date(2026, 11, 6);
  assert.deepEqual(parseDeadline('', now), { ok: true, date: null });
  const parsed = parseDeadline('2027-03-15', now);
  assert.equal(parsed.ok && parsed.date?.getMonth(), 2);
  assert.deepEqual(parseDeadline('2026-12-06', now).ok, true);
  assert.deepEqual(parseDeadline('2026-12-05', now), { ok: false });
  assert.deepEqual(parseDeadline('2027-02-30', now), { ok: false });
  assert.deepEqual(parseDeadline('besok', now), { ok: false });
});

test('describes debt due dates and sums open debts', () => {
  const now = new Date(2026, 11, 6, 20, 0).getTime();
  assert.equal(debtDue(null, now).tone, 'none');
  assert.equal(debtDue(new Date(2026, 11, 5).getTime(), now).tone, 'overdue');
  assert.equal(debtDue(new Date(2026, 11, 5).getTime(), now).label, 'Terlambat 1 hari');
  assert.equal(debtDue(new Date(2026, 11, 6).getTime(), now).label, 'Jatuh tempo hari ini');
  assert.equal(debtDue(new Date(2026, 11, 8).getTime(), now).tone, 'soon');
  assert.equal(debtDue(new Date(2026, 11, 20).getTime(), now).tone, 'ok');

  const totals = summarizeDebts([
    { kind: 'lend', amount: 200_000, settled: false },
    { kind: 'lend', amount: 50_000, settled: true },
    { kind: 'borrow', amount: 75_000, settled: false },
  ]);
  assert.deepEqual(totals, { owedToMe: 200_000, iOwe: 75_000, net: 125_000 });
  assert.equal(settlementType('lend'), 'income');
  assert.equal(settlementType('borrow'), 'expense');
});

test('validates custom category names and gives stable colours', () => {
  assert.equal(cleanCategoryName('  Kopi   Susu  '), 'Kopi Susu');
  assert.equal(cleanCategoryName('x'.repeat(40)).length, 24);
  assert.match(validateCategoryName('', []) ?? '', /nama/i);
  assert.match(validateCategoryName('makan & minuman', ['Makan & Minuman']) ?? '', /sudah ada/);
  assert.equal(validateCategoryName('Kopi', ['Makan']), null);
  assert.equal(colorForCategory('Kopi'), colorForCategory('Kopi'));
  assert.match(colorForCategory('Hobi'), /^#[0-9A-F]{6}$/);
});

test('guards the PIN lock with format, lockout and relock rules', () => {
  assert.equal(isValidPin('123456'), true);
  assert.equal(isValidPin('12345'), false);
  assert.equal(isValidPin('12345a'), false);
  assert.equal(pinLockoutMs(0), 0);
  assert.equal(pinLockoutMs(4), 0);
  assert.equal(pinLockoutMs(5), 30_000);
  assert.equal(pinLockoutMs(6), 60_000);
  assert.equal(pinLockoutMs(50), 300_000);
  assert.equal(shouldRelock(null, 1_000_000), false);
  assert.equal(shouldRelock(1_000_000, 1_020_000), false);
  assert.equal(shouldRelock(1_000_000, 1_031_000), true);
});

test('computes partial debt remaining and payment transitions', () => {
  assert.equal(debtRemaining(200_000, 50_000), 150_000);
  assert.deepEqual(nextDebtPaymentState(200_000, 50_000, 50_000), {
    newPaidAmount: 100_000,
    settled: false,
    remaining: 100_000,
  });
  assert.deepEqual(nextDebtPaymentState(200_000, 100_000, 100_000), {
    newPaidAmount: 200_000,
    settled: true,
    remaining: 0,
  });
  assert.equal(nextDebtPaymentState(200_000, 100_000, 150_000), null);
});
