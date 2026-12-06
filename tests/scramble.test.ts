import assert from 'node:assert/strict';
import test from 'node:test';
import { scrambleFormattedNumber } from '../lib/scramble.ts';

test('returns exact target string at progress >= 1', () => {
  for (const sample of ['0', '25.000', '12.345.678', '1.250,5', '+150.000', '−45.000']) {
    assert.equal(scrambleFormattedNumber(sample, 1, 0), sample);
    assert.equal(scrambleFormattedNumber(sample, 1.25, 9), sample);
  }
});

test('preserves string length and non-digit separators during scramble', () => {
  const samples = ['12.345.678', '1.250,5', '+150.000', '−45.000'];
  for (const sample of samples) {
    for (const progress of [0, 0.3, 0.6]) {
      const result = scrambleFormattedNumber(sample, progress, 4);
      assert.equal(result.length, sample.length);
      for (let i = 0; i < sample.length; i += 1) {
        const ch = sample[i];
        if (!/\d/.test(ch)) {
          assert.equal(result[i], ch, `non-digit separator at index ${i} changed in ${sample}`);
        } else {
          assert.match(result[i], /\d/, `digit slot at index ${i} must stay a digit`);
        }
      }
    }
  }
});

test('returns non-digit strings unchanged at all progress values', () => {
  for (const sample of ['••••••', '', 'Rp —']) {
    for (const progress of [0, 0.4, 0.8, 1]) {
      assert.equal(scrambleFormattedNumber(sample, progress, 3), sample);
    }
  }
});

test('settles digits progressively left-to-right at mid-progress', () => {
  const target = '12.345.678';
  // At p = 0.25, rank 0 (threshold 0.22) is locked to '1', while trailing rank 7 (threshold 0.90) still scrambles.
  const tick1 = scrambleFormattedNumber(target, 0.25, 1);
  const tick2 = scrambleFormattedNumber(target, 0.25, 2);
  assert.equal(tick1[0], '1');
  assert.equal(tick2[0], '1');
  assert.notEqual(tick1[target.length - 1], tick2[target.length - 1]);
});
