import assert from 'node:assert/strict';
import test from 'node:test';
import { comparePeriods, pctChange } from '../lib/insights.ts';
import { advanceDue, dueInfo, nextDueAfterPaid, recurringTxId } from '../lib/recurring.ts';
import { RECONCILE_CATEGORY, reconcileAdjustment } from '../lib/reconcile.ts';
import { extractBundleSrc, isNewVersionAvailable } from '../lib/webUpdate.ts';

test('computes percent change and refuses to compare against an empty period', () => {
  assert.equal(pctChange(86, 100), -14);
  assert.equal(pctChange(150, 100), 50);
  assert.equal(pctChange(10, 0), null);
});

test('compares two periods and finds the biggest category rise and drop', () => {
  const previous = [
    { type: 'expense', amount: 100_000, category: 'Makanan' },
    { type: 'expense', amount: 50_000, category: 'Transport' },
    { type: 'income', amount: 1_000_000, category: 'Gaji' },
  ] as const;
  const current = [
    { type: 'expense', amount: 60_000, category: 'Makanan' },
    { type: 'expense', amount: 120_000, category: 'Transport' },
    { type: 'income', amount: 1_000_000, category: 'Gaji' },
  ] as const;
  const result = comparePeriods(current, previous);
  assert.equal(result.expenseCurrent, 180_000);
  assert.equal(result.expensePrev, 150_000);
  assert.equal(result.expensePct, 20);
  assert.equal(result.incomePct, 0);
  assert.deepEqual(result.biggestRise, { category: 'Transport', delta: 70_000 });
  assert.deepEqual(result.biggestDrop, { category: 'Makanan', delta: -40_000 });
  assert.equal(comparePeriods(current, []).expensePct, null);
});

test('advances weekly and monthly schedules, clamping to month end', () => {
  const jan31 = new Date(2026, 0, 31, 9).getTime();
  assert.equal(new Date(advanceDue(jan31, 'monthly')).getDate(), 28);
  assert.equal(new Date(advanceDue(jan31, 'monthly')).getMonth(), 1);
  const dec15 = new Date(2026, 11, 15, 9).getTime();
  const next = new Date(advanceDue(dec15, 'monthly'));
  assert.equal(next.getFullYear(), 2027);
  assert.equal(next.getMonth(), 0);
  assert.equal(next.getDate(), 15);
  const week = new Date(advanceDue(dec15, 'weekly'));
  assert.equal(week.getDate(), 22);
});

test('skips already-past periods after paying late and classifies due dates', () => {
  const now = new Date(2026, 11, 20, 12).getTime();
  const dueLongAgo = new Date(2026, 8, 5, 9).getTime();
  const next = new Date(nextDueAfterPaid(dueLongAgo, 'monthly', now));
  assert.equal(next.getFullYear(), 2027);
  assert.equal(next.getMonth(), 0);
  assert.equal(next.getDate(), 5);

  assert.equal(dueInfo(new Date(2026, 11, 18, 9).getTime(), now).tone, 'overdue');
  assert.equal(dueInfo(new Date(2026, 11, 18, 9).getTime(), now).days, -2);
  assert.equal(dueInfo(new Date(2026, 11, 20, 23).getTime(), now).tone, 'today');
  assert.equal(dueInfo(new Date(2026, 11, 22, 9).getTime(), now).tone, 'soon');
  assert.equal(dueInfo(new Date(2026, 11, 30, 9).getTime(), now).tone, 'later');
  assert.equal(recurringTxId('abc', 123), 'rec-abc-123');
});

test('builds the wallet adjustment that matches the real balance', () => {
  assert.deepEqual(reconcileAdjustment(100_000, 125_000), { type: 'income', amount: 25_000 });
  assert.deepEqual(reconcileAdjustment(100_000, 40_000), { type: 'expense', amount: 60_000 });
  assert.equal(reconcileAdjustment(100_000, 100_000), null);
  assert.equal(reconcileAdjustment(-5_000, 5_000)?.amount, 10_000);
  assert.equal(RECONCILE_CATEGORY, 'Penyesuaian Saldo');
});

test('detects a newer deployed web bundle from index.html', () => {
  const html = (hash: string) => `<html><body><script src="/_expo/static/js/web/index-${hash}.js" defer></script></body></html>`;
  assert.equal(extractBundleSrc(html('aaa')), '/_expo/static/js/web/index-aaa.js');
  assert.equal(isNewVersionAvailable('/_expo/static/js/web/index-aaa.js', html('aaa')), false);
  assert.equal(isNewVersionAvailable('/_expo/static/js/web/index-aaa.js', html('bbb')), true);
  assert.equal(isNewVersionAvailable(null, html('bbb')), false);
  assert.equal(isNewVersionAvailable('/x.js', '<html></html>'), false);
});
