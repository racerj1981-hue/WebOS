/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DesktopShortcut } from '../types';
import { reorderArrayItem } from './desktopLayout';

export const START_PINNED_STORAGE_KEY = 'win11_start_pinned_v2';
export const START_INVISIPROXY_MIGRATION_KEY = 'win11_start_invisiproxy_v1';
export const START_PINS_CHANGED_EVENT = 'win11-start-pins-changed';
export const DESKTOP_USER_SHORTCUTS_STORAGE_KEY = 'win11_desktop_user_shortcuts_v1';
export const DESKTOP_USER_SHORTCUTS_CHANGED_EVENT = 'win11-desktop-user-shortcuts-changed';
export const START_PINS_PER_PAGE = 18;

/**
 * Authentic Windows 11 Start Menu 6×3 Pinned default lineup (all real working apps).
 */
export const DEFAULT_START_PINNED_NAMES: string[] = [
  'Google Chrome',
  'InvisiProxy LTS',
  'File Explorer',
  'Microsoft Store',
  'Photos',
  'Settings',
  'Calculator',
  'Clock',
  'Notepad',
  'Paint',
  'Snipping Tool',
  'Terminal',
  'Task Manager',
  'Sticky Notes',
  'OneDrive',
  'Clipboard',
  'PowerShell',
  'Blender 4.2',
  '3D Studio',
];

export function normalizeStartPinnedNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_START_PINNED_NAMES];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

export function migrateStartPinsWithInvisiProxy(
  names: string[],
  alreadyMigrated: boolean
): { names: string[]; didMigrate: boolean } {
  if (alreadyMigrated || names.includes('InvisiProxy LTS')) {
    return { names, didMigrate: false };
  }
  const next = [...names];
  const chromeIdx = next.indexOf('Google Chrome');
  if (chromeIdx >= 0) {
    next.splice(chromeIdx + 1, 0, 'InvisiProxy LTS');
  } else {
    next.unshift('InvisiProxy LTS');
  }
  return { names: next, didMigrate: true };
}

export function loadStartPinnedNames(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...DEFAULT_START_PINNED_NAMES];
  }
  try {
    const raw = localStorage.getItem(START_PINNED_STORAGE_KEY);
    if (!raw) {
      try {
        localStorage.setItem(START_INVISIPROXY_MIGRATION_KEY, '1');
      } catch {}
      return [...DEFAULT_START_PINNED_NAMES];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_START_PINNED_NAMES];
    const normalized = normalizeStartPinnedNames(parsed);
    const alreadyMigrated = localStorage.getItem(START_INVISIPROXY_MIGRATION_KEY) === '1';
    const { names, didMigrate } = migrateStartPinsWithInvisiProxy(normalized, alreadyMigrated);
    if (!alreadyMigrated) {
      try {
        localStorage.setItem(START_INVISIPROXY_MIGRATION_KEY, '1');
        if (didMigrate) {
          localStorage.setItem(START_PINNED_STORAGE_KEY, JSON.stringify(names));
        }
      } catch {}
    }
    return names;
  } catch {
    return [...DEFAULT_START_PINNED_NAMES];
  }
}

export function saveStartPinnedNames(names: string[]): string[] {
  const normalized = normalizeStartPinnedNames(names);
  if (typeof window !== 'undefined') {
    if (window.localStorage) {
      try {
        localStorage.setItem(START_PINNED_STORAGE_KEY, JSON.stringify(normalized));
      } catch {}
    }
    try {
      window.dispatchEvent(new CustomEvent(START_PINS_CHANGED_EVENT, { detail: normalized }));
    } catch {}
  }
  return normalized;
}

export function pinAppToStart(current: string[], appName: string): string[] {
  const clean = appName.trim();
  if (!clean || current.includes(clean)) return current;
  return [...current, clean];
}

export function unpinAppFromStart(current: string[], appName: string): string[] {
  if (!current.includes(appName)) return current;
  return current.filter((n) => n !== appName);
}

export function moveStartPinToTop(current: string[], appName: string): string[] {
  const idx = current.indexOf(appName);
  if (idx <= 0) return current;
  return reorderArrayItem(current, idx, 0);
}

export function paginateStartPinnedApps<T>(
  items: T[],
  pageIndex: number,
  pageSize = START_PINS_PER_PAGE
): { pageItems: T[]; pageCount: number; clampedPage: number } {
  const safeSize = Math.max(1, pageSize);
  const pageCount = Math.max(1, Math.ceil(items.length / safeSize));
  const clampedPage = Math.max(0, Math.min(pageCount - 1, Math.floor(pageIndex)));
  const start = clampedPage * safeSize;
  return {
    pageItems: items.slice(start, start + safeSize),
    pageCount,
    clampedPage,
  };
}

/**
 * Real Windows 11 Explorer draws a shortcut arrow badge in the bottom-left corner
 * of desktop app shortcuts (Chrome, Store apps, user-created app shortcuts), while
 * native shell namespace icons (Recycle Bin, This PC) and real files (.txt) do not.
 */
export function shouldShowDesktopShortcutArrow(shortcut: Pick<DesktopShortcut, 'id' | 'targetFilePath' | 'targetFolderId'>): boolean {
  if (shortcut.id === 'sc-recycle' || shortcut.id === 'sc-thispc') return false;
  if (shortcut.targetFilePath) return false;
  if (shortcut.targetFolderId && shortcut.id !== 'sc-onedrive') return false;
  return true;
}

export function loadUserDesktopShortcutIds(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(DESKTOP_USER_SHORTCUTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)));
  } catch {
    return [];
  }
}

export function saveUserDesktopShortcutIds(ids: string[]): string[] {
  const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0)));
  if (typeof window !== 'undefined') {
    if (window.localStorage) {
      try {
        localStorage.setItem(DESKTOP_USER_SHORTCUTS_STORAGE_KEY, JSON.stringify(unique));
      } catch {}
    }
    try {
      window.dispatchEvent(new CustomEvent(DESKTOP_USER_SHORTCUTS_CHANGED_EVENT, { detail: unique }));
    } catch {}
  }
  return unique;
}

export function toggleUserDesktopShortcutId(current: string[], managedAppId: string): string[] {
  const clean = managedAppId.trim();
  if (!clean) return current;
  return current.includes(clean)
    ? current.filter((id) => id !== clean)
    : [...current, clean];
}
