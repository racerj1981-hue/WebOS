/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SystemSettings } from '../types';
import { DEFAULT_SETTINGS } from './constants';

export const SETTINGS_STORAGE_KEY = 'win11_settings_v1';
const BLOOM_MIGRATION_KEY = 'win11_official_bloom_v1';
const ACRYLIC_MIGRATION_KEY = 'win11_acrylic_24h2_v1';
const WINDOW_NAME_PREFIX = '__WIN11_SETTINGS_V1__:';
const IDB_NAME = 'win11_os_settings_db';
const IDB_STORE = 'kv';
const MAX_LOCALSTORAGE_DATA_WALLPAPER_LEN = 240_000;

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
    textSizeScale: clampNumber(input.textSizeScale, 90, 150, base.textSizeScale ?? 100),
    startupApps: mergeBooleanRecord(base.startupApps || {}, input.startupApps),
    bluetoothDevices: mergeBooleanRecord(
      base.bluetoothDevices || DEFAULT_BLUETOOTH_DEVICES,
      input.bluetoothDevices
    ),
  };
  return merged;
}

/**
 * Safely resolves browser localStorage without ever throwing SecurityError in
 * restricted school Chromebook profiles or third-party iframes.
 */
export function resolveSafeLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Blocked by iframe sandbox or browser storage policy
  }
  return null;
}

function resolveSafeSessionStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Blocked by iframe sandbox or browser storage policy
  }
  return null;
}

function writeWindowNameBackup(serialized: string): boolean {
  try {
    if (typeof window === 'undefined') return false;
    // Keep window.name compact (skip multi-megabyte inline data wallpapers)
    if (serialized.length > 350_000) return false;
    window.name = `${WINDOW_NAME_PREFIX}${serialized}`;
    return true;
  } catch {
    return false;
  }
}

function readWindowNameBackup(): string | null {
  try {
    if (typeof window === 'undefined' || typeof window.name !== 'string') return null;
    if (!window.name.startsWith(WINDOW_NAME_PREFIX)) return null;
    return window.name.slice(WINDOW_NAME_PREFIX.length);
  } catch {
    return null;
  }
}

function buildCompactSettingsForQuota(settings: SystemSettings): SystemSettings {
  if (
    typeof settings.wallpaper === 'string' &&
    settings.wallpaper.startsWith('data:') &&
    settings.wallpaper.length > MAX_LOCALSTORAGE_DATA_WALLPAPER_LEN
  ) {
    return {
      ...settings,
      wallpaper: settings.theme === 'dark' ? '/assets/bloom_dark.jpg' : DEFAULT_SETTINGS.wallpaper,
    };
  }
  return settings;
}

function writeStorageWithQuotaFallback(storage: StorageLike, settings: SystemSettings): boolean {
  const fullJson = JSON.stringify(settings);
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, fullJson);
    return true;
  } catch {
    // Retry once without oversized inline data: wallpaper so all other settings still save!
    const compact = buildCompactSettingsForQuota(settings);
    if (compact !== settings) {
      try {
        storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(compact));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

function openSettingsIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
        resolve(null);
        return;
      }
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        } catch {
          // ignore upgrade errors
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSystemSettingsToIndexedDb(settings: SystemSettings): Promise<boolean> {
  const db = await openSettingsIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(JSON.stringify(settings), SETTINGS_STORAGE_KEY);
      tx.oncomplete = () => {
        try {
          db.close();
        } catch {}
        resolve(true);
      };
      tx.onerror = () => {
        try {
          db.close();
        } catch {}
        resolve(false);
      };
    } catch {
      try {
        db.close();
      } catch {}
      resolve(false);
    }
  });
}

export async function loadSavedSystemSettingsFromIndexedDb(): Promise<SystemSettings | null> {
  const db = await openSettingsIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(SETTINGS_STORAGE_KEY);
      req.onsuccess = () => {
        const raw = typeof req.result === 'string' ? req.result : null;
        try {
          db.close();
        } catch {}
        if (!raw) {
          resolve(null);
          return;
        }
        try {
          resolve(mergeSavedSettings(JSON.parse(raw)));
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => {
        try {
          db.close();
        } catch {}
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {}
      resolve(null);
    }
  });
}

