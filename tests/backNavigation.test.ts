import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveHardwareBackAction } from '../lib/backNavigation.ts';

test('returns go_back when inside nested screens of Beranda or Akun', () => {
  assert.equal(
    resolveHardwareBackAction({
      index: 0,
      routes: [
        {
          name: 'Main',
          state: {
            index: 0,
            routes: [
              {
                name: 'Beranda',
                state: { index: 1, routes: [{ name: 'HomeMain' }, { name: 'TransactionForm' }] },
              },
              { name: 'Riwayat' },
              { name: 'Laporan' },
              { name: 'Akun' },
            ],
          },
        },
      ],
    }),
    'go_back',
  );

  assert.equal(
    resolveHardwareBackAction({
      index: 0,
      routes: [
        {
          name: 'Main',
          state: {
            index: 3,
            routes: [
              { name: 'Beranda' },
              { name: 'Riwayat' },
              { name: 'Laporan' },
              {
                name: 'Akun',
                state: { index: 1, routes: [{ name: 'Settings' }, { name: 'Feedback' }] },
              },
            ],
          },
        },
      ],
    }),
    'go_back',
  );
});

test('returns go_home_tab from root of non-Beranda tabs', () => {
  for (const [tabIndex, name] of [[1, 'Riwayat'], [2, 'Laporan'], [3, 'Akun']] as const) {
    assert.equal(
      resolveHardwareBackAction({
        index: 0,
        routes: [
          {
            name: 'Main',
            state: {
              index: tabIndex,
              routes: [
                { name: 'Beranda', state: { index: 0, routes: [{ name: 'HomeMain' }] } },
                { name: 'Riwayat', state: { index: 0, routes: [{ name: 'TransactionsList' }] } },
                { name: 'Laporan' },
                { name: 'Akun', state: { index: 0, routes: [{ name: 'Settings' }] } },
              ],
            },
          },
        ],
      }),
      'go_home_tab',
      `expected go_home_tab on ${name}`,
    );
  }
});

test('returns confirm_exit only at root of Beranda or root auth screens', () => {
  assert.equal(
    resolveHardwareBackAction({
      index: 0,
      routes: [
        {
          name: 'Main',
          state: {
            index: 0,
            routes: [
              { name: 'Beranda', state: { index: 0, routes: [{ name: 'HomeMain' }] } },
              { name: 'Riwayat' },
            ],
          },
        },
      ],
    }),
    'confirm_exit',
  );

  assert.equal(
    resolveHardwareBackAction({
      index: 1,
      routes: [{ name: 'Main' }, { name: 'UpdatePassword' }],
    }),
    'go_back',
  );

  assert.equal(
    resolveHardwareBackAction({
      index: 1,
      routes: [{ name: 'Login' }, { name: 'Register' }],
    }),
    'go_back',
  );

  assert.equal(
    resolveHardwareBackAction({
      index: 0,
      routes: [{ name: 'Login' }],
    }),
    'confirm_exit',
  );
});
