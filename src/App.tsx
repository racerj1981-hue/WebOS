/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Sun, Moon, Scissors, Clipboard, Zap, Monitor, Timer, Captions, AppWindow as AppWindowIcon } from 'lucide-react';
import { AppId, AppWindow, SnapMode, SystemSettings } from './types';
import { DEFAULT_SETTINGS, APPS } from './utils/constants';
import { Win11SpeakerIcon } from './components/Win11Icons';
import { VirtualFileSystem, FSItem } from './utils/fileSystem';
import { playSound } from './utils/soundEffects';
import { getSnapBounds } from './utils/desktopLayout';
import {
  buildPerformancePresetPatch,
  resolvePerformanceFlags,
} from './utils/performanceProfile';
import {
  resolveGlassSurfaceProfile,
  resolveMatchedThemeWallpaper,
} from './utils/visualThemes';
import {
  ClipboardItem,
  SystemNotification,
  VirtualDesktop,
  addClipboardEntry,
  toggleClipboardPin,
  clearUnpinnedClipboard,
  createNextVirtualDesktop,
  removeVirtualDesktop,
  clearShortcutCustomName,
} from './utils/win11Features';
import {
  ProjectDisplayMode,
  PROJECT_DISPLAY_MODES,
  getComplementarySnapZone,
  computeKeyboardSnapTransition,
  renameVirtualDesktop,
  moveWindowToDesktop,
  stepVirtualDesktopId,
  bringWindowToFront,
  assignNextWindowZIndex,
  getNextActiveWindowIdAfterClose,
  shouldToggleStartOnMetaKeyUp,
} from './utils/win11Shell';
import {
  computeWindowOpenCloseMotion,
  shouldAnimateWindowClose,
} from './utils/windowMotion';
import {
  InstalledAppsMap,
  loadInstalledApps,
  setManagedAppInstalled,
  findManagedAppById,
  isAppBuiltInProtected,
  extractCustomAppId,
} from './utils/appManagement';
import {
  TASKBAR_PINS_CHANGED_EVENT,
  TaskbarPinId,
  isCustomAppPinId,
  loadPinnedAppIds,
  savePinnedAppIds,
  toggleTaskbarPin,
  unpinAppFromTaskbar,
} from './utils/taskbarPins';

// Shell & Desktop Components
import { Desktop } from './components/Desktop';
import { Taskbar } from './components/Taskbar';
import { StartMenu } from './components/StartMenu';
import { SearchModal } from './components/SearchModal';
import { QuickSettings } from './components/QuickSettings';
import { CalendarFlyout } from './components/CalendarFlyout';
import { WidgetsFlyout } from './components/WidgetsFlyout';
import { RunDialog } from './components/RunDialog';
import { LockScreen } from './components/LockScreen';
import { PowerScreen } from './components/PowerScreen';
import { ShutDownWindowsDialog } from './components/ShutDownWindowsDialog';
import { TaskViewOverlay } from './components/TaskViewOverlay';
import { AltTabOverlay } from './components/AltTabOverlay';
import { ToastCenter } from './components/ToastCenter';
import { ClipboardFlyout, PickerPanelTab } from './components/ClipboardFlyout';
import { AppInstallerModal } from './components/apps/AppInstallerModal';
import {
  CustomInstalledApp,
  DownloadedPackageMeta,
  parseDownloadedPackage,
  parseDownloadFileContent,
  findCustomAppById,
} from './utils/downloadedApps';
import { SnippingOverlay } from './components/SnippingOverlay';
import { ProjectFlyout } from './components/ProjectFlyout';
import { LiveCaptionsBar } from './components/LiveCaptionsBar';
import { WinverDialog } from './components/WinverDialog';
import { GameBarOverlay } from './components/GameBarOverlay';
import { MagnifierBar } from './components/MagnifierBar';
import { isImageFileName, resolveRunCommand } from './utils/win11AppsLogic';
import { detectActiveMediaSession, stepMagnifierZoom } from './utils/win11PowerFeatures';
import { warmupCompanionBackend } from './utils/githubHosting';
import {
  SETTINGS_STORAGE_KEY,
  hasSynchronouslySavedSettings,
  loadSavedSystemSettings,
  loadSavedSystemSettingsFromIndexedDb,
  resetSystemSettingsToDefault,
  sanitizeWallpaperUrl,
  saveSystemSettings,
} from './utils/settingsStorage';