export function hasSynchronouslySavedSettings(
  storage: StorageLike | null = resolveSafeLocalStorage()
): boolean {
  try {
    if (storage && storage.getItem(SETTINGS_STORAGE_KEY)) return true;
  } catch {
    // ignore
  }
  const session = resolveSafeSessionStorage();
  try {
    if (session && session.getItem(SETTINGS_STORAGE_KEY)) return true;
  } catch {
    // ignore
  }
  return Boolean(readWindowNameBackup());
}

export function saveSystemSettings(
  settings: SystemSettings,
  storage: StorageLike | null = resolveSafeLocalStorage()
): boolean {
  let saved = false;
  if (storage) {
    saved = writeStorageWithQuotaFallback(storage, settings);
  }

  // Mirror to sessionStorage, window.name, and IndexedDB when using browser default storage
  const isBrowserDefault = storage === null || storage === resolveSafeLocalStorage();
  if (isBrowserDefault) {
    const compact = buildCompactSettingsForQuota(settings);
    const compactJson = JSON.stringify(compact);
    const session = resolveSafeSessionStorage();
    if (session) {
      if (writeStorageWithQuotaFallback(session, compact)) {
        saved = true;
      }
    }
    if (writeWindowNameBackup(compactJson)) {
      saved = true;
    }
    void saveSystemSettingsToIndexedDb(settings);
  }

  return saved;
}

export function loadSavedSystemSettings(
  storage: StorageLike | null = resolveSafeLocalStorage()
): SystemSettings {
  const defaults = deepCloneDefaultSettings();

  let rawSaved: string | null = null;
  let activeStore: StorageLike | null = storage;

  if (storage) {
    try {
      rawSaved = storage.getItem(SETTINGS_STORAGE_KEY);
    } catch {
      rawSaved = null;
    }
  }

  // Fall back to sessionStorage or window.name if localStorage was blocked or empty
  const isBrowserDefault = storage === null || storage === resolveSafeLocalStorage();
  if (!rawSaved && isBrowserDefault) {
    const session = resolveSafeSessionStorage();
    if (session) {
      try {
        const fromSession = session.getItem(SETTINGS_STORAGE_KEY);
        if (fromSession) {
          rawSaved = fromSession;
          activeStore = session;
        }
      } catch {
        // ignore
      }
    }
    if (!rawSaved) {
      const fromWindowName = readWindowNameBackup();
      if (fromWindowName) {
        rawSaved = fromWindowName;
      }
    }
  }

  try {
    if (!rawSaved) {
      // Mark one-time legacy migrations as applied so future user choices are never overwritten
      try {
        storage?.setItem(BLOOM_MIGRATION_KEY, '1');
        storage?.setItem(ACRYLIC_MIGRATION_KEY, '1');
      } catch {
        // ignore storage errors
      }
      return defaults;
    }

    const parsed = JSON.parse(rawSaved);
    const merged = mergeSavedSettings(parsed);
    let dirty = false;

    if (activeStore) {
      try {
        if (activeStore.getItem(BLOOM_MIGRATION_KEY) !== '1') {
          if (merged.wallpaper === '/assets/win11_bloom_daylight_hd.jpg') {
            merged.wallpaper = '/assets/bloom_light.jpg';
            dirty = true;
          } else if (merged.wallpaper === '/assets/win11_bloom_midnight_hd.jpg') {
            merged.wallpaper = '/assets/bloom_dark.jpg';
            dirty = true;
          }
          activeStore.setItem(BLOOM_MIGRATION_KEY, '1');
        }

        if (activeStore.getItem(ACRYLIC_MIGRATION_KEY) !== '1') {
          merged.transparencyEnabled = true;
          merged.reduceBlur = false;
          if (merged.performancePreset === 'custom' && !merged.fpsBoost) {
            merged.performancePreset = 'balanced';
          }
          activeStore.setItem(ACRYLIC_MIGRATION_KEY, '1');
          dirty = true;
        }
      } catch {
        // ignore migration flag errors on restricted storage
      }
    }

    if (dirty && activeStore) {
      writeStorageWithQuotaFallback(activeStore, merged);
    }

    return merged;
  } catch {
    return defaults;
  }
}

export function resetSystemSettingsToDefault(
  storage: StorageLike | null = resolveSafeLocalStorage()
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
  const isBrowserDefault = storage === null || storage === resolveSafeLocalStorage();
  if (isBrowserDefault) {
    const session = resolveSafeSessionStorage();
    try {
      session?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(defaults));
    } catch {}
    writeWindowNameBackup(JSON.stringify(defaults));
    void saveSystemSettingsToIndexedDb(defaults);
  }
  return defaults;
}
