import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkReceiptResolution,
  formatRecordingClock,
  isSilenceWarning,
  nextRotationDeg,
  normalizeMeteringDb,
  pushMeteringSample,
  resolvePermissionModalState,
} from '../lib/captureHelpers.ts';

test('normalizeMeteringDb maps dBFS bounds and invalid inputs cleanly', () => {
  assert.equal(normalizeMeteringDb(undefined), 0.12);
  assert.equal(normalizeMeteringDb(null), 0.12);
  assert.equal(normalizeMeteringDb(Number.NaN), 0.12);
  assert.equal(normalizeMeteringDb(-160), 0.1);
  assert.equal(normalizeMeteringDb(-56), 0.1);
  assert.equal(normalizeMeteringDb(-6), 1);
  assert.equal(normalizeMeteringDb(0), 1);
  const mid = normalizeMeteringDb(-31);
  assert.ok(mid > 0.45 && mid < 0.75, `expected mid value around 0.6, got ${mid}`);
});

test('pushMeteringSample appends normalized bar and enforces maxBars', () => {
  let history: number[] = [];
  for (let i = 0; i < 30; i += 1) {
    history = pushMeteringSample(history, i % 2 === 0 ? -10 : -45, 24);
  }
  assert.equal(history.length, 24);
  assert.ok(history.every((v) => v >= 0.1 && v <= 1));
});

test('isSilenceWarning triggers only after sustained low volume and 2.4s+', () => {
  const quiet = Array.from({ length: 10 }, () => 0.1);
  assert.equal(isSilenceWarning(quiet, 2000), false);
  assert.equal(isSilenceWarning(quiet.slice(0, 7), 3000), false);
  assert.equal(isSilenceWarning(quiet, 2400), true);
  assert.equal(isSilenceWarning([...quiet.slice(0, 5), 0.6, ...quiet.slice(0, 4)], 3500), false);
  assert.equal(isSilenceWarning([0.8, 0.7, ...quiet.slice(0, 8)], 4000), true);
});

test('formatRecordingClock formats m:ss safely', () => {
  assert.equal(formatRecordingClock(-500), '0:00');
  assert.equal(formatRecordingClock(0), '0:00');
  assert.equal(formatRecordingClock(4900), '0:04');
  assert.equal(formatRecordingClock(60000), '1:00');
  assert.equal(formatRecordingClock(65500), '1:05');
});

test('checkReceiptResolution detects low-resolution shortest edges', () => {
  assert.equal(checkReceiptResolution(0, 0), 'ok');
  assert.equal(checkReceiptResolution(320, 900), 'low');
  assert.equal(checkReceiptResolution(1200, 399), 'low');
  assert.equal(checkReceiptResolution(400, 800), 'ok');
  assert.equal(checkReceiptResolution(1080, 1920), 'ok');
});

test('nextRotationDeg wraps clockwise 0 -> 90 -> 180 -> 270 -> 0', () => {
  assert.equal(nextRotationDeg(0), 90);
  assert.equal(nextRotationDeg(90), 180);
  assert.equal(nextRotationDeg(180), 270);
  assert.equal(nextRotationDeg(270), 0);
});

test('resolvePermissionModalState maps granted, ask, and permanently denied', () => {
  assert.equal(resolvePermissionModalState({ granted: true, canAskAgain: false }), 'granted');
  assert.equal(resolvePermissionModalState({ granted: false, canAskAgain: true, status: 'undetermined' }), 'ask');
  assert.equal(resolvePermissionModalState({ granted: false }), 'ask');
  assert.equal(resolvePermissionModalState({ granted: false, canAskAgain: false, status: 'denied' }), 'settings');
});
