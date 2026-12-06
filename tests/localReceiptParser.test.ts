import assert from 'node:assert/strict';
import test from 'node:test';
import { parseReceiptText } from '../lib/localReceiptParser.ts';

const categories = {
  income: ['Gaji', 'Bonus', 'Lainnya'],
  expense: ['Makanan & Minuman', 'Transportasi', 'Belanja', 'Jajan', 'Kesehatan', 'Tagihan', 'Hiburan', 'Lainnya'],
};

const wallets = [
  { id: 'w-tunai', name: 'Tunai' },
  { id: 'w-gopay', name: 'GoPay' },
  { id: 'w-bca', name: 'BCA' },
];

test('parses Indomaret receipt picking TOTAL instead of HARGA JUAL, TUNAI, or KEMBALI', () => {
  const ocr = [
    'PT INDOMARCO PRISMATAMA',
    'INDOMARET SUDIRMAN 42',
    '06.12.26-14:20  1234/KASIR/01',
    'INDOMIE GORENG       2  7.000',
    'AQUA 600ML           2  7.000',
    'ROTI TAWAR           1 18.000',
    'HARGA JUAL :           32.000',
    'DISKON     :            2.000',
    'TOTAL      :           30.000',
    'TUNAI      :           50.000',
    'KEMBALI    :           20.000',
    'TERIMA KASIH ATAS KUNJUNGAN ANDA',
  ].join('\n');

  const draft = parseReceiptText(ocr, categories, '2026-12-06', wallets);
  assert.equal(draft.type, 'expense');
  assert.equal(draft.amount, 30000);
  assert.equal(draft.merchant, 'Indomaret');
  assert.equal(draft.date, '2026-12-06');
  assert.equal(draft.category, 'Belanja');
  assert.equal(draft.walletId, 'w-tunai');
  assert.equal(draft.note, 'Belanja Indomaret');
  assert.equal(draft.source, 'local');
  assert.equal(draft.confidence, 'high');
});

test('parses cafe receipt with Subtotal, Diskon, PB1 10%, and multi-line GRAND TOTAL with decimals', () => {
  const ocr = [
    'KOPI KENANGAN',
    'GRAND INDONESIA LT 2',
    '05 Des 2026 16:05',
    'KOPI KENANGAN MANTAN   22.000,00',
    'SUBTOTAL                22.000,00',
    'DISKON                   2.000,00',
    'PB1 10%                  2.000,00',
    'GRAND TOTAL',
    'Rp 22.000,00',
  ].join('\n');

  const draft = parseReceiptText(ocr, categories, '2026-12-06', wallets);
  assert.equal(draft.amount, 22000);
  assert.equal(draft.merchant, 'Kopi Kenangan');
  assert.equal(draft.date, '2026-12-05');
  assert.equal(draft.category, 'Makanan & Minuman');
  assert.equal(draft.note, 'Kopi Kenangan');
  assert.equal(draft.confidence, 'high');
});

test('parses Pertamina fuel receipt and matches GoPay QRIS wallet', () => {
  const ocr = [
    'SPBU PERTAMINA 34-12345',
    'JL GATOT SUBROTO',
    '2026-12-04 08:15',
    'PRODUK : PERTAMAX',
    'TOTAL Rp50.000',
    'PEMBAYARAN QRIS GOPAY',
  ].join('\n');

  const draft = parseReceiptText(ocr, categories, '2026-12-06', wallets);
  assert.equal(draft.amount, 50000);
  assert.equal(draft.merchant, 'Pertamina');
  assert.equal(draft.date, '2026-12-04');
  assert.equal(draft.category, 'Transportasi');
  assert.equal(draft.walletId, 'w-gopay');
  assert.equal(draft.confidence, 'high');
});

test('parses Kimia Farma pharmacy receipt with DD/MM/YYYY date and TOTAL BAYAR', () => {
  const ocr = [
    'APOTEK KIMIA FARMA',
    'TELP 081234567890',
    '03/12/2026',
    'PARACETAMOL 500MG  15.000',
    'VITAMIN C          30.000',
    'TOTAL BAYAR        45.000',
    'PEMBAYARAN BCA DEBIT',
  ].join('\n');

  const draft = parseReceiptText(ocr, categories, '2026-12-06', wallets);
  assert.equal(draft.amount, 45000);
  assert.equal(draft.merchant, 'Kimia Farma');
  assert.equal(draft.date, '2026-12-03');
  assert.equal(draft.category, 'Kesehatan');
  assert.equal(draft.walletId, 'w-bca');
  assert.equal(draft.confidence, 'high');
});

test('returns null amount and low confidence on unreadable or blank receipt text', () => {
  const draft = parseReceiptText('... ::: ;;;', categories, '2026-12-06', wallets);
  assert.equal(draft.amount, null);
  assert.equal(draft.merchant, null);
  assert.equal(draft.date, null);
  assert.equal(draft.confidence, 'low');
  assert.equal(draft.source, 'local');
});
