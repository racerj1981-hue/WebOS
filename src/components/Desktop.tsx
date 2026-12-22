/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { 
  FolderPlus, FileText, RefreshCw, Monitor, 
  Palette, Terminal, LayoutGrid, Check, Pencil, FolderOpen, RotateCcw, Trash2, Shield, Info, X,
  Pin, PinOff, ChevronRight, ArrowUpDown, PlusCircle, MoreHorizontal
} from 'lucide-react';
import { AppId, AppWindow, DesktopShortcut, SnapMode, SystemSettings } from '../types';
import { APPS, WALLPAPERS } from '../utils/constants';
import { resolvePublicAssetUrl } from '../utils/githubHosting';
import { resolvePerformanceFlags } from '../utils/performanceProfile';
import {
  TASKBAR_PINS_CHANGED_EVENT,
  TaskbarPinId,
  isCustomAppPinId,
  loadPinnedAppIds,
  savePinnedAppIds,
  toggleTaskbarPin,
} from '../utils/taskbarPins';
import {
  TASKBAR_HEIGHT,
  ShortcutPosition,
  computeDefaultShortcutPositions,
  reconcileSavedShortcutPositions,
  resolveShortcutCollisions,
  getShortcutCellDimensions,
  resolveDesktopDropPositions,
  getSnapBounds,
  isPointerOverTargetRect,
  getDeletableShortcutIds,
  getDesktopDragThresholdPx,
} from '../utils/desktopLayout';
import {
  resolveShortcutName,
  commitShortcutRename,
  loadCustomShortcutNames,
  saveCustomShortcutNames,
  computeBrightnessOverlayOpacity,
  sortDesktopShortcutsList,
} from '../utils/win11Features';
import {
  InstalledAppsMap,
  loadInstalledApps,
  getVisibleDesktopShortcuts,
  canUninstallShortcut,
  findManagedAppById,
} from '../utils/appManagement';
import { loadRecycleBinSettings } from '../utils/explorerLogic';
import {
  DESKTOP_USER_SHORTCUTS_CHANGED_EVENT,
  loadUserDesktopShortcutIds,
  saveUserDesktopShortcutIds,
  shouldShowDesktopShortcutArrow,
  toggleUserDesktopShortcutId,
} from '../utils/startMenuPins';
import {
  renderAppIcon,
  WindowsShortcutArrowBadge,
  FluentViewGlyph,
  FluentSortGlyph,
  FluentRefreshGlyph,
  FluentNewGlyph,
  FluentDisplayGlyph,
  FluentPersonalizeColorGlyph,
  FluentSpotlightPhotoGlyph,
  FluentShowMoreGlyph,
} from './Win11Icons';
import { VirtualFileSystem, FSItem } from '../utils/fileSystem';
import { TopSnapBarPhase } from '../utils/win11Shell';
import { WindowFrame } from './WindowFrame';
import { Win11ParticleLayer } from './Win11ParticleLayer';
import { dispatchWin11Effect, shouldEnableWin11Effects } from '../utils/win11Effects';

// Apps components
import { ExplorerApp } from './apps/ExplorerApp';
import { BrowserApp } from './apps/BrowserApp';
import { TerminalApp } from './apps/TerminalApp';
import { SettingsApp } from './apps/SettingsApp';
import { NotepadApp } from './apps/NotepadApp';
import { CalculatorApp } from './apps/CalculatorApp';
import { TaskManagerApp } from './apps/TaskManagerApp';
import { StoreApp } from './apps/StoreApp';
import { ThreeDApp } from './apps/ThreeDApp';
import { BlenderApp } from './apps/BlenderApp';
import { PaintApp } from './apps/PaintApp';
import { PhotosApp } from './apps/PhotosApp';
import { ClockApp } from './apps/ClockApp';
import { StickyNotesApp } from './apps/StickyNotesApp';
import { LocalChatApp } from './apps/LocalChatApp';
import { WebAppRunner } from './apps/WebAppRunner';
import {
  CustomInstalledApp,
  CUSTOM_APPS_CHANGED_EVENT,
  loadCustomInstalledApps,
  getCustomAppIconName,
} from '../utils/downloadedApps';

interface DesktopProps {
  settings: SystemSettings;
  onUpdateSettings: (newSettings: Partial<SystemSettings>) => void;
  onResetSettings?: () => void;
  fs: VirtualFileSystem;
  windows: AppWindow[];
  closingWindowIds?: string[];
  activeWindowId: string | null;
  onFocusWindow: (id: string) => void;
  onBlurWindow?: () => void;
  onCloseWindow: (id: string) => void;
  onCloseAnimationComplete?: (id: string) => void;
  onMinimizeWindow: (id: string) => void;
  onMaximizeWindow: (id: string) => void;
  onUpdateWindowPosition: (id: string, x: number, y: number) => void;
  onUpdateWindowSize: (id: string, width: number, height: number) => void;
  onUpdateWindowBounds?: (id: string, bounds: { x: number; y: number; width?: number; height?: number; isMaximized?: boolean; snapZone?: SnapMode | null; restoreBounds?: undefined }) => void;
  onSnapWindow: (id: string, snapMode: SnapMode) => void;
  onLaunchApp: (appId: AppId, params?: Record<string, any>) => void;
  onOpenFile: (file: FSItem) => void;
  onNotify?: (title: string, content: string) => void;
  installedApps?: InstalledAppsMap;
  onUninstallApp?: (appKey: string) => boolean;
  onInstallApp?: (appKey: string) => boolean;
  pinnedAppIds?: TaskbarPinId[];
  onTogglePinApp?: (appId: TaskbarPinId) => void;
  isAeroPeeking?: boolean;
  aeroPeekWindowId?: string | null;
  onAeroShake?: (id: string) => void;
  snapAssist?: { sourceWindowId: string; targetZone: SnapMode } | null;
  onSnapAssistPick?: (windowId: string, zone: SnapMode) => void;
  onDismissSnapAssist?: () => void;
  desktopSwitchAnim?: 'left' | 'right' | null;
}

