/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppId } from '../types';
import { APPS } from './constants';
import { reorderArrayItem } from './desktopLayout';

export const TASKBAR_PINS_STORAGE_KEY = 'win11_taskbar_order_v4';
export const TASKBAR_INVISIPROXY_MIGRATION_KEY = 'win11_taskbar_invisiproxy_v1';
export const TASKBAR_PINS_CHANGED_EVENT = 'win11-taskbar-pins-changed';

export type CustomAppPinId = `custom-app-${string}`;
export type TaskbarPinId = AppId | CustomAppPinId;

export const DEFAULT_PINNED_APP_IDS: TaskbarPinId[] = [
  'browser',
  'invisiproxy',
  'explorer',
  'store',
];

export function isCustomAppPinId(id: unknown): id is CustomAppPinId {
  return typeof id === 'string' && /^custom-app-[a-z0-9][a-z0-9_-]*$/i.test(id);
}

export function isValidTaskbarPinId(id: unknown): id is TaskbarPinId {
  if (typeof id !== 'string') return false;
  if (id in APPS) return true;
  return isCustomAppPinId(id);
}

export function getWindowPinId(win: { appId: AppId; params?: Record<string, any> }): TaskbarPinId {
  if (win.appId === 'webapp' && isCustomAppPinId(win.params?.customAppId)) {
    return win.params.customAppId;
  }
  return win.appId;
}

export function normalizePinnedAppIds(ids: unknown): TaskbarPinId[] {
  if (!Array.isArray(ids)) return [...DEFAULT_PINNED_APP_IDS];
  const seen = new Set<TaskbarPinId>();
  const valid: TaskbarPinId[] = [];
  for (const raw of ids) {
    if (isValidTaskbarPinId(raw)) {
      if (!seen.has(raw)) {
        seen.add(raw);
        valid.push(raw);
      }
    }
  }
  return valid;
}

export function migrateTaskbarPinsWithInvisiProxy(
  pins: TaskbarPinId[],
  alreadyMigrated: boolean
): { pins: TaskbarPinId[]; didMigrate: boolean } {
  if (alreadyMigrated || pins.includes('invisiproxy')) {
    return { pins, didMigrate: false };
  }
  const next = [...pins];
  const browserIdx = next.indexOf('browser');
  if (browserIdx >= 0) {
    next.splice(browserIdx + 1, 0, 'invisiproxy');
  } else {
    next.unshift('invisiproxy');
  }
  return { pins: next, didMigrate: true };
}

export function loadPinnedAppIds(): TaskbarPinId[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...DEFAULT_PINNED_APP_IDS];
  }
  try {
    const raw = localStorage.getItem(TASKBAR_PINS_STORAGE_KEY);
    if (!raw) {
      try {
        localStorage.setItem(TASKBAR_INVISIPROXY_MIGRATION_KEY, '1');
      } catch {}
      return [...DEFAULT_PINNED_APP_IDS];
    }
    const parsed = JSON.parse(raw);
    const valid = normalizePinnedAppIds(parsed);
    const alreadyMigrated = localStorage.getItem(TASKBAR_INVISIPROXY_MIGRATION_KEY) === '1';
    const { pins, didMigrate } = migrateTaskbarPinsWithInvisiProxy(valid, alreadyMigrated);
    if (!alreadyMigrated) {
      try {
        localStorage.setItem(TASKBAR_INVISIPROXY_MIGRATION_KEY, '1');
        if (didMigrate) {
          localStorage.setItem(TASKBAR_PINS_STORAGE_KEY, JSON.stringify(pins));
        }
      } catch {}
    }
    return pins;
  } catch {
    return [...DEFAULT_PINNED_APP_IDS];
  }
}

export function savePinnedAppIds(ids: TaskbarPinId[]): TaskbarPinId[] {
  const normalized = normalizePinnedAppIds(ids);
  if (typeof window !== 'undefined') {
    if (window.localStorage) {
      try {
        localStorage.setItem(TASKBAR_PINS_STORAGE_KEY, JSON.stringify(normalized));
      } catch {}
    }
    try {
      window.dispatchEvent(new CustomEvent(TASKBAR_PINS_CHANGED_EVENT, { detail: normalized }));
    } catch {}
  }
  return normalized;
}

export function pinAppToTaskbar(current: TaskbarPinId[], appId: TaskbarPinId): TaskbarPinId[] {
  if (!isValidTaskbarPinId(appId)) return current;
  if (current.includes(appId)) return current;
  return [...current, appId];
}

export function unpinAppFromTaskbar(current: TaskbarPinId[], appId: TaskbarPinId): TaskbarPinId[] {
  if (!current.includes(appId)) return current;
  return current.filter((id) => id !== appId);
}

export function toggleTaskbarPin(current: TaskbarPinId[], appId: TaskbarPinId): TaskbarPinId[] {
  return current.includes(appId)
    ? unpinAppFromTaskbar(current, appId)
    : pinAppToTaskbar(current, appId);
}

export function movePinnedAppOnTaskbar(current: TaskbarPinId[], fromIndex: number, toIndex: number): TaskbarPinId[] {
  return reorderArrayItem(current, fromIndex, toIndex);
}

export function partitionTaskbarApps(
  pinnedAppIds: TaskbarPinId[],
  openAppIds: TaskbarPinId[]
): { pinned: TaskbarPinId[]; unpinnedOpen: TaskbarPinId[]; all: TaskbarPinId[] } {
  const pinned = normalizePinnedAppIds(pinnedAppIds);
  const pinnedSet = new Set<TaskbarPinId>(pinned);
  const unpinnedOpen: TaskbarPinId[] = [];
  const seenOpen = new Set<TaskbarPinId>();
  for (const id of openAppIds) {
    if (!pinnedSet.has(id) && !seenOpen.has(id) && isValidTaskbarPinId(id)) {
      seenOpen.add(id);
      unpinnedOpen.push(id);
    }
  }
  return {
    pinned,
    unpinnedOpen,
    all: [...pinned, ...unpinnedOpen],
  };
}
