import assert from 'node:assert/strict';
import test from 'node:test';
import { AI_COOLDOWN_MS, DEFAULT_AI_DAILY_LIMIT, evaluateAiQuota, parseDailyLimit } from '../lib/aiQuotaRules.ts';

test('clamps daily AI limit safely between 1 and default ceiling 15', () => {
  assert.equal(parseDailyLimit(undefined), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit(''), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('0'), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('-3'), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('abc'), DEFAULT_AI_DAILY_LIMIT);
  assert.equal(parseDailyLimit('8'), 8);
  assert.equal(parseDailyLimit('99'), DEFAULT_AI_DAILY_LIMIT);
});

test('evaluates under limit, cooldown, and exhausted daily quota', () => {
  const now = 1_700_000_010_000;
  const fresh = evaluateAiQuota(3, 15, now - AI_COOLDOWN_MS - 100, now, '2026-12-06');
  assert.equal(fresh.allowed, true);
  assert.equal(fresh.remaining, 12);
  assert.equal(fresh.reason, undefined);

  const cooling = evaluateAiQuota(3, 15, now - 2_300, now, '2026-12-06');
  assert.equal(cooling.allowed, false);
  assert.equal(cooling.reason, 'cooldown');
  assert.equal(cooling.waitSeconds, 3);
  assert.equal(cooling.remaining, 12);

  const exhausted = evaluateAiQuota(15, 15, now - 60_000, now, '2026-12-06');
  assert.equal(exhausted.allowed, false);
  assert.equal(exhausted.reason, 'daily_limit');
  assert.equal(exhausted.remaining, 0);
});
