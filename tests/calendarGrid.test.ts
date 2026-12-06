import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMonthGrid,
  isDateDisabled,
  localizedWeekdays,
  parseDateKey,
  shiftDateKey,
  toDateKey,
} from '../lib/calendarGrid.ts';

test('parses real calendar dates and rejects invalid days', () => {
  assert.deepEqual(parseDateKey('2024-02-29'), { year: 2024, month: 1, day: 29 });
  assert.equal(parseDateKey('2026-02-29'), null);
  assert.equal(parseDateKey('2026-02-30'), null);
  assert.equal(parseDateKey('not-a-date'), null);
  assert.equal(toDateKey(2026, 11, 6), '2026-12-06');
});

test('builds a Monday-first 42-cell calendar grid across year and leap boundaries', () => {
  const febLeap = buildMonthGrid(2024, 1);
  assert.equal(febLeap.length, 42);
  assert.equal(febLeap.filter((c) => c.inMonth).length, 29);

  const febCommon = buildMonthGrid(2026, 1);
  assert.equal(febCommon.filter((c) => c.inMonth).length, 28);

  // Dec 2026 starts on Tuesday, so Monday Nov 30 is cell 0
  const dec2026 = buildMonthGrid(2026, 11);
  assert.equal(dec2026[0].key, '2026-11-30');
  assert.equal(dec2026[0].inMonth, false);
  assert.equal(dec2026[1].key, '2026-12-01');
  assert.equal(dec2026[1].inMonth, true);
});

test('shifts dates safely and checks min/max bounds', () => {
  assert.equal(shiftDateKey('2026-01-01', -1), '2025-12-31');
  assert.equal(shiftDateKey('2026-12-06', 30), '2027-01-05');
  assert.equal(isDateDisabled('2026-12-05', '2026-12-06'), true);
  assert.equal(isDateDisabled('2026-12-06', '2026-12-06'), false);
  assert.equal(isDateDisabled('2026-12-07', undefined, '2026-12-06'), true);
  assert.equal(localizedWeekdays('id-ID').length, 7);
});
