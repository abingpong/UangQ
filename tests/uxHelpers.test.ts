import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addQuickRupiah,
  appendThousands,
  buildSmartAlerts,
  computeSafeToSpend,
  formatLiveRupiahInput,
  frequentCategories,
  summarizeDayNet,
  summarizeFilteredTransactions,
} from '../lib/uxHelpers.ts';

test('formats live Rupiah typing and handles quick additions cleanly', () => {
  assert.equal(formatLiveRupiahInput(''), '');
  assert.equal(formatLiveRupiahInput('150000'), '150.000');
  assert.equal(formatLiveRupiahInput('0002500'), '2.500');
  assert.equal(formatLiveRupiahInput('-45000', true), '-45.000');
  assert.equal(addQuickRupiah('25.000', 50_000), '75.000');
  assert.equal(addQuickRupiah('', 10_000), '10.000');
  assert.equal(appendThousands('25'), '25.000');
  assert.equal(appendThousands(''), '');
});

test('computes net per day from income and expense rows', () => {
  const result = summarizeDayNet([
    { dayKey: '2026-12-06', type: 'expense', amount: 35_000 },
    { dayKey: '2026-12-06', type: 'income', amount: 100_000 },
    { dayKey: '2026-12-05', type: 'expense', amount: 15_000 },
  ]);
  assert.deepEqual(result['2026-12-06'], { income: 100_000, expense: 35_000, net: 65_000 });
  assert.deepEqual(result['2026-12-05'], { income: 0, expense: 15_000, net: -15_000 });
});

test('builds prioritized smart alerts capped at 3 and omits healthy ones', () => {
  const now = new Date('2026-12-06T10:00:00Z').getTime();
  const alerts = buildSmartAlerts({
    budgets: [
      { category: 'Makan', limit: 100_000 },
      { category: 'Transport', limit: 100_000 },
      { category: 'Belanja', limit: 100_000 },
    ],
    spending: {
      Makan: 85_000, // warn
      Transport: 120_000, // danger
      Belanja: 40_000, // safe -> omitted
    },
    debts: [
      { id: 'd1', kind: 'lend', person: 'Budi', amount: 50_000, dueDate: '2026-12-08T10:00:00Z', settledAt: null }, // soon -> warn
      { id: 'd2', kind: 'borrow', person: 'Ani', amount: 20_000, dueDate: '2026-12-01T10:00:00Z', settledAt: null }, // overdue -> danger
      { id: 'd3', kind: 'lend', person: 'Cici', amount: 90_000, dueDate: '2026-12-01T10:00:00Z', settledAt: '2026-12-02T00:00:00Z' }, // settled -> omitted
    ],
    nowMs: now,
  });

  assert.equal(alerts.length, 3);
  assert.equal(alerts[0].severity, 'danger');
  assert.equal(alerts[1].severity, 'danger');
  assert.equal(alerts[2].severity, 'warn');
});

test('ranks frequent categories within available list', () => {
  const txs = [
    { categories: { name: 'Kopi', type: 'expense' } },
    { categories: { name: 'Makanan & Minuman', type: 'expense' } },
    { categories: { name: 'Kopi', type: 'expense' } },
    { categories: { name: 'Gaji', type: 'income' } },
    { categories: { name: 'Transportasi', type: 'expense' } },
  ];
  assert.deepEqual(
    frequentCategories(txs, 'expense', ['Makanan & Minuman', 'Transportasi', 'Kopi']),
    ['Kopi', 'Makanan & Minuman', 'Transportasi'],
  );
});

test('computes safe-to-spend insight and filtered transaction summary', () => {
  const insight = computeSafeToSpend({
    budgets: [{ category: 'Makan', limit: 1_500_000 }],
    spending: { Makan: 900_000 },
    monthIncome: 5_000_000,
    monthExpense: 900_000,
    now: new Date(2026, 11, 20), // Dec has 31 days -> 12 days left (20..31)
  });
  assert.ok(insight);
  assert.equal(insight.daysLeft, 12);
  assert.equal(insight.remainingPool, 600_000);
  assert.equal(insight.dailyLimit, 50_000);

  const summary = summarizeFilteredTransactions([
    { amount: 100_000, categories: { type: 'income' } },
    { amount: 35_000, categories: { type: 'expense' } },
  ]);
  assert.deepEqual(summary, { count: 2, income: 100_000, expense: 35_000, net: 65_000 });
});
