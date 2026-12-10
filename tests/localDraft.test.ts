import test from 'node:test';
import assert from 'node:assert/strict';
import { localDraft, parseMultiLocalDraft } from '../lib/localDraft.ts';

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

test('supports k shorthand, slang, relative dates, and wallet matching', () => {
  const wallets = [
    { id: 'w-bca', name: 'BCA' },
    { id: 'w-bcas', name: 'BCA Syariah' },
    { id: 'w-gopay', name: 'GoPay' },
  ];
  const yesterday = localDraft('kopi 18k kemarin pakai GoPay', categories, '2026-12-05', wallets);
  assert.equal(yesterday.amount, 18000);
  assert.equal(yesterday.date, '2026-12-04');
  assert.equal(yesterday.walletId, 'w-gopay');
  assert.equal(yesterday.category, 'Makanan & Minuman');
  assert.equal(yesterday.note, 'Kopi pakai GoPay');

  const twoDaysAgo = localDraft('parkir goceng kemarin lusa lewat BCA Syariah', categories, '2026-12-01', wallets);
  assert.equal(twoDaysAgo.amount, 5000);
  assert.equal(twoDaysAgo.date, '2026-11-29');
  assert.equal(twoDaysAgo.walletId, 'w-bcas');
  assert.equal(twoDaysAgo.category, 'Transportasi');

  const threeDaysAgo = localDraft('warteg 20rb 3 hari lalu', categories, '2026-12-02', wallets);
  assert.equal(threeDaysAgo.amount, 20000);
  assert.equal(threeDaysAgo.date, '2026-11-29');
  assert.equal(threeDaysAgo.walletId, null);
  assert.equal(threeDaysAgo.category, 'Makanan & Minuman');
});

test('splits compound phrases into multiple drafts when each segment has an amount', () => {
  const wallets = [{ id: 'w-bca', name: 'BCA' }];
  const multi = parseMultiLocalDraft('kopi 25rb sama parkir 5rb pakai BCA', categories, '2026-12-05', wallets);
  assert.equal(multi.length, 2);
  assert.equal(multi[0].amount, 25_000);
  assert.equal(multi[0].category, 'Makanan & Minuman');
  assert.equal(multi[0].walletId, 'w-bca');
  assert.equal(multi[1].amount, 5_000);
  assert.equal(multi[1].category, 'Transportasi');
  assert.equal(multi[1].walletId, 'w-bca');

  const single = parseMultiLocalDraft('makan nasi padang dan es teh 30rb', categories, '2026-12-05', wallets);
  assert.equal(single.length, 1);
  assert.equal(single[0].amount, 30_000);
});
