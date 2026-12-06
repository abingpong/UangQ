import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInitialBalance, parseRupiah, parseSpokenRupiah, transactionTimestamp } from '../lib/transactionInput.ts';

test('normalizes Indonesian grouping without dropping zeros or accepting partial numbers', () => {
  assert.equal(parseRupiah('Rp 25.000'), 25000);
  assert.equal(parseRupiah('25000'), 25000);
  for (const invalid of ['0', '-1', '25,000', '25.00', '25abc', '9.007.199.254.740.992']) {
    assert.equal(parseRupiah(invalid), null, invalid);
  }
  assert.equal(parseInitialBalance('0'), 0);
  assert.equal(parseInitialBalance('-25.000'), -25000);
});

test('uses spoken rupiah units and keeps unrelated date digits out of the amount', () => {
  assert.equal(parseSpokenRupiah('Beli makan siang 25 ribu pakai GoPay'), 25000);
  assert.equal(parseSpokenRupiah('Kopi 25k'), 25000);
  assert.equal(parseSpokenRupiah('Kopi 1,5k'), 1500);
  assert.equal(parseSpokenRupiah('Parkir goceng'), 5000);
  assert.equal(parseSpokenRupiah('Beli pulsa ceban'), 10000);
  assert.equal(parseSpokenRupiah('Jajan goban'), 50000);
  assert.equal(parseSpokenRupiah('Bonus setengah juta'), 500000);
  assert.equal(parseSpokenRupiah('Bakso lima belas ribu'), 15000);
  assert.equal(parseSpokenRupiah('Goceng dan ceban'), null);
  assert.equal(parseSpokenRupiah('Makan 3 hari lalu'), null);
  assert.equal(parseSpokenRupiah('Beli 25.000 3 hari lalu'), 25000);
  assert.equal(parseSpokenRupiah('Beli makan 25 ribu tanggal 12'), 25000);
  assert.equal(parseSpokenRupiah('Gaji 1,5 juta'), 1500000);
  assert.equal(parseSpokenRupiah('Kopi 1,005 ribu'), 1005);
  assert.equal(parseSpokenRupiah('Kopi Rp25.000 tanggal 12'), 25000);
  assert.equal(parseSpokenRupiah('Beli 25 tanggal 12'), null);
  assert.equal(parseSpokenRupiah('Beli tanggal 12'), null);
  assert.equal(parseSpokenRupiah('Kopi 25 ribu dan roti 12 ribu'), null);
  assert.equal(parseSpokenRupiah('Kopi -25 ribu'), null);
});

test('validates actual local calendar dates and preserves time on edits to the same day', () => {
  const now = new Date(2026, 11, 1, 15, 20);
  const original = new Date(2026, 10, 29, 17, 30).toISOString();
  assert.equal(transactionTimestamp('2026-11-31', now), null);
  assert.equal(transactionTimestamp('2026-12-02', now), null);
  assert.equal(transactionTimestamp('2026-12-01', now), now.toISOString());
  assert.equal(transactionTimestamp('2026-11-29', now, original), original);
  assert.equal(transactionTimestamp('2026-11-30', now), new Date(2026, 10, 30).toISOString());
});
