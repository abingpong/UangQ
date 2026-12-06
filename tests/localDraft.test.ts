import test from 'node:test';
import assert from 'node:assert/strict';
import { localDraft } from '../lib/localDraft.ts';

const categories = {
  income: ['Gaji', 'Bonus', 'Investasi', 'Uang Saku', 'Freelance', 'Hadiah', 'Lainnya'],
  expense: ['Makanan & Minuman', 'Transportasi', 'Belanja', 'Jajan', 'Tagihan', 'Kesehatan', 'Hiburan', 'Lainnya'],
};

test('reads an everyday spoken expense', () => {
  const draft = localDraft('makan siang 25 ribu pakai tunai', categories, '2026-12-05');
  assert.equal(draft.type, 'expense');
  assert.equal(draft.amount, 25000);
  assert.equal(draft.category, 'Makanan & Minuman');
  assert.equal(draft.note, 'Makan siang pakai tunai');
  assert.equal(draft.date, '2026-12-05');
  assert.equal(draft.confidence, 'medium');
});

test('recognises income words', () => {
  const draft = localDraft('gajian 4,5 juta', categories, '2026-12-05');
  assert.equal(draft.type, 'income');
  assert.equal(draft.amount, 4500000);
  assert.equal(draft.category, 'Gaji');
});

test('bensin goes to transport', () => {
  assert.equal(localDraft('isi bensin 30rb', categories, '2026-12-05').category, 'Transportasi');
});

test('unclear amount stays empty and low confidence', () => {
  const draft = localDraft('kopi 20 ribu dan roti 12 ribu', categories, '2026-12-05');
  assert.equal(draft.amount, null);
  assert.equal(draft.confidence, 'low');
});
