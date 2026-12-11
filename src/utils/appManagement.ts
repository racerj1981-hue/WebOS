/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppId, DesktopShortcut } from '../types';
import { DEFAULT_DESKTOP_SHORTCUTS } from './constants';

export const INSTALLED_APPS_STORAGE_KEY = 'win11_installed_apps_v1';

export type InstalledAppsMap = Record<string, boolean>;

export interface ManagedAppCatalogEntry {
  id: string;
  name: string;
  publisher: string;
  version: string;
  size: string;
  sizeBytes: number;
  iconName: string;
  shortcutId?: string;
  appId: AppId;
  launchParams?: Record<string, any>;
  isBuiltIn: boolean;
  defaultInstalled: boolean;
  isStoreApp?: boolean;
  category?: string;
  rating?: number;
  description?: string;
}

export const BUILT_IN_PROTECTED_SHORTCUT_IDS = new Set<string>([
  'sc-recycle',
  'sc-explorer',
  'sc-browser',
  'sc-cmd',
  'sc-settings',
  'sc-notepad',
  'sc-calc',
  'sc-taskmgr',
  'sc-store',
  'sc-paint',
  'sc-photos',
  'sc-clock',
  'sc-stickynotes',
  'sc-chat',
]);

export const BUILT_IN_PROTECTED_APP_IDS = new Set<string>([
  'explorer',
  'browser',
  'cmd',
  'settings',
  'notepad',
  'calc',
  'taskmgr',
  'store',
  'paint',
  'photos',
  'clock',
  'stickynotes',
  'chat',
]);

