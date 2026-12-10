import assert from 'node:assert/strict';
import test from 'node:test';
import { parseReminderTime, shouldShowDailyReminder } from '../lib/reminders.ts';

test('parses valid 24h reminder times and rejects invalid strings', () => {
  assert.deepEqual(parseReminderTime('20:30'), { hour: 20, minute: 30 });
  assert.equal(parseReminderTime('25:00'), null);
  assert.equal(parseReminderTime('abc'), null);
});

test('shows daily reminder only when enabled, past scheduled time, and not logged today', () => {
  const evening = new Date(2026, 11, 9, 21, 0);
  const morning = new Date(2026, 11, 9, 9, 0);
  assert.equal(shouldShowDailyReminder({ enabled: false, time: '20:30' }, '2026-12-08', evening), false);
  assert.equal(shouldShowDailyReminder({ enabled: true, time: '20:30' }, '2026-12-08', morning), false);
  assert.equal(shouldShowDailyReminder({ enabled: true, time: '20:30' }, '2026-12-09', evening), false);
  assert.equal(shouldShowDailyReminder({ enabled: true, time: '20:30' }, '2026-12-08', evening), true);
  assert.equal(shouldShowDailyReminder({ enabled: true, time: '20:30' }, null, evening), true);
});
