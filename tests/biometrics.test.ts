import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canUseBiometricUnlock,
  classifyBiometricError,
  resolveBiometricKind,
} from '../lib/biometricsRules.ts';

test('resolveBiometricKind selects face, fingerprint, iris, or fallback cleanly', () => {
  assert.equal(resolveBiometricKind([2]), 'face');
  assert.equal(resolveBiometricKind([1]), 'fingerprint');
  assert.equal(resolveBiometricKind([1, 2]), 'fingerprint');
  assert.equal(resolveBiometricKind([3]), 'iris');
  assert.equal(resolveBiometricKind([]), 'biometric');
  assert.equal(resolveBiometricKind([99]), 'biometric');
});

test('canUseBiometricUnlock requires pinEnabled, biometricAvailable, and biometricEnabled', () => {
  assert.equal(canUseBiometricUnlock({ pinEnabled: true, biometricAvailable: true, biometricEnabled: true }), true);
  assert.equal(canUseBiometricUnlock({ pinEnabled: false, biometricAvailable: true, biometricEnabled: true }), false);
  assert.equal(canUseBiometricUnlock({ pinEnabled: true, biometricAvailable: false, biometricEnabled: true }), false);
  assert.equal(canUseBiometricUnlock({ pinEnabled: true, biometricAvailable: true, biometricEnabled: false }), false);
});

test('classifyBiometricError distinguishes cancellations from failures', () => {
  assert.equal(classifyBiometricError('user_cancel'), 'cancelled');
  assert.equal(classifyBiometricError('system_cancel'), 'cancelled');
  assert.equal(classifyBiometricError('app_cancel'), 'cancelled');
  assert.equal(classifyBiometricError('user_fallback'), 'cancelled');
  assert.equal(classifyBiometricError('lockout'), 'failed');
  assert.equal(classifyBiometricError('authentication_failed'), 'failed');
  assert.equal(classifyBiometricError(undefined), 'failed');
});