export default function App() {
  const fs = useMemo(() => new VirtualFileSystem(), []);

  useEffect(() => {
    warmupCompanionBackend();
  }, []);

  // System Settings with resilient LocalStorage + IndexedDB + session fallback persistence
  const hadSyncSavedSettingsRef = useRef<boolean>(hasSynchronouslySavedSettings());
  const userModifiedSettingsRef = useRef<boolean>(false);
  const [settings, setSettings] = useState<SystemSettings>(() => loadSavedSystemSettings());
  const latestSettingsRef = useRef<SystemSettings>(settings);
  latestSettingsRef.current = settings;

  // OSD HUD state for Volume / Brightness / Night Light / FPS Boost / Actions
  const [osdHud, setOsdHud] = useState<{
    type: 'volume' | 'brightness' | 'nightlight' | 'fpsboost' | 'info';
    label: string;
    value?: number;
  } | null>(null);
  const osdTimerRef = useRef<number | null>(null);

  const previousVolumeRef = useRef<number>(settings.volume > 0 ? settings.volume : 75);
  const closingTimersRef = useRef<Map<string, number>>(new Map());
  const windowSeqRef = useRef<number>(0);

  // Hydrate settings from IndexedDB backup when localStorage was empty, cleared, or quota-stripped
  useEffect(() => {
    let cancelled = false;
    void loadSavedSystemSettingsFromIndexedDb().then((idbSettings) => {
      if (cancelled || !idbSettings || userModifiedSettingsRef.current) return;
      if (!hadSyncSavedSettingsRef.current) {
        latestSettingsRef.current = idbSettings;
        setSettings(idbSettings);
        saveSystemSettings(idbSettings);
      } else if (
        idbSettings.wallpaper.startsWith('data:') &&
        !latestSettingsRef.current.wallpaper.startsWith('data:')
      ) {
        // Restore high-res custom wallpaper stored in IndexedDB when localStorage kept compact copy
        setSettings((prev) => {
          if (userModifiedSettingsRef.current) return prev;
          const next = { ...prev, wallpaper: idbSettings.wallpaper };
          latestSettingsRef.current = next;
          return next;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (userModifiedSettingsRef.current || hadSyncSavedSettingsRef.current) {
      saveSystemSettings(settings);
    }
  }, [settings]);

  useEffect(() => {
    const flushSettings = () => {
      if (userModifiedSettingsRef.current || hadSyncSavedSettingsRef.current) {
        saveSystemSettings(latestSettingsRef.current);
      }
    };
    const onStorageSync = (ev: StorageEvent) => {
      if (ev.key === SETTINGS_STORAGE_KEY && ev.newValue) {
        const synced = loadSavedSystemSettings();
        latestSettingsRef.current = synced;
        setSettings(synced);
      }
    };
    window.addEventListener('beforeunload', flushSettings);
    window.addEventListener('pagehide', flushSettings);
    window.addEventListener('storage', onStorageSync);
    return () => {
      window.removeEventListener('beforeunload', flushSettings);
      window.removeEventListener('pagehide', flushSettings);
      window.removeEventListener('storage', onStorageSync);
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
      closingTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      closingTimersRef.current.clear();
    };
  }, []);

  const showOsd = useCallback((hud: { type: 'volume' | 'brightness' | 'nightlight' | 'fpsboost' | 'info'; label: string; value?: number }) => {
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    setOsdHud(hud);
    osdTimerRef.current = window.setTimeout(() => {
      setOsdHud(null);
    }, 1700);
  }, []);

  const updateSettings = useCallback((newSettings: Partial<SystemSettings>) => {
    setSettings((prev) => {
      if (newSettings.volume !== undefined && newSettings.volume !== prev.volume) {
        if (newSettings.volume > 0) previousVolumeRef.current = newSettings.volume;
        showOsd({ type: 'volume', label: 'Volume', value: newSettings.volume });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('win11-volume-change', { detail: { volume: newSettings.volume } }));
        }
      } else if (newSettings.brightness !== undefined && newSettings.brightness !== prev.brightness) {
        showOsd({ type: 'brightness', label: 'Brightness', value: newSettings.brightness });
      } else if (newSettings.nightLight !== undefined && newSettings.nightLight !== prev.nightLight) {
        showOsd({ type: 'nightlight', label: newSettings.nightLight ? 'Night light on' : 'Night light off' });
      } else if (
        newSettings.performancePreset !== undefined &&
        newSettings.performancePreset !== prev.performancePreset
      ) {
        const label =
          newSettings.performancePreset === 'ultra'
            ? 'Ultra No-Lag active'
            : newSettings.performancePreset === 'boost'
            ? 'Performance Boost active'
            : newSettings.performancePreset === 'balanced'
            ? 'Balanced visual quality'
            : 'Custom performance boost';
        showOsd({ type: 'fpsboost', label });
      } else if (newSettings.fpsBoost !== undefined && newSettings.fpsBoost !== prev.fpsBoost) {
        showOsd({ type: 'fpsboost', label: newSettings.fpsBoost ? 'FPS Boost on' : 'FPS Boost off' });
      }

      // Keep legacy single fpsBoost toggle (e.g. from Quick Settings / Task Manager) synced with granular reducers
      let normalizedNewSettings = newSettings;
      if (
        newSettings.fpsBoost !== undefined &&
        newSettings.performancePreset === undefined &&
        newSettings.reduceBlur === undefined &&
        newSettings.reduceAnimations === undefined &&
        newSettings.reduceShadows === undefined
      ) {
        normalizedNewSettings = {
          ...buildPerformancePresetPatch(newSettings.fpsBoost ? 'ultra' : 'balanced'),
          ...newSettings,
        };
      } else if (
        newSettings.transparencyEnabled !== undefined &&
        newSettings.reduceBlur === undefined
      ) {
        normalizedNewSettings = {
          ...newSettings,
          reduceBlur: !newSettings.transparencyEnabled,
        };
      } else if (
        newSettings.animationsEnabled !== undefined &&
        newSettings.reduceAnimations === undefined
      ) {
        normalizedNewSettings = {
          ...newSettings,
          reduceAnimations: !newSettings.animationsEnabled,
        };
      }

      let wallpaper =
        normalizedNewSettings.wallpaper !== undefined
          ? sanitizeWallpaperUrl(normalizedNewSettings.wallpaper, prev.wallpaper)
          : prev.wallpaper;
      if (normalizedNewSettings.theme && normalizedNewSettings.theme !== prev.theme && !normalizedNewSettings.wallpaper) {
        wallpaper = resolveMatchedThemeWallpaper(normalizedNewSettings.theme, prev.wallpaper);
      }
      const updated: SystemSettings = {
        ...prev,
        ...normalizedNewSettings,
        wallpaper,
        startupApps: normalizedNewSettings.startupApps
          ? { ...(prev.startupApps || {}), ...normalizedNewSettings.startupApps }
          : prev.startupApps,
        bluetoothDevices: normalizedNewSettings.bluetoothDevices
          ? { ...(prev.bluetoothDevices || {}), ...normalizedNewSettings.bluetoothDevices }
          : prev.bluetoothDevices,
      };
      userModifiedSettingsRef.current = true;
      latestSettingsRef.current = updated;
      saveSystemSettings(updated);
      return updated;
    });
  }, [showOsd]);

  const resetAllSettings = useCallback(() => {
    userModifiedSettingsRef.current = true;
    const defaults = resetSystemSettingsToDefault();
    latestSettingsRef.current = defaults;
    setSettings(defaults);
    previousVolumeRef.current = defaults.volume;
    showOsd({ type: 'info', label: 'All settings reset to defaults' });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('win11-volume-change', { detail: { volume: defaults.volume } }));
    }
  }, [showOsd]);

  // Power & Lock states
  const [powerState, setPowerState] = useState<'active' | 'shutdown' | 'off' | 'restart' | 'sleep'>('active');
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [isShutDownDialogOpen, setIsShutDownDialogOpen] = useState<boolean>(false);

  // Installed / Uninstalled Apps State synced with LocalStorage & Recycle Bin
  const [installedApps, setInstalledApps] = useState<InstalledAppsMap>(() => loadInstalledApps());

  useEffect(() => {
    const syncApps = () => setInstalledApps(loadInstalledApps());
    window.addEventListener('win11-apps-changed', syncApps);
    window.addEventListener('storage', syncApps);
    return () => {
      window.removeEventListener('win11-apps-changed', syncApps);
      window.removeEventListener('storage', syncApps);
    };
  }, []);

  // Live Chrome / YouTube tab metadata for Windows 11 Quick Settings SMTC card
  const [browserMediaMeta, setBrowserMediaMeta] = useState<{ title: string; url: string } | null>(null);
  useEffect(() => {
    const onMediaUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ title?: string; url?: string }>).detail;
      if (!detail) return;
      setBrowserMediaMeta({
        title: (detail.title || '').trim(),
        url: (detail.url || '').trim(),
      });
    };
    window.addEventListener('win11-media-session-update', onMediaUpdate);
    return () => window.removeEventListener('win11-media-session-update', onMediaUpdate);
  }, []);

  // Taskbar Pinned Apps State synced across Desktop, Start Menu & Taskbar
  const [pinnedAppIds, setPinnedAppIds] = useState<TaskbarPinId[]>(() => loadPinnedAppIds());

  useEffect(() => {
    const syncPins = () => setPinnedAppIds(loadPinnedAppIds());
    window.addEventListener(TASKBAR_PINS_CHANGED_EVENT, syncPins);
    window.addEventListener('storage', syncPins);
    return () => {
      window.removeEventListener(TASKBAR_PINS_CHANGED_EVENT, syncPins);
      window.removeEventListener('storage', syncPins);
    };
  }, []);

  const handleTogglePinApp = useCallback((appId: TaskbarPinId) => {
    setPinnedAppIds((prev) => savePinnedAppIds(toggleTaskbarPin(prev, appId)));
  }, []);

  const handleUpdatePinnedOrder = useCallback((nextOrder: TaskbarPinId[]) => {
    setPinnedAppIds(savePinnedAppIds(nextOrder));
  }, []);

  // Notifications, Toast Popups & Do Not Disturb (synced & persisted via settings.doNotDisturb)
  const dndEnabled = Boolean(settings.doNotDisturb);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [toasts, setToasts] = useState<SystemNotification[]>([]);
  const toastTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    return () => {
      Object.values(toastTimersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    if (toastTimersRef.current[id]) {
      window.clearTimeout(toastTimersRef.current[id]);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushNotification = useCallback((title: string, content: string) => {
    const entry: SystemNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      time: 'Just now',
      content,
    };
    setNotifications((prev) => [entry, ...prev].slice(0, 30));
    if (!dndEnabled) {
      setToasts((prev) => [entry, ...prev].slice(0, 3));
      toastTimersRef.current[entry.id] = window.setTimeout(() => {
        dismissToast(entry.id);
      }, 4500);
    }
  }, [dndEnabled, dismissToast]);

  // Clipboard History (Win+V)
  const [clipboardItems, setClipboardItems] = useState<ClipboardItem[]>([
    { id: 'clip-seed-1', text: 'https://en.wikipedia.org', pinned: true, timestamp: 'Pinned' },
    { id: 'clip-seed-2', text: 'C:\\Users\\User\\Desktop\\Welcome to Windows 11.txt', pinned: false, timestamp: '2m ago' },
  ]);

  useEffect(() => {
    const onDocumentCopy = () => {
      const selected = window.getSelection()?.toString();
      if (selected && selected.trim()) {
        setClipboardItems((prev) => addClipboardEntry(prev, selected, 'Just now'));
      }
    };
    document.addEventListener('copy', onDocumentCopy);
    return () => document.removeEventListener('copy', onDocumentCopy);
  }, []);

  // Virtual Desktops
  const [desktops, setDesktops] = useState<VirtualDesktop[]>([
    { id: 'desktop-1', name: 'Desktop 1' },
    { id: 'desktop-2', name: 'Desktop 2' },
  ]);
  const [activeDesktopId, setActiveDesktopId] = useState<string>('desktop-1');

  // Flyout visibility states
  const [isStartMenuOpen, setIsStartMenuOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isQuickSettingsOpen, setIsQuickSettingsOpen] = useState<boolean>(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState<boolean>(false);
  const [isWidgetsOpen, setIsWidgetsOpen] = useState<boolean>(false);
  const [isTaskViewOpen, setIsTaskViewOpen] = useState<boolean>(false);
  const [isAltTabOpen, setIsAltTabOpen] = useState<boolean>(false);
  const [altTabIndex, setAltTabIndex] = useState<number>(0);
  const [isRunOpen, setIsRunOpen] = useState<boolean>(false);
  const [isWinverOpen, setIsWinverOpen] = useState<boolean>(false);
  const [isClipboardOpen, setIsClipboardOpen] = useState<boolean>(false);
  const [clipboardInitialTab, setClipboardInitialTab] = useState<PickerPanelTab>('clipboard');
  const [isSnippingOpen, setIsSnippingOpen] = useState<boolean>(false);
  const [isWinXOpen, setIsWinXOpen] = useState<boolean>(false);
  const [isProjectOpen, setIsProjectOpen] = useState<boolean>(false);
  const [projectMode, setProjectMode] = useState<ProjectDisplayMode>('pc-only');
  const [isLiveCaptionsOpen, setIsLiveCaptionsOpen] = useState<boolean>(false);
  const [liveCaptionText, setLiveCaptionText] = useState<string>('Ready to caption system audio in real time.');
  const [isGameBarOpen, setIsGameBarOpen] = useState<boolean>(false);
  const [isMagnifierOpen, setIsMagnifierOpen] = useState<boolean>(false);
  const [magnifierZoom, setMagnifierZoom] = useState<number>(100);
  const [focusSession, setFocusSession] = useState<{ running: boolean; remaining: number }>({
    running: false,
    remaining: 1800,
  });
  const handleFocusStateChange = useCallback((running: boolean, remaining: number) => {
    setFocusSession((prev) =>
      prev.running === running && prev.remaining === remaining ? prev : { running, remaining }
    );
  }, []);
  const [isAeroPeeking, setIsAeroPeeking] = useState<boolean>(false);
  const [aeroPeekWindowId, setAeroPeekWindowId] = useState<string | null>(null);
  const [closingWindowIds, setClosingWindowIds] = useState<string[]>([]);
  const [snapAssist, setSnapAssist] = useState<{ sourceWindowId: string; targetZone: SnapMode } | null>(null);
  const [desktopSwitchAnim, setDesktopSwitchAnim] = useState<'left' | 'right' | null>(null);
  const aeroShakeRestoreIdsRef = useRef<{ anchorId: string; ids: string[] } | null>(null);
  const desktopSwitchTimerRef = useRef<number | null>(null);
  const lastEditableRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const metaSoloTapRef = useRef<boolean>(false);
  const isStartMenuOpenRef = useRef<boolean>(isStartMenuOpen);
  isStartMenuOpenRef.current = isStartMenuOpen;

  useEffect(() => {
    const trackEditable = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-clipboard-flyout="true"]')) return;
      if (target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && /^(text|search|url|email|tel|password|)$/i.test((target as HTMLInputElement).type || ''))) {
        lastEditableRef.current = target as HTMLInputElement | HTMLTextAreaElement;
      }
    };
    document.addEventListener('focusin', trackEditable, true);
    return () => document.removeEventListener('focusin', trackEditable, true);
  }, []);

  const closeAllFlyouts = useCallback(() => {
    setIsStartMenuOpen(false);
    setIsSearchOpen(false);
    setIsQuickSettingsOpen(false);
    setIsCalendarOpen(false);
    setIsWidgetsOpen(false);
    setIsTaskViewOpen(false);
    setIsAltTabOpen(false);
    setIsRunOpen(false);
    setIsClipboardOpen(false);
    setIsWinXOpen(false);
    setIsProjectOpen(false);
    setIsGameBarOpen(false);
  }, []);

  // Windows State
  const [windows, setWindows] = useState<AppWindow[]>([]);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);
  const [pendingInstaller, setPendingInstaller] = useState<{
    pkg: DownloadedPackageMeta;
    rawBody?: string;
  } | null>(null);

  // Bring window to front atomically with tightly compacted z-order
  const focusWindow = useCallback((id: string) => {
    setWindows((prev) => bringWindowToFront(prev, id));
    setActiveWindowId(id);
    setAeroPeekWindowId(null);
    closeAllFlyouts();
  }, [closeAllFlyouts]);

  // Launch or Focus App
  const launchApp = useCallback((appId: AppId, params?: Record<string, any>) => {
    playSound('click', settings.soundsEnabled);
    setAeroPeekWindowId(null);
    closeAllFlyouts();

    const appDef = APPS[appId];
    if (!appDef) return;

    // Check if an existing non-closing window for this app already exists on active desktop
    const closingSet = new Set(closingWindowIds);
    const existing =
      appId === 'webapp'
        ? windows.find(
            (w) =>
              !closingSet.has(w.id) &&
              w.appId === 'webapp' &&
              (w.desktopId || 'desktop-1') === activeDesktopId &&
              ((params?.customAppId && w.params?.customAppId === params.customAppId) ||
                (params?.fileName && w.params?.fileName === params.fileName))
          )
        : windows.find(
            (w) =>
              !closingSet.has(w.id) &&
              w.appId === appId &&
              (w.desktopId || 'desktop-1') === activeDesktopId
          );

    if (
      existing &&
      (!params ||
        (appId === 'settings' && params.initialSection) ||
        (appId === 'webapp' && (params.customAppId || params.fileName)))
    ) {
      if (params?.initialSection) {
        setWindows((prev) =>
          prev.map((w) => (w.id === existing.id ? { ...w, params: { ...(w.params || {}), ...params } } : w))
        );
      }
      focusWindow(existing.id);
      return;
    }

    windowSeqRef.current += 1;
    const id = `win-${appId}-${Date.now()}-${windowSeqRef.current}`;
    const screenW = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const screenH = typeof window !== 'undefined' ? window.innerHeight : 800;

    const defaultW = Math.min(appDef.defaultWidth, screenW - 60);
    const defaultH = Math.min(appDef.defaultHeight, screenH - 120);

    // Stagger new windows slightly
    const offset = (windows.length % 6) * 28 + 40;
    const x = Math.max(20, Math.min(screenW - defaultW - 40, offset + 60));
    const y = Math.max(20, Math.min(screenH - defaultH - 80, offset + 20));

    const isRecycleLaunch = appId === 'explorer' && params?.initialFolderId === 'recyclebin';
    const baseNewWindow: Omit<AppWindow, 'zIndex'> = {
      id,
      appId,
      title:
        appId === 'webapp' && params?.title
          ? String(params.title)
          : isRecycleLaunch
          ? 'Recycle Bin'
          : appDef.title,
      iconName:
        appId === 'webapp' && params?.iconName
          ? String(params.iconName)
          : isRecycleLaunch
          ? 'recycle'
          : appDef.iconName,
      x,
      y,
      width: defaultW,
      height: defaultH,
      isMinimized: false,
      isMaximized: false,
      desktopId: activeDesktopId,
      params,
    };

    setWindows((prev) => {
      const { normalized, nextZ } = assignNextWindowZIndex(prev);
      return [...normalized, { ...baseNewWindow, zIndex: nextZ }];
    });
    setActiveWindowId(id);
    setLiveCaptionText(`Opened ${baseNewWindow.title}.`);
  }, [windows, closingWindowIds, settings.soundsEnabled, activeDesktopId, focusWindow, closeAllFlyouts]);

  const launchInstalledCustomApp = useCallback((app: CustomInstalledApp) => {
    if (app.launchUrl === 'internal://blender') {
      launchApp('blender');
      return;
    }
    if (app.launchUrl === 'internal://notepad') {
      launchApp('notepad');
      return;
    }
    const iconName =
      app.iconKey ||
      `custom:${encodeURIComponent(app.accentColor)}:${encodeURIComponent(app.iconLetter)}${
        app.faviconUrl ? `:${encodeURIComponent(app.faviconUrl)}` : ''
      }`;
    launchApp('webapp', {
      customApp: app,
      customAppId: app.id,
      title: app.name,
      iconName,
    });
  }, [launchApp]);

  const handleLaunchOrFocusPin = useCallback(
    (pinId: TaskbarPinId, params?: Record<string, any>) => {
      if (isCustomAppPinId(pinId)) {
        const customApp = findCustomAppById(pinId);
        if (customApp) {
          launchInstalledCustomApp(customApp);
        }
        return;
      }
      launchApp(pinId, params);
    },
    [launchApp, launchInstalledCustomApp]
  );

  // Open File intelligently: run installers/apps, open HTML apps, images, media, PDFs, extract archives, or edit in Notepad
  const openFile = useCallback((file: FSItem) => {
    const rawContent = file.content || '';
    const pkg = parseDownloadedPackage(file.name, rawContent);
    const { body } = parseDownloadFileContent(rawContent);

    if (pkg.kind === 'installer') {
      // If clicking an already-installed binary inside Program Files, launch it directly!
      if (pkg.installedAppId) {
        const installed = findCustomAppById(pkg.installedAppId);
        if (installed) {
          launchInstalledCustomApp(installed);
          return;
        }
      }
      setPendingInstaller({ pkg, rawBody: body });
      return;
    }

    if (pkg.kind === 'html-app') {
      const iconName = `custom:${encodeURIComponent(pkg.accentColor)}:${encodeURIComponent(pkg.iconLetter)}`;
      launchApp('webapp', {
        title: pkg.appName,
        fileName: file.name,
        htmlContent: body || rawContent,
        kind: 'html-app',
        accentColor: pkg.accentColor,
        iconLetter: pkg.iconLetter,
        iconName,
      });
      return;
    }

    if (pkg.kind === 'image' || isImageFileName(file.name)) {
      launchApp('photos', { fileItem: file });
      return;
    }

    if (pkg.kind === 'media' || pkg.kind === 'pdf') {
      if (pkg.dataUrl || pkg.downloadUrl) {
        const iconName = `custom:${encodeURIComponent(pkg.accentColor)}:${encodeURIComponent(pkg.iconLetter)}`;
        launchApp('webapp', {
          title: file.name,
          fileName: file.name,
          dataUrl: pkg.dataUrl,
          launchUrl: pkg.downloadUrl,
          kind: pkg.kind,
          accentColor: pkg.accentColor,
          iconLetter: pkg.iconLetter,
          iconName,
        });
        return;
      }
    }

    if (pkg.kind === 'archive') {
      const baseFolderName = file.name.replace(/\.(?:zip|rar|7z|tar\.gz|tgz|tar|gz)$/i, '') || 'Extracted';
      const parentId = file.parentId || 'downloads';
      const extracted = fs.createFolder(parentId, `${baseFolderName} (Extracted)`);
      fs.createFile(
        extracted.id,
        'README.txt',
        `Extracted archive: ${file.name}\nSource: ${pkg.sourceUrl || 'Local Downloads'}\nExtracted on: ${new Date().toLocaleString()}`
      );
      pushNotification('Archive Extracted', `Extracted ${file.name} to ${extracted.name}`);
      launchApp('explorer', { initialFolderId: extracted.id });
      return;
    }

    if (pkg.kind === 'script') {
      launchApp('cmd');
      return;
    }

    launchApp('notepad', { fileItem: file });
  }, [fs, launchApp, launchInstalledCustomApp, pushNotification]);

  // Finalize window removal strictly once the GPU close animation completes (or safety timeout elapses)
  const finalizeCloseWindow = useCallback((id: string) => {
    const existingTimer = closingTimersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      closingTimersRef.current.delete(id);
    }
    setAeroPeekWindowId((curr) => (curr === id ? null : curr));
    setSnapAssist((prev) => (prev?.sourceWindowId === id ? null : prev));
    setWindows((prev) => {
      if (!prev.some((w) => w.id === id)) return prev;
      const remaining = prev.filter((w) => w.id !== id);
      setActiveWindowId((curr) =>
        curr === id ? getNextActiveWindowIdAfterClose(remaining, [], activeDesktopId) : curr
      );
      return remaining;
    });
    setClosingWindowIds((prev) => (prev.includes(id) ? prev.filter((cid) => cid !== id) : prev));
  }, [activeDesktopId]);

  // Close Window with authentic GPU-composited Windows 11 DWM Fluent Accelerate exit
  const closeWindow = useCallback((id: string) => {
    if (closingTimersRef.current.has(id)) return;
    playSound('click', settings.soundsEnabled);
    setAeroPeekWindowId(null);
    setSnapAssist((prev) => (prev?.sourceWindowId === id ? null : prev));

    const targetWin = windows.find((w) => w.id === id);
    const animateClose = shouldAnimateWindowClose(
      Boolean(targetWin?.isMinimized),
      settings.animationsEnabled !== false,
      Boolean(settings.fpsBoost)
    );
    if (!animateClose) {
      finalizeCloseWindow(id);
      return;
    }

    // Mark window as closing and immediately promote the next visible window underneath
    // (WindowFrame keeps its own chrome frozen via effectiveActive = isActive || isClosing)
    const nextClosing = closingWindowIds.includes(id) ? closingWindowIds : [...closingWindowIds, id];
    setClosingWindowIds(nextClosing);
    setActiveWindowId((curr) =>
      curr === id ? getNextActiveWindowIdAfterClose(windows, nextClosing, activeDesktopId) : curr
    );
    const motionSpec = computeWindowOpenCloseMotion(Boolean(targetWin?.isMaximized));
    const fallbackTimer = window.setTimeout(() => {
      finalizeCloseWindow(id);
    }, motionSpec.closeFallbackMs);
    closingTimersRef.current.set(id, fallbackTimer);
  }, [windows, closingWindowIds, activeDesktopId, settings.soundsEnabled, settings.animationsEnabled, settings.fpsBoost, finalizeCloseWindow]);

  const handleUninstallApp = useCallback((appKey: string): boolean => {
    const customId = extractCustomAppId(appKey);
    if (customId) {
      const customApp = findCustomAppById(customId);
      if (!customApp) return false;

      setWindows((prev) => {
        const remaining = prev.filter(
          (w) => !(w.appId === 'webapp' && w.params?.customAppId === customApp.id)
        );
        if (activeWindowId && !remaining.some((w) => w.id === activeWindowId)) {
          setActiveWindowId(null);
        }
        return remaining;
      });

      fs.trashCustomApp(customApp);
      setPinnedAppIds((prev) => savePinnedAppIds(unpinAppFromTaskbar(prev, customApp.id as TaskbarPinId)));
      playSound('click', settings.soundsEnabled);
      showOsd({ type: 'info', label: `Moved ${customApp.name} to Recycle Bin` });
      pushNotification('App moved to Recycle Bin', `${customApp.name} was moved to the Recycle Bin.`);
      return true;
    }

    const entry = findManagedAppById(appKey);
    if (!entry || isAppBuiltInProtected(entry.id) || entry.isBuiltIn) {
      showOsd({ type: 'info', label: 'Built-in Windows apps cannot be uninstalled' });
      return false;
    }

    setWindows((prev) => {
      const remaining = prev.filter((w) => {
        if (entry.id === 'onedrive') {
          return !(w.appId === 'explorer' && w.params?.initialFolderId === 'onedrive');
        }
        if (entry.id === 'welcome') {
          const isWelcomeFile =
            w.params?.fileItem?.id === 'file-welcome' ||
            (typeof w.params?.filePath === 'string' && w.params.filePath.toLowerCase().includes('welcome'));
          return !(w.appId === 'notepad' && isWelcomeFile);
        }
        if (entry.isStoreApp) {
          return !(w.appId === 'browser' && entry.launchParams?.url && w.params?.url === entry.launchParams.url);
        }
        return w.appId !== entry.appId;
      });
      if (activeWindowId && !remaining.some((w) => w.id === activeWindowId)) {
        setActiveWindowId(null);
      }
      return remaining;
    });

    fs.trashManagedApp({
      id: entry.id,
      name: entry.name,
      sizeBytes: entry.sizeBytes,
      iconName: entry.iconName,
      originalPath: entry.isStoreApp
        ? 'C:\\Program Files\\WindowsApps'
        : entry.id === 'welcome'
        ? 'C:\\Users\\User\\Desktop'
        : 'C:\\Program Files',
    });

    clearShortcutCustomName(
      [entry.id, entry.shortcutId, `sc-${entry.id}`].filter((v): v is string => Boolean(v))
    );
    setInstalledApps(loadInstalledApps());
    playSound('click', settings.soundsEnabled);
    showOsd({ type: 'info', label: `Uninstalled ${entry.name} (in Recycle Bin)` });
    pushNotification('App uninstalled', `${entry.name} was moved to the Recycle Bin.`);
    return true;
  }, [activeWindowId, fs, settings.soundsEnabled, showOsd, pushNotification]);

  const handleInstallApp = useCallback((appKey: string): boolean => {
    const entry = findManagedAppById(appKey);
    if (!entry) return false;
    const rbId = `rb-app-${entry.id}`;
    if (fs.getItem(rbId)) {
      fs.deleteItem(rbId);
    }
    clearShortcutCustomName(
      [entry.id, entry.shortcutId, `sc-${entry.id}`].filter((v): v is string => Boolean(v))
    );
    const next = setManagedAppInstalled(entry.id, true);
    setInstalledApps(next);
    playSound('click', settings.soundsEnabled);
    showOsd({ type: 'info', label: `Installed ${entry.name}` });
    pushNotification('Microsoft Store', `${entry.name} is ready to use.`);
    return true;
  }, [fs, settings.soundsEnabled, showOsd, pushNotification]);

  // Minimize Window — smoothly promote focus to the next visible window underneath
  const minimizeWindow = useCallback((id: string) => {
    playSound('minimize', settings.soundsEnabled);
    setAeroPeekWindowId(null);
    closeAllFlyouts();
    setWindows((prev) => {
      const next = prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w));
      if (activeWindowId === id) {
        setActiveWindowId(getNextActiveWindowIdAfterClose(next, closingWindowIds, activeDesktopId));
      }
      return next;
    });
  }, [activeWindowId, closingWindowIds, activeDesktopId, settings.soundsEnabled, closeAllFlyouts]);

  // Maximize / Restore Window
  const maximizeWindow = useCallback((id: string) => {
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        if (w.isMaximized) {
          const restore = w.restoreBounds;
          return {
            ...w,
            isMaximized: false,
            snapZone: null,
            ...(restore ? { x: restore.x, y: restore.y, width: restore.width, height: restore.height } : {}),
            restoreBounds: undefined,
          };
        }
        return {
          ...w,
          isMaximized: true,
          snapZone: 'max',
          restoreBounds: w.restoreBounds ?? { x: w.x, y: w.y, width: w.width, height: w.height },
        };
      })
    );
  }, []);

  // Update Window Position
  const updateWindowPosition = useCallback((id: string, x: number, y: number) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, x, y } : w))
    );
  }, []);

  // Update Window Size
  const updateWindowSize = useCallback((id: string, width: number, height: number) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, width, height } : w))
    );
  }, []);

  // Atomically update bounds & clear maximized/snapped flags (used when dragging out of maximized/snapped state)
  const updateWindowBounds = useCallback(
    (id: string, bounds: { x: number; y: number; width?: number; height?: number; isMaximized?: boolean; snapZone?: SnapMode | null; restoreBounds?: undefined }) => {
      setWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, ...bounds } : w))
      );
    },
    []
  );

  // Snap Window to all 11 Windows 11 Snap Layout zones + auto-open Snap Assist in complementary zone
  const snapWindow = useCallback((id: string, snapMode: SnapMode, suppressSnapAssist = false) => {
    const sw = window.innerWidth;
    const sh = window.innerHeight;
    const targetBounds = getSnapBounds(snapMode, sw, sh);

    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const restoreBounds = w.restoreBounds ?? { x: w.x, y: w.y, width: w.width, height: w.height };
        if (snapMode === 'max') {
          return { ...w, isMaximized: true, isMinimized: false, snapZone: 'max' as SnapMode, restoreBounds };
        }
        return {
          ...w,
          x: targetBounds.x,
          y: targetBounds.y,
          width: targetBounds.width,
          height: targetBounds.height,
          isMaximized: false,
          isMinimized: false,
          snapZone: snapMode,
          restoreBounds,
        };
      })
    );

    const compZone = suppressSnapAssist ? null : getComplementarySnapZone(snapMode);
    if (compZone) {
      const hasOtherOpen = windows.some(
        (w) => w.id !== id && (w.desktopId || 'desktop-1') === activeDesktopId && !w.isMinimized
      );
      if (hasOtherOpen) {
        setSnapAssist({ sourceWindowId: id, targetZone: compZone });
      } else {
        setSnapAssist(null);
      }
    } else {
      setSnapAssist(null);
    }

    setLiveCaptionText(`Snapped window to ${snapMode.replace('-', ' ')} layout.`);
  }, [windows, activeDesktopId]);

  // Title Bar Window Shake (Aero Shake) — minimizes all other windows on active desktop, second shake restores them
  const handleAeroShake = useCallback((anchorId: string) => {
    const saved = aeroShakeRestoreIdsRef.current;
    if (saved && saved.anchorId === anchorId && saved.ids.length > 0) {
      const toRestore = new Set(saved.ids);
      setWindows((prev) =>
        prev.map((w) => (toRestore.has(w.id) ? { ...w, isMinimized: false } : w))
      );
      aeroShakeRestoreIdsRef.current = null;
      showOsd({ type: 'info', label: 'Restored minimized windows' });
      setLiveCaptionText('Aero Shake restored minimized windows.');
      return;
    }

    const othersToMinimize = windows
      .filter((w) => w.id !== anchorId && (w.desktopId || 'desktop-1') === activeDesktopId && !w.isMinimized)
      .map((w) => w.id);
    if (othersToMinimize.length === 0) return;

    const minSet = new Set(othersToMinimize);
    setWindows((prev) =>
      prev.map((w) => (minSet.has(w.id) ? { ...w, isMinimized: true } : w))
    );
    aeroShakeRestoreIdsRef.current = { anchorId, ids: othersToMinimize };
    playSound('minimize', settings.soundsEnabled);
    showOsd({ type: 'info', label: 'Minimized other windows' });
    setLiveCaptionText(`Aero Shake minimized ${othersToMinimize.length} other window${othersToMinimize.length > 1 ? 's' : ''}.`);
  }, [windows, activeDesktopId, settings.soundsEnabled, showOsd]);

  const switchVirtualDesktop = useCallback((nextId: string, direction: 'left' | 'right') => {
    if (nextId === activeDesktopId) return;
    if (desktopSwitchTimerRef.current) window.clearTimeout(desktopSwitchTimerRef.current);
    setActiveDesktopId(nextId);
    setSnapAssist(null);
    setDesktopSwitchAnim(direction);
    const desk = desktops.find((d) => d.id === nextId);
    if (desk) {
      showOsd({ type: 'info', label: desk.name });
      setLiveCaptionText(`Switched to ${desk.name}.`);
    }
    desktopSwitchTimerRef.current = window.setTimeout(() => {
      setDesktopSwitchAnim(null);
      desktopSwitchTimerRef.current = null;
    }, 240);
  }, [activeDesktopId, desktops, showOsd]);

  // Show desktop (minimize all / restore on current desktop)
  const showDesktop = useCallback(() => {
    const currentWins = windows.filter((w) => (w.desktopId || 'desktop-1') === activeDesktopId);
    const allMinimized = currentWins.every((w) => w.isMinimized);
    setWindows((prev) =>
      prev.map((w) =>
        (w.desktopId || 'desktop-1') === activeDesktopId
          ? { ...w, isMinimized: !allMinimized }
          : w
      )
    );
    closeAllFlyouts();
  }, [windows, activeDesktopId, closeAllFlyouts]);

  // Full Keyboard Integration (Win, Win+E, Win+I, Win+R, Win+S, Win+D, Win+L, Win+V, Win+X, Win+Shift+S, Alt+Tab, Win+Tab, Esc)
  useEffect(() => {
    const currentWins = windows.filter((w) => (w.desktopId || 'desktop-1') === activeDesktopId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      if (e.key === 'AudioVolumeUp') {
        e.preventDefault();
        setSettings((prev) => {
          const next = Math.min(100, Math.round(prev.volume + 2));
          if (next !== prev.volume) {
            showOsd({ type: 'volume', label: 'Volume', value: next });
            window.dispatchEvent(new CustomEvent('win11-volume-change', { detail: { volume: next } }));
          }
          return { ...prev, volume: next };
        });
        return;
      }
      if (e.key === 'AudioVolumeDown') {
        e.preventDefault();
        setSettings((prev) => {
          const next = Math.max(0, Math.round(prev.volume - 2));
          if (next !== prev.volume) {
            showOsd({ type: 'volume', label: 'Volume', value: next });
            window.dispatchEvent(new CustomEvent('win11-volume-change', { detail: { volume: next } }));
          }
          return { ...prev, volume: next };
        });
        return;
      }
      if (e.key === 'AudioVolumeMute') {
        e.preventDefault();
        setSettings((prev) => {
          const next = prev.volume > 0 ? 0 : previousVolumeRef.current || 75;
          showOsd({ type: 'volume', label: 'Volume', value: next });
          window.dispatchEvent(new CustomEvent('win11-volume-change', { detail: { volume: next } }));
          return { ...prev, volume: next };
        });
        return;
      }
      if (e.key === 'Escape') {
        if (isSnippingOpen) {
          setIsSnippingOpen(false);
          return;
        }
        if (snapAssist) {
          setSnapAssist(null);
          return;
        }
        closeAllFlyouts();
        return;
      }

      if (isAltTabOpen && e.key === 'Enter') {
        e.preventDefault();
        const targetWin = currentWins[altTabIndex];
        setIsAltTabOpen(false);
        if (targetWin) focusWindow(targetWin.id);
        return;
      }

      // Ctrl+Win+Left/Right (and browser-safe Ctrl+Alt+Left/Right) Virtual Desktop Swipe
      if (
        ((e.ctrlKey && e.metaKey) || (e.ctrlKey && e.altKey)) &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const step = stepVirtualDesktopId(desktops, activeDesktopId, dir);
        if (step.changed) {
          switchVirtualDesktop(step.nextId, step.direction);
        }
        return;
      }

      // Win+Arrow (and browser-safe Alt+Shift+Arrow) Authentic Windows 11 Keyboard Snap / Maximize / Restore / Minimize
      if (
        ((e.metaKey && !e.ctrlKey && !e.altKey) || (e.altKey && e.shiftKey && !e.ctrlKey)) &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')
      ) {
        const activeWin = currentWins.find((w) => w.id === activeWindowId && !w.isMinimized);
        if (activeWin) {
          e.preventDefault();
          const dir =
            e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : e.key === 'ArrowUp' ? 'up' : 'down';
          const transition = computeKeyboardSnapTransition(activeWin, dir);
          if (transition.type === 'snap') {
            snapWindow(activeWin.id, transition.zone);
          } else if (transition.type === 'maximize') {
            maximizeWindow(activeWin.id);
          } else if (transition.type === 'restore') {
            const r = activeWin.restoreBounds;
            updateWindowBounds(activeWin.id, {
              x: r?.x ?? 120,
              y: r?.y ?? 64,
              width: r?.width ?? activeWin.width,
              height: r?.height ?? activeWin.height,
              isMaximized: false,
              snapZone: null,
              restoreBounds: undefined,
            });
            setSnapAssist(null);
          } else if (transition.type === 'minimize') {
            minimizeWindow(activeWin.id);
          }
          return;
        }
      }

      // Win+Ctrl+L (and Alt+Shift+L) Live Captions toggle
      if (((e.ctrlKey && e.metaKey) || (e.altKey && e.shiftKey)) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setIsLiveCaptionsOpen((prev) => {
          const next = !prev;
          showOsd({ type: 'info', label: next ? 'Live captions on' : 'Live captions off' });
          return next;
        });
        return;
      }

      // Win+P (and Alt+P) Project Display Flyout
      if ((e.metaKey || e.altKey) && !e.ctrlKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        const next = !isProjectOpen;
        closeAllFlyouts();
        setIsProjectOpen(next);
        return;
      }

      // Win+G (and Alt+Shift+G) Windows 11 Xbox Game Bar
      if (((e.metaKey && !e.ctrlKey) || (e.altKey && e.shiftKey)) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setIsGameBarOpen((prev) => !prev);
        return;
      }

      // Win+= / Win+- (and Alt+Shift+= / Alt+Shift+-) Windows 11 Magnifier
      if (((e.metaKey && !e.ctrlKey) || (e.altKey && e.shiftKey)) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setIsMagnifierOpen(true);
        setMagnifierZoom((z) => stepMagnifierZoom(z, 'in'));
        return;
      }
      if (((e.metaKey && !e.ctrlKey) || (e.altKey && e.shiftKey)) && e.key === '-') {
        e.preventDefault();
        setMagnifierZoom((z) => {
          const next = stepMagnifierZoom(z, 'out');
          if (next <= 100) setIsMagnifierOpen(false);
          return next;
        });
        return;
      }

      if (e.defaultPrevented) return;
      const isBrowserActive = currentWins.some(
        (w) => w.id === activeWindowId && !w.isMinimized && w.appId === 'browser'
      );
      const lowerKey = e.key.toLowerCase();
      if (
        isBrowserActive &&
        e.ctrlKey &&
        !e.metaKey &&
        ['d', 'e', 'f', 'h', 'i', 'j', 'k', 'l', 'p', 'r', 's', 't', 'u', 'w'].includes(lowerKey)
      ) {
        return;
      }
      const isMeta = e.metaKey || e.ctrlKey;

      if (e.key === 'Meta' && !e.ctrlKey && !e.altKey) {
        if (!e.repeat) {
          metaSoloTapRef.current = true;
        }
        return;
      } else if (metaSoloTapRef.current) {
        metaSoloTapRef.current = false;
      }

      if (isMeta && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        closeAllFlyouts();
        setIsSnippingOpen(true);
      } else if (isMeta && (e.key === '.' || e.key === ';')) {
        e.preventDefault();
        closeAllFlyouts();
        setClipboardInitialTab('emoji');
        setIsClipboardOpen((prev) => !prev);
      } else if (isMeta && e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        closeAllFlyouts();
        setClipboardInitialTab('clipboard');
        setIsClipboardOpen((prev) => !prev);
      } else if (e.metaKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        closeAllFlyouts();
        setClipboardInitialTab('clipboard');
        setIsClipboardOpen((prev) => !prev);
      } else if ((e.metaKey || e.altKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        closeAllFlyouts();
        setIsWinXOpen((prev) => !prev);
      } else if (isMeta && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        launchApp('explorer');
      } else if (isMeta && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        launchApp('settings');
      } else if (isMeta && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setIsRunOpen(true);
        setIsStartMenuOpen(false);
      } else if (isMeta && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
        setIsStartMenuOpen(false);
      } else if (isMeta && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        setIsWidgetsOpen((prev) => !prev);
      } else if (isMeta && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        showDesktop();
      } else if (isMeta && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setIsLocked(true);
        closeAllFlyouts();
      } else if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === 'F4') {
        e.preventDefault();
        if (activeWindowId) {
          closeWindow(activeWindowId);
        } else {
          closeAllFlyouts();
          setIsShutDownDialogOpen(true);
        }
      } else if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        setIsStartMenuOpen(false);
        setIsSearchOpen(false);
        setIsQuickSettingsOpen(false);
        setIsCalendarOpen(false);
        setIsWidgetsOpen(false);
        setIsClipboardOpen(false);
        setIsTaskViewOpen(false);
        if (!isAltTabOpen) {
          setIsAltTabOpen(true);
          setAltTabIndex(currentWins.length > 1 ? 1 : 0);
        } else if (currentWins.length > 0) {
          setAltTabIndex((prev) => (prev + (e.shiftKey ? currentWins.length - 1 : 1)) % currentWins.length);
        }
      } else if (e.metaKey && e.key === 'Tab') {
        e.preventDefault();
        setIsAltTabOpen(false);
        setIsTaskViewOpen((prev) => !prev);
        setIsStartMenuOpen(false);
        setIsSearchOpen(false);
        setIsQuickSettingsOpen(false);
        setIsCalendarOpen(false);
        setIsWidgetsOpen(false);
        setIsClipboardOpen(false);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      if (shouldToggleStartOnMetaKeyUp(metaSoloTapRef.current, e.key)) {
        metaSoloTapRef.current = false;
        const next = !isStartMenuOpenRef.current;
        closeAllFlyouts();
        setIsStartMenuOpen(next);
        return;
      }
      if (e.key === 'Meta') {
        metaSoloTapRef.current = false;
      }
      if (e.key === 'Alt' && isAltTabOpen) {
        const targetWin = currentWins[altTabIndex];
        setIsAltTabOpen(false);
        if (targetWin) focusWindow(targetWin.id);
      }
    };

    const handleWindowBlur = () => {
      metaSoloTapRef.current = false;
      if (document.activeElement?.tagName === 'IFRAME') {
        closeAllFlyouts();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isSnippingOpen, isAltTabOpen, altTabIndex, windows, activeWindowId, activeDesktopId, desktops, snapAssist, isProjectOpen, focusWindow, launchApp, closeWindow, showDesktop, closeAllFlyouts, showOsd, snapWindow, maximizeWindow, minimizeWindow, updateWindowBounds, switchVirtualDesktop]);

  // Handle Run command execution
  const handleRunCommand = (cmd: string) => {
    const resolved = resolveRunCommand(cmd);
    if (resolved.kind === 'winver') {
      setIsWinverOpen(true);
      return;
    }
    if (resolved.kind === 'snipping') {
      setIsSnippingOpen(true);
      return;
    }
    launchApp(resolved.appId, resolved.params);
  };

  const isDark = settings.theme === 'dark';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.setProperty('--win-accent', settings.accentColor);
  }, [isDark, settings.accentColor]);

  const perfFlags = resolvePerformanceFlags(settings);
  const glassProfile = resolveGlassSurfaceProfile(settings);
  const taskbarStyle = settings.taskbarStyle ?? 'edge';
  const desktopWindows = windows.filter((w) => (w.desktopId || 'desktop-1') === activeDesktopId);
  const visibleDesktopWindows = desktopWindows.filter((w) => !closingWindowIds.includes(w.id));

  return (
    <div
      data-animations={String(!perfFlags.reduceAnimations)}
      data-transparency={String(!perfFlags.reduceBlur)}
      data-fps-boost={String(Boolean(settings.fpsBoost))}
      data-reduce-blur={String(perfFlags.reduceBlur)}
      data-reduce-animations={String(perfFlags.reduceAnimations)}
      data-reduce-shadows={String(perfFlags.reduceShadows)}
      data-reduce-wallpaper={String(perfFlags.reduceWallpaperEffects)}
      data-reduce-refresh={String(perfFlags.reduceBackgroundRefresh)}
      data-suspend-tabs={String(perfFlags.suspendBackgroundTabs)}
      data-glass-material={glassProfile}
      data-taskbar-style={taskbarStyle}
      data-high-contrast={String(Boolean(settings.highContrast))}
      style={{
        '--win-accent': settings.accentColor,
        '--win-flyout-bottom': taskbarStyle === 'floating' ? '68px' : '56px',
        '--win-text-scale': String((settings.textSizeScale ?? 100) / 100),
      } as React.CSSProperties}
      className={`relative w-screen h-screen overflow-hidden ${
        isDark ? 'dark bg-neutral-950 text-neutral-100' : 'bg-slate-100 text-neutral-900'
      } ${settings.highContrast ? 'contrast-125' : ''}`}
      onPointerDownCapture={(e) => {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (
          target.closest(
            '[data-flyout="true"], [data-run-dialog="true"], [data-testid="winver-dialog-backdrop"], footer, [data-winx-menu="true"], [data-taskbar-context-menu="true"], [data-hidden-icons-flyout="true"]'
          )
        ) {
          return;
        }
        closeAllFlyouts();
      }}
    >
      {/* Power Off, Shut Down, Restart, and Sleep Overlay */}
      <PowerScreen
        state={powerState}
        wallpaper={settings.wallpaper}
        accentColor={settings.accentColor}
        accountName={settings.accountName || 'User'}
        openApps={windows
          .filter((w) => !closingWindowIds.includes(w.id))
          .map((w) => ({ id: w.id, appId: w.appId, title: w.title }))}
        onCancelPower={() => setPowerState('active')}
        onTurnOn={() => {
          setPowerState('active');
          setIsLocked(false);
        }}
        onWakeUp={() => {
          setPowerState('active');
          setIsLocked(true);
        }}
        soundsEnabled={settings.soundsEnabled}
      />

      {/* Classic-Modernized Windows 11 Alt+F4 Shut Down Windows Dialog */}
      <ShutDownWindowsDialog
        isOpen={isShutDownDialogOpen}
        isDark={settings.theme === 'dark'}
        onClose={() => setIsShutDownDialogOpen(false)}
        onConfirm={(action) => {
          closeAllFlyouts();
          if (action === 'lock') {
            setIsLocked(true);
          } else {
            setPowerState(action);
          }
        }}
      />

      {/* Lock Screen with PIN login & Power menu */}
      <LockScreen
        isLocked={isLocked}
        onUnlock={() => setIsLocked(false)}
        onPowerAction={(action) => {
          setIsLocked(false);
          setPowerState(action);
          closeAllFlyouts();
        }}
        wallpaper={settings.wallpaper}
        soundsEnabled={settings.soundsEnabled}
        fpsBoost={Boolean(settings.fpsBoost)}
        accountName={settings.accountName || 'User'}
        use24Hour={Boolean(settings.use24HourFormat)}
      />

      {/* Snipping Tool Fullscreen Overlay (Win+Shift+S) */}
      <SnippingOverlay
        isOpen={isSnippingOpen}
        onClose={() => setIsSnippingOpen(false)}
        onCaptureComplete={({ mode, width, height }) => {
          const now = new Date();
          const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
          const fileName = `Snip_${stamp}.png`;

          // Render a crisp PNG preview image so Photos & Paint open real visual snips
          let content = `Windows 11 Snipping Tool Capture\nMode: ${mode}\nResolution: ${width} x ${height} px\nCaptured: ${now.toLocaleString()}`;
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 720;
            canvas.height = 420;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              const grad = ctx.createLinearGradient(0, 0, 720, 420);
              grad.addColorStop(0, isDark ? '#0f172a' : '#dbeafe');
              grad.addColorStop(0.55, isDark ? '#1e3a8a' : '#60a5fa');
              grad.addColorStop(1, isDark ? '#0b1120' : '#0284c7');
              ctx.fillStyle = grad;
              ctx.fillRect(0, 0, 720, 420);

              ctx.fillStyle = isDark ? 'rgba(24,24,27,0.82)' : 'rgba(255,255,255,0.88)';
              ctx.fillRect(48, 48, 624, 324);
              ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,120,212,0.35)';
              ctx.lineWidth = 2;
              ctx.strokeRect(48, 48, 624, 324);

              ctx.fillStyle = isDark ? '#60cdff' : '#0067c0';
              ctx.font = '600 26px "Segoe UI", system-ui, sans-serif';
              ctx.fillText('Windows 11 Snipping Tool', 80, 114);

              ctx.fillStyle = isDark ? '#f4f4f5' : '#18181b';
              ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
              ctx.fillText(`Capture mode: ${mode.toUpperCase()}`, 80, 174);
              ctx.fillText(`Captured region: ${width} × ${height} px`, 80, 212);
              ctx.fillText(`Timestamp: ${now.toLocaleString()}`, 80, 250);

              ctx.fillStyle = isDark ? '#a1a1aa' : '#52525b';
              ctx.font = '400 14px "Segoe UI", system-ui, sans-serif';
              ctx.fillText(`Saved to C:\\Users\\User\\Pictures\\${fileName}`, 80, 316);
              content = canvas.toDataURL('image/png');
            }
          } catch {}

          fs.createFile('pictures', fileName, content);
          const clipText = `[Snipping Tool] Captured ${mode} screenshot (${width} × ${height} px) -> Pictures\\${fileName}`;
          setClipboardItems((prev) => addClipboardEntry(prev, clipText, 'Just now'));
          pushNotification('Snip saved to Pictures & Clipboard', `Captured ${mode} area (${width} × ${height} px) as ${fileName}.`);
          showOsd({ type: 'info', label: `Snip saved (${width}×${height})` });
        }}
        isDark={isDark}
      />

      {/* Main Desktop Surface (Scoped to Active Virtual Desktop, with Magnifier Zoom) */}
      <div
        className="w-full h-full transition-transform duration-200 ease-out"
        style={
          magnifierZoom !== 100
            ? {
                transform: `scale(${magnifierZoom / 100})`,
                transformOrigin: 'center top',
              }
            : undefined
        }
      >
      <Desktop
        settings={settings}
        onUpdateSettings={updateSettings}
        onResetSettings={resetAllSettings}
        fs={fs}
        windows={desktopWindows}
        closingWindowIds={closingWindowIds}
        activeWindowId={activeWindowId}
        onFocusWindow={focusWindow}
        onBlurWindow={() => setActiveWindowId(null)}
        onCloseWindow={closeWindow}
        onCloseAnimationComplete={finalizeCloseWindow}
        onMinimizeWindow={minimizeWindow}
        onMaximizeWindow={maximizeWindow}
        onUpdateWindowPosition={updateWindowPosition}
        onUpdateWindowSize={updateWindowSize}
        onUpdateWindowBounds={updateWindowBounds}
        onSnapWindow={(id, mode) => snapWindow(id, mode)}
        onLaunchApp={launchApp}
        onOpenFile={openFile}
        onNotify={pushNotification}
        installedApps={installedApps}
        onUninstallApp={handleUninstallApp}
        onInstallApp={handleInstallApp}
        pinnedAppIds={pinnedAppIds}
        onTogglePinApp={handleTogglePinApp}
        isAeroPeeking={isAeroPeeking}
        aeroPeekWindowId={aeroPeekWindowId}
        onAeroShake={handleAeroShake}
        snapAssist={snapAssist}
        onSnapAssistPick={(winId, zone) => {
          snapWindow(winId, zone, true);
          focusWindow(winId);
        }}
        onDismissSnapAssist={() => setSnapAssist(null)}
        desktopSwitchAnim={desktopSwitchAnim}
      />
      </div>

      {/* Windows 11 App Installer Wizard for downloaded .exe / .msi / packages */}
      {pendingInstaller && (
        <AppInstallerModal
          pkg={pendingInstaller.pkg}
          rawBody={pendingInstaller.rawBody}
          fs={fs}
          isDark={isDark}
          onClose={() => setPendingInstaller(null)}
          onInstalledAndLaunch={(installedApp) => {
            setPendingInstaller(null);
            launchInstalledCustomApp(installedApp);
          }}
          onNotify={pushNotification}
        />
      )}

      {/* Windows 11 24H2 Live Captions Floating Acrylic Bar (Win+Ctrl+L) */}
      <LiveCaptionsBar
        isOpen={isLiveCaptionsOpen}
        captionText={liveCaptionText}
        onClose={() => setIsLiveCaptionsOpen(false)}
      />

      {/* Active Focus Session Top-Right Floating Pill (when Calendar Flyout is closed) */}
      {focusSession.running && !isCalendarOpen && (
        <button
          type="button"
          data-testid="win11-focus-pill"
          onClick={() => {
            closeAllFlyouts();
            setIsCalendarOpen(true);
          }}
          className="fixed top-3.5 right-3.5 z-[65] px-3.5 py-1.5 rounded-full border border-[#d6d6d6] dark:border-white/[0.14] bg-[#f4f7fb] dark:bg-[#1c1e24] win11-acrylic shadow-[0_10px_28px_rgba(0,0,0,0.2)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.48)] flex items-center gap-2 text-[12px] font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer win11-flyout-right"
        >
          <Timer size={13} style={{ color: 'var(--win-accent)' }} />
          <span>Focus</span>
          <span className="tabular-nums font-semibold" style={{ color: 'var(--win-accent)' }}>
            {Math.floor(focusSession.remaining / 60)}:{String(focusSession.remaining % 60).padStart(2, '0')}
          </span>
        </button>
      )}

      {/* Start Menu */}
      <StartMenu
        isOpen={isStartMenuOpen}
        onClose={() => setIsStartMenuOpen(false)}
        onLaunchApp={launchApp}
        onOpenFile={openFile}
        onPowerAction={(action) => {
          if (action === 'lock') {
            setIsLocked(true);
          } else {
            setPowerState(action);
          }
          closeAllFlyouts();
        }}
        onOpenSnipping={() => {
          closeAllFlyouts();
          setIsSnippingOpen(true);
        }}
        onOpenClipboard={() => {
          closeAllFlyouts();
          setClipboardInitialTab('clipboard');
          setIsClipboardOpen(true);
        }}
        fs={fs}
        isDark={isDark}
        installedApps={installedApps}
        onUninstallApp={handleUninstallApp}
        accountName={settings.accountName || 'User'}
        pinnedAppIds={pinnedAppIds}
        onTogglePinApp={handleTogglePinApp}
        alignment={settings.taskbarAlignment}
      />

      {/* System-wide Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onLaunchApp={launchApp}
        onOpenFile={openFile}
        fs={fs}
        isDark={isDark}
        installedApps={installedApps}
      />

      {/* Quick Settings Flyout */}
      <QuickSettings
        isOpen={isQuickSettingsOpen}
        onClose={() => setIsQuickSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        onOpenSettings={() => launchApp('settings')}
        liveCaptionsEnabled={isLiveCaptionsOpen}
        onToggleLiveCaptions={() => {
          setIsLiveCaptionsOpen((prev) => {
            const next = !prev;
            showOsd({ type: 'info', label: next ? 'Live captions on' : 'Live captions off' });
            return next;
          });
        }}
        projectMode={projectMode}
        onOpenProjectFlyout={() => {
          closeAllFlyouts();
          setIsProjectOpen(true);
        }}
        activeMediaSession={(() => {
          const base = detectActiveMediaSession(windows);
          if (!base) return null;
          if (browserMediaMeta?.title) {
            const isYt = /youtube\.com|youtu\.be/i.test(browserMediaMeta.url) || /youtube/i.test(browserMediaMeta.title);
            const cleanTitle = browserMediaMeta.title.replace(/\s*-\s*YouTube$/i, '').trim() || base.title;
            return {
              ...base,
              title: cleanTitle,
              sourceApp: isYt ? 'YouTube • Google Chrome' : base.sourceApp,
              isYouTube: isYt,
            };
          }
          return base;
        })()}
        onMediaCommand={(action) => {
          window.dispatchEvent(new CustomEvent('win11-media-command', { detail: { action } }));
        }}
        magnifierOpen={isMagnifierOpen}
        onToggleMagnifier={() => {
          setIsMagnifierOpen((prev) => {
            const next = !prev;
            setMagnifierZoom(next ? 125 : 100);
            return next;
          });
        }}
        onOpenGameBar={() => {
          closeAllFlyouts();
          setIsGameBarOpen(true);
        }}
        isDark={isDark}
      />

      {/* Windows 11 Xbox Game Bar Overlay (Win+G) + Pinned Performance HUD */}
      <GameBarOverlay
        isOpen={isGameBarOpen}
        onClose={() => setIsGameBarOpen(false)}
        volume={settings.volume}
        onVolumeChange={(v) => updateSettings({ volume: v })}
        openWindowCount={windows.length}
        onTakeScreenshot={() => setIsSnippingOpen(true)}
        onNotify={pushNotification}
      />

      {/* Windows 11 Magnifier Floating Bar (Win+= / Win+-) */}
      <MagnifierBar
        isOpen={isMagnifierOpen}
        zoom={magnifierZoom}
        onZoomIn={() => setMagnifierZoom((z) => stepMagnifierZoom(z, 'in'))}
        onZoomOut={() => setMagnifierZoom((z) => stepMagnifierZoom(z, 'out'))}
        onReset={() => setMagnifierZoom(100)}
        onClose={() => {
          setIsMagnifierOpen(false);
          setMagnifierZoom(100);
        }}
        isDark={isDark}
      />

      {/* Windows 11 24H2 Project Display Flyout (Win+P) */}
      <ProjectFlyout
        isOpen={isProjectOpen}
        mode={projectMode}
        onSelectMode={(nextMode) => {
          setProjectMode(nextMode);
          const meta = PROJECT_DISPLAY_MODES.find((m) => m.id === nextMode);
          showOsd({ type: 'info', label: `Project: ${meta?.title ?? nextMode}` });
          setLiveCaptionText(`Display projection changed to ${meta?.title ?? nextMode}.`);
        }}
        onClose={() => setIsProjectOpen(false)}
        onOpenDisplaySettings={() => {
          setIsProjectOpen(false);
          launchApp('settings', { initialSection: 'system' });
        }}
        isDark={isDark}
      />

      {/* Calendar & Notification Flyout with Focus Timer + Month Nav */}
      <CalendarFlyout
        isOpen={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        notifications={notifications}
        onClearNotifications={() => setNotifications([])}
        onDismissNotification={(id) => setNotifications((prev) => prev.filter((n) => n.id !== id))}
        dndEnabled={dndEnabled}
        onToggleDnd={() => updateSettings({ doNotDisturb: !dndEnabled })}
        onFocusStateChange={handleFocusStateChange}
        isDark={isDark}
      />

      {/* Widgets & Weather Flyout */}
      <WidgetsFlyout
        isOpen={isWidgetsOpen}
        onClose={() => setIsWidgetsOpen(false)}
        onLaunchApp={launchApp}
        isDark={isDark}
      />

      {/* Win+V Clipboard History & Win+. Emoji / Kaomoji / Symbols Picker Flyout */}
      <ClipboardFlyout
        isOpen={isClipboardOpen}
        initialTab={clipboardInitialTab}
        onClose={() => setIsClipboardOpen(false)}
        items={clipboardItems}
        onCopyItem={(text) => {
          navigator.clipboard?.writeText?.(text).catch(() => {});
          const targetEl = lastEditableRef.current;
          if (targetEl && document.contains(targetEl) && !targetEl.readOnly && !targetEl.disabled) {
            try {
              const start = targetEl.selectionStart ?? targetEl.value.length;
              const end = targetEl.selectionEnd ?? targetEl.value.length;
              const nextVal = targetEl.value.slice(0, start) + text + targetEl.value.slice(end);
              const nativeSetter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(targetEl), 'value')?.set;
              if (nativeSetter) {
                nativeSetter.call(targetEl, nextVal);
              } else {
                targetEl.value = nextVal;
              }
              targetEl.dispatchEvent(new Event('input', { bubbles: true }));
              const nextCaret = start + text.length;
              targetEl.focus();
              targetEl.setSelectionRange?.(nextCaret, nextCaret);
            } catch {}
          }
          showOsd({ type: 'info', label: `Copied: ${text.slice(0, 26)}` });
        }}
        onTogglePin={(id) => setClipboardItems((prev) => toggleClipboardPin(prev, id))}
        onDeleteItem={(id) => setClipboardItems((prev) => prev.filter((i) => i.id !== id))}
        onClearUnpinned={() => setClipboardItems((prev) => clearUnpinnedClipboard(prev))}
        isDark={isDark}
      />

      {/* Win+R Run Dialog */}
      <RunDialog
        isOpen={isRunOpen}
        onClose={() => setIsRunOpen(false)}
        onRun={handleRunCommand}
        isDark={isDark}
      />

      {/* Authentic Windows 11 winver ("About Windows") Dialog */}
      <WinverDialog
        isOpen={isWinverOpen}
        onClose={() => setIsWinverOpen(false)}
        isDark={isDark}
      />

      {/* Windows 11 Task View & Virtual Desktops Overlay (Win+Tab) */}
      <TaskViewOverlay
        isOpen={isTaskViewOpen}
        onClose={() => setIsTaskViewOpen(false)}
        windows={windows}
        activeWindowId={activeWindowId}
        onSelectWindow={(id) => {
          const target = windows.find((w) => w.id === id);
          if (target?.desktopId) setActiveDesktopId(target.desktopId);
          focusWindow(id);
        }}
        onCloseWindow={closeWindow}
        onMoveWindowToDesktop={(winId, targetDesktopId) => {
          setWindows((prev) => moveWindowToDesktop(prev, winId, targetDesktopId, desktops));
          const desk = desktops.find((d) => d.id === targetDesktopId);
          if (desk) showOsd({ type: 'info', label: `Moved window to ${desk.name}` });
        }}
        desktops={desktops}
        activeDesktopId={activeDesktopId}
        onSelectDesktop={(id) => {
          const oldIdx = desktops.findIndex((d) => d.id === activeDesktopId);
          const newIdx = desktops.findIndex((d) => d.id === id);
          switchVirtualDesktop(id, newIdx >= oldIdx ? 'right' : 'left');
        }}
        onCreateDesktop={() => {
          const { desktops: nextList, created } = createNextVirtualDesktop(desktops);
          setDesktops(nextList);
          setActiveDesktopId(created.id);
        }}
        onRemoveDesktop={(id) => {
          const { desktops: remaining, nextActiveId, fallbackDesktopId } = removeVirtualDesktop(
            desktops,
            id,
            activeDesktopId
          );
          setWindows((prev) =>
            prev.map((w) => (w.desktopId === id ? { ...w, desktopId: fallbackDesktopId } : w))
          );
          setDesktops(remaining);
          setActiveDesktopId(nextActiveId);
        }}
        onRenameDesktop={(id, name) => {
          setDesktops((prev) => renameVirtualDesktop(prev, id, name));
        }}
        wallpaper={settings.wallpaper}
        isDark={isDark}
      />

      {/* Windows 11 Alt+Tab Window Switcher HUD */}
      <AltTabOverlay
        isOpen={isAltTabOpen}
        windows={visibleDesktopWindows}
        selectedIndex={altTabIndex}
        onHoverIndex={setAltTabIndex}
        onSelectWindow={(id) => {
          setIsAltTabOpen(false);
          focusWindow(id);
        }}
        onClose={() => setIsAltTabOpen(false)}
        isDark={isDark}
      />

      {/* Windows 11 Toast Notification Popups */}
      <ToastCenter
        toasts={toasts}
        onDismiss={dismissToast}
        onOpenCenter={() => {
          closeAllFlyouts();
          setIsCalendarOpen(true);
        }}
        isDark={isDark}
      />

      {/* Windows 11 Volume / Brightness / Night Light / Action OSD HUD */}
      {osdHud && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-[75] pointer-events-none"
          style={{ bottom: 'var(--win-flyout-bottom, 56px)' }}
        >
          <div
            data-osd-hud={osdHud.type}
            className={`px-4 py-2.5 rounded-[8px] border win11-acrylic flex items-center gap-3 min-w-[232px] win11-osd-pop ${
              isDark
                ? 'bg-[#242424] border-[#383838] text-neutral-100 shadow-[0_14px_36px_rgba(0,0,0,0.58)]'
                : 'bg-[#f3f3f3] border-[#dcdcdc] text-neutral-900 shadow-[0_12px_32px_rgba(0,0,0,0.22)]'
            }`}
          >
            {osdHud.type === 'volume' && (
              <Win11SpeakerIcon size={17} volume={osdHud.value ?? 75} className="shrink-0 text-[var(--win-accent)]" />
            )}
            {osdHud.type === 'brightness' && <Sun size={17} className="shrink-0 text-amber-500" />}
            {osdHud.type === 'nightlight' && <Moon size={17} className="shrink-0 text-amber-400" />}
            {osdHud.type === 'fpsboost' && <Zap size={17} className="shrink-0 text-emerald-500" />}
            {osdHud.type === 'info' && (
              osdHud.label.includes('Snip')
                ? <Scissors size={16} className="shrink-0" style={{ color: 'var(--win-accent)' }} />
                : osdHud.label.toLowerCase().includes('caption')
                ? <Captions size={16} className="shrink-0" style={{ color: 'var(--win-accent)' }} />
                : osdHud.label.includes('Project') || osdHud.label.includes('Desktop')
                ? <Monitor size={16} className="shrink-0" style={{ color: 'var(--win-accent)' }} />
                : osdHud.label.toLowerCase().includes('window')
                ? <AppWindowIcon size={16} className="shrink-0" style={{ color: 'var(--win-accent)' }} />
                : <Clipboard size={16} className="shrink-0" style={{ color: 'var(--win-accent)' }} />
            )}
            {typeof osdHud.value === 'number' ? (
              <>
                <div className="flex-1 h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-[width] duration-150 ease-out"
                    style={{ width: `${Math.max(0, Math.min(100, osdHud.value))}%`, backgroundColor: 'var(--win-accent)' }}
                  />
                </div>
                <span className="text-xs font-semibold tabular-nums w-7 text-right">
                  {Math.round(osdHud.value)}
                </span>
              </>
            ) : (
              <span className="text-xs font-medium truncate">{osdHud.label}</span>
            )}
          </div>
        </div>
      )}

      {/* Windows 11 Taskbar */}
      <Taskbar
        settings={settings}
        windows={visibleDesktopWindows}
        activeWindowId={activeWindowId}
        onToggleStartMenu={() => {
          const next = !isStartMenuOpen;
          closeAllFlyouts();
          setIsStartMenuOpen(next);
        }}
        onSetStartMenuOpen={(open) => {
          closeAllFlyouts();
          setIsStartMenuOpen(open);
        }}
        onCloseAllFlyouts={closeAllFlyouts}
        isStartMenuOpen={isStartMenuOpen}
        onToggleSearch={() => {
          const next = !isSearchOpen;
          closeAllFlyouts();
          setIsSearchOpen(next);
        }}
        isSearchOpen={isSearchOpen}
        onToggleQuickSettings={() => {
          const next = !isQuickSettingsOpen;
          closeAllFlyouts();
          setIsQuickSettingsOpen(next);
        }}
        isQuickSettingsOpen={isQuickSettingsOpen}
        onToggleCalendar={() => {
          const next = !isCalendarOpen;
          closeAllFlyouts();
          setIsCalendarOpen(next);
        }}
        isCalendarOpen={isCalendarOpen}
        onToggleWidgets={() => {
          const next = !isWidgetsOpen;
          closeAllFlyouts();
          setIsWidgetsOpen(next);
        }}
        isWidgetsOpen={isWidgetsOpen}
        onToggleTaskView={() => {
          const next = !isTaskViewOpen;
          closeAllFlyouts();
          setIsTaskViewOpen(next);
        }}
        isTaskViewOpen={isTaskViewOpen}
        onToggleClipboard={() => {
          const next = !isClipboardOpen;
          closeAllFlyouts();
          setClipboardInitialTab('clipboard');
          setIsClipboardOpen(next);
        }}
        isClipboardOpen={isClipboardOpen}
        onOpenSnipping={() => {
          closeAllFlyouts();
          setIsSnippingOpen(true);
        }}
        onOpenGameBar={() => {
          closeAllFlyouts();
          setIsGameBarOpen(true);
        }}
        onOpenRun={() => {
          closeAllFlyouts();
          setIsRunOpen(true);
        }}
        onPowerAction={(action) => {
          if (action === 'lock') setIsLocked(true);
          else setPowerState(action);
          closeAllFlyouts();
        }}
        onVolumeChange={(vol) => updateSettings({ volume: vol })}
        unreadNotificationsCount={notifications.length}
        dndEnabled={dndEnabled}
        isWinXOpenExternal={isWinXOpen}
        onCloseWinXExternal={() => setIsWinXOpen(false)}
        onCloseWindow={closeWindow}
        onLaunchOrFocusApp={handleLaunchOrFocusPin}
        onToggleMinimizeWindow={(id) => {
          const target = desktopWindows.find((w) => w.id === id);
          if (target?.isMinimized) {
            focusWindow(id);
          } else if (activeWindowId === id) {
            minimizeWindow(id);
          } else {
            focusWindow(id);
          }
        }}
        onShowDesktop={showDesktop}
        onAeroPeekChange={setIsAeroPeeking}
        onAeroPeekWindowChange={setAeroPeekWindowId}
        focusSessionActive={focusSession.running}
        focusRemainingSeconds={focusSession.remaining}
        pinnedAppIds={pinnedAppIds}
        onTogglePinApp={handleTogglePinApp}
        onUpdatePinnedOrder={handleUpdatePinnedOrder}
        isDark={isDark}
      />
    </div>
  );
}
