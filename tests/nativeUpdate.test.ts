import assert from 'node:assert/strict';
import test from 'node:test';
import { canCheckNativeUpdates, shouldThrottleUpdateCheck } from '../lib/nativeUpdateRules.ts';

test('canCheckNativeUpdates only allows non-dev native builds with updates enabled', () => {
  assert.equal(canCheckNativeUpdates({ platform: 'android', isDev: false, updatesEnabled: true }), true);
  assert.equal(canCheckNativeUpdates({ platform: 'ios', isDev: false, updatesEnabled: true }), true);
  assert.equal(canCheckNativeUpdates({ platform: 'web', isDev: false, updatesEnabled: true }), false);
  assert.equal(canCheckNativeUpdates({ platform: 'android', isDev: true, updatesEnabled: true }), false);
  assert.equal(canCheckNativeUpdates({ platform: 'android', isDev: false, updatesEnabled: false }), false);
});

test('shouldThrottleUpdateCheck throttles repeated checks within interval', () => {
  assert.equal(shouldThrottleUpdateCheck(0, 100_000), false);
  assert.equal(shouldThrottleUpdateCheck(100_000, 200_000), true);
  assert.equal(shouldThrottleUpdateCheck(100_000, 400_000), false);
  assert.equal(shouldThrottleUpdateCheck(100_000, 150_000, 30_000), false);
});