export const MANAGED_APP_CATALOG: ManagedAppCatalogEntry[] = [
  // Built-in Windows 11 apps (cannot be uninstalled)
  {
    id: 'explorer',
    name: 'File Explorer',
    publisher: 'Microsoft Corporation',
    version: '11.0.22631',
    size: '124 MB',
    sizeBytes: 124 * 1024 * 1024,
    iconName: 'explorer',
    shortcutId: 'sc-explorer',
    appId: 'explorer',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'browser',
    name: 'Google Chrome',
    publisher: 'Google LLC',
    version: '124.0.6367',
    size: '210 MB',
    sizeBytes: 210 * 1024 * 1024,
    iconName: 'chrome',
    shortcutId: 'sc-browser',
    appId: 'browser',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'taskmgr',
    name: 'Task Manager',
    publisher: 'Microsoft Corporation',
    version: '11.0.22631',
    size: '28 MB',
    sizeBytes: 28 * 1024 * 1024,
    iconName: 'taskmgr',
    shortcutId: 'sc-taskmgr',
    appId: 'taskmgr',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'recycle',
    name: 'Recycle Bin',
    publisher: 'Microsoft Corporation',
    version: '11.0.22631',
    size: 'System',
    sizeBytes: 0,
    iconName: 'recycle',
    shortcutId: 'sc-recycle',
    appId: 'explorer',
    launchParams: { initialFolderId: 'recyclebin' },
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'cmd',
    name: 'Command Prompt',
    publisher: 'Microsoft Corporation',
    version: '1.19.10573',
    size: '48 MB',
    sizeBytes: 48 * 1024 * 1024,
    iconName: 'terminal',
    shortcutId: 'sc-cmd',
    appId: 'cmd',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'settings',
    name: 'Settings',
    publisher: 'Microsoft Corporation',
    version: '11.0.22631',
    size: '36 MB',
    sizeBytes: 36 * 1024 * 1024,
    iconName: 'settings',
    shortcutId: 'sc-settings',
    appId: 'settings',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'notepad',
    name: 'Notepad',
    publisher: 'Microsoft Corporation',
    version: '11.2401.25',
    size: '12 MB',
    sizeBytes: 12 * 1024 * 1024,
    iconName: 'notepad',
    shortcutId: 'sc-notepad',
    appId: 'notepad',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'calc',
    name: 'Calculator',
    publisher: 'Microsoft Corporation',
    version: '11.2311.0',
    size: '18 MB',
    sizeBytes: 18 * 1024 * 1024,
    iconName: 'calc',
    shortcutId: 'sc-calc',
    appId: 'calc',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'store',
    name: 'Microsoft Store',
    publisher: 'Microsoft Corporation',
    version: '22403.1401.0',
    size: '74 MB',
    sizeBytes: 74 * 1024 * 1024,
    iconName: 'store',
    shortcutId: 'sc-store',
    appId: 'store',
    isBuiltIn: true,
    defaultInstalled: true,
  },
  {
    id: 'paint',
    name: 'Paint',
    publisher: 'Microsoft Corporation',
    version: '11.2410.42',
    size: '42 MB',
    sizeBytes: 42 * 1024 * 1024,
    iconName: 'paint',
    shortcutId: 'sc-paint',
    appId: 'paint',
    isBuiltIn: true,
    defaultInstalled: true,
    isStoreApp: true,
    category: 'Creativity',
    rating: 4.7,
    description: 'Modern Windows 11 drawing studio with brushes, shapes, flood fill, and PNG export.',
  },
  {
    id: 'photos',
    name: 'Photos',
    publisher: 'Microsoft Corporation',
    version: '2024.11100.14001',
    size: '68 MB',
    sizeBytes: 68 * 1024 * 1024,
    iconName: 'photos',
    shortcutId: 'sc-photos',
    appId: 'photos',
    isBuiltIn: true,
    defaultInstalled: true,
    category: 'Creativity',
    rating: 4.6,
    description: 'View, organize, enhance, and set wallpapers from your Windows 11 photo library.',
  },
  {
    id: 'clock',
    name: 'Clock',
    publisher: 'Microsoft Corporation',
    version: '11.2408.9.0',
    size: '24 MB',
    sizeBytes: 24 * 1024 * 1024,
    iconName: 'clock',
    shortcutId: 'sc-clock',
    appId: 'clock',
    isBuiltIn: true,
    defaultInstalled: true,
    category: 'Productivity',
    rating: 4.8,
    description: 'Focus sessions, multi-timers, alarms, precision stopwatch, and world clock.',
  },
  {
    id: 'stickynotes',
    name: 'Sticky Notes',
    publisher: 'Microsoft Corporation',
    version: '6.1.4.0',
    size: '21 MB',
    sizeBytes: 21 * 1024 * 1024,
    iconName: 'stickynotes',
    shortcutId: 'sc-stickynotes',
    appId: 'stickynotes',
    isBuiltIn: true,
    defaultInstalled: true,
    category: 'Productivity',
    rating: 4.7,
    description: 'Quick persistent notes with checklists, color themes, and instant search.',
  },
  {
    id: 'chat',
    name: 'Local Chat',
    publisher: 'Local Multi-User Messaging',
    version: '1.0.0',
    size: '16 MB',
    sizeBytes: 16 * 1024 * 1024,
    iconName: 'chat',
    shortcutId: 'sc-chat',
    appId: 'chat',
    isBuiltIn: true,
    defaultInstalled: true,
    category: 'Productivity',
    rating: 4.9,
    description: 'Real-time local messaging with username and password sign-in, channels, and direct messages.',
  },

  // Uninstallable optional apps (pre-installed on Desktop & Start, re-downloadable via Microsoft Store)
  {
    id: 'blender',
    name: 'Blender 4.2',
    publisher: 'Blender Foundation',
    version: '4.2.3 LTS',
    size: '184 MB',
    sizeBytes: 184 * 1024 * 1024,
    iconName: 'blender',
    shortcutId: 'sc-blender',
    appId: 'blender',
    isBuiltIn: false,
    defaultInstalled: true,
    isStoreApp: true,
    category: 'Creativity & 3D',
    rating: 4.9,
    description: 'Open-source 3D creation suite for modeling, sculpting, animation, and rendering.',
  },
  {
    id: 'three3d',
    name: '3D Studio',
    publisher: 'Fluent 3D Workspace',
    version: '3.4.1',
    size: '92 MB',
    sizeBytes: 92 * 1024 * 1024,
    iconName: 'threed',
    shortcutId: 'sc-three3d',
    appId: 'three3d',
    isBuiltIn: false,
    defaultInstalled: true,
    isStoreApp: true,
    category: 'Creativity & 3D',
    rating: 4.7,
    description: 'Interactive 3D viewer and shader inspection workspace for Windows 11.',
  },
  {
    id: 'onedrive',
    name: 'OneDrive',
    publisher: 'Microsoft Corporation',
    version: '24.045.0303',
    size: '64 MB',
    sizeBytes: 64 * 1024 * 1024,
    iconName: 'onedrive',
    shortcutId: 'sc-onedrive',
    appId: 'explorer',
    launchParams: { initialFolderId: 'onedrive' },
    isBuiltIn: false,
    defaultInstalled: true,
    isStoreApp: true,
    category: 'Productivity',
    rating: 4.6,
    description: 'Cloud file sync and personal vault integrated directly into File Explorer.',
  },
  {
    id: 'welcome',
    name: 'Welcome.txt',
    publisher: 'Windows Desktop Item',
    version: '1.0',
    size: '1 KB',
    sizeBytes: 1024,
    iconName: 'file-text',
    shortcutId: 'sc-welcome',
    appId: 'notepad',
    launchParams: { filePath: 'C:\\Users\\User\\Desktop\\Welcome to Windows 11.txt' },
    isBuiltIn: false,
    defaultInstalled: true,
  },

  // Installable / Uninstallable Microsoft Store apps
  {
    id: 'spotify',
    name: 'Spotify Music',
    publisher: 'Spotify AB',
    version: '1.2.48',
    size: '145 MB',
    sizeBytes: 145 * 1024 * 1024,
    iconName: 'spotify',
    shortcutId: 'sc-spotify',
    appId: 'browser',
    launchParams: { url: 'https://open.spotify.com' },
    isBuiltIn: false,
    defaultInstalled: false,
    isStoreApp: true,
    category: 'Music & Audio',
    rating: 4.8,
    description: 'Stream millions of songs and podcasts on your desktop.',
  },
  {
    id: 'vscode',
    name: 'Visual Studio Code',
    publisher: 'Microsoft Corporation',
    version: '1.95.2',
    size: '268 MB',
    sizeBytes: 268 * 1024 * 1024,
    iconName: 'vscode',
    shortcutId: 'sc-vscode',
    appId: 'browser',
    launchParams: { url: 'https://vscode.dev' },
    isBuiltIn: false,
    defaultInstalled: false,
    isStoreApp: true,
    category: 'Developer Tools',
    rating: 4.9,
    description: 'Code editing redefined. Build modern web and cloud applications.',
  },
  {
    id: 'solitaire',
    name: 'Solitaire Collection',
    publisher: 'Xbox Game Studios',
    version: '4.19.6040',
    size: '54 MB',
    sizeBytes: 54 * 1024 * 1024,
    iconName: 'solitaire',
    shortcutId: 'sc-solitaire',
    appId: 'browser',
    launchParams: { url: 'https://www.google.com/logos/fnbx/solitaire/standalone.html' },
    isBuiltIn: false,
    defaultInstalled: false,
    isStoreApp: true,
    category: 'Games',
    rating: 4.7,
    description: 'Classic puzzle and card collection built for Windows 11.',
  },
];

