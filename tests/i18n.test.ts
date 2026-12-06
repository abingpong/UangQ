import assert from 'node:assert/strict';
import test from 'node:test';
import { LANGUAGE_OPTIONS, TRANSLATIONS, localeForLanguage, normalizeLanguage, translate } from '../lib/i18n.ts';

test('normalizes language codes and provides locale codes', () => {
  assert.equal(normalizeLanguage('en'), 'en');
  assert.equal(normalizeLanguage('ja'), 'ja');
  assert.equal(normalizeLanguage('unknown'), 'id');
  assert.equal(localeForLanguage('id'), 'id-ID');
  assert.equal(localeForLanguage('ja'), 'ja-JP');
});

test('every language dictionary fills every key cleanly and interpolates placeholders', () => {
  const keys = Object.keys(TRANSLATIONS.id) as Array<keyof typeof TRANSLATIONS.id>;
  assert.ok(LANGUAGE_OPTIONS.length >= 6);
  for (const option of LANGUAGE_OPTIONS) {
    for (const key of keys) {
      const text = TRANSLATIONS[option.code][key];
      assert.equal(typeof text, 'string');
      assert.ok(text.trim().length > 0, `${option.code}.${key} should be non-empty`);
    }
  }
  assert.equal(translate('en', 'home_greeting', { name: 'Nabil' }), 'Hi, Nabil');
  assert.equal(translate('id', 'home_greeting', { name: 'Nabil' }), 'Halo, Nabil');
});
