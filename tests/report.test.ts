import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReport,
  canAdvanceReportPeriod,
  getCustomReportRange,
  getReportRange,
  readReportPages,
  reportCsv,
  shiftReportRange,
  type RawReportTransaction,
} from '../lib/report.ts';

test('calendar ranges use local midnight and roll into the next month and year', () => {
  const reference = new Date(2026, 11, 1, 19);
  assert.deepEqual(getReportRange('daily', reference), {
    start: new Date(2026, 11, 1),
    end: new Date(2026, 11, 2),
  });
  assert.deepEqual(getReportRange('weekly', reference), {
    start: new Date(2026, 10, 30),
    end: new Date(2026, 11, 7),
  });
  const december = getReportRange('monthly', reference);
  assert.deepEqual(december, { start: new Date(2026, 11, 1), end: new Date(2027, 0, 1) });
  assert.deepEqual(shiftReportRange('monthly', december, 1), {
    start: new Date(2027, 0, 1),
    end: new Date(2027, 1, 1),
  });
});

test('custom dates reject invalid input and navigation keeps the inclusive day count', () => {
  assert.equal(getCustomReportRange('2026-02-29', '2026-03-01'), null);
  assert.equal(getCustomReportRange('2024-03-01', '2024-02-29'), null);
  assert.equal(getCustomReportRange('2024-2-29', '2024-03-01'), null);
  const custom = getCustomReportRange('2024-02-29', '2024-03-01');
  assert.deepEqual(custom, { start: new Date(2024, 1, 29), end: new Date(2024, 2, 2) });
  assert.ok(custom);
  assert.deepEqual(shiftReportRange('custom', custom, -1), {
    start: new Date(2024, 1, 27),
    end: new Date(2024, 1, 29),
  });
});

function row(id: string, date: Date, type: string, amount: number | string): RawReportTransaction {
  return {
    id,
    transaction_date: date.toISOString(),
    amount,
    notes: null,
    accounts: { name: 'Tunai' },
    categories: { name: 'Belanja', type },
  };
}

test('summary, buckets, and export use the same transactions including the last days of a month', () => {
  const range = getReportRange('monthly', new Date(2024, 0, 6, 19));
  const report = buildReport([
    row('last', new Date(2024, 0, 31, 23, 59), 'expense', '25000'),
    row('first', range.start, 'income', 100000),
    row('at-end', range.end, 'income', 300000),
    { ...row('no-account', range.start, 'income', 300000), accounts: null },
    { ...row('no-category', range.start, 'income', 500000), categories: null },
    row('unclassified', range.start, 'transfer', 75000),
    row('invalid-amount', range.start, 'expense', 'invalid'),
    row('adjustment', new Date(2024, 0, 31, 13), 'expense', -5000),
  ], 'monthly', range);
  assert.deepEqual(report.transactions.map(({ id }) => id), ['first', 'adjustment', 'last']);
  assert.equal(report.income, 100000);
  assert.equal(report.expense, 20000);
  assert.equal(report.buckets.length, 5);
  assert.equal(report.buckets[0].income, 100000);
  assert.equal(report.buckets[4].expense, 20000);
  assert.equal(report.buckets.reduce((sum, bucket) => sum + bucket.expense, 0), report.expense);
});

test('CSV stores signed amounts as numbers and safely quotes text fields', () => {
  const range = getReportRange('daily', new Date(2026, 11, 1, 12));
  const input = {
    ...row('tx', new Date(2026, 11, 1, 20), 'expense', -125),
    accounts: { name: ' =saldo' },
    categories: { name: 'Makan, "siang"', type: 'expense' },
    notes: 'Tes\nbaris kedua',
  };
  const report = buildReport([input], 'daily', range);
  assert.equal(report.buckets[5].expense, -125);
  const csv = reportCsv(report.transactions);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.endsWith(`"${input.transaction_date}","' =saldo","Makan, ""siang""","Pengeluaran",-125,"Tes\nbaris kedua"\r\n`));
});

test('cursor pagination reads short pages and stops on an empty page', async () => {
  const fetched: (string | undefined)[] = [];
  const results = await readReportPages(async (cursor) => {
    fetched.push(cursor);
    if (!cursor) return [{ id: 'a' }, { id: 'b' }];
    if (cursor === 'b') return [{ id: 'c' }];
    return [];
  });
  assert.deepEqual(fetched, [undefined, 'b', 'c']);
  assert.deepEqual(results.map(({ id }) => id), ['a', 'b', 'c']);
});

test('prevents advancing past the current period', () => {
  const now = new Date(2026, 11, 9, 12);
  const currentMonth = getReportRange('monthly', now);
  const prevMonth = shiftReportRange('monthly', currentMonth, -1);
  assert.equal(canAdvanceReportPeriod('monthly', currentMonth, now), false);
  assert.equal(canAdvanceReportPeriod('monthly', prevMonth, now), true);
  assert.equal(canAdvanceReportPeriod('custom', currentMonth, now), false);
});