export function getDefaultInstalledAppsMap(): InstalledAppsMap {
  const map: InstalledAppsMap = {};
  for (const entry of MANAGED_APP_CATALOG) {
    map[entry.id] = entry.defaultInstalled;
  }
  return map;
}

export function loadInstalledApps(): InstalledAppsMap {
  const defaults = getDefaultInstalledAppsMap();
  if (typeof window === 'undefined' || !window.localStorage) return defaults;
  try {
    const raw = localStorage.getItem(INSTALLED_APPS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    const merged: InstalledAppsMap = { ...defaults, ...parsed };
    // Never allow built-in protected apps to be marked uninstalled
    for (const entry of MANAGED_APP_CATALOG) {
      if (entry.isBuiltIn) {
        merged[entry.id] = true;
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveInstalledApps(next: InstalledAppsMap): InstalledAppsMap {
  const normalized: InstalledAppsMap = { ...getDefaultInstalledAppsMap(), ...next };
  for (const entry of MANAGED_APP_CATALOG) {
    if (entry.isBuiltIn) normalized[entry.id] = true;
  }
  if (typeof window !== 'undefined') {
    if (window.localStorage) {
      try {
        localStorage.setItem(INSTALLED_APPS_STORAGE_KEY, JSON.stringify(normalized));
      } catch {}
    }
    try {
      window.dispatchEvent(new CustomEvent('win11-apps-changed', { detail: normalized }));
    } catch {}
  }
  return normalized;
}

export function setManagedAppInstalled(appKey: string, installed: boolean): InstalledAppsMap {
  const entry = findManagedAppById(appKey);
  const current = loadInstalledApps();
  if (!entry || entry.isBuiltIn) return current;
  return saveInstalledApps({ ...current, [entry.id]: installed });
}

export function findManagedAppById(id: string): ManagedAppCatalogEntry | undefined {
  return MANAGED_APP_CATALOG.find((a) => a.id === id || a.shortcutId === id);
}

export function isCustomDownloadedAppId(idOrShortcutId: string): boolean {
  return idOrShortcutId.startsWith('custom-app-') || idOrShortcutId.startsWith('sc-custom-app-');
}

export function extractCustomAppId(idOrShortcutId: string): string | null {
  if (idOrShortcutId.startsWith('sc-custom-app-')) {
    return idOrShortcutId.slice(3);
  }
  if (idOrShortcutId.startsWith('custom-app-')) {
    return idOrShortcutId;
  }
  return null;
}

export function isAppBuiltInProtected(idOrShortcutId: string): boolean {
  if (isCustomDownloadedAppId(idOrShortcutId)) return false;
  if (BUILT_IN_PROTECTED_SHORTCUT_IDS.has(idOrShortcutId)) return true;
  if (BUILT_IN_PROTECTED_APP_IDS.has(idOrShortcutId)) return true;
  const entry = findManagedAppById(idOrShortcutId);
  return entry ? entry.isBuiltIn : false;
}

export function isAppInstalled(installedApps: InstalledAppsMap, idOrShortcutId: string): boolean {
  if (isAppBuiltInProtected(idOrShortcutId)) return true;
  const entry = findManagedAppById(idOrShortcutId);
  if (!entry) return true;
  return Boolean(installedApps[entry.id]);
}

export function getManagedAppIdForShortcut(shortcutId: string): string | null {
  const entry = MANAGED_APP_CATALOG.find((a) => a.shortcutId === shortcutId);
  return entry ? entry.id : null;
}

export function canUninstallShortcut(shortcutId: string): boolean {
  if (BUILT_IN_PROTECTED_SHORTCUT_IDS.has(shortcutId)) return false;
  if (isCustomDownloadedAppId(shortcutId)) return true;
  const entry = MANAGED_APP_CATALOG.find((a) => a.shortcutId === shortcutId);
  return Boolean(entry && !entry.isBuiltIn);
}

export function getStoreCatalogEntries(): ManagedAppCatalogEntry[] {
  return MANAGED_APP_CATALOG.filter((entry) => entry.isStoreApp);
}

export function getStoreShortcuts(): DesktopShortcut[] {
  return getStoreCatalogEntries().map((entry) => ({
    id: entry.shortcutId || `sc-${entry.id}`,
    appId: entry.appId,
    name: entry.name,
    iconName: entry.iconName,
    ...(entry.launchParams?.url ? { launchUrl: entry.launchParams.url } : {}),
  }));
}

export function getVisibleDesktopShortcuts(
  installedApps: InstalledAppsMap,
  userDesktopShortcutIds: string[] = []
): DesktopShortcut[] {
  const seenIds = new Set<string>();
  const visible: DesktopShortcut[] = [];

  for (const sc of DEFAULT_DESKTOP_SHORTCUTS) {
    if (seenIds.has(sc.id)) continue;
    if (!BUILT_IN_PROTECTED_SHORTCUT_IDS.has(sc.id)) {
      const entry = findManagedAppById(sc.id);
      if (entry && !installedApps[entry.id]) continue;
    }
    seenIds.add(sc.id);
    visible.push(sc);
  }

  // Optional Store apps installed by the user (e.g. Spotify, VS Code, Solitaire) appear on Desktop
  for (const entry of MANAGED_APP_CATALOG) {
    if (!entry.isStoreApp || entry.defaultInstalled || !installedApps[entry.id]) continue;
    const scId = entry.shortcutId || `sc-${entry.id}`;
    if (seenIds.has(scId)) continue;
    seenIds.add(scId);
    visible.push({
      id: scId,
      appId: entry.appId,
      name: entry.name,
      iconName: entry.iconName,
      ...(entry.launchParams?.url ? { launchUrl: entry.launchParams.url } : {}),
      ...(entry.launchParams?.initialFolderId ? { targetFolderId: entry.launchParams.initialFolderId } : {}),
      ...(entry.launchParams?.filePath ? { targetFilePath: entry.launchParams.filePath } : {}),
    });
  }

  // Explicit desktop shortcuts added by the user from Start Menu
  for (const rawId of userDesktopShortcutIds) {
    const entry = findManagedAppById(rawId);
    if (!entry) continue;
    if (!entry.isBuiltIn && !installedApps[entry.id]) continue;
    const scId = entry.shortcutId || `sc-${entry.id}`;
    if (seenIds.has(scId)) continue;
    seenIds.add(scId);
    visible.push({
      id: scId,
      appId: entry.appId,
      name: entry.name,
      iconName: entry.iconName,
      ...(entry.launchParams?.url ? { launchUrl: entry.launchParams.url } : {}),
      ...(entry.launchParams?.initialFolderId ? { targetFolderId: entry.launchParams.initialFolderId } : {}),
      ...(entry.launchParams?.filePath ? { targetFilePath: entry.launchParams.filePath } : {}),
    });
  }

  return visible;
}
