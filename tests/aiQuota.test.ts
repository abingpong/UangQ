import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_COOLDOWN_MS,
  AI_RPM_WINDOW_MS,
  DEFAULT_AI_DAILY_LIMIT,
  DEFAULT_AI_RPM_LIMIT,
  evaluateAiQuota,
  parseDailyLimit,
  parseRpmLimit,
} from '../lib/aiQuotaRules.ts';

test('clamps daily and RPM AI limits safely', () => {
  assert.equal(parseDailyLimit(undefined), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit(''), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('0'), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('-3'), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('abc'), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('8'), 8);
  assert.equal(parseDailyLimit('99'), DEFAULT_AI_DAILY_LIMIT);

  assert.equal(parseRpmLimit(undefined), DEFAULT_AI_RPM_LIMIT);
  assert.equal(parseRpmLimit('0'), DEFAULT_AI_RPM_LIMIT);
  assert.equal(parseRpmLimit('5'), 5);
  assert.equal(parseRpmLimit('99'), 10);
});

test('evaluates under limit, cooldown, rolling RPM limit, and exhausted daily quota', () => {
  const now = 1_700_000_060_000;
  const fresh = evaluateAiQuota(3, 15, now - AI_COOLDOWN_MS - 100, now, '2026-12-06', [now - 20_000], 3);
  assert.equal(fresh.allowed, true);
  assert.equal(fresh.remaining, 12);
  assert.equal(fresh.reason, undefined);

  const cooling = evaluateAiQuota(3, 15, now - 2_300, now, '2026-12-06', [now - 2_300], 3);
  assert.equal(cooling.allowed, false);
  assert.equal(cooling.reason, 'cooldown');
  assert.equal(cooling.waitSeconds, 3);
  assert.equal(cooling.remaining, 12);

  const rpmBlocked = evaluateAiQuota(
    4,
    15,
    now - 10_000,
    now,
    '2026-12-06',
    [now - 45_000, now - 25_000, now - 10_000],
    3,
  );
  assert.equal(rpmBlocked.allowed, false);
  assert.equal(rpmBlocked.reason, 'rpm_limit');
  assert.equal(rpmBlocked.waitSeconds, 15);
  assert.equal(rpmBlocked.rpmLimit, 3);

  const rpmRecovered = evaluateAiQuota(
    4,
    15,
    now - 10_000,
    now,
    '2026-12-06',
    [now - AI_RPM_WINDOW_MS - 1, now - 25_000, now - 10_000],
    3,
  );
  assert.equal(rpmRecovered.allowed, true);

  const exhausted = evaluateAiQuota(15, 15, now - 60_000, now, '2026-12-06', [], 3);
  assert.equal(exhausted.allowed, false);
  assert.equal(exhausted.reason, 'daily_limit');
  assert.equal(exhausted.remaining, 0);
});
