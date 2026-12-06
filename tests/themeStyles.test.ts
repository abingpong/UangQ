import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  THEME_STYLE_OPTIONS,
  normalizeHexColor,
  normalizeThemeStyle,
  readableOnColor,
  resolveThemeColors,
} from '../lib/themeStyles.ts';

test('supports only the 3 curated theme styles and falls back safely', () => {
  assert.deepEqual(THEME_STYLE_OPTIONS.map((item) => item.value), ['default', 'handwritten', 'cartoon']);
  assert.equal(normalizeThemeStyle('default'), 'default');
  assert.equal(normalizeThemeStyle('handwritten'), 'handwritten');
  assert.equal(normalizeThemeStyle('cartoon'), 'cartoon');
  assert.equal(normalizeThemeStyle('glass'), 'default');
  assert.equal(normalizeThemeStyle('liquid'), 'default');
  assert.equal(normalizeThemeStyle('unknown'), 'default');
  assert.equal(normalizeThemeStyle(null), 'default');
});

test('validates custom HEX colors and computes contrast-safe ink', () => {
  assert.equal(normalizeHexColor('#ec4899'), '#EC4899');
  assert.equal(normalizeHexColor('0e9f6e'), '#0E9F6E');
  assert.equal(normalizeHexColor('#f90'), '#FF9900');
  assert.equal(normalizeHexColor('nope'), null);
  assert.equal(readableOnColor('#FCE96A'), '#16162E');
  assert.equal(readableOnColor('#3B1D8F'), '#FFFFFF');
});

test('applies custom accent color across all 3 styles in light and dark mode', () => {
  assert.ok(ACCENT_PRESETS.length >= 8);
  for (const mode of ['terang', 'gelap'] as const) {
    for (const option of THEME_STYLE_OPTIONS) {
      const defTheme = resolveThemeColors(mode, option.value, DEFAULT_ACCENT_HEX);
      const pinkTheme = resolveThemeColors(mode, option.value, '#EC4899');
      assert.equal(pinkTheme.dark, mode === 'gelap');
      assert.equal(pinkTheme.style, option.value);
      assert.notEqual(
        option.value === 'handwritten' ? pinkTheme.noteHighlight : pinkTheme.accent,
        option.value === 'handwritten' ? defTheme.noteHighlight : defTheme.accent,
      );
      if (option.value === 'default') {
        assert.equal(pinkTheme.hasBackdrop, false);
        assert.equal(pinkTheme.bgScreen, pinkTheme.bgPrimary);
      } else {
        assert.equal(pinkTheme.hasBackdrop, true);
        assert.equal(pinkTheme.bgScreen, 'transparent');
      }
      if (option.value === 'handwritten') {
        assert.equal(pinkTheme.sketchInk, true);
        assert.ok(pinkTheme.noteHighlight !== null);
        assert.equal(pinkTheme.fontBody, 'PatrickHand_400Regular');
      }
      if (option.value === 'cartoon') {
        assert.ok(pinkTheme.surfaceBorderWidth >= 2);
        assert.ok(pinkTheme.hardShadow !== null);
      }
    }
  }
});
