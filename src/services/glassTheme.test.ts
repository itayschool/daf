import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEME_PRESETS } from '../data/themes';
import {
  clampNumber,
  computeContrastText,
  computeGlassVars,
  computeWallpaperVeilGradient,
  isValidHexColor,
  matchesThemeCategory,
} from './glassTheme';

test('computeContrastText returns legible foreground for light and dark accents', () => {
  assert.equal(computeContrastText('#FFFFFF'), '#0B0F17');
  assert.equal(computeContrastText('#FACC15'), '#0B0F17');
  assert.equal(computeContrastText('#1D4ED8'), '#FFFFFF');
  assert.equal(computeContrastText('#0F172A'), '#FFFFFF');
  assert.equal(computeContrastText('not-a-color', '#FFFFFF'), '#FFFFFF');
});

test('isValidHexColor accepts 3- and 6-digit hex codes and rejects invalid values', () => {
  assert.equal(isValidHexColor('#2563EB'), true);
  assert.equal(isValidHexColor('#fff'), true);
  assert.equal(isValidHexColor('blue'), false);
  assert.equal(isValidHexColor('#12345'), false);
});

test('computeGlassVars respects overrides, blur intensity, opacity clamping, and corner radii', () => {
  const theme = THEME_PRESETS[0];
  const vars = computeGlassVars(theme, {
    glassIntensity: 'frosted',
    surfaceOpacity: 120,
    cornerStyle: 'squircle',
    tileStyle: 'glass',
    accentOverride: '#FACC15',
    fontScale: 'comfortable',
  });
  assert.equal(vars.accentPrimary, '#FACC15');
  assert.equal(vars.accentText, '#0B0F17');
  assert.equal(vars.glassBlur, '32px');
  assert.equal(vars.surfaceAlpha, '96%');
  assert.equal(vars.radiusTile, '18px');
  assert.equal(vars.fontScale, '17.5px');
});

test('computeWallpaperVeilGradient clamps dim percentages safely', () => {
  const low = computeWallpaperVeilGradient(-10, false);
  const high = computeWallpaperVeilGradient(150, true);
  assert.ok(low.includes('0%'));
  assert.ok(high.includes('72%'));
  assert.equal(clampNumber(NaN, 0, 24, 6), 6);
});

test('matchesThemeCategory filters flagship glass, light, and dark themes', () => {
  const glassCount = THEME_PRESETS.filter((t) => matchesThemeCategory(t, 'glass')).length;
  const darkCount = THEME_PRESETS.filter((t) => matchesThemeCategory(t, 'dark')).length;
  const lightCount = THEME_PRESETS.filter((t) => matchesThemeCategory(t, 'light')).length;
  assert.ok(glassCount >= 6, `Expected >= 6 glass themes, got ${glassCount}`);
  assert.ok(darkCount >= 8, `Expected >= 8 dark themes, got ${darkCount}`);
  assert.ok(lightCount >= 6, `Expected >= 6 light themes, got ${lightCount}`);
});
