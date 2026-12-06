import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAppCheckConfig } from '../lib/appCheckConfig.ts';

test('stays disabled when siteKey is missing or blank', () => {
  assert.deepEqual(resolveAppCheckConfig({ siteKey: '   ', debugToken: 'true' }, 'localhost'), {
    enabled: false,
    siteKey: '',
    provider: 'v3',
    debugToken: null,
  });
});

test('selects reCAPTCHA v3 by default and enterprise when requested', () => {
  assert.deepEqual(resolveAppCheckConfig({ siteKey: 'site-123' }, 'uangq-bqz8b.web.app'), {
    enabled: true,
    siteKey: 'site-123',
    provider: 'v3',
    debugToken: null,
  });

  assert.deepEqual(resolveAppCheckConfig({ siteKey: 'site-123', provider: 'enterprise' }, 'uangq-bqz8b.web.app'), {
    enabled: true,
    siteKey: 'site-123',
    provider: 'enterprise',
    debugToken: null,
  });
});

test('allows App Check debug token only on localhost or 127.0.0.1', () => {
  assert.equal(resolveAppCheckConfig({ siteKey: 'site-123', debugToken: 'true' }, 'localhost').debugToken, true);
  assert.equal(resolveAppCheckConfig({ siteKey: 'site-123', debugToken: 'abc-uuid' }, '127.0.0.1').debugToken, 'abc-uuid');
  assert.equal(resolveAppCheckConfig({ siteKey: 'site-123', debugToken: 'true' }, 'uangq-bqz8b.web.app').debugToken, null);
});
