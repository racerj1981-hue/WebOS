/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SystemSettings } from '../types';
import { DEFAULT_SETTINGS } from './constants';

export const SETTINGS_STORAGE_KEY = 'win11_settings_v1';
const BLOOM_MIGRATION_KEY = 'win11_official_bloom_v1';
const ACRYLIC_MIGRATION_KEY = 'win11_acrylic_24h2_v1';

export const DEFAULT_BLUETOOTH_DEVICES: Record<string, boolean> = {
  mouse: true,
  headphones: true,
  controller: false,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i;

/**
 * Validates wallpaper URLs so user-supplied values can never inject javascript:,
 * SVG scripts, or arbitrary data: HTML payloads into desktop styles.
 */
export function sanitizeWallpaperUrl(
  raw: unknown,
  fallback: string = DEFAULT_SETTINGS.wallpaper
): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (/^\/assets\/[A-Za-z0-9._/-]+$/.test(trimmed) && !trimmed.includes('..')) {
    return trimmed;
  }
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function mergeBooleanRecord(
  defaults: Record<string, boolean>,
  incoming: unknown
): Record<string, boolean> {
  const result: Record<string, boolean> = { ...defaults };
  if (incoming && typeof incoming === 'object' && !Array.isArray(incoming)) {
    for (const [key, val] of Object.entries(incoming as Record<string, unknown>)) {
      if (typeof val === 'boolean') {
        result[key] = val;
      }
    }
  }
  return result;
}

export function deepCloneDefaultSettings(): SystemSettings {
  return {
    ...DEFAULT_SETTINGS,
    startupApps: { ...(DEFAULT_SETTINGS.startupApps || {}) },
    bluetoothDevices: {
      ...DEFAULT_BLUETOOTH_DEVICES,
      ...(DEFAULT_SETTINGS.bluetoothDevices || {}),
    },
  };
}

export function mergeSavedSettings(raw: unknown): SystemSettings {
  const base = deepCloneDefaultSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }
  const input = raw as Partial<SystemSettings>;
  const merged: SystemSettings = {
    ...base,
    ...input,
    theme: input.theme === 'dark' ? 'dark' : 'light',
    taskbarAlignment: input.taskbarAlignment === 'left' ? 'left' : 'center',
    taskbarStyle: input.taskbarStyle === 'floating' ? 'floating' : 'edge',
    glassMaterial: input.glassMaterial === 'crystal' ? 'crystal' : 'mica',
    wallpaper: sanitizeWallpaperUrl(input.wallpaper, base.wallpaper),
    volume: clampNumber(input.volume, 0, 100, base.volume),
    brightness: clampNumber(input.brightness, 20, 100, base.brightness),
    scale: clampNumber(input.scale, 100, 175, base.scale),
    nightLightStrength: clampNumber(input.nightLightStrength, 0, 100, base.nightLightStrength ?? 50),
    mouseSpeed: clampNumber(input.mouseSpeed, 1, 20, base.mouseSpeed ?? 10),
    textSizeScale: clampNumber(input.textSizeScale, 100, 150, base.textSizeScale ?? 100),
    startupApps: mergeBooleanRecord(base.startupApps || {}, input.startupApps),
    bluetoothDevices: mergeBooleanRecord(
      base.bluetoothDevices || DEFAULT_BLUETOOTH_DEVICES,
      input.bluetoothDevices
    ),
  };
  return merged;
}

function resolveDefaultStorage(): StorageLike | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function saveSystemSettings(
  settings: SystemSettings,
  storage: StorageLike | null = resolveDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedSystemSettings(
  storage: StorageLike | null = resolveDefaultStorage()
): SystemSettings {
  const defaults = deepCloneDefaultSettings();
  if (!storage) return defaults;

  try {
    const saved = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!saved) {
      // Mark one-time legacy migrations as applied so future user choices are never overwritten
      storage.setItem(BLOOM_MIGRATION_KEY, '1');
      storage.setItem(ACRYLIC_MIGRATION_KEY, '1');
      return defaults;
    }

    const parsed = JSON.parse(saved);
    const merged = mergeSavedSettings(parsed);
    let dirty = false;

    if (storage.getItem(BLOOM_MIGRATION_KEY) !== '1') {
      if (merged.wallpaper === '/assets/win11_bloom_daylight_hd.jpg') {
        merged.wallpaper = '/assets/bloom_light.jpg';
        dirty = true;
      } else if (merged.wallpaper === '/assets/win11_bloom_midnight_hd.jpg') {
        merged.wallpaper = '/assets/bloom_dark.jpg';
        dirty = true;
      }
      storage.setItem(BLOOM_MIGRATION_KEY, '1');
    }

    if (storage.getItem(ACRYLIC_MIGRATION_KEY) !== '1') {
      merged.transparencyEnabled = true;
      merged.reduceBlur = false;
      if (merged.performancePreset === 'custom' && !merged.fpsBoost) {
        merged.performancePreset = 'balanced';
      }
      storage.setItem(ACRYLIC_MIGRATION_KEY, '1');
      dirty = true;
    }

    if (dirty) {
      saveSystemSettings(merged, storage);
    }

    return merged;
  } catch {
    return defaults;
  }
}

export function resetSystemSettingsToDefault(
  storage: StorageLike | null = resolveDefaultStorage()
): SystemSettings {
  const defaults = deepCloneDefaultSettings();
  if (storage) {
    try {
      storage.setItem(BLOOM_MIGRATION_KEY, '1');
      storage.setItem(ACRYLIC_MIGRATION_KEY, '1');
      storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(defaults));
    } catch {
      // Ignore storage quota errors
    }
  }
  return defaults;
}
