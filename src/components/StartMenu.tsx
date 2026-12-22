/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Search, ChevronRight, Power, Lock, RotateCcw, 
  Moon, LogOut, ArrowLeft, Trash2, Shield, FolderOpen,
  Pin, PinOff, ArrowUpToLine, Monitor, Settings, X
} from 'lucide-react';
import { AppId } from '../types';
import { renderAppIcon, FluentFolderIcon, FluentFileIcon } from './Win11Icons';
import { VirtualFileSystem, FSItem } from '../utils/fileSystem';
import { reorderArrayItem } from '../utils/desktopLayout';
import {
  WIN11_PIN_SWAP_MOTION,
  applyRubberBandClamp,
  computeStartGridSwapTargetIndex,
} from '../utils/pinnedSwapPhysics';
import { DEFAULT_DESKTOP_SHORTCUTS, APPS } from '../utils/constants';
import {
  formatWin11RelativeTime,
  loadCustomShortcutNames,
  resolveShortcutName,
  searchStartSettings,
} from '../utils/win11Features';
import {
  TASKBAR_PINS_CHANGED_EVENT,
  TaskbarPinId,
  isCustomAppPinId,
  loadPinnedAppIds,
  savePinnedAppIds,
  toggleTaskbarPin,
} from '../utils/taskbarPins';
import {
  DESKTOP_USER_SHORTCUTS_CHANGED_EVENT,
  START_PINS_CHANGED_EVENT,
  START_PINS_PER_PAGE,
  loadStartPinnedNames,
  loadUserDesktopShortcutIds,
  moveStartPinToTop,
  paginateStartPinnedApps,
  pinAppToStart,
  saveStartPinnedNames,
  saveUserDesktopShortcutIds,
  toggleUserDesktopShortcutId,
  unpinAppFromStart,
} from '../utils/startMenuPins';
import {
  InstalledAppsMap,
  MANAGED_APP_CATALOG,
  loadInstalledApps,
  isAppInstalled,
  isAppBuiltInProtected,
} from '../utils/appManagement';
import {
  CustomInstalledApp,
  CUSTOM_APPS_CHANGED_EVENT,
  loadCustomInstalledApps,
  getCustomAppIconName,
} from '../utils/downloadedApps';
import { handleFluentRevealMove } from '../utils/fluentHover';

interface StartMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchApp: (appId: AppId, params?: Record<string, any>) => void;
  onOpenFile: (file: FSItem) => void;
  onPowerAction: (action: 'sleep' | 'shutdown' | 'restart' | 'lock') => void;
  onOpenSnipping?: () => void;
  onOpenClipboard?: () => void;
  fs: VirtualFileSystem;
  isDark?: boolean;
  installedApps?: InstalledAppsMap;
  onUninstallApp?: (appKey: string) => boolean;
  pinnedAppIds?: TaskbarPinId[];
  onTogglePinApp?: (appId: TaskbarPinId) => void;
  accountName?: string;
  alignment?: 'center' | 'left';
}

