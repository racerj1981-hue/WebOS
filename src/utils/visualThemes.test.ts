/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDIO_THEMES,
  buildStudioThemePatch,
  detectActiveStudioThemeId,
  resolveGlassSurfaceProfile,
  resolveMatchedThemeWallpaper,
} from './visualThemes';
import { DEFAULT_SETTINGS } from './constants';

test('resolveMatchedThemeWallpaper pairs Bloom Daylight and Bloom Midnight seamlessly', () => {
  assert.equal(
    resolveMatchedThemeWallpaper('dark', '/assets/win11_bloom_daylight_hd.jpg'),
    '/assets/win11_bloom_midnight_hd.jpg'
  );
  assert.equal(
    resolveMatchedThemeWallpaper('light', '/assets/win11_bloom_midnight_hd.jpg'),
    '/assets/win11_bloom_daylight_hd.jpg'
  );
});

test('resolveMatchedThemeWallpaper preserves legacy Bloom pairing and custom wallpapers', () => {
  assert.equal(
    resolveMatchedThemeWallpaper('dark', '/assets/bloom_light.jpg'),
    '/assets/bloom_dark.jpg'
  );
  assert.equal(
    resolveMatchedThemeWallpaper('light', '/assets/win11_alpine_dawn_hd.jpg'),
    '/assets/win11_alpine_dawn_hd.jpg'
  );
});

test('buildStudioThemePatch returns complete theme patch for known preset and null for unknown', () => {
  const aurora = buildStudioThemePatch('aurora-glass');
  assert.ok(aurora);
  assert.equal(aurora.theme, 'dark');
  assert.equal(aurora.accentColor, '#0E7490');
  assert.equal(aurora.taskbarStyle, 'floating');
  assert.equal(aurora.glassMaterial, 'crystal');
  assert.equal(aurora.wallpaper, '/assets/win11_aurora_glass_hd.jpg');
  assert.equal(buildStudioThemePatch('non-existent'), null);
  for (const preset of STUDIO_THEMES) {
    assert.ok(preset.subtitle.length <= 34, `Subtitle too long for ${preset.id}`);
  }
});

test('detectActiveStudioThemeId matches exact studio preset case-insensitively', () => {
  const first = STUDIO_THEMES[0];
  assert.equal(
    detectActiveStudioThemeId({
      theme: first.theme,
      wallpaper: first.wallpaper,
      accentColor: first.accentColor.toLowerCase(),
    }),
    first.id
  );
  assert.equal(
    detectActiveStudioThemeId({
      theme: 'light',
      wallpaper: '/assets/custom.jpg',
      accentColor: '#0067c0',
    }),
    null
  );
});

test('resolveGlassSurfaceProfile respects FPS boost and transparency overrides', () => {
  assert.equal(resolveGlassSurfaceProfile({ glassMaterial: 'crystal', transparencyEnabled: true }), 'crystal');
  assert.equal(resolveGlassSurfaceProfile({ glassMaterial: 'mica', transparencyEnabled: true }), 'mica');
  assert.equal(resolveGlassSurfaceProfile({ glassMaterial: 'crystal', transparencyEnabled: false }), 'solid');
  assert.equal(resolveGlassSurfaceProfile({ glassMaterial: 'crystal', fpsBoost: true }), 'solid');
  assert.equal(resolveGlassSurfaceProfile({ glassMaterial: 'mica', reduceBlur: true }), 'solid');
});

test('Windows 11 starts with authentic Mica and Acrylic transparency enabled by default', () => {
  assert.equal(DEFAULT_SETTINGS.transparencyEnabled, true);
  assert.equal(DEFAULT_SETTINGS.reduceBlur, false);
  assert.equal(resolveGlassSurfaceProfile(DEFAULT_SETTINGS), 'mica');
});
