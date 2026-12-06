import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanFeedbackInput, cleanFeedbackMessage, validateFeedback } from '../lib/feedbackValidation.ts';

test('validates feedback messages and rating bounds', () => {
  assert.equal(validateFeedback({ kind: 'suggestion', title: '', message: '   ', rating: null }), 'empty_message');
  assert.equal(validateFeedback({ kind: 'bug', title: '', message: 'rusak', rating: null }), 'short_message');
  assert.equal(validateFeedback({ kind: 'other', title: '', message: 'Semua lancar dan membantu sekali', rating: 6 }), 'bad_rating');
  assert.equal(validateFeedback({ kind: 'suggestion', title: 'Tema baru', message: 'Tambahkan pengingat tagihan bulanan otomatis.', rating: 5 }), 'ok');
});

test('normalizes whitespace and bounds length', () => {
  assert.equal(cleanFeedbackInput('  Halo   dunia  ', 80), 'Halo dunia');
  assert.equal(cleanFeedbackMessage('\r\nBaris satu\r\nBaris dua\n'), 'Baris satu\nBaris dua');
});