export const Desktop: React.FC<DesktopProps> = ({
  settings,
  onUpdateSettings,
  onResetSettings,
  fs,
  windows,
  closingWindowIds = [],
  activeWindowId,
  onFocusWindow,
  onBlurWindow,
  onCloseWindow,
  onCloseAnimationComplete,
  onMinimizeWindow,
  onMaximizeWindow,
  onUpdateWindowPosition,
  onUpdateWindowSize,
  onUpdateWindowBounds,
  onSnapWindow,
  onLaunchApp,
  onOpenFile,
  onNotify,
  installedApps,
  onUninstallApp,
  onInstallApp,
  pinnedAppIds,
  onTogglePinApp,
  isAeroPeeking = false,
  aeroPeekWindowId = null,
  onAeroShake,
  snapAssist = null,
  onSnapAssistPick,
  onDismissSnapAssist,
  desktopSwitchAnim = null,
}) => {
  const [selectedShortcuts, setSelectedShortcuts] = useState<string[]>([]);
  const [prevWallpaper, setPrevWallpaper] = useState<string | null>(null);
  const lastWallpaperRef = useRef<string>(settings.wallpaper);
  const [showDesktopIcons, setShowDesktopIcons] = useState<boolean>(true);
  const [iconSize, setIconSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [alignToGrid, setAlignToGrid] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('win11_align_grid_v1');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true;
  });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [activeDesktopSubmenu, setActiveDesktopSubmenu] = useState<'view' | 'sort' | 'new' | 'more' | null>(null);
  const [shortcutContextMenu, setShortcutContextMenu] = useState<{
    shortcut: DesktopShortcut;
    x: number;
    y: number;
  } | null>(null);
  const [customShortcutNames, setCustomShortcutNames] = useState<Record<string, string>>(() =>
    loadCustomShortcutNames()
  );
  const [renamingShortcutId, setRenamingShortcutId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [dragGhost, setDragGhost] = useState<{
    anchorId: string;
    ids: string[];
    basePositions: Record<string, ShortcutPosition>;
    deletableCount: number;
  } | null>(null);
  const [isHoveringRecycleBin, setIsHoveringRecycleBin] = useState<boolean>(false);
  const [isHoveringRecycleBinBlocked, setIsHoveringRecycleBinBlocked] = useState<boolean>(false);
  const [isHoveringTaskbarToPin, setIsHoveringTaskbarToPin] = useState<boolean>(false);
  const [hoverTaskbarAlreadyPinned, setHoverTaskbarAlreadyPinned] = useState<boolean>(false);
  const [recycleDropPulse, setRecycleDropPulse] = useState<boolean>(false);
  const ghostLayerRef = useRef<HTMLDivElement>(null);
  const dragTooltipRef = useRef<HTMLDivElement>(null);
  const ghostOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragCursorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [windowDragSnap, setWindowDragSnap] = useState<{
    active: boolean;
    snapZone: SnapMode | null;
    topBarPhase: TopSnapBarPhase;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [topBarSnapZone, setTopBarSnapZone] = useState<SnapMode | null>(null);
  const [recycleBinCount, setRecycleBinCount] = useState<number>(() => fs.getChildren('recyclebin').length);
  const [trashedAppIds, setTrashedAppIds] = useState<string[]>(() =>
    fs
      .getChildren('recyclebin')
      .filter((item) => item.itemKind === 'app' && item.managedAppId)
      .map((item) => item.managedAppId!)
  );
  const [confirmDesktopEmptyBin, setConfirmDesktopEmptyBin] = useState<boolean>(false);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncBin = () => {
      const items = fs.getChildren('recyclebin');
      setRecycleBinCount(items.length);
      setTrashedAppIds(
        items
          .filter((item) => item.itemKind === 'app' && item.managedAppId)
          .map((item) => item.managedAppId!)
      );
    };
    syncBin();
    window.addEventListener('win11-fs-changed', syncBin);
    return () => window.removeEventListener('win11-fs-changed', syncBin);
  }, [fs]);

  useEffect(() => {
    if (renamingShortcutId && renameInputRef.current) {
      renameInputRef.current.focus({ preventScroll: true });
      renameInputRef.current.select();
    }
  }, [renamingShortcutId]);

  const [localPinnedIds, setLocalPinnedIds] = useState<TaskbarPinId[]>(() => pinnedAppIds ?? loadPinnedAppIds());
  useEffect(() => {
    if (pinnedAppIds) setLocalPinnedIds(pinnedAppIds);
  }, [pinnedAppIds]);
  useEffect(() => {
    const syncPins = () => {
      if (!pinnedAppIds) setLocalPinnedIds(loadPinnedAppIds());
    };
    window.addEventListener(TASKBAR_PINS_CHANGED_EVENT, syncPins);
    return () => window.removeEventListener(TASKBAR_PINS_CHANGED_EVENT, syncPins);
  }, [pinnedAppIds]);

  const effectivePinnedIds = pinnedAppIds ?? localPinnedIds;
  const effectivePinnedIdsRef = useRef<TaskbarPinId[]>(effectivePinnedIds);
  effectivePinnedIdsRef.current = effectivePinnedIds;

  const getShortcutPinId = (sc: DesktopShortcut): TaskbarPinId | null => {
    if (sc.customAppId && isCustomAppPinId(sc.customAppId)) {
      return sc.customAppId;
    }
    if (!sc.targetFilePath && !sc.targetFolderId && sc.appId !== 'webapp' && sc.appId in APPS) {
      return sc.appId;
    }
    return null;
  };

  const handleTogglePinToTaskbar = (appId: TaskbarPinId) => {
    if (onTogglePinApp) {
      onTogglePinApp(appId);
    } else {
      const next = savePinnedAppIds(toggleTaskbarPin(effectivePinnedIdsRef.current, appId));
      setLocalPinnedIds(next);
    }
  };
  const handleTogglePinToTaskbarRef = useRef(handleTogglePinToTaskbar);
  handleTogglePinToTaskbarRef.current = handleTogglePinToTaskbar;

  const effectiveInstalledApps = useMemo(
    () => installedApps ?? loadInstalledApps(),
    [installedApps]
  );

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

  const [userDesktopShortcutIds, setUserDesktopShortcutIds] = useState<string[]>(() =>
    loadUserDesktopShortcutIds()
  );

  useEffect(() => {
    const syncDesktopShortcuts = () => setUserDesktopShortcutIds(loadUserDesktopShortcutIds());
    window.addEventListener(DESKTOP_USER_SHORTCUTS_CHANGED_EVENT, syncDesktopShortcuts);
    window.addEventListener('storage', syncDesktopShortcuts);
    return () => {
      window.removeEventListener(DESKTOP_USER_SHORTCUTS_CHANGED_EVENT, syncDesktopShortcuts);
      window.removeEventListener('storage', syncDesktopShortcuts);
    };
  }, []);

  const visibleShortcuts = useMemo(() => {
    const base = getVisibleDesktopShortcuts(effectiveInstalledApps, userDesktopShortcutIds);
    const customShortcuts: DesktopShortcut[] = customInstalledApps
      .filter((app) => app.showOnDesktop)
      .map((app) => ({
        id: `sc-${app.id}`,
        name: app.name,
        appId: 'webapp' as AppId,
        iconName: getCustomAppIconName(app),
        customAppId: app.id,
        launchUrl: app.launchUrl,
      }));
    return [...base, ...customShortcuts];
  }, [effectiveInstalledApps, userDesktopShortcutIds, customInstalledApps]);
  const visibleShortcutsRef = useRef<DesktopShortcut[]>(visibleShortcuts);
  visibleShortcutsRef.current = visibleShortcuts;

  const [shortcutPositions, setShortcutPositions] = useState<Record<string, ShortcutPosition>>(() => {
    const initialVisible = getVisibleDesktopShortcuts(
      installedApps ?? loadInstalledApps(),
      loadUserDesktopShortcutIds()
    );
    const initialCustom: DesktopShortcut[] = loadCustomInstalledApps()
      .filter((app) => app.showOnDesktop)
      .map((app) => ({
        id: `sc-${app.id}`,
        name: app.name,
        appId: 'webapp' as AppId,
        iconName: getCustomAppIconName(app),
        customAppId: app.id,
        launchUrl: app.launchUrl,
      }));
    const allInitial = [...initialVisible, ...initialCustom];
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 900;
    try {
      const saved = localStorage.getItem('win11_shortcut_positions_v3');
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, ShortcutPosition>;
        return reconcileSavedShortcutPositions(
          allInitial,
          parsed,
          viewportHeight,
          'medium',
          viewportWidth,
          alignToGrid
        );
      }
    } catch {}
    return computeDefaultShortcutPositions(allInitial, viewportHeight, 'medium');
  });

  const alignToGridRef = useRef(alignToGrid);
  alignToGridRef.current = alignToGrid;

  const positionsMatch = (
    a: Record<string, ShortcutPosition>,
    b: Record<string, ShortcutPosition>,
    shortcuts: DesktopShortcut[]
  ) =>
    shortcuts.every((sc) => {
      const pa = a[sc.id];
      const pb = b[sc.id];
      return Boolean(pa && pb && pa.x === pb.x && pa.y === pb.y);
    });

  // Always assign free slots & separate any collisions when shortcuts change or icon size changes
  useEffect(() => {
    setShortcutPositions((prev) => {
      const resolved = resolveShortcutCollisions(
        visibleShortcuts,
        prev,
        window.innerWidth,
        window.innerHeight,
        iconSize,
        alignToGrid
      );
      return positionsMatch(prev, resolved, visibleShortcuts) ? prev : resolved;
    });
  }, [visibleShortcuts, iconSize, alignToGrid]);

  useEffect(() => {
    try {
      localStorage.setItem('win11_shortcut_positions_v3', JSON.stringify(shortcutPositions));
    } catch {}
  }, [shortcutPositions]);

  useEffect(() => {
    try {
      localStorage.setItem('win11_align_grid_v1', String(alignToGrid));
    } catch {}
  }, [alignToGrid]);

  // Keep shortcuts inside viewport AND collision-free when window resizes
  useEffect(() => {
    const onResize = () => {
      setShortcutPositions((prev) => {
        const list = visibleShortcutsRef.current;
        const resolved = resolveShortcutCollisions(
          list,
          prev,
          window.innerWidth,
          window.innerHeight,
          iconSize,
          alignToGridRef.current
        );
        return positionsMatch(prev, resolved, list) ? prev : resolved;
      });
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        desktopDragCleanupRef.current?.();
      }
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [iconSize]);

  useEffect(() => {
    const syncCustomNames = () => {
      const fresh = loadCustomShortcutNames();
      setCustomShortcutNames((prev) =>
        JSON.stringify(prev) === JSON.stringify(fresh) ? prev : fresh
      );
    };
    window.addEventListener('win11-shortcut-names-changed', syncCustomNames);
    window.addEventListener('storage', syncCustomNames);
    return () => {
      window.removeEventListener('win11-shortcut-names-changed', syncCustomNames);
      window.removeEventListener('storage', syncCustomNames);
    };
  }, []);

  const customShortcutNamesRef = useRef(customShortcutNames);
  customShortcutNamesRef.current = customShortcutNames;

  const startRenameShortcut = (sc: DesktopShortcut) => {
    setContextMenu(null);
    setShortcutContextMenu(null);
    setSelectedShortcuts([sc.id]);
    setRenamingShortcutId(sc.id);
    setRenameDraft(resolveShortcutName(sc.id, sc.name, customShortcutNamesRef.current));
  };

  const finishRenameShortcut = (sc: DesktopShortcut, save: boolean) => {
    if (save) {
      const prev = customShortcutNamesRef.current;
      const next = commitShortcutRename(prev, sc.id, renameDraft, sc.name);
      if (next !== prev) {
        customShortcutNamesRef.current = next;
        setCustomShortcutNames(next);
        saveCustomShortcutNames(next);
      }
    }
    setRenamingShortcutId(null);
    setRenameDraft('');
  };

  // Refs to keep global listeners & rAF marquee loop stable without reattaching every render
  const selectedShortcutsRef = useRef(selectedShortcuts);
  selectedShortcutsRef.current = selectedShortcuts;
  const renamingShortcutIdRef = useRef(renamingShortcutId);
  renamingShortcutIdRef.current = renamingShortcutId;
  const startRenameShortcutRef = useRef(startRenameShortcut);
  startRenameShortcutRef.current = startRenameShortcut;
  const shortcutPositionsRef = useRef(shortcutPositions);
  shortcutPositionsRef.current = shortcutPositions;
  const iconSizeRef = useRef(iconSize);
  iconSizeRef.current = iconSize;

  const onUninstallAppRef = useRef(onUninstallApp);
  onUninstallAppRef.current = onUninstallApp;
  const activeWindowIdRef = useRef(activeWindowId);
  activeWindowIdRef.current = activeWindowId;

  // Dismiss desktop context menus on Escape or clicking outside (including Taskbar/windows)
  useEffect(() => {
    const onGlobalPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('[data-desktop-context-menu="true"]')) {
        setContextMenu(null);
        setActiveDesktopSubmenu(null);
      }
      if (!target.closest('[data-shortcut-context-menu="true"]')) {
        setShortcutContextMenu(null);
      }
    };
    window.addEventListener('pointerdown', onGlobalPointerDown, true);
    return () => window.removeEventListener('pointerdown', onGlobalPointerDown, true);
  }, []);

  // F2 to rename, Ctrl+A to select all shortcuts, F5 to refresh, Enter to open, Delete to uninstall
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      if (e.key === 'Escape') {
        setContextMenu(null);
        setActiveDesktopSubmenu(null);
        setShortcutContextMenu(null);
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && windows.length === 0) {
        e.preventDefault();
        setSelectedShortcuts(visibleShortcutsRef.current.map((s) => s.id));
        return;
      }
      if (e.key === 'F5' && windows.length === 0) {
        e.preventDefault();
        setContextMenu(null);
        setActiveDesktopSubmenu(null);
        setShortcutContextMenu(null);
        return;
      }
      if (activeWindowIdRef.current) {
        return;
      }
      const selected = selectedShortcutsRef.current;
      if (e.key === 'F2' && selected.length === 1) {
        const sc = visibleShortcutsRef.current.find((item) => item.id === selected[0]);
        if (sc) {
          e.preventDefault();
          startRenameShortcutRef.current(sc);
        }
      } else if (e.key === 'Enter' && selected.length === 1 && !renamingShortcutIdRef.current) {
        const sc = visibleShortcutsRef.current.find((item) => item.id === selected[0]);
        if (sc) {
          e.preventDefault();
          handleShortcutDoubleClickRef.current(sc);
        }
      } else if (e.key === 'Delete' && selected.length > 0 && !renamingShortcutIdRef.current) {
        e.preventDefault();
        for (const id of selected) {
          onUninstallAppRef.current?.(id);
        }
        setSelectedShortcuts([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [windows.length]);

  // Marquee drag state
  const [marquee, setMarquee] = useState<{ startX: number; startY: number; currX: number; currY: number } | null>(null);
  const marqueeRef = useRef(marquee);
  marqueeRef.current = marquee;
  const pendingMarqueeRef = useRef<{ startX: number; startY: number; currX: number; currY: number } | null>(null);
  const marqueeRafRef = useRef<number | null>(null);

  const desktopDragCleanupRef = useRef<(() => void) | null>(null);
  const marqueeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      desktopDragCleanupRef.current?.();
      marqueeCleanupRef.current?.();
      delete document.documentElement.dataset.draggingActive;
      if (marqueeRafRef.current !== null) {
        cancelAnimationFrame(marqueeRafRef.current);
      }
    };
  }, []);

  const desktopRef = useRef<HTMLDivElement>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const lastShortcutPointerDownRef = useRef<{ id: string; time: number } | null>(null);

  const handleShortcutClick = (sc: DesktopShortcut, e: React.MouseEvent) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setContextMenu(null);
    setShortcutContextMenu(null);
    if (e.ctrlKey || e.metaKey) {
      setSelectedShortcuts((prev) =>
        prev.includes(sc.id) ? prev.filter((id) => id !== sc.id) : [...prev, sc.id]
      );
    } else {
      setSelectedShortcuts([sc.id]);
    }
  };

  const handleShortcutPointerDown = (sc: DesktopShortcut, e: React.PointerEvent) => {
    if (e.button !== 0 || renamingShortcutId === sc.id) return;
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    e.stopPropagation();
    setContextMenu(null);
    setShortcutContextMenu(null);

    // Use Windows 11's snappy 6px drag threshold normally, and a 16px guard on rapid second clicks
    // so double-click micro-jitter never drags while clicking and immediately dragging still works.
    const now = performance.now();
    const prevDown = lastShortcutPointerDownRef.current;
    const isRapidSecondClick = Boolean(prevDown && prevDown.id === sc.id && now - prevDown.time < 380);
    lastShortcutPointerDownRef.current = { id: sc.id, time: now };
    const dragThresholdPx = getDesktopDragThresholdPx(isRapidSecondClick);

    const targetEl = e.currentTarget as HTMLElement;
    const pointerId = e.pointerId;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const activeSelection = selectedShortcuts.includes(sc.id) ? selectedShortcuts : [sc.id];
    // Like Windows 11 Explorer, immediately select an unselected icon on pointerdown (unless Ctrl/Meta toggling)
    if (!e.ctrlKey && !e.metaKey && !selectedShortcuts.includes(sc.id)) {
      setSelectedShortcuts([sc.id]);
    }
    const baseSnapshot = { ...shortcutPositions };
    const startPositions: Record<string, ShortcutPosition> = {};
    for (const id of activeSelection) {
      startPositions[id] = baseSnapshot[id] || { x: 12, y: 12 };
    }

    const { width, height } = getShortcutCellDimensions(iconSize);
    const minX = 4;
    const minY = 4;
    const maxX = Math.max(minX, window.innerWidth - width - 4);
    const maxY = Math.max(minY, window.innerHeight - TASKBAR_HEIGHT - height - 4);

    let minDx = -Infinity;
    let maxDx = Infinity;
    let minDy = -Infinity;
    let maxDy = Infinity;
    for (const id of activeSelection) {
      const base = startPositions[id];
      if (!base) continue;
      minDx = Math.max(minDx, minX - base.x);
      maxDx = Math.min(maxDx, maxX - base.x);
      minDy = Math.max(minDy, minY - base.y);
      maxDy = Math.min(maxDy, maxY - base.y);
    }
    if (minDx > maxDx) {
      minDx = 0;
      maxDx = 0;
    }
    if (minDy > maxDy) {
      minDy = 0;
      maxDy = 0;
    }

    const allIds = visibleShortcutsRef.current.map((item) => item.id);
    const deletableDraggedIds = getDeletableShortcutIds(activeSelection, canUninstallShortcut);
    const pinnablePinId = activeSelection.length === 1 ? getShortcutPinId(sc) : null;
    let recycleRect: DOMRect | null = null;
    let lastOverRecycleBin = false;
    let lastOverRecycleBinBlocked = false;
    let lastOverTaskbar = false;
    let hasMoved = false;
    let cancelled = false;
    const prevUserSelect = document.body.style.userSelect;
    desktopDragCleanupRef.current?.();

    const getClampedDelta = (clientX: number, clientY: number) => ({
      dx: Math.round(Math.max(minDx, Math.min(maxDx, clientX - startClientX))),
      dy: Math.round(Math.max(minDy, Math.min(maxDy, clientY - startClientY))),
    });

    const isOverTaskbarZone = (clientY: number) =>
      Boolean(pinnablePinId) && clientY >= window.innerHeight - TASKBAR_HEIGHT - 8;

    const onPointerMove = (ev: PointerEvent) => {
      if (cancelled) return;
      const rawDx = ev.clientX - startClientX;
      const rawDy = ev.clientY - startClientY;
      if (!hasMoved && Math.hypot(rawDx, rawDy) > dragThresholdPx) {
        hasMoved = true;
        try {
          targetEl.setPointerCapture(pointerId);
        } catch {}
        document.body.style.userSelect = 'none';
        document.documentElement.dataset.draggingActive = 'true';
        setSelectedShortcuts(activeSelection);
        const binEl = desktopRef.current?.querySelector<HTMLElement>('[data-shortcut-id="sc-recycle"]');
        recycleRect = binEl ? binEl.getBoundingClientRect() : null;
        const { dx, dy } = getClampedDelta(ev.clientX, ev.clientY);
        ghostOffsetRef.current = { x: dx, y: dy };
        dragCursorRef.current = { x: ev.clientX, y: ev.clientY };
        const overTaskbar = isOverTaskbarZone(ev.clientY);
        const pointerOverBin =
          !overTaskbar &&
          !activeSelection.includes('sc-recycle') &&
          isPointerOverTargetRect(ev.clientX, ev.clientY, recycleRect, 8);
        const overBin = pointerOverBin && deletableDraggedIds.length > 0;
        const overBinBlocked = pointerOverBin && deletableDraggedIds.length === 0;
        lastOverTaskbar = overTaskbar;
        lastOverRecycleBin = overBin;
        lastOverRecycleBinBlocked = overBinBlocked;
        setIsHoveringTaskbarToPin(overTaskbar);
        setHoverTaskbarAlreadyPinned(
          Boolean(pinnablePinId && effectivePinnedIdsRef.current.includes(pinnablePinId))
        );
        setIsHoveringRecycleBin(overBin);
        setIsHoveringRecycleBinBlocked(overBinBlocked);
        setDragGhost({
          anchorId: sc.id,
          ids: activeSelection,
          basePositions: startPositions,
          deletableCount: deletableDraggedIds.length,
        });
        return;
      }
      if (!hasMoved) return;
      ev.preventDefault();

      const { dx, dy } = getClampedDelta(ev.clientX, ev.clientY);
      ghostOffsetRef.current = { x: dx, y: dy };
      dragCursorRef.current = { x: ev.clientX, y: ev.clientY };
      if (ghostLayerRef.current) {
        ghostLayerRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }

      const overTaskbar = isOverTaskbarZone(ev.clientY);
      if (dragTooltipRef.current) {
        const tipX = Math.max(8, Math.min(window.innerWidth - 170, Math.round(ev.clientX + 14)));
        const tipY = overTaskbar
          ? Math.max(8, Math.round(ev.clientY - 34))
          : Math.round(ev.clientY + 20);
        dragTooltipRef.current.style.transform = `translate3d(${tipX}px, ${tipY}px, 0)`;
      }

      if (overTaskbar !== lastOverTaskbar) {
        lastOverTaskbar = overTaskbar;
        setIsHoveringTaskbarToPin(overTaskbar);
        if (overTaskbar && pinnablePinId) {
          setHoverTaskbarAlreadyPinned(effectivePinnedIdsRef.current.includes(pinnablePinId));
        }
      }

      const pointerOverBin =
        !overTaskbar &&
        !activeSelection.includes('sc-recycle') &&
        isPointerOverTargetRect(ev.clientX, ev.clientY, recycleRect, 8);
      const overBin = pointerOverBin && deletableDraggedIds.length > 0;
      const overBinBlocked = pointerOverBin && deletableDraggedIds.length === 0;
      if (overBin !== lastOverRecycleBin) {
        lastOverRecycleBin = overBin;
        setIsHoveringRecycleBin(overBin);
      }
      if (overBinBlocked !== lastOverRecycleBinBlocked) {
        lastOverRecycleBinBlocked = overBinBlocked;
        setIsHoveringRecycleBinBlocked(overBinBlocked);
      }
    };

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', cancelDrag);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('contextmenu', onContextCancel, true);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {}
      document.body.style.userSelect = prevUserSelect;
      delete document.documentElement.dataset.draggingActive;
      desktopDragCleanupRef.current = null;
    };

    const cancelDrag = () => {
      cancelled = true;
      cleanupListeners();
      ghostOffsetRef.current = { x: 0, y: 0 };
      setDragGhost(null);
      setIsHoveringRecycleBin(false);
      setIsHoveringRecycleBinBlocked(false);
      setIsHoveringTaskbarToPin(false);
    };

    const onContextCancel = (ev: MouseEvent) => {
      if (hasMoved) {
        ev.preventDefault();
        ev.stopPropagation();
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
        cancelDrag();
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && hasMoved) {
        ev.preventDefault();
        ev.stopPropagation();
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
        cancelDrag();
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      cleanupListeners();
      if (cancelled) return;

      if (hasMoved) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);

        const droppedOnTaskbar =
          ev.type === 'pointerup' &&
          Boolean(pinnablePinId) &&
          (lastOverTaskbar || isOverTaskbarZone(ev.clientY));

        if (droppedOnTaskbar && pinnablePinId) {
          ghostOffsetRef.current = { x: 0, y: 0 };
          setDragGhost(null);
          setIsHoveringRecycleBin(false);
          setIsHoveringRecycleBinBlocked(false);
          setIsHoveringTaskbarToPin(false);
          if (!effectivePinnedIdsRef.current.includes(pinnablePinId)) {
            handleTogglePinToTaskbarRef.current(pinnablePinId);
            onNotify?.('Taskbar', `Pinned ${sc.name} to the taskbar.`);
          } else {
            onNotify?.('Taskbar', `${sc.name} is already pinned to the taskbar.`);
          }
          return;
        }

        const droppedOnRecycleBin =
          ev.type === 'pointerup' &&
          deletableDraggedIds.length > 0 &&
          (lastOverRecycleBin || isPointerOverTargetRect(ev.clientX, ev.clientY, recycleRect, 8));

        if (droppedOnRecycleBin) {
          ghostOffsetRef.current = { x: 0, y: 0 };
          setDragGhost(null);
          setIsHoveringRecycleBin(false);
          setIsHoveringRecycleBinBlocked(false);
          setIsHoveringTaskbarToPin(false);
          setSelectedShortcuts([]);
          setRecycleDropPulse(true);
          window.setTimeout(() => setRecycleDropPulse(false), 260);
          for (const id of deletableDraggedIds) {
            onUninstallAppRef.current?.(id);
          }
          return;
        }

        if (lastOverRecycleBinBlocked) {
          ghostOffsetRef.current = { x: 0, y: 0 };
          setDragGhost(null);
          setIsHoveringRecycleBin(false);
          setIsHoveringRecycleBinBlocked(false);
          setIsHoveringTaskbarToPin(false);
          return;
        }

        const finalDelta =
          ev.type === 'pointerup'
            ? getClampedDelta(ev.clientX, ev.clientY)
            : { dx: ghostOffsetRef.current.x, dy: ghostOffsetRef.current.y };

        const movedPositions: Record<string, ShortcutPosition> = {};
        for (const id of activeSelection) {
          const base = startPositions[id];
          if (!base) continue;
          movedPositions[id] = {
            x: base.x + finalDelta.dx,
            y: base.y + finalDelta.dy,
          };
        }

        const finalPositions = resolveDesktopDropPositions(
          baseSnapshot,
          movedPositions,
          allIds,
          window.innerWidth,
          window.innerHeight,
          iconSize,
          alignToGrid
        );

        // Windows 11 drops instantaneously: floating clone disappears immediately and icon teleports into slot at full opacity
        ghostOffsetRef.current = { x: 0, y: 0 };
        setDragGhost(null);
        setIsHoveringRecycleBin(false);
        setIsHoveringRecycleBinBlocked(false);
        setIsHoveringTaskbarToPin(false);
        setShortcutPositions(finalPositions);
        return;
      }
      ghostOffsetRef.current = { x: 0, y: 0 };
      setDragGhost(null);
      setIsHoveringRecycleBin(false);
      setIsHoveringRecycleBinBlocked(false);
      setIsHoveringTaskbarToPin(false);
    };

    desktopDragCleanupRef.current = cancelDrag;
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', cancelDrag);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('contextmenu', onContextCancel, true);
  };

  const handleShortcutDoubleClick = (sc: DesktopShortcut) => {
    setSelectedShortcuts([]);
    if (sc.customAppId) {
      const customApp = customInstalledApps.find((a) => a.id === sc.customAppId);
      if (customApp) {
        if (customApp.launchUrl === 'internal://blender') {
          onLaunchApp('blender');
          return;
        }
        if (customApp.launchUrl === 'internal://notepad') {
          onLaunchApp('notepad');
          return;
        }
        onLaunchApp('webapp', {
          customApp,
          customAppId: customApp.id,
          title: customApp.name,
          iconName: sc.iconName,
        });
        return;
      }
    }
    if (sc.targetFilePath) {
      const file = fs.getItemByPath(sc.targetFilePath);
      if (file && file.type === 'file') {
        onOpenFile(file);
        return;
      }
    }
    if (sc.targetFolderId) {
      onLaunchApp(sc.appId, { initialFolderId: sc.targetFolderId });
      return;
    }
    const managed = findManagedAppById(sc.id);
    const launchParams = managed?.launchParams || (sc.launchUrl ? { url: sc.launchUrl } : undefined);
    onLaunchApp(sc.appId, launchParams);
  };

  const handleShortcutDoubleClickRef = useRef(handleShortcutDoubleClick);
  handleShortcutDoubleClickRef.current = handleShortcutDoubleClick;

  const handleContextMenu = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        '.window-frame, .desktop-shortcut, footer, [data-desktop-context-menu="true"], [data-shortcut-context-menu="true"], [data-snap-layouts-menu="true"]'
      )
    ) {
      setContextMenu(null);
      setShortcutContextMenu(null);
      return;
    }
    e.preventDefault();
    setShortcutContextMenu(null);
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if (
      (e.target as HTMLElement).closest('.desktop-shortcut') ||
      (e.target as HTMLElement).closest('.window-frame') ||
      (e.target as HTMLElement).closest('footer') ||
      (e.target as HTMLElement).closest('button') ||
      (e.target as HTMLElement).closest('input')
    ) {
      return;
    }
    marqueeCleanupRef.current?.();
    setContextMenu(null);
    setShortcutContextMenu(null);
    if (renamingShortcutId) {
      const targetSc = visibleShortcutsRef.current.find((item) => item.id === renamingShortcutId);
      if (targetSc) finishRenameShortcut(targetSc, true);
    }
    setSelectedShortcuts([]);
    onBlurWindow?.();
    const initialBox = { startX: e.clientX, startY: e.clientY, currX: e.clientX, currY: e.clientY };
    marqueeRef.current = initialBox;
    setMarquee(initialBox);
    document.documentElement.dataset.draggingActive = 'true';

    const onWindowMove = (ev: PointerEvent) => {
      const activeMarquee = marqueeRef.current;
      if (!activeMarquee) return;
      pendingMarqueeRef.current = { ...activeMarquee, currX: ev.clientX, currY: ev.clientY };
      if (marqueeRafRef.current !== null) return;

      marqueeRafRef.current = requestAnimationFrame(() => {
        marqueeRafRef.current = null;
        const nextMarquee = pendingMarqueeRef.current;
        if (!nextMarquee || !marqueeRef.current) return;
        marqueeRef.current = nextMarquee;
        setMarquee(nextMarquee);

        const left = Math.min(nextMarquee.startX, nextMarquee.currX);
        const right = Math.max(nextMarquee.startX, nextMarquee.currX);
        const top = Math.min(nextMarquee.startY, nextMarquee.currY);
        const bottom = Math.max(nextMarquee.startY, nextMarquee.currY);

        const { width, height } = getShortcutCellDimensions(iconSizeRef.current);
        const positions = shortcutPositionsRef.current;
        const hits = visibleShortcutsRef.current
          .filter((sc) => {
            const pos = positions[sc.id] || { x: 12, y: 12 };
            return pos.x < right && pos.x + width > left && pos.y < bottom && pos.y + height > top;
          })
          .map((sc) => sc.id);

        const prevHits = selectedShortcutsRef.current;
        const changed = hits.length !== prevHits.length || hits.some((id, i) => prevHits[i] !== id);
        if (changed) {
          setSelectedShortcuts(hits);
        }
      });
    };

    const endMarquee = () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', endMarquee);
      window.removeEventListener('pointercancel', endMarquee);
      window.removeEventListener('blur', endMarquee);
      delete document.documentElement.dataset.draggingActive;
      marqueeCleanupRef.current = null;
      if (marqueeRafRef.current !== null) {
        cancelAnimationFrame(marqueeRafRef.current);
        marqueeRafRef.current = null;
      }
      pendingMarqueeRef.current = null;
      if (marqueeRef.current) {
        marqueeRef.current = null;
        setMarquee(null);
      }
    };

    marqueeCleanupRef.current = endMarquee;
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', endMarquee);
    window.addEventListener('pointercancel', endMarquee);
    window.addEventListener('blur', endMarquee);
  };

  // Render open app content
  const renderAppContent = (win: AppWindow) => {
    const isDark = settings.theme === 'dark';
    switch (win.appId) {
      case 'explorer':
        return (
          <ExplorerApp
            fs={fs}
            initialFolderId={win.params?.initialFolderId || 'home'}
            openRecycleProps={Boolean(win.params?.openRecycleProps)}
            onOpenFile={onOpenFile}
            onNotify={onNotify}
            onSetWallpaper={(url) => onUpdateSettings({ wallpaper: url })}
            currentWallpaper={settings.wallpaper}
            isDark={isDark}
          />
        );
      case 'browser': {
        const browserPerf = resolvePerformanceFlags(settings);
        return (
          <BrowserApp
            isDark={isDark}
            initialUrl={win.params?.url}
            suspendBackgroundTabs={browserPerf.suspendBackgroundTabs}
            isWindowMinimized={win.isMinimized}
            onCloseWindow={() => onCloseWindow(win.id)}
            onSaveDownloadToFs={(fileName, content) => {
              fs.createFile('downloads', fileName, content);
              onNotify?.('Download Complete', `Saved ${fileName} to C:\\Users\\User\\Downloads`);
            }}
            onOpenDownloadedFile={(fileName) => {
              const dlFiles = fs.getChildren('downloads');
              const match = dlFiles.find(
                (item) => item.type === 'file' && item.name.toLowerCase() === fileName.toLowerCase()
              );
              if (match) {
                onOpenFile(match);
              } else {
                const created = fs.createFile('downloads', fileName, '');
                onOpenFile(created);
              }
            }}
            onOpenDownloadsFolder={() => {
              onLaunchApp('explorer', { initialFolderId: 'downloads' });
            }}
            onLaunchCustomApp={(customApp) => {
              const iconName = getCustomAppIconName(customApp);
              onLaunchApp('webapp', {
                customApp,
                customAppId: customApp.id,
                title: customApp.name,
                iconName,
              });
              onNotify?.(
                'App installed',
                `${customApp.name} was installed as a Windows 11 app on your Desktop.`
              );
            }}
          />
        );
      }
      case 'cmd':
        return (
          <TerminalApp
            fs={fs}
            initialShell={win.params?.initialShell}
            runningApps={windows.map(w => ({ id: w.id, name: w.appId }))}
            onCloseWindow={() => onCloseWindow(win.id)}
            onAction={(action) => {
              if (action?.type === 'launch_app') {
                onLaunchApp(action.payload as AppId, action.params);
              } else if (action?.type === 'close_app') {
                onCloseWindow(action.payload);
              } else if (action?.type === 'change_theme') {
                onUpdateSettings({ theme: action.payload as 'light' | 'dark' });
              }
            }}
          />
        );
      case 'settings':
        return (
          <SettingsApp
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onResetSettings={onResetSettings}
            isDark={isDark}
            installedApps={effectiveInstalledApps}
            onUninstallApp={onUninstallApp}
            initialSection={win.params?.initialSection}
          />
        );
      case 'notepad':
        return (
          <NotepadApp
            fs={fs}
            fileItem={win.params?.fileItem}
            filePath={win.params?.filePath}
            isDark={isDark}
          />
        );
      case 'calc':
        return <CalculatorApp isDark={isDark} />;
      case 'taskmgr':
        return (
          <TaskManagerApp
            windows={windows}
            onCloseWindow={onCloseWindow}
            onLaunchApp={onLaunchApp}
            isDark={isDark}
            fpsBoost={Boolean(settings.fpsBoost)}
            onToggleFpsBoost={() => onUpdateSettings({ fpsBoost: !settings.fpsBoost })}
          />
        );
      case 'store':
        return (
          <StoreApp
            onLaunchApp={onLaunchApp}
            isDark={isDark}
            installedApps={effectiveInstalledApps}
            trashedAppIds={trashedAppIds}
            onInstallApp={onInstallApp}
            onUninstallApp={onUninstallApp}
            fpsBoost={Boolean(settings.fpsBoost)}
          />
        );
      case 'three3d':
        return (
          <ThreeDApp
            isDark={isDark}
            fpsBoost={Boolean(settings.fpsBoost || settings.reduceWallpaperEffects)}
          />
        );
      case 'blender':
        return (
          <BlenderApp
            isDark={isDark}
            fpsBoost={Boolean(settings.fpsBoost || settings.reduceWallpaperEffects)}
          />
        );
      case 'paint':
        return (
          <PaintApp
            fs={fs}
            initialImageSrc={win.params?.initialImageSrc}
            initialFileName={win.params?.initialFileName}
            onNotify={onNotify}
            onSetWallpaper={(dataUrl) => {
              onUpdateSettings({ wallpaper: dataUrl });
            }}
            isDark={isDark}
          />
        );
      case 'photos':
        return (
          <PhotosApp
            fs={fs}
            initialFileItem={win.params?.fileItem}
            onSetWallpaper={(url) => {
              onUpdateSettings({ wallpaper: url });
            }}
            onEditInPaint={(imageSrc, fileName) => {
              onLaunchApp('paint', { initialImageSrc: imageSrc, initialFileName: fileName });
            }}
            onNotify={onNotify}
            isDark={isDark}
          />
        );
      case 'clock':
        return (
          <ClockApp
            onNotify={onNotify}
            soundsEnabled={settings.soundsEnabled}
            isDark={isDark}
          />
        );
      case 'stickynotes':
        return <StickyNotesApp isDark={isDark} />;
      case 'chat':
        return <LocalChatApp isDark={isDark} onNotify={onNotify} />;
      case 'webapp': {
        const customPinId =
          win.params?.customAppId && isCustomAppPinId(win.params.customAppId)
            ? (win.params.customAppId as TaskbarPinId)
            : null;
        return (
          <WebAppRunner
            app={win.params?.customApp}
            title={win.params?.title || win.title}
            launchUrl={win.params?.launchUrl}
            htmlContent={win.params?.htmlContent}
            dataUrl={win.params?.dataUrl}
            kind={win.params?.kind}
            fileName={win.params?.fileName}
            accentColor={win.params?.accentColor}
            iconLetter={win.params?.iconLetter}
            isDark={isDark}
            fs={fs}
            onNotify={onNotify}
            onLaunchTerminal={() => onLaunchApp('cmd')}
            onOpenDownloads={() => onLaunchApp('explorer', { initialFolderId: 'downloads' })}
            isPinnedToTaskbar={customPinId ? effectivePinnedIds.includes(customPinId) : undefined}
            onTogglePinToTaskbar={
              customPinId ? () => handleTogglePinToTaskbar(customPinId) : undefined
            }
            onUninstallApp={onUninstallApp}
          />
        );
      }
      default:
        return <div className="p-4">App not found</div>;
    }
  };

  const sizeClass = iconSize === 'small' ? 'w-[76px] h-[78px] text-[11px]' : iconSize === 'large' ? 'w-[98px] h-[104px] text-[12.5px]' : 'w-[82px] h-[88px] text-[12px]';
  const iconPixel = iconSize === 'small' ? 32 : iconSize === 'large' ? 52 : 44;
  const shortcutArrowSize = iconSize === 'small' ? 11 : iconSize === 'large' ? 15 : 13;
  const desktopPerfFlags = resolvePerformanceFlags(settings);
  useEffect(() => {
    if (settings.wallpaper === lastWallpaperRef.current) return;
    const previous = lastWallpaperRef.current;
    lastWallpaperRef.current = settings.wallpaper;
    if (desktopPerfFlags.reduceAnimations || settings.fpsBoost) {
      setPrevWallpaper(null);
      return;
    }
    setPrevWallpaper(previous);
    const timer = window.setTimeout(() => {
      setPrevWallpaper(null);
    }, 340);
    return () => window.clearTimeout(timer);
  }, [settings.wallpaper, desktopPerfFlags.reduceAnimations, settings.fpsBoost]);

  const brightnessOpacity = computeBrightnessOverlayOpacity(settings.brightness);

  return (
    <div
      ref={desktopRef}
      onDragStart={(e) => {
        const el = e.target as HTMLElement | null;
        if (!el || !el.closest('[draggable="true"]')) {
          e.preventDefault();
        }
      }}
      onContextMenu={handleContextMenu}
      onPointerDown={handlePointerDown}
      className="relative w-screen h-screen overflow-hidden select-none bg-cover bg-center font-sans"
      style={{ backgroundImage: `url(${resolvePublicAssetUrl(settings.wallpaper)})` }}
    >
      {/* Silky Windows 11 wallpaper & Light/Dark mode crossfade layer */}
      {prevWallpaper && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center pointer-events-none z-0 win11-wallpaper-fade-out"
          style={{ backgroundImage: `url(${resolvePublicAssetUrl(prevWallpaper)})` }}
        />
      )}

      {/* Authentic Windows 11 clean wallpaper canvas — no murky side vignette; crisp icon shadows handle label legibility */}

      {/* Night Light authentic Windows 11 warm color temperature overlay across entire display */}
      <div
        data-night-light-overlay={settings.nightLight ? 'on' : 'off'}
        className="fixed inset-0 pointer-events-none z-[95] transition-opacity duration-[400ms] ease-out will-change-[opacity]"
        style={{
          opacity: settings.nightLight
            ? Number((0.1 + ((settings.nightLightStrength ?? 50) / 100) * 0.34).toFixed(3))
            : 0,
          background: 'rgb(255, 168, 76)',
          mixBlendMode: 'multiply',
        }}
      />

      {/* Brightness smooth dimming overlay across entire display */}
      <div
        data-brightness-overlay="true"
        className="fixed inset-0 bg-black pointer-events-none z-[95] transition-opacity duration-200 ease-out will-change-[opacity]"
        style={{ opacity: brightnessOpacity }}
      />

      {/* Authentic Windows 11 Sharp Marquee Selection Rectangle */}
      {marquee && (
        <div
          data-testid="desktop-marquee"
          className="absolute border pointer-events-none z-[15] rounded-none"
          style={{
            left: Math.min(marquee.startX, marquee.currX),
            top: Math.min(marquee.startY, marquee.currY),
            width: Math.abs(marquee.currX - marquee.startX),
            height: Math.abs(marquee.currY - marquee.startY),
            borderColor: '#0078D4',
            backgroundColor: 'rgba(0, 120, 212, 0.22)',
          }}
        />
      )}

      {/* Freely Draggable Desktop Shortcuts Layer */}
      {showDesktopIcons && (
      <div className="absolute inset-0 bottom-12 z-10 pointer-events-none">
        {visibleShortcuts.map((sc) => {
          const displayName = resolveShortcutName(sc.id, sc.name, customShortcutNames);
          const isRenaming = renamingShortcutId === sc.id;
          const isSelected = selectedShortcuts.includes(sc.id);
          const isAnyDragging = dragGhost !== null;
          const isBeingDragged = dragGhost?.ids.includes(sc.id) ?? false;
          const isRecycleDropTarget = sc.id === 'sc-recycle' && isHoveringRecycleBin;
          const isRecyclePulsing = sc.id === 'sc-recycle' && recycleDropPulse;
          const pos = shortcutPositions[sc.id] || { x: 12, y: 12 };
          const showShortcutArrow = shouldShowDesktopShortcutArrow(sc);
          return (
            <div
              key={sc.id}
              role="button"
              tabIndex={0}
              data-shortcut-id={sc.id}
              data-shortcut-selected={isSelected ? 'true' : undefined}
              data-recycle-drop-hover={isRecycleDropTarget ? 'true' : undefined}
              aria-label={displayName}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onPointerDown={(e) => handleShortcutPointerDown(sc, e)}
              onClick={(e) => handleShortcutClick(sc, e)}
              onDoubleClick={() => {
                if (!isRenaming) handleShortcutDoubleClick(sc);
              }}
              onKeyDown={(e) => {
                if (!isRenaming && e.key === 'Enter') {
                  e.preventDefault();
                  handleShortcutDoubleClick(sc);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setContextMenu(null);
                setSelectedShortcuts([sc.id]);
                setShortcutContextMenu({ shortcut: sc, x: e.clientX, y: e.clientY });
              }}
              style={{
                left: `${pos.x}px`,
                top: `${pos.y}px`,
              }}
              className={`desktop-shortcut touch-none select-none absolute group flex flex-col items-center justify-start pt-1.5 gap-1 px-1 pb-1 rounded-[4px] border-0 outline-none focus:outline-none focus-visible:outline-none cursor-default text-center ${sizeClass} ${
                isBeingDragged
                  ? 'opacity-100 pointer-events-auto win11-desktop-icon-selected'
                  : isRecycleDropTarget
                  ? 'pointer-events-auto bg-[#7dd3fc]/35 ring-1 ring-inset ring-white/80'
                  : isRecyclePulsing
                  ? 'pointer-events-auto bg-white/[0.3] ring-1 ring-inset ring-white/[0.6]'
                  : isSelected
                  ? 'pointer-events-auto win11-desktop-icon-selected'
                  : isAnyDragging
                  ? 'pointer-events-auto bg-transparent'
                  : 'pointer-events-auto win11-desktop-icon'
              }`}
            >
              <div
                className="win11-desktop-glyph relative drop-shadow-[0_2px_5px_rgba(0,0,0,0.28)] pointer-events-none shrink-0 flex items-center justify-center"
                style={{ width: `${iconPixel}px`, height: `${iconPixel}px` }}
              >
                {renderAppIcon(
                  sc.id === 'sc-recycle' && recycleBinCount > 0 ? 'recycle-full' : sc.iconName,
                  iconPixel
                )}
                {showShortcutArrow && (
                  <span
                    data-shortcut-arrow="true"
                    className="absolute bottom-[1px] left-[1px] pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.38)]"
                  >
                    <WindowsShortcutArrowBadge size={Math.max(10, shortcutArrowSize - 2)} />
                  </span>
                )}
              </div>
              <div className="w-full flex items-center justify-center overflow-hidden">
                {isRenaming ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    data-shortcut-rename-input={sc.id}
                    value={renameDraft}
                    onFocus={(e) => e.currentTarget.select()}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => finishRenameShortcut(sc, true)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        finishRenameShortcut(sc, true);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        finishRenameShortcut(sc, false);
                      }
                    }}
                    className="w-full h-[20px] px-1 py-0 text-[11px] leading-[18px] text-center bg-white dark:bg-[#1e1e1e] text-neutral-900 dark:text-white rounded-[3px] border border-[var(--win-accent)] outline-none shadow-sm box-border"
                  />
                ) : (
                  <span className="text-white [text-shadow:0_1px_2.5px_rgba(0,0,0,0.92),0_0_4px_rgba(0,0,0,0.58)] leading-[15px] font-normal tracking-[-0.005em] line-clamp-2 px-0.5 pointer-events-none">
                    {displayName}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {/* Authentic Windows 11 Explorer translucent dragged icon ghost & cursor badge portaled to body so they glide cleanly above all windows */}
        {dragGhost &&
          typeof document !== 'undefined' &&
          createPortal(
            <>
              <div
                ref={ghostLayerRef}
                style={{
                  transform: `translate3d(${ghostOffsetRef.current.x}px, ${ghostOffsetRef.current.y}px, 0)`,
                  willChange: 'transform',
                }}
                className="pointer-events-none fixed inset-0 z-[9990]"
              >
                {dragGhost.ids.map((id) => {
                  const sc = visibleShortcuts.find((item) => item.id === id);
                  const basePos = dragGhost.basePositions[id];
                  if (!sc || !basePos) return null;
                  const displayName = resolveShortcutName(sc.id, sc.name, customShortcutNames);
                  const showMultiCount = dragGhost.ids.length > 1 && id === dragGhost.anchorId;
                  const showArrow = shouldShowDesktopShortcutArrow(sc);
                  return (
                    <div
                      key={`ghost-${sc.id}`}
                      data-drag-ghost={sc.id}
                      style={{ left: `${basePos.x}px`, top: `${basePos.y}px` }}
                      className={`pointer-events-none absolute flex flex-col items-center justify-start pt-1.5 gap-1 px-1 pb-1 border-0 outline-none text-center opacity-[0.48] ${sizeClass}`}
                    >
                      <div
                        className="relative drop-shadow-[0_6px_14px_rgba(0,0,0,0.42)] pointer-events-none shrink-0 flex items-center justify-center"
                        style={{ width: `${iconPixel}px`, height: `${iconPixel}px` }}
                      >
                        {renderAppIcon(
                          sc.id === 'sc-recycle' && recycleBinCount > 0 ? 'recycle-full' : sc.iconName,
                          iconPixel
                        )}
                        {showArrow && (
                          <span className="absolute -bottom-0.5 -left-0.5 pointer-events-none">
                            <WindowsShortcutArrowBadge size={shortcutArrowSize} />
                          </span>
                        )}
                        {showMultiCount && (
                          <span className="absolute -bottom-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-[4px] bg-[#0067c0] text-white text-[10px] font-semibold flex items-center justify-center shadow">
                            {dragGhost.ids.length}
                          </span>
                        )}
                      </div>
                      <div className="w-full flex items-center justify-center overflow-hidden">
                        <span className="text-white [text-shadow:0_1px_2.5px_rgba(0,0,0,0.92),0_0_4px_rgba(0,0,0,0.58)] leading-[14px] font-normal line-clamp-2 px-0.5 pointer-events-none">
                          {displayName}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {(isHoveringRecycleBin || isHoveringRecycleBinBlocked || isHoveringTaskbarToPin) && (
                <div
                  ref={dragTooltipRef}
                  data-testid={
                    isHoveringTaskbarToPin
                      ? 'desktop-pin-to-taskbar-badge'
                      : isHoveringRecycleBinBlocked
                      ? 'desktop-recycle-blocked-badge'
                      : 'desktop-move-to-recycle-badge'
                  }
                  style={{
                    left: 0,
                    top: 0,
                    transform: `translate3d(${Math.round(dragCursorRef.current.x + 14)}px, ${Math.round(
                      isHoveringTaskbarToPin ? dragCursorRef.current.y - 34 : dragCursorRef.current.y + 20
                    )}px, 0)`,
                    willChange: 'transform',
                  }}
                  className="pointer-events-none fixed z-[9995] flex items-center gap-1.5 px-2 py-[3px] rounded-[4px] border border-black/[0.18] dark:border-white/[0.18] bg-[#ffffff] dark:bg-[#2b2b2b] shadow-[0_4px_12px_rgba(0,0,0,0.22)] text-[11px] leading-[15px] whitespace-nowrap"
                >
                  {isHoveringTaskbarToPin ? (
                    <>
                      <Pin size={12} className="text-[#0067c0] dark:text-[#60cdff] shrink-0" />
                      <span className="font-semibold text-[#005a9e] dark:text-[#60cdff]">
                        {hoverTaskbarAlreadyPinned ? 'Already pinned to taskbar' : 'Pin to taskbar'}
                      </span>
                    </>
                  ) : isHoveringRecycleBinBlocked ? (
                    <>
                      <svg width="13" height="13" viewBox="0 0 14 14" fill="none" className="shrink-0" aria-hidden="true">
                        <circle cx="7" cy="7" r="5.5" stroke="#c42b1c" strokeWidth="1.4" />
                        <path d="M3.4 3.4L10.6 10.6" stroke="#c42b1c" strokeWidth="1.4" strokeLinecap="round" />
                      </svg>
                      <span className="text-neutral-700 dark:text-neutral-200">System app cannot be deleted</span>
                    </>
                  ) : (
                    <>
                      <svg width="13" height="13" viewBox="0 0 14 14" fill="none" className="shrink-0" aria-hidden="true">
                        <rect x="0.75" y="0.75" width="12.5" height="12.5" rx="2" fill="#e8f3fc" stroke="#0067c0" strokeWidth="1" />
                        <path d="M3.5 7H10.2M7.6 4.4L10.3 7L7.6 9.6" stroke="#0067c0" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span className="text-neutral-600 dark:text-neutral-300">Move to </span>
                      <span className="font-semibold text-[#005a9e] dark:text-[#60cdff]">Recycle Bin</span>
                    </>
                  )}
                </div>
              )}
            </>,
            document.body
          )}
      </div>
      )}

      {/* Windows 11 Aero Snap Frosted Glass Preview Overlay */}
      {(() => {
        const previewMode = topBarSnapZone ?? windowDragSnap?.snapZone ?? null;
        if (!windowDragSnap?.active || !previewMode || typeof window === 'undefined') return null;
        const bounds = getSnapBounds(previewMode, window.innerWidth, window.innerHeight);
        return (
          <div
            data-aero-snap-preview={previewMode}
            style={{
              left: `${bounds.x + 8}px`,
              top: `${bounds.y + 8}px`,
              width: `${Math.max(120, bounds.width - 16)}px`,
              height: `${Math.max(120, bounds.height - 16)}px`,
            }}
            className={`pointer-events-none fixed z-30 rounded-[8px] border transition-all duration-150 ease-[cubic-bezier(0.1,0.9,0.2,1)] win11-snap-preview ${
              settings.transparencyEnabled
                ? 'border-white/65 dark:border-white/25 bg-white/30 dark:bg-white/14 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.55)] ring-1 ring-black/[0.06] dark:ring-white/[0.08]'
                : 'border-[var(--win-accent)]/70 bg-[#e8f2fc]/85 dark:bg-[#223447]/85 shadow-[0_18px_42px_rgba(0,0,0,0.24)]'
            }`}
          />
        );
      })()}

      {/* Windows 11 Docked Top-Center Snap Bar (Peek tab when near top, full 5 layouts when cursor approaches top edge) */}
      {windowDragSnap?.active && (windowDragSnap.topBarPhase !== 'none' || topBarSnapZone !== null) && (
        <div className="fixed top-0 left-1/2 -translate-x-1/2 z-[60]">
          {windowDragSnap.topBarPhase === 'expanded' || topBarSnapZone !== null ? (
            <div
              data-top-snap-bar="true"
              className="px-2.5 py-2 rounded-b-[10px] border-x border-b border-black/[0.085] dark:border-white/[0.10] win11-acrylic shadow-[0_14px_36px_rgba(0,0,0,0.22)] flex items-center gap-2 win11-topbar-drop"
            >
              {/* 50 / 50 Split */}
              <div className="flex gap-1 w-14 h-9 p-1 rounded-[6px] border border-neutral-300/75 dark:border-neutral-600/60 bg-black/[0.04] dark:bg-white/[0.05]">
                <div
                  onPointerEnter={() => setTopBarSnapZone('left')}
                  onPointerLeave={() => setTopBarSnapZone(null)}
                  style={topBarSnapZone === 'left' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                  className={`flex-1 rounded-[3px] transition-colors duration-75 ${topBarSnapZone === 'left' ? '' : 'bg-neutral-400/45 dark:bg-neutral-500/55 hover:bg-neutral-500/60'}`}
                />
                <div
                  onPointerEnter={() => setTopBarSnapZone('right')}
                  onPointerLeave={() => setTopBarSnapZone(null)}
                  style={topBarSnapZone === 'right' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                  className={`flex-1 rounded-[3px] transition-colors duration-75 ${topBarSnapZone === 'right' ? '' : 'bg-neutral-400/45 dark:bg-neutral-500/55 hover:bg-neutral-500/60'}`}
                />
              </div>

              {/* 67 / 33 Priority Split */}
              <div className="flex gap-1 w-14 h-9 p-1 rounded-[6px] border border-neutral-300/75 dark:border-neutral-600/60 bg-black/[0.04] dark:bg-white/[0.05]">
                <div
                  onPointerEnter={() => setTopBarSnapZone('left-wide')}
                  onPointerLeave={() => setTopBarSnapZone(null)}
                  style={topBarSnapZone === 'left-wide' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                  className={`w-[66%] rounded-[3px] transition-colors duration-75 ${topBarSnapZone === 'left-wide' ? '' : 'bg-neutral-400/45 dark:bg-neutral-500/55 hover:bg-neutral-500/60'}`}
                />
                <div
                  onPointerEnter={() => setTopBarSnapZone('right-narrow')}
                  onPointerLeave={() => setTopBarSnapZone(null)}
                  style={topBarSnapZone === 'right-narrow' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                  className={`flex-1 rounded-[3px] transition-colors duration-75 ${topBarSnapZone === 'right-narrow' ? '' : 'bg-neutral-400/45 dark:bg-neutral-500/55 hover:bg-neutral-500/60'}`}
                />
              </div>

              {/* 3 Equal Columns */}
              <div className="flex gap-1 w-14 h-9 p-1 rounded-[6px] border border-neutral-300/75 dark:border-neutral-600/60 bg-black/[0.04] dark:bg-white/[0.05]">
                {(['left-third', 'center-third', 'right-third'] as const).map((zone) => (
                  <div
                    key={zone}
                    onPointerEnter={() => setTopBarSnapZone(zone)}
                    onPointerLeave={() => setTopBarSnapZone(null)}
                    style={topBarSnapZone === zone ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`flex-1 rounded-[2px] transition-colors duration-75 ${topBarSnapZone === zone ? '' : 'bg-neutral-400/45 dark:bg-neutral-500/55 hover:bg-neutral-500/60'}`}
                  />
                ))}
              </div>

              {/* 4-Quadrants */}
              <div className="grid grid-cols-2 gap-1 w-14 h-9 p-1 rounded-[6px] border border-neutral-300/75 dark:border-neutral-600/60 bg-black/[0.04] dark:bg-white/[0.05]">
                {(['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const).map((zone) => (
                  <div
                    key={zone}
                    onPointerEnter={() => setTopBarSnapZone(zone)}
                    onPointerLeave={() => setTopBarSnapZone(null)}
                    style={topBarSnapZone === zone ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`rounded-[2px] transition-colors duration-75 ${topBarSnapZone === zone ? '' : 'bg-neutral-400/45 dark:bg-neutral-500/55 hover:bg-neutral-500/60'}`}
                  />
                ))}
              </div>

              {/* Maximize */}
              <div className="w-14 h-9 p-1 rounded-[6px] border border-neutral-300/75 dark:border-neutral-600/60 bg-black/[0.04] dark:bg-white/[0.05]">
                <div
                  onPointerEnter={() => setTopBarSnapZone('max')}
                  onPointerLeave={() => setTopBarSnapZone(null)}
                  style={topBarSnapZone === 'max' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                  className={`w-full h-full rounded-[3px] transition-colors duration-75 ${topBarSnapZone === 'max' ? '' : 'bg-neutral-400/45 dark:bg-neutral-500/55 hover:bg-neutral-500/60'}`}
                />
              </div>
            </div>
          ) : (
            <div
              data-top-snap-peek="true"
              className="w-40 h-5 rounded-b-[10px] border-x border-b border-black/[0.085] dark:border-white/[0.10] win11-acrylic shadow-md flex items-center justify-center pointer-events-none"
            >
              <span className="w-8 h-1 rounded-full bg-neutral-400/70 dark:bg-neutral-500/70" />
            </div>
          )}
        </div>
      )}

      {/* Windows 11 Snap Assist Complementary Window Picker */}
      {snapAssist && typeof window !== 'undefined' && (() => {
        const candidates = windows.filter(
          (w) => w.id !== snapAssist.sourceWindowId && !w.isMinimized && !closingWindowIds.includes(w.id)
        );
        if (candidates.length === 0) return null;
        const bounds = getSnapBounds(snapAssist.targetZone, window.innerWidth, window.innerHeight);
        return (
          <div
            data-testid="win11-snap-assist"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${bounds.x + 8}px`,
              top: `${bounds.y + 8}px`,
              width: `${Math.max(240, bounds.width - 16)}px`,
              height: `${Math.max(200, bounds.height - 16)}px`,
            }}
            className="fixed z-40 rounded-[12px] border border-black/[0.085] dark:border-white/[0.10] win11-acrylic shadow-[0_24px_64px_rgba(0,0,0,0.34)] flex flex-col p-4 win11-menu-pop text-neutral-900 dark:text-neutral-100"
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[13px] font-semibold leading-tight">Snap Assist</div>
                <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
                  Choose a window to snap beside your active app
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss Snap Assist"
                onClick={() => onDismissSnapAssist?.()}
                className="w-7 h-7 rounded-[5px] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-3 content-start">
              {candidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  data-snap-assist-card={cand.id}
                  onClick={() => onSnapAssistPick?.(cand.id, snapAssist.targetZone)}
                  className="group rounded-[8px] border border-[#dcdcdc] dark:border-[#3d3d3d] bg-white dark:bg-[#2b2b2b] hover:border-[var(--win-accent)] hover:ring-2 hover:ring-[var(--win-accent)]/40 shadow-md p-2.5 text-left flex flex-col gap-2 transition-all duration-100 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {renderAppIcon(cand.iconName || cand.appId, 16)}
                    <span className="text-[12px] font-medium truncate">{cand.title}</span>
                  </div>
                  <div className="h-24 rounded-[5px] border border-[#e5e5e5] dark:border-[#3a3a3a] bg-[#f5f5f5] dark:bg-[#1e1e1e] flex flex-col items-center justify-center gap-1.5">
                    {renderAppIcon(cand.iconName || cand.appId, 30)}
                    <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 group-hover:text-[var(--win-accent)]">
                      Click to snap here
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Windows Manager Layer (strictly scoped stacking context: above z-10 Desktop icons, always below z-40 Flyouts & z-50 Taskbar) */}
      <div
        data-windows-layer="true"
        className={`absolute inset-0 pointer-events-none ${
          windowDragSnap?.active ? 'z-[35]' : 'z-20'
        } ${
          desktopSwitchAnim === 'left'
            ? 'win11-desktop-switch-left'
            : desktopSwitchAnim === 'right'
            ? 'win11-desktop-switch-right'
            : ''
        }`}
      >
      {windows.map((win) => (
        <WindowFrame
          key={win.id}
          window={win}
          isActive={win.id === activeWindowId}
          isClosing={closingWindowIds.includes(win.id)}
          onCloseAnimationComplete={() => onCloseAnimationComplete?.(win.id)}
          onFocus={() => onFocusWindow(win.id)}
          onClose={() => onCloseWindow(win.id)}
          onMinimize={() => onMinimizeWindow(win.id)}
          onMaximize={() => onMaximizeWindow(win.id)}
          onUpdatePosition={(x, y) => onUpdateWindowPosition(win.id, x, y)}
          onUpdateSize={(w, h) => onUpdateWindowSize(win.id, w, h)}
          onUpdateBounds={(bounds) => onUpdateWindowBounds?.(win.id, bounds)}
          onSnap={(mode) => onSnapWindow(win.id, mode)}
          onAeroShake={() => onAeroShake?.(win.id)}
          onDragSnapState={(state) => {
            setWindowDragSnap(state);
            if (!state) setTopBarSnapZone(null);
          }}
          topBarSnapZone={topBarSnapZone}
          isAeroPeeking={isAeroPeeking || (Boolean(aeroPeekWindowId) && aeroPeekWindowId !== win.id)}
          framelessHeader={
            win.appId === 'browser' ||
            win.appId === 'explorer' ||
            win.appId === 'notepad' ||
            win.appId === 'cmd' ||
            win.appId === 'webapp' ||
            win.appId === 'settings' ||
            win.appId === 'calc' ||
            win.appId === 'taskmgr' ||
            win.appId === 'store' ||
            win.appId === 'paint' ||
            win.appId === 'photos' ||
            win.appId === 'clock' ||
            win.appId === 'stickynotes' ||
            win.appId === 'chat' ||
            win.appId === 'three3d'
          }
          animationsEnabled={!resolvePerformanceFlags(settings).reduceAnimations}
          accentColor={settings.accentColor}
          isDark={settings.theme === 'dark'}
        >
          {renderAppContent(win)}
        </WindowFrame>
      ))}
      </div>

      {/* Desktop Right-Click Context Menu (Authentic Windows 11 23H2 Cascading Menu) */}
      {contextMenu && (
        <div
          data-desktop-context-menu="true"
          onClick={(e) => e.stopPropagation()}
          onMouseLeave={() => setActiveDesktopSubmenu(null)}
          className="fixed w-[238px] p-1 rounded-[8px] border border-black/[0.10] dark:border-white/[0.11] win11-context-surface shadow-[0_18px_42px_rgba(0,0,0,0.20),0_2px_8px_rgba(0,0,0,0.09)] dark:shadow-[0_22px_50px_rgba(0,0,0,0.64)] z-50 text-[12.5px] flex flex-col gap-0.5 win11-menu-pop text-neutral-900 dark:text-neutral-100"
          style={{
            top: Math.min(contextMenu.y, window.innerHeight - 280),
            left: Math.min(contextMenu.x, window.innerWidth - 252),
          }}
        >
          {/* View > Cascading Submenu */}
          <div
            className="relative"
            onMouseEnter={() => setActiveDesktopSubmenu('view')}
          >
            <button
              type="button"
              onClick={() => setActiveDesktopSubmenu((s) => (s === 'view' ? null : 'view'))}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 win11-menu-item text-left cursor-pointer ${
                activeDesktopSubmenu === 'view' ? 'bg-black/[0.045] dark:bg-white/[0.07]' : ''
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FluentViewGlyph size={15} className="text-neutral-600 dark:text-neutral-300" />
                <span>View</span>
              </span>
              <ChevronRight size={13} className="text-neutral-400" />
            </button>

            {activeDesktopSubmenu === 'view' && (
              <div
                className={`absolute top-0 ${
                  contextMenu.x > window.innerWidth - 440 ? 'right-full mr-1' : 'left-full ml-1'
                } w-52 p-1 rounded-[8px] border border-black/[0.10] dark:border-white/[0.11] win11-context-surface shadow-[0_16px_38px_rgba(0,0,0,0.20)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.62)] flex flex-col gap-0.5 z-50 win11-menu-pop`}
              >
                {(['large', 'medium', 'small'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setIconSize(sz);
                      setContextMenu(null);
                      setActiveDesktopSubmenu(null);
                    }}
                    className="flex items-center justify-between px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-3.5 flex items-center justify-center">
                        {iconSize === sz && <span className="w-1.5 h-1.5 rounded-full bg-neutral-700 dark:bg-neutral-200" />}
                      </span>
                      <span className="capitalize">{sz} icons</span>
                    </span>
                  </button>
                ))}
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setShortcutPositions(
                      computeDefaultShortcutPositions(visibleShortcuts, window.innerHeight, iconSize)
                    );
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span className="w-3.5" />
                  <span>Auto arrange icons</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextAlign = !alignToGrid;
                    setAlignToGrid(nextAlign);
                    if (nextAlign) {
                      const allIds = visibleShortcuts.map((sc) => sc.id);
                      setShortcutPositions((prev) =>
                        resolveDesktopDropPositions({}, prev, allIds, window.innerWidth, window.innerHeight, iconSize, true)
                      );
                    }
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span className="w-3.5 flex items-center justify-center">
                    {alignToGrid && <Check size={12} className="text-[var(--win-accent)]" />}
                  </span>
                  <span>Align icons to grid</span>
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setShowDesktopIcons((prev) => !prev);
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span className="w-3.5 flex items-center justify-center">
                    {showDesktopIcons && <Check size={12} className="text-[var(--win-accent)]" />}
                  </span>
                  <span>Show desktop icons</span>
                </button>
              </div>
            )}
          </div>

          {/* Sort by > Cascading Submenu */}
          <div
            className="relative"
            onMouseEnter={() => setActiveDesktopSubmenu('sort')}
          >
            <button
              type="button"
              onClick={() => setActiveDesktopSubmenu((s) => (s === 'sort' ? null : 'sort'))}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 win11-menu-item text-left cursor-pointer ${
                activeDesktopSubmenu === 'sort' ? 'bg-black/[0.045] dark:bg-white/[0.07]' : ''
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FluentSortGlyph size={15} className="text-neutral-600 dark:text-neutral-300" />
                <span>Sort by</span>
              </span>
              <ChevronRight size={13} className="text-neutral-400" />
            </button>

            {activeDesktopSubmenu === 'sort' && (
              <div
                className={`absolute top-0 ${
                  contextMenu.x > window.innerWidth - 440 ? 'right-full mr-1' : 'left-full ml-1'
                } w-44 p-1 rounded-[8px] border border-black/[0.10] dark:border-white/[0.11] win11-context-surface shadow-[0_16px_38px_rgba(0,0,0,0.20)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.62)] flex flex-col gap-0.5 z-50 win11-menu-pop`}
              >
                <button
                  type="button"
                  onClick={() => {
                    const sorted = sortDesktopShortcutsList(visibleShortcuts, 'name', customShortcutNames);
                    setShortcutPositions(computeDefaultShortcutPositions(sorted, window.innerHeight, iconSize));
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  Name
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sorted = sortDesktopShortcutsList(visibleShortcuts, 'type', customShortcutNames);
                    setShortcutPositions(computeDefaultShortcutPositions(sorted, window.innerHeight, iconSize));
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  Item type
                </button>
              </div>
            )}
          </div>

          {/* Refresh */}
          <button
            type="button"
            onMouseEnter={() => setActiveDesktopSubmenu(null)}
            onClick={() => {
              setContextMenu(null);
              setActiveDesktopSubmenu(null);
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <FluentRefreshGlyph size={15} className="text-neutral-600 dark:text-neutral-300" />
            <span>Refresh</span>
          </button>

          <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />

          {/* New > Cascading Submenu */}
          <div
            className="relative"
            onMouseEnter={() => setActiveDesktopSubmenu('new')}
          >
            <button
              type="button"
              onClick={() => setActiveDesktopSubmenu((s) => (s === 'new' ? null : 'new'))}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 win11-menu-item text-left cursor-pointer ${
                activeDesktopSubmenu === 'new' ? 'bg-black/[0.045] dark:bg-white/[0.07]' : ''
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FluentNewGlyph size={15} className="text-neutral-600 dark:text-neutral-300" />
                <span>New</span>
              </span>
              <ChevronRight size={13} className="text-neutral-400" />
            </button>

            {activeDesktopSubmenu === 'new' && (
              <div
                className={`absolute top-0 ${
                  contextMenu.x > window.innerWidth - 440 ? 'right-full mr-1' : 'left-full ml-1'
                } w-48 p-1 rounded-[8px] border border-black/[0.10] dark:border-white/[0.11] win11-context-surface shadow-[0_16px_38px_rgba(0,0,0,0.20)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.62)] flex flex-col gap-0.5 z-50 win11-menu-pop`}
              >
                <button
                  type="button"
                  onClick={() => {
                    fs.createFolder('desktop', `New folder ${Math.floor(Math.random() * 100)}`);
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <FolderPlus size={14} className="text-amber-500" />
                  <span>Folder</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fs.createFile('desktop', `New Text Document ${Math.floor(Math.random() * 100)}.txt`, '');
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <FileText size={14} className="text-blue-500" />
                  <span>Text Document</span>
                </button>
              </div>
            )}
          </div>

          <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />

          {/* Display Settings */}
          <button
            type="button"
            onMouseEnter={() => setActiveDesktopSubmenu(null)}
            onClick={() => {
              onLaunchApp('settings', { initialSection: 'system' });
              setContextMenu(null);
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <FluentDisplayGlyph size={15} className="text-neutral-600 dark:text-neutral-300" />
            <span>Display settings</span>
          </button>

          {/* Personalize */}
          <button
            type="button"
            onMouseEnter={() => setActiveDesktopSubmenu(null)}
            onClick={() => {
              onLaunchApp('settings', { initialSection: 'personalization' });
              setContextMenu(null);
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <FluentPersonalizeColorGlyph size={15} />
            <span>Personalize</span>
          </button>

          {/* Next desktop background (Windows 11 Spotlight / Wallpaper Cycle) */}
          <button
            type="button"
            data-testid="desktop-next-wallpaper-action"
            onMouseEnter={() => setActiveDesktopSubmenu(null)}
            onClick={() => {
              const currentIdx = WALLPAPERS.findIndex((w) => w.url === settings.wallpaper);
              const nextWp = WALLPAPERS[(currentIdx + 1) % WALLPAPERS.length];
              if (nextWp) {
                onUpdateSettings({ wallpaper: nextWp.url });
              }
              setContextMenu(null);
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <FluentSpotlightPhotoGlyph size={15} />
            <span>Next desktop background</span>
          </button>

          {/* Open in Terminal */}
          <button
            type="button"
            onMouseEnter={() => setActiveDesktopSubmenu(null)}
            onClick={() => {
              onLaunchApp('cmd');
              setContextMenu(null);
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            {renderAppIcon('terminal', 15)}
            <span>Open in Terminal</span>
          </button>

          <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />

          {/* Show more options (Authentic Windows 11 Shift+F10 submenu) */}
          <div
            className="relative"
            onMouseEnter={() => setActiveDesktopSubmenu('more')}
          >
            <button
              type="button"
              onClick={() => setActiveDesktopSubmenu((s) => (s === 'more' ? null : 'more'))}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 win11-menu-item text-left cursor-pointer ${
                activeDesktopSubmenu === 'more' ? 'bg-black/[0.045] dark:bg-white/[0.07]' : ''
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FluentShowMoreGlyph size={15} className="text-neutral-600 dark:text-neutral-300" />
                <span>Show more options</span>
              </span>
              <span className="text-[10px] text-neutral-400">Shift+F10</span>
            </button>

            {activeDesktopSubmenu === 'more' && (
              <div
                className={`absolute bottom-0 ${
                  contextMenu.x > window.innerWidth - 440 ? 'right-full mr-1' : 'left-full ml-1'
                } w-52 p-1 rounded-[8px] border border-black/[0.10] dark:border-white/[0.11] win11-context-surface shadow-[0_16px_38px_rgba(0,0,0,0.20)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.62)] flex flex-col gap-0.5 z-50 win11-menu-pop`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onLaunchApp('notepad');
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <FileText size={13} className="text-neutral-500 dark:text-neutral-400" />
                  <span>Open Notepad</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLaunchApp('taskmgr');
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <Shield size={13} className="text-neutral-500 dark:text-neutral-400" />
                  <span>Task Manager</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <Palette size={13} className="text-neutral-500 dark:text-neutral-400" />
                  <span>Toggle Dark / Light Theme</span>
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-0.5" />
                <button
                  type="button"
                  onClick={() => {
                    onLaunchApp('explorer', { initialFolderId: 'recyclebin', openRecycleProps: true });
                    setContextMenu(null);
                    setActiveDesktopSubmenu(null);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <Trash2 size={13} className="text-neutral-500 dark:text-neutral-400" />
                  <span>Recycle Bin Properties</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Desktop Shortcut Right-Click Context Menu */}
      {shortcutContextMenu && (
        <div
          data-shortcut-context-menu="true"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed w-56 p-1 rounded-[8px] border border-black/[0.10] dark:border-white/[0.11] win11-context-surface shadow-[0_16px_38px_rgba(0,0,0,0.20)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.64)] z-50 text-xs flex flex-col gap-0.5 win11-menu-pop text-neutral-900 dark:text-neutral-100"
          style={{
            top: Math.min(shortcutContextMenu.y, window.innerHeight - 260),
            left: Math.min(shortcutContextMenu.x, window.innerWidth - 240),
          }}
        >
          {/* Windows 11 Top Quick-Action Strip */}
          <div className="flex items-center gap-1 px-1.5 py-1 border-b border-black/[0.07] dark:border-white/[0.08] mb-0.5">
            <button
              type="button"
              title="Open"
              aria-label="Open"
              onClick={() => {
                handleShortcutDoubleClick(shortcutContextMenu.shortcut);
                setShortcutContextMenu(null);
              }}
              className="p-1.5 rounded-[4px] win11-menu-item cursor-pointer"
            >
              <FolderOpen size={13} style={{ color: 'var(--win-accent)' }} />
            </button>
            <button
              type="button"
              title="Rename (F2)"
              aria-label="Rename"
              onClick={() => startRenameShortcut(shortcutContextMenu.shortcut)}
              className="p-1.5 rounded-[4px] win11-menu-item cursor-pointer"
            >
              <Pencil size={13} />
            </button>
            {(() => {
              const pinId = getShortcutPinId(shortcutContextMenu.shortcut);
              if (!pinId) return null;
              const isPinned = effectivePinnedIds.includes(pinId);
              return (
                <button
                  type="button"
                  title={isPinned ? 'Unpin from taskbar' : 'Pin to taskbar'}
                  aria-label={isPinned ? 'Unpin from taskbar' : 'Pin to taskbar'}
                  onClick={() => {
                    handleTogglePinToTaskbar(pinId);
                    setShortcutContextMenu(null);
                  }}
                  className="p-1.5 rounded-[4px] win11-menu-item cursor-pointer"
                >
                  {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                </button>
              );
            })()}
            {canUninstallShortcut(shortcutContextMenu.shortcut.id) && (
              <button
                type="button"
                title="Uninstall"
                aria-label="Uninstall"
                onClick={() => {
                  onUninstallApp?.(shortcutContextMenu.shortcut.id);
                  setShortcutContextMenu(null);
                }}
                className="p-1.5 rounded-[4px] hover:bg-[#c42b1c]/12 text-[#c42b1c] dark:text-red-400 cursor-pointer ml-auto"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              handleShortcutDoubleClick(shortcutContextMenu.shortcut);
              setShortcutContextMenu(null);
            }}
            className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left font-semibold cursor-pointer"
          >
            <FolderOpen size={14} style={{ color: 'var(--win-accent)' }} />
            <span>Open</span>
          </button>

          {shortcutContextMenu.shortcut.id === 'sc-recycle' ? (
            <>
              <button
                type="button"
                data-testid="desktop-empty-recycle-action"
                disabled={recycleBinCount === 0}
                onClick={() => {
                  setShortcutContextMenu(null);
                  const binSettings = loadRecycleBinSettings();
                  if (binSettings.confirmOnDelete) {
                    setConfirmDesktopEmptyBin(true);
                  } else {
                    const count = fs.emptyRecycleBin();
                    const binEl = document.querySelector<HTMLElement>('[data-desktop-shortcut="sc-recycle"]');
                    if (binEl) {
                      const r = binEl.getBoundingClientRect();
                      dispatchWin11Effect({ type: 'particles', kind: 'recycle', x: r.left + r.width / 2, y: r.top + r.height / 2, accentColor: settings.accentColor });
                    }
                    onNotify?.('Recycle Bin', `Permanently deleted ${count} item${count === 1 ? '' : 's'}.`);
                  }
                }}
                className={`flex items-center gap-2.5 px-3 py-1.5 text-left ${
                  recycleBinCount > 0
                    ? 'win11-menu-item text-[#c42b1c] dark:text-red-400 cursor-pointer'
                    : 'opacity-40 cursor-not-allowed'
                }`}
              >
                <Trash2 size={14} />
                <span>Empty Recycle Bin</span>
              </button>
              {recycleBinCount > 0 && (
                <button
                  type="button"
                  data-testid="desktop-restore-all-recycle-action"
                  onClick={() => {
                    const count = fs.restoreAllFromRecycleBin();
                    setShortcutContextMenu(null);
                    onNotify?.('Recycle Bin', `Restored ${count} item${count === 1 ? '' : 's'} from Recycle Bin.`);
                  }}
                  className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left text-blue-600 dark:text-blue-400 cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>Restore all items</span>
                </button>
              )}
              <button
                type="button"
                data-testid="shortcut-rename-action"
                onClick={() => startRenameShortcut(shortcutContextMenu.shortcut)}
                className="flex items-center justify-between gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Pencil size={14} className="text-neutral-400" />
                  <span>Rename</span>
                </span>
                <span className="text-[10px] text-neutral-400">F2</span>
              </button>
              {customShortcutNames[shortcutContextMenu.shortcut.id] && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomShortcutNames((prev) => {
                      const copy = { ...prev };
                      delete copy[shortcutContextMenu.shortcut.id];
                      return copy;
                    });
                    setShortcutContextMenu(null);
                  }}
                  className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <RotateCcw size={14} className="text-neutral-400" />
                  <span>Restore default name</span>
                </button>
              )}
              <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />
              <button
                type="button"
                data-testid="desktop-recycle-properties-action"
                onClick={() => {
                  onLaunchApp('explorer', { initialFolderId: 'recyclebin', openRecycleProps: true });
                  setShortcutContextMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                <Info size={14} className="text-neutral-400" />
                <span>Properties</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                data-testid="shortcut-rename-action"
                onClick={() => startRenameShortcut(shortcutContextMenu.shortcut)}
                className="flex items-center justify-between gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Pencil size={14} className="text-neutral-400" />
                  <span>Rename</span>
                </span>
                <span className="text-[10px] text-neutral-400">F2</span>
              </button>

              {customShortcutNames[shortcutContextMenu.shortcut.id] && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomShortcutNames((prev) => {
                      const copy = { ...prev };
                      delete copy[shortcutContextMenu.shortcut.id];
                      return copy;
                    });
                    setShortcutContextMenu(null);
                  }}
                  className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <RotateCcw size={14} className="text-neutral-400" />
                  <span>Restore default name</span>
                </button>
              )}

              <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />

              <button
                type="button"
                onClick={() => {
                  onLaunchApp('explorer', { initialFolderId: shortcutContextMenu.shortcut.targetFolderId || 'desktop' });
                  setShortcutContextMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                <FolderPlus size={14} className="text-amber-500" />
                <span>Open file location</span>
              </button>

              {(() => {
                const pinId = getShortcutPinId(shortcutContextMenu.shortcut);
                if (!pinId) return null;
                const isPinned = effectivePinnedIds.includes(pinId);
                return (
                  <button
                    type="button"
                    data-testid="shortcut-pin-taskbar-action"
                    onClick={() => {
                      handleTogglePinToTaskbar(pinId);
                      setShortcutContextMenu(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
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
                const scId = shortcutContextMenu.shortcut.id;
                const managedEntry =
                  findManagedAppById(scId) ??
                  (scId.startsWith('sc-') ? findManagedAppById(scId.slice(3)) : undefined);
                if (!managedEntry || !userDesktopShortcutIds.includes(managedEntry.id)) return null;
                return (
                  <button
                    type="button"
                    data-testid="shortcut-remove-desktop-action"
                    onClick={() => {
                      const next = saveUserDesktopShortcutIds(
                        toggleUserDesktopShortcutId(userDesktopShortcutIds, managedEntry.id)
                      );
                      setUserDesktopShortcutIds(next);
                      setSelectedShortcuts((prev) => prev.filter((id) => id !== scId));
                      setShortcutContextMenu(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                  >
                    <X size={14} className="text-neutral-400" />
                    <span>Remove from Desktop</span>
                  </button>
                );
              })()}

              <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />

              {canUninstallShortcut(shortcutContextMenu.shortcut.id) ? (
                <button
                  type="button"
                  data-testid="shortcut-uninstall-action"
                  onClick={() => {
                    onUninstallApp?.(shortcutContextMenu.shortcut.id);
                    setShortcutContextMenu(null);
                  }}
                  className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left text-[#c42b1c] dark:text-red-400 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Uninstall</span>
                </button>
              ) : (
                <div
                  data-testid="shortcut-protected-badge"
                  className="flex items-center gap-2.5 px-3 py-1.5 text-left text-neutral-400 dark:text-neutral-500 opacity-75 cursor-not-allowed"
                >
                  <Shield size={14} />
                  <span>System app (protected)</span>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Desktop Empty Recycle Bin Confirmation Dialog */}
      {confirmDesktopEmptyBin && (
        <div
          onClick={() => setConfirmDesktopEmptyBin(false)}
          className="fixed inset-0 bg-black/30 z-[95] flex items-center justify-center p-4"
        >
          <div
            data-testid="desktop-empty-recycle-confirm"
            onClick={(e) => e.stopPropagation()}
            className="w-96 rounded-[8px] border border-[#dcdcdc] dark:border-[#3d3d3d] bg-[#f9f9f9] dark:bg-[#262626] shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop text-neutral-800 dark:text-neutral-100"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs">
                {recycleBinCount > 1 ? 'Delete Multiple Items' : 'Delete File'}
              </span>
              <button type="button" onClick={() => setConfirmDesktopEmptyBin(false)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>
            <div className="flex items-start gap-3">
              {renderAppIcon('recycle-full', 36, 'shrink-0')}
              <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                Are you sure you want to permanently delete {recycleBinCount === 1 ? 'this item' : `these ${recycleBinCount} items`}?
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <button
                type="button"
                data-testid="desktop-confirm-empty-yes"
                onClick={() => {
                  const count = fs.emptyRecycleBin();
                  setConfirmDesktopEmptyBin(false);
                  const binEl = document.querySelector<HTMLElement>('[data-desktop-shortcut="sc-recycle"]');
                  if (binEl) {
                    const r = binEl.getBoundingClientRect();
                    dispatchWin11Effect({ type: 'particles', kind: 'recycle', x: r.left + r.width / 2, y: r.top + r.height / 2, accentColor: settings.accentColor });
                  }
                  onNotify?.('Recycle Bin', `Permanently deleted ${count} item${count === 1 ? '' : 's'}.`);
                }}
                className="px-5 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--win-accent)' }}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmDesktopEmptyBin(false)}
                className="px-5 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Windows 11 24H2 Fluent 2 Particle & Aero Snap Ripple Overlay */}
      <Win11ParticleLayer
        enabled={shouldEnableWin11Effects(settings)}
        accentColor={settings.accentColor}
      />
    </div>
  );
};
