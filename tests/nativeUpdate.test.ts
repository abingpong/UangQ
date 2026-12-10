import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canCheckNativeUpdates,
  compareSemver,
  isRemoteReleaseNewer,
  parseApkReleaseManifest,
  shouldShowApkUpdatePrompt,
  shouldThrottleUpdateCheck,
} from '../lib/nativeUpdateRules.ts';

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

test('compareSemver and isRemoteReleaseNewer handle multi-digit versions accurately', () => {
  assert.equal(compareSemver('1.10.0', '1.2.0'), 1);
  assert.equal(compareSemver('v1.1.0', '1.1.0'), 0);
  assert.equal(compareSemver('1.0.0', '1.1.0'), -1);
  assert.equal(compareSemver('invalid', '1.0.0'), 0);
  assert.equal(isRemoteReleaseNewer('1.0.0', '1.1.0'), true);
  assert.equal(isRemoteReleaseNewer('1.1.0', '1.1.0'), false);
  assert.equal(isRemoteReleaseNewer('1.2.0', '1.1.0'), false);
});

test('parseApkReleaseManifest validates version, HTTPS url, and sanitizes notes', () => {
  assert.equal(parseApkReleaseManifest(null), null);
  assert.equal(parseApkReleaseManifest({ version: '1.1', downloadUrl: 'https://uangq.app/app.apk' }), null);
  assert.equal(parseApkReleaseManifest({ version: '1.1.0', downloadUrl: 'http://uangq.app/app.apk' }), null);

  const parsed = parseApkReleaseManifest({
    version: 'v1.1.0',
    versionCode: 2,
    downloadUrl: 'https://uangq-bqz8b.firebaseapp.com/downloads/uangq.apk',
    notes: ['  Perbaikan mikrofon ', '', 'Waveform suara', '3', '4', '5', '6'],
    mandatory: true,
  });
  assert.deepEqual(parsed, {
    version: '1.1.0',
    versionCode: 2,
    downloadUrl: 'https://uangq-bqz8b.firebaseapp.com/downloads/uangq.apk',
    notes: ['Perbaikan mikrofon', 'Waveform suara', '3', '4', '5'],
    mandatory: true,
  });
});

test('shouldShowApkUpdatePrompt respects dismissed version, mandatory flag, and manual check', () => {
  const release = {
    version: '1.1.0',
    downloadUrl: 'https://uangq-bqz8b.firebaseapp.com/downloads/uangq.apk',
    notes: ['Perbaikan mikrofon'],
    mandatory: false,
  };
  assert.equal(shouldShowApkUpdatePrompt({ installedVersion: '1.0.0', release }), true);
  assert.equal(shouldShowApkUpdatePrompt({ installedVersion: '1.1.0', release }), false);
  assert.equal(shouldShowApkUpdatePrompt({ installedVersion: '1.0.0', release, dismissedVersion: '1.1.0' }), false);
  assert.equal(shouldShowApkUpdatePrompt({ installedVersion: '1.0.0', release, dismissedVersion: '1.1.0', manual: true }), true);
  assert.equal(
    shouldShowApkUpdatePrompt({
      installedVersion: '1.0.0',
      release: { ...release, mandatory: true },
      dismissedVersion: '1.1.0',
    }),
    true,
  );
});
