/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GlassMaterial, SystemSettings, TaskbarStyle, ThemeMode } from '../types';

export interface StudioThemePreset {
  id: string;
  name: string;
  subtitle: string;
  theme: ThemeMode;
  accentColor: string;
  wallpaper: string;
  taskbarStyle: TaskbarStyle;
  glassMaterial: GlassMaterial;
}

export const STUDIO_THEMES: StudioThemePreset[] = [
  {
    id: 'bloom-daylight',
    name: 'Bloom Daylight',
    subtitle: 'Frosted Mica & cobalt bloom',
    theme: 'light',
    accentColor: '#0067C0',
    wallpaper: '/assets/win11_bloom_daylight_hd.jpg',
    taskbarStyle: 'edge',
    glassMaterial: 'mica',
  },
  {
    id: 'bloom-midnight',
    name: 'Bloom Midnight',
    subtitle: 'Obsidian lotus & sapphire dark',
    theme: 'dark',
    accentColor: '#0078D4',
    wallpaper: '/assets/win11_bloom_midnight_hd.jpg',
    taskbarStyle: 'edge',
    glassMaterial: 'mica',
  },
  {
    id: 'alpine-dawn',
    name: 'Alpine Dawn',
    subtitle: 'Twilight peak & floating dock',
    theme: 'dark',
    accentColor: '#2563EB',
    wallpaper: '/assets/win11_alpine_dawn_hd.jpg',
    taskbarStyle: 'floating',
    glassMaterial: 'crystal',
  },
  {
    id: 'aurora-glass',
    name: 'Aurora Glass',
    subtitle: 'Emerald ribbons & crystal glass',
    theme: 'dark',
    accentColor: '#0E7490',
    wallpaper: '/assets/win11_aurora_glass_hd.jpg',
    taskbarStyle: 'floating',
    glassMaterial: 'crystal',
  },
];

const LIGHT_DARK_WALLPAPER_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['/assets/win11_bloom_daylight_hd.jpg', '/assets/win11_bloom_midnight_hd.jpg'],
  ['/assets/bloom_light.jpg', '/assets/bloom_dark.jpg'],
];

/**
 * Automatically pairs matching light/dark Bloom wallpapers when switching theme mode,
 * while preserving user-chosen photography or custom wallpapers.
 */
export function resolveMatchedThemeWallpaper(
  nextTheme: ThemeMode,
  currentWallpaper: string
): string {
  for (const [lightUrl, darkUrl] of LIGHT_DARK_WALLPAPER_PAIRS) {
    if (nextTheme === 'dark' && currentWallpaper === lightUrl) {
      return darkUrl;
    }
    if (nextTheme === 'light' && currentWallpaper === darkUrl) {
      return lightUrl;
    }
  }
  return currentWallpaper;
}

/**
 * Returns a complete SystemSettings patch for a curated Studio Theme preset.
 */
export function buildStudioThemePatch(themeId: string): Partial<SystemSettings> | null {
  const preset = STUDIO_THEMES.find((t) => t.id === themeId);
  if (!preset) return null;
  return {
    theme: preset.theme,
    accentColor: preset.accentColor,
    wallpaper: preset.wallpaper,
    taskbarStyle: preset.taskbarStyle,
    glassMaterial: preset.glassMaterial,
  };
}

/**
 * Detects which Studio Theme preset matches the active desktop settings, if any.
 */
export function detectActiveStudioThemeId(
  settings: Pick<SystemSettings, 'theme' | 'wallpaper' | 'accentColor'>
): string | null {
  const normalizedAccent = settings.accentColor.trim().toLowerCase();
  const match = STUDIO_THEMES.find(
    (preset) =>
      preset.theme === settings.theme &&
      preset.wallpaper === settings.wallpaper &&
      preset.accentColor.toLowerCase() === normalizedAccent
  );
  return match ? match.id : null;
}

/**
 * Resolves the active glass surface mode for root CSS data attributes,
 * respecting transparency and FPS Boost performance overrides.
 */
export function resolveGlassSurfaceProfile(
  settings: Pick<SystemSettings, 'glassMaterial' | 'transparencyEnabled' | 'reduceBlur' | 'fpsBoost'>
): 'solid' | GlassMaterial {
  if (settings.fpsBoost || settings.reduceBlur || settings.transparencyEnabled === false) {
    return 'solid';
  }
  return settings.glassMaterial === 'crystal' ? 'crystal' : 'mica';
}
