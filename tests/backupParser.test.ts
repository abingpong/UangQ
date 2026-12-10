import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBackupJson, parseTransactionsCsv, serializeBackup } from '../lib/backupParser.ts';

const cats = {
  income: ['Gaji', 'Bonus', 'Lainnya'],
  expense: ['Makanan & Minuman', 'Transportasi', 'Belanja', 'Lainnya'],
};

test('serializes and parses UangQ JSON backup payloads', () => {
  const json = serializeBackup({
    wallets: [{ id: 'w1', name: 'BCA', type: 'bank', provider_code: 'bca', current_balance: 500_000, archived_at: null }],
    transactions: [],
    budgets: [{ category: 'Makanan & Minuman', limit: 1_000_000 }],
    goals: [],
    debts: [],
  }, new Date('2026-12-09T12:00:00Z'));

  const parsed = parseBackupJson(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.version, 1);
    assert.equal(parsed.data.wallets.length, 1);
    assert.equal(parsed.data.budgets[0].limit, 1_000_000);
  }
  assert.equal(parseBackupJson('{bad json').ok, false);
  assert.equal(parseBackupJson('{"version":99}').ok, false);
});

test('parses UangQ-exported CSV and generic semicolon CSV with formula unescaping', () => {
  const csv = [
    '\uFEFFWaktu transaksi (UTC),Dompet,Kategori,Jenis,Jumlah (IDR),Catatan',
    '"2026-12-01T05:00:00.000Z","BCA","Makanan & Minuman","Pengeluaran",25000,"\'=Nasi Padang"',
    '"2026-12-02T05:00:00.000Z","BCA","Gaji","Pemasukan",5000000,"Gaji Desember"',
    '"2026-12-03T05:00:00.000Z","BCA","Belanja","Pengeluaran",0,"Baris kosong"',
  ].join('\r\n');

  const res = parseTransactionsCsv(csv, cats, new Date('2026-12-09T00:00:00Z'));
  assert.equal(res.rows.length, 2);
  assert.equal(res.skipped, 1);
  assert.equal(res.rows[0].type, 'expense');
  assert.equal(res.rows[0].amount, 25000);
  assert.equal(res.rows[0].notes, '=Nasi Padang');
  assert.equal(res.rows[1].type, 'income');
  assert.equal(res.rows[1].category, 'Gaji');

  const semi = 'Tanggal;Kategori;Jenis;Nominal;Catatan\n05/12/2026;Transportasi;Keluar;35.000;Isi bensin';
  const res2 = parseTransactionsCsv(semi, cats, new Date('2026-12-09T00:00:00Z'));
  assert.equal(res2.rows.length, 1);
  assert.equal(res2.rows[0].amount, 35000);
  assert.equal(res2.rows[0].category, 'Transportasi');
});
