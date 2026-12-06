import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { BANK_PROVIDERS, EWALLET_PROVIDERS, filterProviders, findProvider, resolveProvider } from '../constants/theme.ts';
import { summarizeWallets } from '../lib/walletSummary.ts';

test('summarizes active wallets largest-first while preserving color indices and excluding archives', () => {
  const wallets = [
    { id: 'w1', name: 'Tunai', type: 'cash', current_balance: 200_000, archived_at: null },
    { id: 'w2', name: 'Tabungan Lama', type: 'bank', current_balance: 5_000_000, archived_at: '2026-10-01T00:00:00Z' },
    { id: 'w3', name: 'BCA', type: 'bank', current_balance: 2_500_000, archived_at: null },
    { id: 'w4', name: 'GoPay', type: 'ewallet', current_balance: 300_000, archived_at: null },
    { id: 'w5', name: 'Kartu Kredit', type: 'bank', current_balance: -100_000, archived_at: null },
  ];

  const summary = summarizeWallets(wallets);
  assert.equal(summary.total, 2_900_000);
  assert.equal(summary.positiveTotal, 3_000_000);
  assert.deepEqual(summary.items.map((item) => item.wallet.id), ['w3', 'w4', 'w1', 'w5']);
  assert.deepEqual(summary.items.map((item) => item.colorIndex), [2, 3, 0, 4]);
  assert.deepEqual(summary.items.map((item) => item.share), [83, 10, 7, 0]);
  assert.deepEqual(summary.segments.map((item) => item.wallet.id), ['w3', 'w4', 'w1']);
  assert.deepEqual(summary.byType.map((group) => [group.type, group.balance, group.count]), [
    ['bank', 2_400_000, 2],
    ['ewallet', 300_000, 1],
    ['cash', 200_000, 1],
  ]);
});

test('handles empty wallet lists cleanly', () => {
  const summary = summarizeWallets([]);
  assert.equal(summary.total, 0);
  assert.equal(summary.positiveTotal, 0);
  assert.deepEqual(summary.items, []);
  assert.deepEqual(summary.segments, []);
  assert.deepEqual(summary.byType, []);
});

test('includes Indonesian and international banks and e-wallets with cross-region search', () => {
  assert.ok(BANK_PROVIDERS.some((p) => p.region === 'id' && p.code === 'bca'));
  assert.ok(BANK_PROVIDERS.some((p) => p.region === 'intl' && p.code === 'wise'));
  assert.ok(EWALLET_PROVIDERS.some((p) => p.region === 'id' && p.code === 'gopay'));
  assert.ok(EWALLET_PROVIDERS.some((p) => p.region === 'intl' && p.code === 'paypal'));

  for (const legacyCode of ['bca', 'mandiri', 'bni', 'bri', 'jago', 'seabank', 'bsi', 'gopay', 'ovo', 'dana', 'shopeepay', 'linkaja']) {
    assert.ok(findProvider(legacyCode), `legacy provider ${legacyCode} remains resolvable`);
  }

  // Searching "Wise" while on the Indonesia tab still surfaces the international provider.
  const wiseMatches = filterProviders(BANK_PROVIDERS, 'id', 'wise');
  assert.equal(wiseMatches.length, 1);
  assert.equal(wiseMatches[0].code, 'wise');

  // Empty search respects the active region filter.
  const idOnly = filterProviders(EWALLET_PROVIDERS, 'id', '');
  assert.ok(idOnly.every((p) => p.region === 'id'));
  const intlOnly = filterProviders(EWALLET_PROVIDERS, 'intl', '');
  assert.ok(intlOnly.every((p) => p.region === 'intl'));
});

test('every bank and e-wallet provider has a valid official PNG logo file and resolves cleanly', () => {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  const providerDir = path.resolve(import.meta.dirname, '..', 'assets', 'providers');
  const assetsTs = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'lib', 'providerLogoAssets.ts'), 'utf8');

  for (const provider of [...BANK_PROVIDERS, ...EWALLET_PROVIDERS]) {
    const filePath = path.join(providerDir, `${provider.code}.png`);
    assert.ok(fs.existsSync(filePath), `missing PNG logo for ${provider.code}`);
    const bytes = fs.readFileSync(filePath);
    assert.ok(bytes.length > 100, `empty PNG logo for ${provider.code}`);
    assert.deepEqual(bytes.subarray(0, 4), pngMagic, `invalid PNG header for ${provider.code}`);
    assert.ok(assetsTs.includes(`'${provider.code}':`), `missing asset map entry for ${provider.code}`);
  }

  assert.equal(resolveProvider('bca', 'Tabungan Utama')?.code, 'bca');
  assert.equal(resolveProvider(null, 'BCA')?.code, 'bca');
  assert.equal(resolveProvider(null, 'Mandiri')?.code, 'mandiri');
  assert.equal(resolveProvider(null, 'GoPay')?.code, 'gopay');
  assert.equal(resolveProvider(null, 'Wise')?.code, 'wise');
  assert.equal(resolveProvider(null, 'Dompet tunai'), undefined);
  assert.equal(resolveProvider(null, 'Uang jajan'), undefined);
});