export const StartMenu: React.FC<StartMenuProps> = ({
  isOpen,
  onClose,
  onLaunchApp,
  onOpenFile,
  onPowerAction,
  onOpenSnipping,
  onOpenClipboard,
  fs,
  isDark = false,
  installedApps,
  onUninstallApp,
  pinnedAppIds,
  onTogglePinApp,
  accountName = 'User',
  alignment = 'center',
}) => {
  const [rendered, setRendered] = useState<boolean>(isOpen);
  const [isClosing, setIsClosing] = useState<boolean>(false);
  const closeAnimTimerRef = useRef<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'pinned' | 'all'>('pinned');
  const [showPowerMenu, setShowPowerMenu] = useState<boolean>(false);
  const [showUserMenu, setShowUserMenu] = useState<boolean>(false);
  const [localPinnedIds, setLocalPinnedIds] = useState<TaskbarPinId[]>(() => pinnedAppIds ?? loadPinnedAppIds());
  const [appContextMenu, setAppContextMenu] = useState<{
    x: number;
    y: number;
    name: string;
    canonicalName: string;
    managedId?: string;
    appId: AppId;
    url?: string;
    customAction?: 'snipping' | 'clipboard';
    launchParams?: Record<string, any>;
  } | null>(null);
  const [pinnedPage, setPinnedPage] = useState<number>(0);
  const [userDesktopShortcutIds, setUserDesktopShortcutIds] = useState<string[]>(() =>
    loadUserDesktopShortcutIds()
  );
  const [draggedPinnedName, setDraggedPinnedName] = useState<string | null>(null);
  const [pressingPinnedName, setPressingPinnedName] = useState<string | null>(null);
  const [settlingPinnedName, setSettlingPinnedName] = useState<string | null>(null);
  const [floatingTile, setFloatingTile] = useState<{
    name: string;
    icon: string;
    displayName: string;
    width: number;
    height: number;
  } | null>(null);
  const tileRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const floatingTileRef = useRef<HTMLDivElement | null>(null);
  const floatingPosRef = useRef<{ left: number; top: number }>({ left: 0, top: 0 });
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const prevTileRectsRef = useRef<Record<string, { left: number; top: number }>>({});
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressStartClickRef = useRef<boolean>(false);
  const [customNames, setCustomNames] = useState<Record<string, string>>(() => loadCustomShortcutNames());
  const [customInstalledApps, setCustomInstalledApps] = useState<CustomInstalledApp[]>(() =>
    loadCustomInstalledApps()
  );

  useEffect(() => {
    const syncCustomApps = () => setCustomInstalledApps(loadCustomInstalledApps());
    window.addEventListener(CUSTOM_APPS_CHANGED_EVENT, syncCustomApps);
    window.addEventListener('storage', syncCustomApps);
    return () => {
      window.removeEventListener(CUSTOM_APPS_CHANGED_EVENT, syncCustomApps);
      window.removeEventListener('storage', syncCustomApps);
    };
  }, []);

  useEffect(() => {
    if (pinnedAppIds) {
      setLocalPinnedIds(pinnedAppIds);
    }
  }, [pinnedAppIds]);

  useEffect(() => {
    const syncPins = () => {
      if (!pinnedAppIds) setLocalPinnedIds(loadPinnedAppIds());
    };
    window.addEventListener(TASKBAR_PINS_CHANGED_EVENT, syncPins);
    return () => window.removeEventListener(TASKBAR_PINS_CHANGED_EVENT, syncPins);
  }, [pinnedAppIds]);

  const effectivePinnedIds = pinnedAppIds ?? localPinnedIds;

  const handleTogglePinToTaskbar = (appId: TaskbarPinId) => {
    if (onTogglePinApp) {
      onTogglePinApp(appId);
    } else {
      const next = savePinnedAppIds(toggleTaskbarPin(effectivePinnedIds, appId));
      setLocalPinnedIds(next);
    }
  };

  useEffect(() => {
    const syncNames = () => setCustomNames(loadCustomShortcutNames());
    window.addEventListener('win11-shortcut-names-changed', syncNames);
    window.addEventListener('storage', syncNames);
    return () => {
      window.removeEventListener('win11-shortcut-names-changed', syncNames);
      window.removeEventListener('storage', syncNames);
    };
  }, []);

  useEffect(() => {
    const syncDesktopShortcuts = () => setUserDesktopShortcutIds(loadUserDesktopShortcutIds());
    window.addEventListener(DESKTOP_USER_SHORTCUTS_CHANGED_EVENT, syncDesktopShortcuts);
    window.addEventListener('storage', syncDesktopShortcuts);
    return () => {
      window.removeEventListener(DESKTOP_USER_SHORTCUTS_CHANGED_EVENT, syncDesktopShortcuts);
      window.removeEventListener('storage', syncDesktopShortcuts);
    };
  }, []);

  useEffect(() => {
    if (closeAnimTimerRef.current) {
      window.clearTimeout(closeAnimTimerRef.current);
      closeAnimTimerRef.current = null;
    }
    if (isOpen) {
      setRendered(true);
      setIsClosing(false);
      return;
    }

    setAppContextMenu(null);
    setPinnedPage(0);
    setSearchQuery('');
    setViewMode('pinned');
    setShowPowerMenu(false);
    setShowUserMenu(false);
    dragCleanupRef.current?.();

    const animationsDisabled =
      typeof document !== 'undefined' &&
      (document.documentElement.dataset.animations === 'false' ||
        document.documentElement.dataset.reduceAnimations === 'true' ||
        document.documentElement.dataset.fpsBoost === 'true');

    if (!rendered || animationsDisabled) {
      setIsClosing(false);
      setRendered(false);
      return;
    }

    setIsClosing(true);
    closeAnimTimerRef.current = window.setTimeout(() => {
      setIsClosing(false);
      setRendered(false);
      closeAnimTimerRef.current = null;
    }, 135);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      if (closeAnimTimerRef.current) window.clearTimeout(closeAnimTimerRef.current);
      delete document.documentElement.dataset.draggingPinned;
      delete document.documentElement.dataset.draggingActive;
    };
  }, []);

  const effectiveInstalledApps = installedApps ?? loadInstalledApps();

  const getDisplayAppName = (app: { name: string; appId: AppId; url?: string; customAction?: string; managedId?: string }) => {
    if (app.url || app.customAction) return app.name;
    if (app.managedId) {
      const entry = MANAGED_APP_CATALOG.find((e) => e.id === app.managedId);
      if (entry?.shortcutId) return resolveShortcutName(entry.shortcutId, app.name, customNames);
    }
    const sc = DEFAULT_DESKTOP_SHORTCUTS.find((s) => s.appId === app.appId && !s.targetFolderId && !s.targetFilePath);
    return sc ? resolveShortcutName(sc.id, app.name, customNames) : app.name;
  };

  type StartAppTile = {
    name: string;
    appId: AppId;
    icon: string;
    managedId?: string;
    url?: string;
    customAction?: 'snipping' | 'clipboard';
    launchParams?: Record<string, any>;
  };

  const baseKnownApps: StartAppTile[] = [
    { name: 'Google Chrome', appId: 'browser', icon: 'chrome', managedId: 'browser' },
    { name: 'File Explorer', appId: 'explorer', icon: 'explorer', managedId: 'explorer' },
    { name: 'Microsoft Store', appId: 'store', icon: 'store', managedId: 'store' },
    { name: 'Photos', appId: 'photos', icon: 'photos', managedId: 'photos' },
    { name: 'Settings', appId: 'settings', icon: 'settings', managedId: 'settings' },
    { name: 'Calculator', appId: 'calc', icon: 'calc', managedId: 'calc' },
    { name: 'Clock', appId: 'clock', icon: 'clock', managedId: 'clock' },
    { name: 'Notepad', appId: 'notepad', icon: 'notepad', managedId: 'notepad' },
    { name: 'Paint', appId: 'paint', icon: 'paint', managedId: 'paint' },
    { name: 'Snipping Tool', appId: 'explorer', icon: 'snipping', customAction: 'snipping' },
    { name: 'Terminal', appId: 'cmd', icon: 'terminal', managedId: 'cmd' },
    { name: 'Task Manager', appId: 'taskmgr', icon: 'taskmgr', managedId: 'taskmgr' },
    { name: 'Sticky Notes', appId: 'stickynotes', icon: 'stickynotes', managedId: 'stickynotes' },
    { name: 'Local Chat', appId: 'chat', icon: 'chat', managedId: 'chat' },
    { name: 'OneDrive', appId: 'explorer', icon: 'onedrive', managedId: 'onedrive', launchParams: { initialFolderId: 'onedrive' } },
    { name: 'Clipboard', appId: 'notepad', icon: 'clipboard', customAction: 'clipboard' },
    { name: 'PowerShell', appId: 'cmd', icon: 'powershell', managedId: 'cmd', launchParams: { initialShell: 'powershell' } },
    { name: 'Blender 4.2', appId: 'blender', icon: 'blender', managedId: 'blender' },
    { name: '3D Studio', appId: 'three3d', icon: 'threed', managedId: 'three3d' },
    { name: 'Command Prompt', appId: 'cmd', icon: 'terminal', managedId: 'cmd' },
  ];

  const baseManagedIds = new Set(
    baseKnownApps.map((a) => a.managedId).filter((id): id is string => Boolean(id))
  );

  const installedStoreTiles: StartAppTile[] = MANAGED_APP_CATALOG.filter(
    (entry) =>
      entry.isStoreApp &&
      !baseManagedIds.has(entry.id) &&
      isAppInstalled(effectiveInstalledApps, entry.id)
  ).map((entry) => ({
    name: entry.name,
    appId: entry.appId,
    icon: entry.iconName,
    managedId: entry.id,
    url: entry.launchParams?.url,
    launchParams: entry.launchParams,
  }));

  const customAppTiles: StartAppTile[] = customInstalledApps.map((app) => {
    const iconName = getCustomAppIconName(app);
    return {
      name: app.name,
      appId: app.launchUrl === 'internal://blender' ? 'blender' : app.launchUrl === 'internal://notepad' ? 'notepad' : 'webapp',
      icon: iconName,
      managedId: app.id,
      launchParams:
        app.launchUrl === 'internal://blender' || app.launchUrl === 'internal://notepad'
          ? undefined
          : {
              customApp: app,
              customAppId: app.id,
              title: app.name,
              iconName,
            },
    };
  });

  const allKnownStartApps: StartAppTile[] = [...baseKnownApps, ...installedStoreTiles, ...customAppTiles].filter(
    (a) => !a.managedId || isAppInstalled(effectiveInstalledApps, a.managedId)
  );

  const [pinnedOrder, setPinnedOrder] = useState<string[]>(() => loadStartPinnedNames());

  useEffect(() => {
    const syncStartPins = () => setPinnedOrder(loadStartPinnedNames());
    window.addEventListener(START_PINS_CHANGED_EVENT, syncStartPins);
    window.addEventListener('storage', syncStartPins);
    return () => {
      window.removeEventListener(START_PINS_CHANGED_EVENT, syncStartPins);
      window.removeEventListener('storage', syncStartPins);
    };
  }, []);

  const updatePinnedOrder = (next: string[]) => {
    const saved = saveStartPinnedNames(next);
    setPinnedOrder(saved);
  };

  useLayoutEffect(() => {
    const prevRects = prevTileRectsRef.current;
    const hasPrev = Object.keys(prevRects).length > 0;

    // 1. Authentic Windows 11 WinUI 3 RepositionThemeTransition FLIP across rows & columns
    if (hasPrev) {
      for (const [name, prev] of Object.entries(prevRects)) {
        if (name === draggedPinnedName) continue;
        const tile = tileRefs.current[name];
        if (!tile) continue;
        try {
          tile.getAnimations().forEach((a) => a.cancel());
        } catch {}
        const nextRect = tile.getBoundingClientRect();
        const dx = prev.left - nextRect.left;
        const dy = prev.top - nextRect.top;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          tile.animate(
            [
              { transform: `translate3d(${dx}px, ${dy}px, 0)` },
              { transform: 'translate3d(0, 0, 0)' },
            ],
            {
              duration: WIN11_PIN_SWAP_MOTION.repositionDurationMs,
              easing: WIN11_PIN_SWAP_MOTION.repositionEasing,
              fill: 'none',
            }
          );
        }
      }
      prevTileRectsRef.current = {};
    }

    // 2. Keep portaled floating tile pinned immediately at exact cursor coordinates upon mount
    if (floatingTileRef.current && floatingTile) {
      floatingTileRef.current.style.transform = `translate3d(${floatingPosRef.current.left}px, ${floatingPosRef.current.top}px, 0) scale(${WIN11_PIN_SWAP_MOTION.startTileDragScale})`;
    }

    if (!draggedPinnedName && !settlingPinnedName) {
      for (const tile of Object.values(tileRefs.current)) {
        if (tile && tile.style.transform) {
          tile.style.transform = '';
        }
      }
    }
  }, [pinnedOrder, draggedPinnedName, settlingPinnedName, floatingTile]);

  if (!rendered) return null;

  const pinnedApps = pinnedOrder
    .map((name) => allKnownStartApps.find((a) => a.name === name))
    .filter((a): a is StartAppTile => Boolean(a));

  const {
    pageItems: visiblePinnedPageApps,
    pageCount: pinnedPageCount,
    clampedPage: activePinnedPage,
  } = paginateStartPinnedApps(pinnedApps, pinnedPage, START_PINS_PER_PAGE);

  const allAppsAlphabetical: StartAppTile[] = [...allKnownStartApps].sort((a, b) =>
    getDisplayAppName(a).localeCompare(getDisplayAppName(b))
  );

  // Recommended items: authentic Windows 11 24H2 2×3 balanced list combining recent files + quick-launch apps
  const desktopChildren = fs.getChildren('desktop');
  const docChildren = fs.getChildren('documents');
  const downloadChildren = fs.getChildren('downloads');
  const pictureChildren = fs.getChildren('pictures');
  const recentFiles = [...desktopChildren, ...docChildren, ...downloadChildren, ...pictureChildren]
    .filter((c) => c.type === 'file')
    .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())
    .slice(0, 3);

  const stockRelativeFallbacks = ['12m ago', '2h ago', 'Yesterday'];

  type StartRecommendedEntry =
    | { kind: 'file'; id: string; file: FSItem; subtitle: string }
    | { kind: 'app'; id: string; app: StartAppTile; subtitle: string };

  const fallbackRecommendedApps: { name: string; subtitle: string }[] = [
    { name: 'Google Chrome', subtitle: 'Frequently used' },
    { name: 'Photos', subtitle: 'Recently added' },
    { name: 'Microsoft Store', subtitle: 'Recommended' },
    { name: 'Notepad', subtitle: 'Recently opened' },
    { name: 'Settings', subtitle: 'Frequently used' },
    { name: 'Task Manager', subtitle: 'Recently added' },
  ];

  const recommendedEntries: StartRecommendedEntry[] = recentFiles.map((file, idx) => {
    const isStockDemoTimestamp = file.updatedAt?.startsWith('2026-11-10');
    return {
      kind: 'file',
      id: `rec-file-${file.id}`,
      file,
      subtitle: isStockDemoTimestamp
        ? stockRelativeFallbacks[idx] || 'Recently opened'
        : formatWin11RelativeTime(file.updatedAt),
    };
  });

  for (const candidate of fallbackRecommendedApps) {
    if (recommendedEntries.length >= 6) break;
    const matched = allKnownStartApps.find((a) => a.name === candidate.name);
    if (matched) {
      recommendedEntries.push({
        kind: 'app',
        id: `rec-app-${matched.name}`,
        app: matched,
        subtitle: candidate.subtitle,
      });
    }
  }

  const trimmedSearch = searchQuery.trim();
  const normalizedSearch = trimmedSearch.toLowerCase();

  const filteredApps = trimmedSearch
    ? allAppsAlphabetical.filter((a) => {
        return (
          a.name.toLowerCase().includes(normalizedSearch) ||
          getDisplayAppName(a).toLowerCase().includes(normalizedSearch)
        );
      })
    : pinnedApps;

  const filteredSettings = trimmedSearch ? searchStartSettings(trimmedSearch, 4) : [];

  const searchableFiles = trimmedSearch
    ? [
        ...fs.getChildren('desktop'),
        ...fs.getChildren('documents'),
        ...fs.getChildren('downloads'),
        ...fs.getChildren('pictures'),
      ]
        .filter((item) => item.type === 'file' && item.name.toLowerCase().includes(normalizedSearch))
        .slice(0, 4)
    : [];

  const launchStartTile = (app: StartAppTile) => {
    if (app.customAction === 'snipping') {
      onClose();
      onOpenSnipping?.();
      return;
    }
    if (app.customAction === 'clipboard') {
      onClose();
      onOpenClipboard?.();
      return;
    }
    onLaunchApp(app.appId, app.launchParams || (app.url ? { url: app.url } : undefined));
    onClose();
  };

  const handleSearchEnter = () => {
    if (!trimmedSearch) return;
    if (filteredApps.length > 0) {
      launchStartTile(filteredApps[0]);
      return;
    }
    if (filteredSettings.length > 0) {
      onLaunchApp('settings', { initialSection: filteredSettings[0].section });
      onClose();
      return;
    }
    if (searchableFiles.length > 0) {
      onOpenFile(searchableFiles[0]);
      onClose();
    }
  };

  const micaBg = isDark
    ? 'win11-acrylic border-white/[0.11] text-neutral-100 shadow-[0_28px_68px_-12px_rgba(0,0,0,0.80),0_4px_16px_rgba(0,0,0,0.44)]'
    : 'win11-acrylic border-black/[0.10] text-neutral-900 shadow-[0_28px_64px_-12px_rgba(0,0,0,0.24),0_4px_14px_rgba(0,0,0,0.10)]';

  const bottomBg = isDark
    ? 'win11-flyout-footer border-white/[0.08]'
    : 'win11-flyout-footer border-black/[0.075]';
  const popoverBg = isDark
    ? 'win11-context-surface border-white/[0.11] text-neutral-100'
    : 'win11-context-surface border-black/[0.10] text-neutral-900';

  return (
    <div
      data-flyout="true"
      data-testid="win11-start-menu"
      data-state={isClosing ? 'closing' : 'open'}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ bottom: 'var(--win-flyout-bottom, 56px)' }}
      className={`fixed z-[48] ${
        alignment === 'left' ? 'left-3' : 'left-1/2 -translate-x-1/2'
      } ${isClosing ? 'pointer-events-none' : ''}`}
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          if (appContextMenu) setAppContextMenu(null);
        }}
        className={`w-[640px] max-w-[95vw] h-[662px] max-h-[86vh] rounded-[8px] border flex flex-col overflow-hidden relative ${
          isClosing ? 'win11-flyout-bottom-out' : 'win11-flyout-bottom'
        } ${micaBg}`}
      >
      {/* Top Search Input (Authentic Windows 11 24H2 Pill Search Bar) */}
      <div className="px-8 pt-6 pb-4">
        <div className="group relative flex items-center bg-white/96 dark:bg-[#222327]/95 rounded-full border border-black/[0.09] border-b-black/[0.22] dark:border-white/[0.10] dark:border-b-white/[0.22] shadow-[0_1px_2px_rgba(0,0,0,0.045),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] win11-start-search px-4 h-[34px] transition-colors">
          <Search size={14} strokeWidth={2} className="-scale-x-100 text-neutral-600 dark:text-neutral-300 group-focus-within:text-[#0067c0] dark:group-focus-within:text-[#60cdff] mr-2.5 shrink-0 transition-colors" />
          <input
            type="text"
            data-testid="start-search-input"
            aria-label="Search for apps, settings, and documents"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSearchEnter();
              } else if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                e.stopPropagation();
                setSearchQuery('');
              }
            }}
            placeholder="Search for apps, settings, and documents"
            className="w-full bg-transparent text-[13px] text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-500 dark:placeholder:text-neutral-400 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              data-testid="start-search-clear"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="ml-1.5 p-1 rounded-full hover:bg-black/[0.07] dark:hover:bg-white/[0.1] text-neutral-500 dark:text-neutral-400 cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Pinned / All Apps */}
      <div ref={scrollContainerRef} className="flex-1 px-9 overflow-y-auto">
        {viewMode === 'pinned' && !searchQuery.trim() ? (
          <div className="flex flex-col win11-slide-in-left">
            {/* Header: Pinned & All button */}
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-semibold text-[13.5px] tracking-[-0.01em] text-neutral-900 dark:text-neutral-100">
                Pinned
              </span>
              <button
                type="button"
                data-testid="start-all-apps-btn"
                onClick={() => setViewMode('all')}
                className="flex items-center gap-1 px-2.5 py-[3px] rounded-[4px] bg-white/92 dark:bg-white/[0.065] border border-black/[0.08] border-b-black/[0.15] dark:border-white/[0.08] dark:border-t-white/[0.13] hover:bg-white dark:hover:bg-white/[0.10] active:scale-[0.98] shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[11.5px] font-medium text-neutral-800 dark:text-neutral-100 transition cursor-pointer"
              >
                <span>All</span>
                <ChevronRight size={12} strokeWidth={2} />
              </button>
            </div>

            {/* Pinned grid (authentic 6×3 Windows 11 grid with right-edge pagination dots when >18 pinned) */}
            <div
              className="relative mb-3"
              onWheel={(e) => {
                if (pinnedPageCount <= 1) return;
                if (Math.abs(e.deltaY) < 12) return;
                e.preventDefault();
                setPinnedPage((prev) =>
                  e.deltaY > 0
                    ? Math.min(pinnedPageCount - 1, prev + 1)
                    : Math.max(0, prev - 1)
                );
              }}
            >
            <div className="grid grid-cols-6 gap-y-2 gap-x-1.5 pt-1 relative">
              {visiblePinnedPageApps.map((app) => {
                const isDragging = draggedPinnedName === app.name;
                const isSettling = settlingPinnedName === app.name;
                const isPressing = pressingPinnedName === app.name;
                const isPlaceholderSlot = isDragging || isSettling;
                const isAnyDragging = draggedPinnedName !== null;
                const isAnyPinInteraction = isAnyDragging || settlingPinnedName !== null;
                const displayName = getDisplayAppName(app);

                const handleTilePointerDown = (e: React.PointerEvent) => {
                  if (e.button !== 0) return;
                  dragCleanupRef.current?.();
                  if (settleTimerRef.current) {
                    window.clearTimeout(settleTimerRef.current);
                    settleTimerRef.current = null;
                  }

                  const pointerId = e.pointerId;
                  const targetEl = e.currentTarget as HTMLElement;

                  setSettlingPinnedName(null);
                  setFloatingTile(null);
                  setPressingPinnedName(app.name);

                  const startX = e.clientX;
                  const startY = e.clientY;
                  const fullPinnedNames = pinnedApps.map((p) => p.name);
                  const pageStartOffset = activePinnedPage * START_PINS_PER_PAGE;
                  const currentNames = visiblePinnedPageApps.map((p) => p.name);
                  const initialScrollTop = scrollContainerRef.current?.scrollTop ?? 0;

                  // Measure true slot rects cleanly after cancelling any in-flight WAAPI animations
                  const slotRects = currentNames.map((name) => {
                    const el = tileRefs.current[name];
                    if (!el) return { left: startX - 42, top: startY - 38, width: 84, height: 76, cx: startX, cy: startY };
                    try {
                      el.getAnimations().forEach((a) => a.cancel());
                    } catch {}
                    el.style.transform = '';
                    const r = el.getBoundingClientRect();
                    return {
                      left: r.left,
                      top: r.top,
                      width: r.width,
                      height: r.height,
                      cx: r.left + r.width / 2,
                      cy: r.top + r.height / 2,
                    };
                  });

                  let currentIdx = currentNames.indexOf(app.name);
                  const slotCenters = slotRects.map((r) => ({ x: r.cx, y: r.cy }));
                  const initialRect = slotRects[currentIdx] ?? {
                    left: startX - 42,
                    top: startY - 38,
                    width: 84,
                    height: 76,
                    cx: startX,
                    cy: startY,
                  };
                  const gridMinX = Math.min(...slotRects.map((r) => r.cx));
                  const gridMaxX = Math.max(...slotRects.map((r) => r.cx));
                  const gridMinY = Math.min(...slotRects.map((r) => r.cy));
                  const gridMaxY = Math.max(...slotRects.map((r) => r.cy));

                  const grabX = startX - initialRect.cx;
                  const grabY = startY - initialRect.cy;
                  let liveOrder = [...currentNames];
                  let hasMoved = false;
                  const prevUserSelect = document.body.style.userSelect;

                  const snapshotTilePositions = (order: string[]) => {
                    const snap: Record<string, { left: number; top: number }> = {};
                    for (const name of order) {
                      if (name === app.name) continue;
                      const tile = tileRefs.current[name];
                      if (!tile) continue;
                      const r = tile.getBoundingClientRect();
                      snap[name] = { left: r.left, top: r.top };
                    }
                    prevTileRectsRef.current = snap;
                  };

                  const onMove = (ev: PointerEvent) => {
                    if (!hasMoved && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= WIN11_PIN_SWAP_MOTION.dragThresholdPx) {
                      hasMoved = true;
                      setPressingPinnedName(null);
                      try {
                        targetEl.setPointerCapture?.(pointerId);
                      } catch {}
                      document.body.style.userSelect = 'none';
                      document.documentElement.dataset.draggingPinned = 'true';
                      document.documentElement.dataset.draggingActive = 'true';
                      try {
                        tileRefs.current[app.name]?.blur();
                      } catch {}
                      floatingPosRef.current = {
                        left: initialRect.left + (ev.clientX - startX),
                        top: initialRect.top + (ev.clientY - startY),
                      };
                      setDraggedPinnedName(app.name);
                      setFloatingTile({
                        name: app.name,
                        icon: app.icon,
                        displayName,
                        width: initialRect.width,
                        height: initialRect.height,
                      });
                    }
                    if (!hasMoved) return;
                    ev.preventDefault();

                    const scrollDeltaY = (scrollContainerRef.current?.scrollTop ?? initialScrollTop) - initialScrollTop;
                    const desiredCenterX = applyRubberBandClamp(
                      ev.clientX - grabX,
                      gridMinX,
                      gridMaxX,
                      WIN11_PIN_SWAP_MOTION.startGridEdgeOvershootPx
                    );
                    const desiredCenterY = applyRubberBandClamp(
                      ev.clientY - grabY,
                      gridMinY - scrollDeltaY,
                      gridMaxY - scrollDeltaY,
                      WIN11_PIN_SWAP_MOTION.startGridEdgeOvershootPx
                    );

                    const floatLeft = desiredCenterX - initialRect.width / 2;
                    const floatTop = desiredCenterY - initialRect.height / 2;
                    floatingPosRef.current = { left: floatLeft, top: floatTop };

                    if (floatingTileRef.current) {
                      floatingTileRef.current.style.transform = `translate3d(${floatLeft}px, ${floatTop}px, 0) scale(${WIN11_PIN_SWAP_MOTION.startTileDragScale})`;
                    }

                    const adjustedSlots =
                      scrollDeltaY === 0
                        ? slotCenters
                        : slotCenters.map((s) => ({ x: s.x, y: s.y - scrollDeltaY }));

                    const bestIdx = computeStartGridSwapTargetIndex(
                      { x: desiredCenterX, y: desiredCenterY },
                      adjustedSlots,
                      currentIdx,
                      initialRect.height,
                      9
                    );

                    if (bestIdx !== currentIdx) {
                      snapshotTilePositions(liveOrder);
                      liveOrder = reorderArrayItem(liveOrder, currentIdx, bestIdx);
                      currentIdx = bestIdx;
                      const mergedFullOrder = [
                        ...fullPinnedNames.slice(0, pageStartOffset),
                        ...liveOrder,
                        ...fullPinnedNames.slice(pageStartOffset + liveOrder.length),
                      ];
                      updatePinnedOrder(mergedFullOrder);
                    }
                  };

                  const cleanup = (withSettleAnimation = true, waitForLayoutCommit = false) => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    window.removeEventListener('pointercancel', onUp);
                    window.removeEventListener('blur', onUp);
                    window.removeEventListener('keydown', onKeyDown, true);
                    window.removeEventListener('contextmenu', onContextCancel, true);
                    try {
                      if (targetEl.hasPointerCapture?.(pointerId)) {
                        targetEl.releasePointerCapture(pointerId);
                      }
                    } catch {}
                    document.body.style.userSelect = prevUserSelect;
                    delete document.documentElement.dataset.draggingPinned;
                    delete document.documentElement.dataset.draggingActive;
                    dragCleanupRef.current = null;
                    setPressingPinnedName(null);

                    if (hasMoved) {
                      suppressStartClickRef.current = true;
                      window.setTimeout(() => {
                        suppressStartClickRef.current = false;
                      }, 140);
                    }

                    const finishLanding = () => {
                      const slotEl = tileRefs.current[app.name];
                      const floatEl = floatingTileRef.current;
                      if (withSettleAnimation && hasMoved && slotEl && floatEl) {
                        const targetRect = slotEl.getBoundingClientRect();
                        const fromLeft = floatingPosRef.current.left;
                        const fromTop = floatingPosRef.current.top;
                        setSettlingPinnedName(app.name);
                        setDraggedPinnedName(null);
                        try {
                          floatEl.animate(
                            [
                              {
                                transform: `translate3d(${fromLeft}px, ${fromTop}px, 0) scale(${WIN11_PIN_SWAP_MOTION.startTileDragScale})`,
                                opacity: 0.94,
                              },
                              {
                                transform: `translate3d(${targetRect.left}px, ${targetRect.top}px, 0) scale(1)`,
                                opacity: 1,
                              },
                            ],
                            {
                              duration: WIN11_PIN_SWAP_MOTION.settleDurationMs,
                              easing: WIN11_PIN_SWAP_MOTION.settleEasing,
                              fill: 'forwards',
                            }
                          );
                        } catch {}
                        settleTimerRef.current = window.setTimeout(() => {
                          setSettlingPinnedName(null);
                          setFloatingTile(null);
                          settleTimerRef.current = null;
                        }, WIN11_PIN_SWAP_MOTION.settleDurationMs);
                      } else {
                        setDraggedPinnedName(null);
                        setSettlingPinnedName(null);
                        setFloatingTile(null);
                      }
                    };

                    if (waitForLayoutCommit && withSettleAnimation && hasMoved) {
                      window.requestAnimationFrame(finishLanding);
                    } else {
                      finishLanding();
                    }
                  };

                  const cancelAndRestore = () => {
                    snapshotTilePositions(liveOrder);
                    updatePinnedOrder(fullPinnedNames);
                    cleanup(true, true);
                  };

                  const onKeyDown = (ev: KeyboardEvent) => {
                    if (ev.key === 'Escape' && hasMoved) {
                      ev.preventDefault();
                      ev.stopPropagation();
                      cancelAndRestore();
                    }
                  };

                  const onContextCancel = (ev: MouseEvent) => {
                    if (hasMoved) {
                      ev.preventDefault();
                      ev.stopPropagation();
                      cancelAndRestore();
                    }
                  };

                  const onUp = () => cleanup(true);
                  dragCleanupRef.current = () => cleanup(false);

                  window.addEventListener('pointermove', onMove, { passive: false });
                  window.addEventListener('pointerup', onUp);
                  window.addEventListener('pointercancel', onUp);
                  window.addEventListener('blur', onUp);
                  window.addEventListener('keydown', onKeyDown, true);
                  window.addEventListener('contextmenu', onContextCancel, true);
                };

                return (
                  <button
                    key={app.name}
                    type="button"
                    draggable={false}
                    ref={(el) => {
                      tileRefs.current[app.name] = el;
                    }}
                    data-start-pinned={app.name}
                    data-start-slot-placeholder={isPlaceholderSlot ? 'true' : undefined}
                    onPointerDown={handleTilePointerDown}
                    onMouseMove={isAnyDragging || isPlaceholderSlot ? undefined : handleFluentRevealMove}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setAppContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        name: displayName,
                        canonicalName: app.name,
                        managedId: app.managedId,
                        appId: app.appId,
                        url: app.url,
                        customAction: app.customAction,
                        launchParams: app.launchParams,
                      });
                    }}
                    onDragStart={(e) => e.preventDefault()}
                    onClick={() => {
                      if (suppressStartClickRef.current) {
                        suppressStartClickRef.current = false;
                        return;
                      }
                      if (app.customAction === 'snipping') {
                        onClose();
                        onOpenSnipping?.();
                        return;
                      }
                      if (app.customAction === 'clipboard') {
                        onClose();
                        onOpenClipboard?.();
                        return;
                      }
                      onLaunchApp(app.appId, app.launchParams || (app.url ? { url: app.url } : undefined));
                      onClose();
                    }}
                    className={`flex flex-col items-center justify-start gap-1 px-1 pt-1.5 pb-1 h-[78px] rounded-[6px] border border-transparent text-center group touch-none select-none outline-none focus:outline-none focus-visible:outline-none cursor-default transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.1,0.9,0.2,1)] ${
                      isPlaceholderSlot
                        ? 'bg-black/[0.045] dark:bg-white/[0.06] pointer-events-auto'
                        : isAnyDragging
                        ? 'win11-drag-no-highlight pointer-events-none'
                        : 'win11-tile-hover win11-reveal'
                    } ${isPressing && !isAnyPinInteraction ? 'scale-[0.95]' : ''}`}
                  >
                    <div
                      className={`w-9 h-9 flex items-center justify-center pointer-events-none shrink-0 transition-transform duration-150 ease-out ${
                        isPlaceholderSlot
                          ? 'opacity-0'
                          : !isAnyPinInteraction
                          ? 'win11-icon-press-shell'
                          : ''
                      }`}
                    >
                      {renderAppIcon(app.icon, 32)}
                    </div>
                    <span
                      className={`w-full text-[11.5px] leading-[14.5px] text-neutral-900 dark:text-neutral-100 line-clamp-2 break-words pointer-events-none ${
                        isPlaceholderSlot ? 'opacity-0' : ''
                      }`}
                    >
                      {displayName}
                    </span>
                  </button>
                );
              })}
            </div>
            {pinnedPageCount > 1 && (
              <div
                data-testid="start-pinned-pagination"
                className="absolute -right-5 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5"
              >
                {Array.from({ length: pinnedPageCount }).map((_, idx) => {
                  const isActive = idx === activePinnedPage;
                  return (
                    <button
                      key={`pin-page-${idx}`}
                      type="button"
                      aria-label={`Pinned page ${idx + 1}`}
                      onClick={() => setPinnedPage(idx)}
                      className={`w-[4px] rounded-full transition-all duration-150 cursor-pointer ${
                        isActive
                          ? 'h-3 bg-neutral-700 dark:bg-neutral-200'
                          : 'h-[4px] bg-neutral-400/75 hover:bg-neutral-600 dark:bg-neutral-500 dark:hover:bg-neutral-300'
                      }`}
                    />
                  );
                })}
              </div>
            )}
            </div>

            {/* Recommended section (Authentic Windows 11 24H2 2×3 compact list) */}
            <div className="mt-3 pb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-[13.5px] tracking-[-0.01em] text-neutral-900 dark:text-neutral-100">
                  Recommended
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onLaunchApp('explorer');
                    onClose();
                  }}
                  className="flex items-center gap-1 px-2.5 py-[3px] rounded-[4px] bg-white/92 dark:bg-white/[0.065] border border-black/[0.08] border-b-black/[0.15] dark:border-white/[0.08] dark:border-t-white/[0.13] hover:bg-white dark:hover:bg-white/[0.10] active:scale-[0.98] shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[11.5px] font-medium text-neutral-800 dark:text-neutral-100 transition cursor-pointer"
                >
                  <span>More</span>
                  <ChevronRight size={12} strokeWidth={2} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                {recommendedEntries.map((entry) => {
                  if (entry.kind === 'file') {
                    const item = entry.file;
                    const isFolder = item.type === 'folder';
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onMouseMove={handleFluentRevealMove}
                        onClick={() => {
                          onOpenFile(item);
                          onClose();
                        }}
                        className="group flex items-center gap-3 px-2.5 py-1.5 rounded-[5px] win11-tile-hover win11-reveal text-left cursor-pointer"
                      >
                        <div className="w-8 h-8 flex items-center justify-center shrink-0">
                          {isFolder ? (
                            <FluentFolderIcon size={28} />
                          ) : (
                            <FluentFileIcon size={30} fileName={item.name} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium truncate text-neutral-900 dark:text-neutral-100">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                            {entry.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  }

                  const app = entry.app;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onMouseMove={handleFluentRevealMove}
                      onClick={() => launchStartTile(app)}
                      className="group flex items-center gap-3 px-2.5 py-1.5 rounded-[5px] win11-tile-hover win11-reveal text-left cursor-pointer"
                    >
                      <div className="w-8 h-8 flex items-center justify-center shrink-0">
                        {renderAppIcon(app.icon, 28)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium truncate text-neutral-900 dark:text-neutral-100">
                          {getDisplayAppName(app)}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {entry.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : viewMode === 'all' && !searchQuery.trim() ? (
          /* All Apps Alphabetical View */
          <div className="flex flex-col win11-slide-in-right">
            <div className="flex items-center gap-2 mb-3">
              <button
                onClick={() => setViewMode('pinned')}
                className="p-1 win11-menu-item"
              >
                <ArrowLeft size={14} />
              </button>
              <span className="font-semibold text-xs">All Apps</span>
            </div>
            <div className="flex flex-col gap-0.5 pb-4">
              {allAppsAlphabetical.map((app, idx) => {
                const label = getDisplayAppName(app);
                const firstChar = label.charAt(0).toUpperCase();
                const groupKey = /[A-Z]/.test(firstChar) ? firstChar : '#';
                const prevLabel = idx > 0 ? getDisplayAppName(allAppsAlphabetical[idx - 1]) : '';
                const prevChar = prevLabel.charAt(0).toUpperCase();
                const prevGroupKey = idx > 0 ? (/[A-Z]/.test(prevChar) ? prevChar : '#') : '';
                const showHeader = idx === 0 || groupKey !== prevGroupKey;
                return (
                  <React.Fragment key={`${app.name}-${idx}`}>
                    {showHeader && (
                      <div className="px-3 pt-2.5 pb-1 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                        {groupKey}
                      </div>
                    )}
                    <button
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setAppContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          name: label,
                          canonicalName: app.name,
                          managedId: app.managedId,
                          appId: app.appId,
                          url: app.url,
                          customAction: app.customAction,
                          launchParams: app.launchParams,
                        });
                      }}
                      onClick={() => {
                        if (app.customAction === 'snipping') {
                          onClose();
                          onOpenSnipping?.();
                          return;
                        }
                        if (app.customAction === 'clipboard') {
                          onClose();
                          onOpenClipboard?.();
                          return;
                        }
                        onLaunchApp(app.appId, app.launchParams || (app.url ? { url: app.url } : undefined));
                        onClose();
                      }}
                      className="flex items-center gap-3 px-3 py-2 win11-menu-item text-left cursor-pointer"
                    >
                      {renderAppIcon(app.icon, 20)}
                      <span className="text-xs">{label}</span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ) : (
          /* Categorized Universal Search results in Start Menu */
          <div className="flex flex-col gap-3.5 pb-5" data-testid="start-search-results">
            {filteredApps.length > 0 && (
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 px-2 mb-1">
                  Apps ({filteredApps.length})
                </span>
                {filteredApps.map((app, idx) => (
                  <button
                    key={`${app.name}-${idx}`}
                    type="button"
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setAppContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        name: getDisplayAppName(app),
                        canonicalName: app.name,
                        managedId: app.managedId,
                        appId: app.appId,
                        url: app.url,
                        customAction: app.customAction,
                        launchParams: app.launchParams,
                      });
                    }}
                    onClick={() => launchStartTile(app)}
                    className="flex items-center justify-between gap-3 px-3 py-2 win11-menu-item text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      {renderAppIcon(app.icon, 20)}
                      <span className="text-xs font-medium truncate">{getDisplayAppName(app)}</span>
                    </span>
                    <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 shrink-0">App</span>
                  </button>
                ))}
              </div>
            )}

            {filteredSettings.length > 0 && (
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 px-2 mb-1">
                  Settings
                </span>
                {filteredSettings.map((setting) => (
                  <button
                    key={setting.id}
                    type="button"
                    data-start-setting-result={setting.id}
                    onClick={() => {
                      onLaunchApp('settings', { initialSection: setting.section });
                      onClose();
                    }}
                    className="flex items-center justify-between gap-3 px-3 py-2 win11-menu-item text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="w-5 h-5 flex items-center justify-center shrink-0">
                        <Settings size={16} style={{ color: 'var(--win-accent)' }} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-medium truncate">{setting.title}</span>
                        <span className="block text-[10.5px] text-neutral-500 dark:text-neutral-400 truncate">
                          {setting.subtitle}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={13} className="text-neutral-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}

            {searchableFiles.length > 0 && (
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 px-2 mb-1">
                  Documents &amp; Files
                </span>
                {searchableFiles.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => {
                      onOpenFile(file);
                      onClose();
                    }}
                    className="flex items-center justify-between gap-3 px-3 py-2 win11-menu-item text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <FluentFileIcon size={20} fileName={file.name} />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium truncate">{file.name}</span>
                        <span className="block text-[10.5px] text-neutral-500 dark:text-neutral-400 truncate">
                          {formatWin11RelativeTime(file.updatedAt)}
                        </span>
                      </span>
                    </span>
                    <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 shrink-0">File</span>
                  </button>
                ))}
              </div>
            )}

            {filteredApps.length === 0 && filteredSettings.length === 0 && searchableFiles.length === 0 && (
              <div className="py-14 flex flex-col items-center justify-center text-center gap-2 text-neutral-500 dark:text-neutral-400">
                <Search size={24} className="opacity-45" />
                <p className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
                  No results found for "{trimmedSearch}"
                </p>
                <p className="text-[11px]">
                  Try searching for an app, a setting like "dark mode", or a file name.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Start Menu App Right-Click Context Menu */}
      {appContextMenu && (
        <div
          data-start-app-context-menu="true"
          onClick={(e) => e.stopPropagation()}
          style={{
            top: Math.min(appContextMenu.y, window.innerHeight - 250),
            left: Math.min(appContextMenu.x, window.innerWidth - 230),
          }}
          className={`fixed w-56 p-1 rounded-[8px] border shadow-2xl flex flex-col gap-0.5 z-[90] text-xs win11-menu-pop ${popoverBg}`}
        >
          <button
            type="button"
            onClick={() => {
              if (appContextMenu.customAction === 'snipping') {
                onClose();
                onOpenSnipping?.();
              } else if (appContextMenu.customAction === 'clipboard') {
                onClose();
                onOpenClipboard?.();
              } else {
                onLaunchApp(
                  appContextMenu.appId,
                  appContextMenu.launchParams || (appContextMenu.url ? { url: appContextMenu.url } : undefined)
                );
                onClose();
              }
              setAppContextMenu(null);
            }}
            className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left font-semibold cursor-pointer"
          >
            <FolderOpen size={14} style={{ color: 'var(--win-accent)' }} />
            <span>Open {appContextMenu.name}</span>
          </button>

          {(() => {
            const pinnedIndex = pinnedOrder.indexOf(appContextMenu.canonicalName);
            const isPinnedToStart = pinnedIndex !== -1;
            return (
              <>
                {isPinnedToStart && pinnedIndex > 0 && (
                  <button
                    type="button"
                    data-testid="start-move-to-top-action"
                    onClick={() => {
                      updatePinnedOrder(moveStartPinToTop(pinnedOrder, appContextMenu.canonicalName));
                      setPinnedPage(0);
                      setAppContextMenu(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
                  >
                    <ArrowUpToLine size={14} className="text-neutral-400" />
                    <span>Move to top</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="start-pin-start-action"
                  onClick={() => {
                    updatePinnedOrder(
                      isPinnedToStart
                        ? unpinAppFromStart(pinnedOrder, appContextMenu.canonicalName)
                        : pinAppToStart(pinnedOrder, appContextMenu.canonicalName)
                    );
                    setAppContextMenu(null);
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
                >
                  {isPinnedToStart ? (
                    <>
                      <PinOff size={14} className="text-neutral-400" />
                      <span>Unpin from Start</span>
                    </>
                  ) : (
                    <>
                      <Pin size={14} className="text-neutral-400" />
                      <span>Pin to Start</span>
                    </>
                  )}
                </button>
              </>
            );
          })()}

          {(() => {
            const contextPinId: TaskbarPinId | null =
              appContextMenu.managedId && isCustomAppPinId(appContextMenu.managedId)
                ? appContextMenu.managedId
                : !appContextMenu.customAction &&
                  !appContextMenu.url &&
                  appContextMenu.appId !== 'webapp' &&
                  appContextMenu.appId in APPS
                ? appContextMenu.appId
                : null;
            if (!contextPinId) return null;
            const isPinned = effectivePinnedIds.includes(contextPinId);
            return (
              <button
                type="button"
                data-testid="start-pin-taskbar-action"
                onClick={() => {
                  handleTogglePinToTaskbar(contextPinId);
                  setAppContextMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
              >
                {isPinned ? (
                  <>
                    <PinOff size={14} className="text-neutral-400" />
                    <span>Unpin from taskbar</span>
                  </>
                ) : (
                  <>
                    <Pin size={14} className="text-neutral-400" />
                    <span>Pin to taskbar</span>
                  </>
                )}
              </button>
            );
          })()}

          {(() => {
            const managedId = appContextMenu.managedId;
            if (!managedId || managedId === 'browser' || managedId === 'recycle') return null;
            const entry = MANAGED_APP_CATALOG.find((e) => e.id === managedId);
            if (!entry || (entry.isStoreApp && !entry.defaultInstalled)) return null;
            const isOnDesktop = userDesktopShortcutIds.includes(managedId);
            return (
              <button
                type="button"
                data-testid="start-desktop-shortcut-action"
                onClick={() => {
                  const next = saveUserDesktopShortcutIds(
                    toggleUserDesktopShortcutId(userDesktopShortcutIds, managedId)
                  );
                  setUserDesktopShortcutIds(next);
                  setAppContextMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
              >
                <Monitor size={14} className="text-neutral-400" />
                <span>{isOnDesktop ? 'Remove from Desktop' : 'Add shortcut to Desktop'}</span>
              </button>
            );
          })()}

          <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-0.5" />

          {appContextMenu.managedId && !isAppBuiltInProtected(appContextMenu.managedId) ? (
            <button
              type="button"
              onClick={() => {
                onUninstallApp?.(appContextMenu.managedId!);
                setAppContextMenu(null);
              }}
              className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left text-[#c42b1c] dark:text-red-400 cursor-pointer"
            >
              <Trash2 size={14} />
              <span>Uninstall</span>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 px-3 py-2 text-left text-neutral-400 dark:text-neutral-500 opacity-75 cursor-not-allowed">
              <Shield size={14} />
              <span>System app — cannot uninstall</span>
            </div>
          )}
        </div>
      )}

      {/* Bottom Profile, Quick Folders & Power Bar (Authentic Windows 11 64px footer) */}
      <div className={`h-[64px] px-11 border-t flex items-center justify-between shrink-0 relative ${bottomBg}`}>
        {/* User profile button */}
        <div className="relative">
          <button
            type="button"
            onMouseMove={handleFluentRevealMove}
            onClick={() => {
              setShowUserMenu(!showUserMenu);
              setShowPowerMenu(false);
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-[5px] win11-tile-hover win11-reveal cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#4cc2ff] via-[#0078d4] to-[#005a9e] text-white flex items-center justify-center shadow-xs shrink-0">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="8" cy="5.5" r="2.6" fill="currentColor" />
                <path d="M3.2 13.4C3.55 10.9 5.45 9.6 8 9.6C10.55 9.6 12.45 10.9 12.8 13.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </div>
            <span className="text-[12px] font-normal text-neutral-900 dark:text-neutral-100">
              {accountName || 'User'}
            </span>
          </button>

          {/* User flyout */}
          {showUserMenu && (
            <div className={`absolute bottom-12 left-0 w-48 p-1 rounded-[8px] border shadow-xl flex flex-col gap-0.5 z-50 win11-menu-pop ${popoverBg}`}>
              <button
                type="button"
                onClick={() => {
                  onPowerAction('lock');
                  setShowUserMenu(false);
                  onClose();
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left"
              >
                <Lock size={14} className="text-neutral-500 dark:text-neutral-400" />
                <span>Lock</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onPowerAction('lock');
                  setShowUserMenu(false);
                  onClose();
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left"
              >
                <LogOut size={14} className="text-neutral-500 dark:text-neutral-400" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Quick Icons (File Explorer, Settings) & Power button */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onMouseMove={handleFluentRevealMove}
            onClick={() => {
              onLaunchApp('explorer');
              onClose();
            }}
            className="w-9 h-9 rounded-[5px] win11-tile-hover win11-reveal text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer"
            title="File Explorer"
            aria-label="Open File Explorer"
          >
            <FolderOpen size={16} strokeWidth={1.7} />
          </button>
          <button
            type="button"
            onMouseMove={handleFluentRevealMove}
            onClick={() => {
              onLaunchApp('settings');
              onClose();
            }}
            className="w-9 h-9 rounded-[5px] win11-tile-hover win11-reveal text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer"
            title="Settings"
            aria-label="Open Settings"
          >
            <Settings size={16} strokeWidth={1.7} />
          </button>

          <div className="relative">
            <button
              type="button"
              onMouseMove={handleFluentRevealMove}
              onClick={() => {
                setShowPowerMenu(!showPowerMenu);
                setShowUserMenu(false);
              }}
              className="w-9 h-9 rounded-[5px] win11-tile-hover win11-reveal text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer"
              title="Power options"
              aria-label="Power options"
            >
              <Power size={16} strokeWidth={1.75} />
            </button>

            {/* Power Options Menu: Lock, Sleep, Shut down, Restart */}
            {showPowerMenu && (
              <div className={`absolute bottom-12 right-0 w-44 p-1 rounded-[8px] border shadow-2xl flex flex-col gap-0.5 z-50 win11-menu-pop ${popoverBg}`}>
                <button
                  type="button"
                  onClick={() => {
                    onPowerAction('lock');
                    setShowPowerMenu(false);
                    onClose();
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left"
                >
                  <Lock size={14} className="text-neutral-500 dark:text-neutral-300" />
                  <span>Lock</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPowerAction('sleep');
                    setShowPowerMenu(false);
                    onClose();
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left"
                >
                  <Moon size={14} className="text-neutral-500 dark:text-neutral-300" />
                  <span>Sleep</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPowerAction('shutdown');
                    setShowPowerMenu(false);
                    onClose();
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left"
                >
                  <Power size={14} className="text-neutral-500 dark:text-neutral-300" />
                  <span>Shut down</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPowerAction('restart');
                    setShowPowerMenu(false);
                    onClose();
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left"
                >
                  <RotateCcw size={14} className="text-neutral-500 dark:text-neutral-300" />
                  <span>Restart</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      </div>

      {/* Authentic Windows 11 Start Menu lifted floating pinned tile (portaled above overflow & rows) */}
      {floatingTile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={floatingTileRef}
            data-testid="start-drag-floating-tile"
            style={{
              left: 0,
              top: 0,
              width: `${floatingTile.width}px`,
              height: `${floatingTile.height}px`,
              transform: `translate3d(${floatingPosRef.current.left}px, ${floatingPosRef.current.top}px, 0) scale(${WIN11_PIN_SWAP_MOTION.startTileDragScale})`,
              willChange: 'transform',
            }}
            className={`fixed z-[9995] pointer-events-none select-none flex flex-col items-center justify-center gap-1.5 p-2 rounded-[6px] text-center opacity-[0.88] ${
              isDark ? 'text-neutral-100' : 'text-neutral-800'
            }`}
          >
            <div className="w-10 h-10 flex items-center justify-center drop-shadow-[0_8px_16px_rgba(0,0,0,0.28)]">
              {renderAppIcon(floatingTile.icon, 32)}
            </div>
            <span className="text-[11px] leading-tight line-clamp-2 drop-shadow-[0_1px_3px_rgba(0,0,0,0.16)]">
              {floatingTile.displayName}
            </span>
          </div>,
          document.body
        )}
    </div>
  );
};
