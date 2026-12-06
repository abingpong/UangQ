import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPrompt, normalizeDraft, readCaptureRequest } from '../lib/draft.ts';

const categories = { income: ['Gaji', 'Bonus'], expense: ['Makan', 'Belanja', 'Transportasi'] };
const base = { kind: 'receipt', mimeType: 'image/jpeg', data: 'aGVsbG8=', today: '2026-12-01', categories };

test('accepts only supported, bounded uploads with a real device date', () => {
  const request = readCaptureRequest(base);
  assert.equal(typeof request, 'object');
  assert.equal(typeof readCaptureRequest({ ...base, mimeType: 'application/pdf' }), 'string');
  assert.equal(typeof readCaptureRequest({ ...base, kind: 'voice' }), 'string', 'an image is not a voice note');
  assert.equal(typeof readCaptureRequest({ ...base, kind: 'voice', mimeType: 'audio/webm;codecs=opus' }), 'object');
  const mp4Voice = readCaptureRequest({ ...base, kind: 'voice', mimeType: 'video/mp4' });
  assert.equal(typeof mp4Voice, 'object');
  assert.equal(typeof mp4Voice === 'object' && mp4Voice.mimeType, 'audio/mp4');
  const webmVoice = readCaptureRequest({ ...base, kind: 'voice', mimeType: 'video/webm;codecs=opus' });
  assert.equal(typeof webmVoice, 'object');
  assert.equal(typeof webmVoice === 'object' && webmVoice.mimeType, 'audio/webm');
  assert.equal(typeof readCaptureRequest({ ...base, data: '' }), 'string');
  assert.equal(typeof readCaptureRequest({ ...base, data: 'not base64!' }), 'string');
  assert.equal(typeof readCaptureRequest({ ...base, data: 'A'.repeat(8_000_001) }), 'string');
  assert.equal(typeof readCaptureRequest({ ...base, today: '2026-02-30' }), 'string');
  const stripped = readCaptureRequest({ ...base, data: 'data:image/jpeg;base64,aGVsbG8=' });
  assert.equal(typeof stripped === 'object' && stripped.data, 'aGVsbG8=');
});

test('keeps a clean receipt draft and maps the category case-insensitively', () => {
  const draft = normalizeDraft({
    type: 'expense', amount: 148900, date: '2026-11-30', merchant: 'Indomaret Fresh', note: 'Belanja bulanan',
    category: 'belanja', confidence: 'high', transcript: null,
  }, { today: '2026-12-01', categories });
  assert.deepEqual(draft, {
    type: 'expense', amount: 148900, note: 'Belanja bulanan', merchant: 'Indomaret Fresh', date: '2026-11-30',
    category: 'Belanja', confidence: 'high', transcript: null,
  });
});

test('nulls doubtful fields instead of guessing', () => {
  const draft = normalizeDraft({
    type: 'income', amount: -5, date: '2027-01-01', category: 'Makan', note: '', merchant: '  ', confidence: 'high',
  }, { today: '2026-12-01', categories });
  assert.equal(draft.amount, null);
  assert.equal(draft.date, null, 'future dates are rejected');
  assert.equal(draft.category, null, 'an expense category cannot label income');
  assert.equal(draft.confidence, 'low', 'no amount means low confidence');
  assert.equal(normalizeDraft(null, { today: '2026-12-01', categories }).amount, null);
  assert.equal(normalizeDraft({ amount: '25.000' }, { today: '2026-12-01', categories }).amount, 25000);
  assert.equal(normalizeDraft({ amount: 2e12 }, { today: '2026-12-01', categories }).amount, null);
});

test('prompt carries today, the category lists, and the voice transcript rule', () => {
  const prompt = buildPrompt({ kind: 'voice', today: '2026-12-01', categories });
  assert.match(prompt, /2026-12-01/);
  assert.match(prompt, /"Transportasi"/);
  assert.match(prompt, /transcript: what was said/);
});
