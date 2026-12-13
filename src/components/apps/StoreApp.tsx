/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  Star,
  Trash2,
  Home,
  LayoutGrid,
  Gamepad2,
  Library,
  Download,
  RotateCcw,
  ExternalLink,
  CheckCircle2,
  ChevronRight,
  X,
  RefreshCw,
  ArrowDownToLine,
  Pause,
  Play,
} from 'lucide-react';
import { AppId } from '../../types';
import { renderAppIcon, StoreIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';
import { dispatchWin11Effect } from '../../utils/win11Effects';
import {
  InstalledAppsMap,
  loadInstalledApps,
  isAppInstalled,
  getStoreCatalogEntries,
  ManagedAppCatalogEntry,
} from '../../utils/appManagement';
import { handleFluentRevealMove } from '../../utils/fluentHover';
import {
  StoreDownloadTask,
  advanceStoreDownloadTask,
  cancelStoreDownloadTask,
  computeCircularProgressStroke,
  createStoreDownloadTask,
  emitTaskbarProgress,
  formatDownloadTransferText,
  formatTimeRemaining,
  togglePauseStoreDownloadTask,
} from '../../utils/win11AppDownloads';

interface StoreAppProps {
  onLaunchApp: (appId: AppId, params?: Record<string, any>) => void;
  isDark?: boolean;
  installedApps?: InstalledAppsMap;
  trashedAppIds?: string[];
  onInstallApp?: (appKey: string) => boolean;
  onUninstallApp?: (appKey: string) => boolean;
  fpsBoost?: boolean;
}

type StoreTab = 'home' | 'apps' | 'gaming' | 'downloads' | 'library';
type LibraryFilter = 'all' | 'installed' | 'recycled';

/** Authentic Windows 11 WinUI 3 ProgressRing (indeterminate spinning sweep OR determinate ring with Pause/Resume center) */
const Win11ProgressRing: React.FC<{
  progressPct: number;
  indeterminate?: boolean;
  paused?: boolean;
  isDark: boolean;
  size?: number;
}> = ({ progressPct, indeterminate = false, paused = false, isDark, size = 30 }) => {
  const radius = 11.5;
  const { circumference, dashOffset } = computeCircularProgressStroke(progressPct, radius);
  const strokeColor = paused
    ? isDark
      ? '#fbbf24'
      : '#d97706'
    : isDark
    ? '#4cc2ff'
    : '#0067c0';

  if (indeterminate) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        className="shrink-0 win11-progress-ring-indeterminate"
        aria-hidden="true"
      >
        <circle
          cx="14"
          cy="14"
          r={radius}
          fill="none"
          stroke={isDark ? '#3a3a3a' : '#e4e4e4'}
          strokeWidth="2.4"
        />
        <circle
          cx="14"
          cy="14"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinecap="round"
          className="win11-ring-arc"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      className="-rotate-90 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="14"
        cy="14"
        r={radius}
        fill="none"
        stroke={isDark ? '#3a3a3a' : '#e4e4e4'}
        strokeWidth="2.4"
      />
      <circle
        cx="14"
        cy="14"
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        className="transition-[stroke-dashoffset] duration-150 ease-out"
      />
    </svg>
  );
};

/** Authentic Windows 11 WinUI 3 ProgressBar (1px rail + 3px rounded bar or dual-pill indeterminate sweep) */
const Win11FluentProgressBar: React.FC<{
  progressPct: number;
  indeterminate?: boolean;
  paused?: boolean;
}> = ({ progressPct, indeterminate = false, paused = false }) => {
  if (indeterminate) {
    return (
      <div className="win11-progress-rail" role="progressbar" aria-label="In progress">
        <span className="win11-progress-bar-indeterminate-pill-1" />
        <span className="win11-progress-bar-indeterminate-pill-2" />
      </div>
    );
  }
  return (
    <div
      className="win11-progress-rail"
      role="progressbar"
      aria-valuenow={Math.round(progressPct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`relative z-10 h-[3px] rounded-full transition-[width] duration-150 ease-out ${
          paused
            ? 'bg-amber-500 dark:bg-amber-400'
            : 'bg-[#0067c0] dark:bg-[#4cc2ff]'
        }`}
        style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
      />
    </div>
  );
};

export const StoreApp: React.FC<StoreAppProps> = ({
  onLaunchApp,
  isDark = false,
  installedApps,
  trashedAppIds = [],
  onInstallApp,
  onUninstallApp,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const [activeTab, setActiveTab] = useState<StoreTab>('home');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [justInstalledId, setJustInstalledId] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<Record<string, StoreDownloadTask>>({});
  const [checkingUpdates, setCheckingUpdates] = useState<boolean>(false);
  const [lastUpdateCheck, setLastUpdateCheck] = useState<string>('Today');

  const onInstallAppRef = useRef(onInstallApp);
  onInstallAppRef.current = onInstallApp;
  const completedCallbackIdsRef = useRef<Set<string>>(new Set());

  const effectiveInstalled = installedApps ?? loadInstalledApps();
  const storeApps = useMemo(() => getStoreCatalogEntries(), []);
  const trashedSet = useMemo(() => new Set(trashedAppIds), [trashedAppIds]);

  const activeDownloadTasks = useMemo(
    () =>
      Object.values(downloads).filter(
        (task) =>
          task.phase === 'starting' ||
          task.phase === 'acquiring' ||
          task.phase === 'downloading' ||
          task.phase === 'installing'
      ),
    [downloads]
  );

  const recentCompletedTasks = useMemo(
    () =>
      Object.values(downloads)
        .filter((task) => task.phase === 'completed')
        .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0)),
    [downloads]
  );

  // Sync authentic Windows 11 Taskbar green/amber/indeterminate download progress overlay for Store
  useEffect(() => {
    if (activeDownloadTasks.length === 0) {
      emitTaskbarProgress({ appId: 'store', progress: 0, state: 'none' });
      return;
    }
    const allPaused = activeDownloadTasks.every((t) => t.paused);
    const allIndeterminate = activeDownloadTasks.every(
      (t) => t.phase === 'starting' || t.phase === 'acquiring' || t.phase === 'installing'
    );
    const avgPct =
      activeDownloadTasks.reduce((sum, t) => sum + t.progressPct, 0) / activeDownloadTasks.length;

    emitTaskbarProgress({
      appId: 'store',
      progress: avgPct,
      state: allPaused ? 'paused' : allIndeterminate ? 'indeterminate' : 'normal',
    });
  }, [activeDownloadTasks]);

  useEffect(() => {
    return () => {
      emitTaskbarProgress({ appId: 'store', progress: 0, state: 'none' });
    };
  }, []);

  // Smooth Windows 11 Microsoft Store download & install ticker
  useEffect(() => {
    const hasRunning = activeDownloadTasks.some((t) => !t.paused);
    if (!hasRunning) return;

    const timer = window.setInterval(() => {
      setDownloads((prev) => {
        let changed = false;
        const next: Record<string, StoreDownloadTask> = { ...prev };

        for (const [appId, task] of Object.entries(prev)) {
          if (task.phase === 'completed' || task.phase === 'cancelled' || task.paused) continue;
          changed = true;

          // Authentic variable Windows 11 Store phase pacing
          const deltaPct =
            task.phase === 'starting'
              ? 4.0
              : task.phase === 'acquiring'
              ? 4.8
              : task.phase === 'downloading'
              ? 4.4 + ((appId.charCodeAt(0) + Math.floor(task.progressPct)) % 3) * 0.8
              : 4.4;

          const speedMbps =
            task.phase === 'downloading'
              ? 36.4 + ((Math.floor(task.progressPct * 3) + appId.length * 7) % 19) * 0.8
              : 0;

          next[appId] = advanceStoreDownloadTask(task, deltaPct, speedMbps);
        }

        return changed ? next : prev;
      });
    }, 125);

    return () => window.clearInterval(timer);
  }, [activeDownloadTasks]);

  // Trigger OS installation & notification reliably when any Store download reaches 100%
  useEffect(() => {
    for (const task of Object.values(downloads)) {
      if (task.phase === 'completed' && !completedCallbackIdsRef.current.has(task.appId)) {
        completedCallbackIdsRef.current.add(task.appId);
        onInstallAppRef.current?.(task.appId);
        setJustInstalledId(task.appId);
        dispatchWin11Effect({
          type: 'particles',
          kind: 'install-complete',
          x: window.innerWidth * 0.5,
          y: window.innerHeight * 0.42,
        });
        window.setTimeout(() => {
          setJustInstalledId((cur) => (cur === task.appId ? null : cur));
        }, 2600);
      }
    }
  }, [downloads]);

  const startStoreDownload = (app: ManagedAppCatalogEntry) => {
    completedCallbackIdsRef.current.delete(app.id);
    const task = createStoreDownloadTask({
      appId: app.id,
      appName: app.name,
      publisher: app.publisher,
      iconName: app.iconName,
      sizeLabel: app.size || '96 MB',
    });
    setDownloads((prev) => ({
      ...prev,
      [app.id]: task,
    }));
  };

  const togglePauseDownload = (appId: string) => {
    setDownloads((prev) => {
      const target = prev[appId];
      if (!target) return prev;
      return {
        ...prev,
        [appId]: togglePauseStoreDownloadTask(target),
      };
    });
  };

  const cancelStoreDownload = (appId: string) => {
    completedCallbackIdsRef.current.delete(appId);
    setDownloads((prev) => {
      const target = prev[appId];
      if (!target) return prev;
      return {
        ...prev,
        [appId]: cancelStoreDownloadTask(target),
      };
    });
  };

  const handleCheckUpdates = () => {
    if (checkingUpdates) return;
    setCheckingUpdates(true);
    window.setTimeout(() => {
      setCheckingUpdates(false);
      const now = new Date();
      setLastUpdateCheck(
        now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      );
    }, 1100);
  };

  const recycledOrAvailableApps = useMemo(
    () =>
      storeApps.filter(
        (app) => !isAppInstalled(effectiveInstalled, app.id) && trashedSet.has(app.id)
      ),
    [storeApps, effectiveInstalled, trashedSet]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearch = (app: ManagedAppCatalogEntry) =>
    !normalizedQuery ||
    app.name.toLowerCase().includes(normalizedQuery) ||
    app.publisher.toLowerCase().includes(normalizedQuery) ||
    (app.category || '').toLowerCase().includes(normalizedQuery) ||
    (app.description || '').toLowerCase().includes(normalizedQuery);

  const filteredApps = useMemo(() => {
    let base = storeApps;
    if (activeTab === 'apps') {
      base = storeApps.filter((a) => a.category !== 'Games');
    } else if (activeTab === 'gaming') {
      base = storeApps.filter(
        (a) => a.category === 'Games' || a.category === 'Creativity & 3D'
      );
    } else if (activeTab === 'library') {
      if (libraryFilter === 'installed') {
        base = storeApps.filter((a) => isAppInstalled(effectiveInstalled, a.id));
      } else if (libraryFilter === 'recycled') {
        base = storeApps.filter(
          (a) => !isAppInstalled(effectiveInstalled, a.id)
        );
      }
    }
    return base.filter(matchesSearch);
  }, [storeApps, activeTab, libraryFilter, effectiveInstalled, normalizedQuery]);

  const shellBg = isDark ? 'bg-transparent text-neutral-100' : 'bg-transparent text-neutral-900';
  const canvasBg = isDark
    ? 'bg-[#242529]/95 border-white/[0.07]'
    : 'bg-[#fafbfd]/95 border-black/[0.065]';
  const cardBg = isDark
    ? 'bg-[#2d2e33] border-white/[0.075]'
    : 'bg-white border-black/[0.065] shadow-[0_1px_2px_rgba(0,0,0,0.03)]';

  const topNavItems: {
    id: StoreTab;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'apps', label: 'Apps', icon: LayoutGrid },
    { id: 'gaming', label: 'Gaming', icon: Gamepad2 },
  ];

  const featuredApp = storeApps.find((a) => a.id === 'blender') || storeApps[0];
  const sideSpotlights = storeApps.filter((a) => a.id !== featuredApp?.id).slice(0, 2);
  const isFeaturedInstalled = featuredApp
    ? isAppInstalled(effectiveInstalled, featuredApp.id)
    : false;
  const featuredTask = featuredApp ? downloads[featuredApp.id] : undefined;
  const isFeaturedDownloading =
    featuredTask &&
    (featuredTask.phase === 'starting' ||
      featuredTask.phase === 'acquiring' ||
      featuredTask.phase === 'downloading' ||
      featuredTask.phase === 'installing');

  const getActiveTaskForApp = (appId: string): StoreDownloadTask | undefined => {
    const task = downloads[appId];
    if (!task) return undefined;
    if (
      task.phase === 'starting' ||
      task.phase === 'acquiring' ||
      task.phase === 'downloading' ||
      task.phase === 'installing'
    ) {
      return task;
    }
    return undefined;
  };

  const isIndeterminatePhase = (task: StoreDownloadTask) =>
    !task.paused &&
    (task.phase === 'starting' || task.phase === 'acquiring' || task.phase === 'installing');

  return (
    <div
      data-testid="win11-store-app"
      className={`flex flex-col h-full w-full select-none text-xs font-sans overflow-hidden ${shellBg}`}
    >
      {/* 1. Authentic Windows 11 Microsoft Store Top Bar (100% Solid Opaque) */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className="h-[48px] pl-4 pr-[140px] flex items-center justify-between gap-4 shrink-0 cursor-default"
      >
        <div className="flex items-center gap-2 shrink-0">
          <StoreIcon size={18} />
          <span className="text-[12px] font-normal text-neutral-800 dark:text-neutral-200">
            Microsoft Store
          </span>
        </div>

        {/* Iconic Centered Microsoft Store Search Bar */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="flex-1 max-w-[460px] mx-auto relative flex items-center"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search apps, games, movies, and more"
            aria-label="Search Microsoft Store"
            className="w-full h-[32px] pl-3.5 pr-9 rounded-[5px] bg-white/90 dark:bg-white/[0.065] border border-black/[0.08] border-b-black/[0.20] dark:border-white/[0.08] dark:border-b-white/[0.22] text-[12px] outline-none win11-input-focus placeholder:text-neutral-500 dark:placeholder:text-neutral-400 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          />
          <Search
            size={14}
            className="absolute right-3 text-neutral-500 dark:text-neutral-400 pointer-events-none"
          />
        </div>

        {/* User Profile Initial */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="w-7 h-7 rounded-full bg-[#0067c0] text-white text-[11px] font-semibold flex items-center justify-center shrink-0 shadow-xs"
          title="Microsoft account"
        >
          U
        </div>
      </div>

      {/* 2. Body: Left Slim 68px Navigation Rail + Elevated Solid Rounded Canvas */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Navigation Rail (Home, Apps, Gaming top; Downloads + Library bottom — exact MS Store layout) */}
        <nav
          aria-label="Microsoft Store navigation"
          className="w-[68px] flex flex-col items-center justify-between pb-3 pt-1 shrink-0"
        >
          <div className="flex flex-col items-center gap-1">
            {topNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`store-nav-${item.id}`}
                  onMouseMove={handleFluentRevealMove}
                  onClick={() => setActiveTab(item.id)}
                  className={`win11-nav-item win11-reveal relative w-[58px] h-[54px] rounded-[6px] flex flex-col items-center justify-center gap-1 cursor-pointer ${
                    isActive
                      ? 'bg-white/88 dark:bg-white/[0.085] text-neutral-900 dark:text-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] font-medium border border-black/[0.06] dark:border-white/[0.08]'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {isActive && (
                    <span
                      style={{ backgroundColor: 'var(--win-accent-adaptive)' }}
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full"
                    />
                  )}
                  <Icon size={18} strokeWidth={1.7} />
                  <span className="text-[10px] leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-1">
            {/* Downloads Queue Rail Button (Real Windows 11 Store bottom-left) */}
            <button
              type="button"
              data-testid="store-nav-downloads"
              onMouseMove={handleFluentRevealMove}
              onClick={() => setActiveTab('downloads')}
              className={`win11-nav-item win11-reveal relative w-[58px] h-[54px] rounded-[6px] flex flex-col items-center justify-center gap-1 cursor-pointer ${
                activeTab === 'downloads'
                  ? 'bg-white dark:bg-[#2f2f2f] text-neutral-900 dark:text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] font-medium border border-[#e3e3e3] dark:border-[#3e3e3e]'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {activeTab === 'downloads' && (
                <span
                  style={{ backgroundColor: 'var(--win-accent)' }}
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full"
                />
              )}
              <ArrowDownToLine size={18} strokeWidth={1.7} />
              <span className="text-[10px] leading-none">Downloads</span>
              {activeDownloadTasks.length > 0 && (
                <span
                  data-testid="store-downloads-badge"
                  className="absolute top-1.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0067c0] dark:bg-[#4cc2ff] text-white dark:text-[#111111] text-[9px] font-bold flex items-center justify-center tabular-nums"
                >
                  {activeDownloadTasks.length}
                </span>
              )}
            </button>

            {/* Library Anchored at Bottom */}
            <button
              type="button"
              data-testid="store-nav-library"
              onMouseMove={handleFluentRevealMove}
              onClick={() => setActiveTab('library')}
              className={`win11-nav-item win11-reveal relative w-[58px] h-[54px] rounded-[6px] flex flex-col items-center justify-center gap-1 cursor-pointer ${
                activeTab === 'library'
                  ? 'bg-white dark:bg-[#2f2f2f] text-neutral-900 dark:text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] font-medium border border-[#e3e3e3] dark:border-[#3e3e3e]'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {activeTab === 'library' && (
                <span
                  style={{ backgroundColor: 'var(--win-accent)' }}
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full"
                />
              )}
              <Library size={18} strokeWidth={1.7} />
              <span className="text-[10px] leading-none">Library</span>
              {recycledOrAvailableApps.length > 0 && (
                <span
                  style={{ backgroundColor: 'var(--win-accent)' }}
                  className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center tabular-nums"
                >
                  {recycledOrAvailableApps.length}
                </span>
              )}
            </button>
          </div>
        </nav>

        {/* Main Scrollable Store Canvas */}
        <div
          className={`flex-1 overflow-y-auto rounded-tl-[8px] border-t border-l p-6 flex flex-col gap-6 ${canvasBg}`}
        >
          {/* Active Downloads Strip Banner when browsing other tabs */}
          {activeDownloadTasks.length > 0 && activeTab !== 'downloads' && (
            <div
              data-testid="store-active-downloads-banner"
              className={`px-4 py-3 rounded-[8px] border flex items-center justify-between gap-4 ${
                isDark
                  ? 'bg-[#28313c] border-[#3d4f63]'
                  : 'bg-[#eef6fd] border-[#c8e1f8]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Win11ProgressRing
                  progressPct={activeDownloadTasks[0].progressPct}
                  indeterminate={isIndeterminatePhase(activeDownloadTasks[0])}
                  paused={activeDownloadTasks[0].paused}
                  isDark={isDark}
                  size={28}
                />
                <div className="min-w-0">
                  <div className="font-semibold text-[12px] truncate">
                    {activeDownloadTasks[0].appName} — {activeDownloadTasks[0].statusText}
                    {activeDownloadTasks[0].phase === 'downloading' && !activeDownloadTasks[0].paused
                      ? ` ${Math.round(activeDownloadTasks[0].progressPct)}%`
                      : ''}
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-300 truncate tabular-nums">
                    {activeDownloadTasks[0].phase === 'downloading'
                      ? formatDownloadTransferText(
                          activeDownloadTasks[0].downloadedBytes,
                          activeDownloadTasks[0].totalBytes,
                          activeDownloadTasks[0].speedMbps
                        )
                      : activeDownloadTasks.length > 1
                      ? `${activeDownloadTasks.length} apps downloading in queue`
                      : `Verified package from ${activeDownloadTasks[0].publisher}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('downloads')}
                className="px-3 py-1.5 rounded-[4px] text-[11.5px] font-medium win11-control shrink-0 cursor-pointer"
              >
                View downloads
              </button>
            </div>
          )}

          {/* Notice when uninstalled apps exist in the Recycle Bin */}
          {recycledOrAvailableApps.length > 0 &&
            activeTab !== 'library' &&
            activeTab !== 'downloads' && (
              <div
                data-testid="store-recycled-banner"
                className={`p-3.5 rounded-[8px] border flex flex-wrap items-center justify-between gap-3 ${
                  isDark
                    ? 'bg-[#252c36] border-[#38475a]'
                    : 'bg-[#eef6fd] border-[#cce2f7]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <RotateCcw size={16} style={{ color: 'var(--win-accent)' }} className="shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[12px]">
                      {recycledOrAvailableApps.length} uninstalled app
                      {recycledOrAvailableApps.length === 1 ? '' : 's'} ready to redownload
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-300 truncate">
                      {recycledOrAvailableApps.map((a) => a.name).join(', ')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('library');
                    setLibraryFilter('recycled');
                  }}
                  className="px-3.5 py-1.5 rounded-[4px] text-[12px] font-medium win11-accent-btn cursor-pointer shrink-0"
                >
                  View in Library
                </button>
              </div>
            )}

          {/* Dedicated Windows 11 Microsoft Store Downloads Queue Tab */}
          {activeTab === 'downloads' ? (
            <div data-testid="store-downloads-view" className="flex flex-col gap-5">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-[20px] font-semibold tracking-tight">Downloads</h2>
                  <p className="text-[12px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {activeDownloadTasks.length > 0
                      ? `${activeDownloadTasks.length} active download${
                          activeDownloadTasks.length === 1 ? '' : 's'
                        } in progress`
                      : `You're good to go — Last checked: ${lastUpdateCheck}`}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="store-get-updates-btn"
                  onClick={handleCheckUpdates}
                  disabled={checkingUpdates}
                  className="px-3.5 py-1.5 rounded-[4px] text-[12px] font-medium win11-accent-btn flex items-center gap-2 cursor-pointer disabled:opacity-70"
                >
                  <RefreshCw size={13} className={checkingUpdates ? 'animate-spin' : ''} />
                  <span>{checkingUpdates ? 'Checking for updates...' : 'Get updates'}</span>
                </button>
              </div>

              {/* Active Downloads Queue */}
              {activeDownloadTasks.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  <div className="text-[12px] font-semibold text-neutral-600 dark:text-neutral-300">
                    Downloading &amp; Installing
                  </div>
                  {activeDownloadTasks.map((task) => {
                    const indet = isIndeterminatePhase(task);
                    const remainingBytes = Math.max(0, task.totalBytes - task.downloadedBytes);
                    return (
                      <div
                        key={task.appId}
                        data-testid={`store-download-row-${task.appId}`}
                        className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-[8px] bg-[#f3f3f3] dark:bg-[#383838] flex items-center justify-center shrink-0">
                              {renderAppIcon(task.iconName, 26)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-[13px] truncate">
                                {task.appName}
                              </div>
                              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate tabular-nums">
                                <span
                                  className={
                                    task.paused
                                      ? 'text-amber-600 dark:text-amber-400 font-medium'
                                      : 'text-[#0067c0] dark:text-[#4cc2ff] font-medium'
                                  }
                                >
                                  {task.statusText}
                                </span>
                                {task.phase === 'downloading'
                                  ? ` • ${formatDownloadTransferText(
                                      task.downloadedBytes,
                                      task.totalBytes,
                                      task.speedMbps
                                    )} • ${formatTimeRemaining(remainingBytes, task.speedMbps)}`
                                  : ''}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {!indet && (
                              <span className="text-[12px] font-semibold tabular-nums mr-1">
                                {Math.round(task.progressPct)}%
                              </span>
                            )}
                            {task.phase !== 'installing' && (
                              <button
                                type="button"
                                onClick={() => togglePauseDownload(task.appId)}
                                title={task.paused ? `Resume ${task.appName}` : `Pause ${task.appName}`}
                                aria-label={task.paused ? `Resume ${task.appName}` : `Pause ${task.appName}`}
                                className="w-7 h-7 rounded-[4px] win11-control flex items-center justify-center cursor-pointer"
                              >
                                {task.paused ? <Play size={12} /> : <Pause size={12} />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => cancelStoreDownload(task.appId)}
                              title={`Cancel ${task.appName}`}
                              aria-label={`Cancel ${task.appName}`}
                              className="w-7 h-7 rounded-[4px] win11-control flex items-center justify-center cursor-pointer"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                        <Win11FluentProgressBar
                          progressPct={task.progressPct}
                          indeterminate={indet}
                          paused={task.paused}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Recently Installed Downloads */}
              <div className="flex flex-col gap-2.5">
                <div className="text-[12px] font-semibold text-neutral-600 dark:text-neutral-300">
                  Recent activity
                </div>
                {recentCompletedTasks.length === 0 && activeDownloadTasks.length === 0 ? (
                  <div
                    className={`p-8 rounded-[8px] border text-center flex flex-col items-center gap-2 ${cardBg}`}
                  >
                    <CheckCircle2 size={28} className="text-emerald-600 dark:text-emerald-400" />
                    <div className="font-semibold text-[13px]">All apps are up to date</div>
                    <div className="text-[11.5px] text-neutral-500 dark:text-neutral-400 max-w-sm">
                      Click Get on any app in Home or Apps to watch it download and install right here.
                    </div>
                  </div>
                ) : recentCompletedTasks.length === 0 ? (
                  <div
                    className={`p-4 rounded-[8px] border text-[12px] text-neutral-500 dark:text-neutral-400 ${cardBg}`}
                  >
                    Completed downloads will appear here once installation finishes.
                  </div>
                ) : (
                  recentCompletedTasks.map((task) => {
                    const entry = storeApps.find((a) => a.id === task.appId);
                    return (
                      <div
                        key={task.appId}
                        className={`p-3.5 rounded-[8px] border flex items-center justify-between gap-3 ${cardBg}`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-[8px] bg-[#f3f3f3] dark:bg-[#383838] flex items-center justify-center shrink-0">
                            {renderAppIcon(task.iconName, 26)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[13px] truncate">
                              {task.appName}
                            </div>
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                              <CheckCircle2 size={11} />
                              <span>Installed • {task.publisher}</span>
                            </div>
                          </div>
                        </div>
                        {entry && (
                          <button
                            type="button"
                            onClick={() => onLaunchApp(entry.appId, entry.launchParams)}
                            className="px-3.5 py-1.5 rounded-[4px] text-[12px] font-medium win11-control cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Authentic Microsoft Store Spotlight Hero + Side Editorial Cards */}
              {activeTab === 'home' && !normalizedQuery && featuredApp && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                  {/* Primary Dark-Scrim Editorial Spotlight */}
                  <div className="lg:col-span-8 relative overflow-hidden rounded-[10px] min-h-[210px] p-6 bg-gradient-to-br from-[#0f172a] via-[#172554] to-[#0c4a6e] text-white flex flex-col justify-between shadow-sm">
                    <div className="flex items-start justify-between gap-4 relative z-10">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-sky-200">
                          Featured on Windows 11
                        </div>
                        <h2 className="text-[22px] font-semibold tracking-tight mt-1 leading-tight">
                          {featuredApp.name}
                        </h2>
                        <p className="text-[12px] text-slate-200 max-w-md mt-1.5 leading-relaxed">
                          {featuredApp.description}
                        </p>
                      </div>
                      <div className="hidden sm:flex items-center justify-center w-[72px] h-[72px] rounded-[12px] bg-[#1e3a5f] border border-[#3b5d85] shrink-0">
                        {renderAppIcon(featuredApp.iconName, 48)}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 mt-5 relative z-10">
                      <div className="flex items-center gap-2.5">
                        {isFeaturedDownloading && featuredTask ? (
                          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-[4px] bg-[#1b365d] border border-[#3c6294]">
                            <Win11ProgressRing
                              progressPct={featuredTask.progressPct}
                              indeterminate={isIndeterminatePhase(featuredTask)}
                              paused={featuredTask.paused}
                              isDark={true}
                              size={20}
                            />
                            <span className="text-[12px] font-medium tabular-nums">
                              {featuredTask.statusText}
                              {featuredTask.phase === 'downloading'
                                ? ` ${Math.round(featuredTask.progressPct)}%`
                                : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => cancelStoreDownload(featuredApp.id)}
                              className="p-0.5 rounded hover:bg-white/15 cursor-pointer"
                              aria-label={`Cancel ${featuredApp.name}`}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : isFeaturedInstalled ? (
                          <button
                            type="button"
                            onClick={() => onLaunchApp(featuredApp.appId, featuredApp.launchParams)}
                            className="px-4 py-1.5 bg-white text-neutral-900 rounded-[4px] text-[12px] font-semibold hover:bg-neutral-100 active:scale-[0.985] transition cursor-pointer flex items-center gap-1.5"
                          >
                            <ExternalLink size={13} />
                            <span>Open</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startStoreDownload(featuredApp)}
                            className="px-4 py-1.5 bg-white text-neutral-900 rounded-[4px] text-[12px] font-semibold hover:bg-neutral-100 active:scale-[0.985] transition cursor-pointer flex items-center gap-1.5"
                          >
                            <Download size={13} />
                            <span>Get</span>
                          </button>
                        )}
                        <span className="text-[11px] text-slate-300">Free</span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-amber-300 tabular-nums">
                        <Star size={12} fill="currentColor" />
                        <span>{featuredApp.rating?.toFixed(1) || '4.8'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: 2 Compact Spotlight Tiles */}
                  <div className="lg:col-span-4 flex flex-col gap-3.5">
                    {sideSpotlights.map((spot, idx) => {
                      const spotInstalled = isAppInstalled(effectiveInstalled, spot.id);
                      const spotTask = getActiveTaskForApp(spot.id);
                      return (
                        <div
                          key={spot.id}
                          onMouseMove={handleFluentRevealMove}
                          className={`flex-1 rounded-[10px] p-4 border flex items-center justify-between gap-3 win11-store-card-hover win11-reveal ${
                            idx === 0
                              ? isDark
                                ? 'bg-[#28303b] border-[#394452]'
                                : 'bg-[#eef4fb] border-[#d8e5f3]'
                              : isDark
                              ? 'bg-[#2c2a36] border-[#3e3b4c]'
                              : 'bg-[#f4f2fb] border-[#e2ddf3]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-[8px] bg-white dark:bg-[#383838] flex items-center justify-center shrink-0">
                              {renderAppIcon(spot.iconName, 30)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-[13px] truncate">{spot.name}</div>
                              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                                {spotTask
                                  ? `${spotTask.statusText}${
                                      spotTask.phase === 'downloading'
                                        ? ` ${Math.round(spotTask.progressPct)}%`
                                        : ''
                                    }`
                                  : spot.category}
                              </div>
                            </div>
                          </div>
                          {spotTask ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Win11ProgressRing
                                progressPct={spotTask.progressPct}
                                indeterminate={isIndeterminatePhase(spotTask)}
                                paused={spotTask.paused}
                                isDark={isDark}
                                size={26}
                              />
                              <button
                                type="button"
                                onClick={() => cancelStoreDownload(spot.id)}
                                className="w-6 h-6 rounded-[4px] win11-control flex items-center justify-center cursor-pointer"
                                aria-label={`Cancel ${spot.name}`}
                              >
                                <X size={11} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                spotInstalled
                                  ? onLaunchApp(spot.appId, spot.launchParams)
                                  : startStoreDownload(spot)
                              }
                              className="px-3 py-1 rounded-[4px] text-[11px] font-medium win11-control shrink-0 cursor-pointer"
                            >
                              {spotInstalled ? 'Open' : 'Get'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Library Filter Strip */}
              {activeTab === 'library' && (
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-[20px] font-semibold tracking-tight">Library</h2>
                    <p className="text-[12px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      Manage installed apps or reinstall apps moved to the Recycle Bin
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-[6px] bg-[#e9e9e9] dark:bg-[#303030]">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'installed', label: 'Installed' },
                        { id: 'recycled', label: 'Available / Recycled' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`store-lib-filter-${tab.id}`}
                        onClick={() => setLibraryFilter(tab.id)}
                        className={`px-3 py-1 rounded-[4px] text-[12px] font-medium transition cursor-pointer ${
                          libraryFilter === tab.id
                            ? 'win11-accent-btn'
                            : 'text-neutral-700 dark:text-neutral-300 hover:bg-[#dedede] dark:hover:bg-[#3b3b3b]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Section Title */}
              {activeTab !== 'library' && (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[16px] font-semibold tracking-[-0.01em]">
                      {normalizedQuery
                        ? `Results for "${searchQuery.trim()}"`
                        : activeTab === 'gaming'
                        ? 'Top games & 3D creative apps'
                        : activeTab === 'apps'
                        ? 'Essential Windows 11 apps'
                        : 'Top free apps'}
                    </h3>
                    <ChevronRight size={15} className="text-neutral-500" />
                  </div>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {filteredApps.length} app{filteredApps.length === 1 ? '' : 's'}
                  </span>
                </div>
              )}

              {/* Authentic Windows 11 Microsoft Store App Grid */}
              {filteredApps.length === 0 ? (
                <div
                  className={`p-8 rounded-[8px] border text-center text-neutral-500 dark:text-neutral-400 ${cardBg}`}
                >
                  No matching apps found in this view.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {filteredApps.map((app) => {
                    const installed = isAppInstalled(effectiveInstalled, app.id);
                    const inRecycleBin = !installed && trashedSet.has(app.id);
                    const wasJustInstalled = justInstalledId === app.id;
                    const activeTask = getActiveTaskForApp(app.id);
                    const indet = activeTask ? isIndeterminatePhase(activeTask) : false;

                    return (
                      <div
                        key={app.id}
                        data-store-app={app.id}
                        onMouseMove={handleFluentRevealMove}
                        className={`p-3.5 rounded-[8px] border flex flex-col gap-2.5 win11-store-card-hover win11-reveal ${cardBg}`}
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-12 h-12 rounded-[8px] bg-[#f3f3f3] dark:bg-[#383838] flex items-center justify-center shrink-0">
                              {renderAppIcon(app.iconName, 34)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                                <h4 className="font-semibold text-[13px]">{app.name}</h4>
                                {inRecycleBin && !activeTask && (
                                  <span
                                    data-testid={`store-recycled-tag-${app.id}`}
                                    className="px-1.5 py-0.5 rounded-[4px] bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-medium shrink-0"
                                  >
                                    In Recycle Bin
                                  </span>
                                )}
                                {wasJustInstalled && !activeTask && (
                                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium shrink-0">
                                    <CheckCircle2 size={11} />
                                    Installed
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                                {app.category} • {app.publisher}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] mt-1">
                                <span className="flex items-center gap-0.5 text-neutral-700 dark:text-neutral-300 font-medium tabular-nums">
                                  <span>{app.rating?.toFixed(1) || '4.7'}</span>
                                  <Star size={10} fill="currentColor" className="text-amber-500" />
                                </span>
                                <span className="text-neutral-400">•</span>
                                <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
                                  {installed ? 'Installed' : app.size || 'Free'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {activeTask ? (
                              <div
                                data-testid={`store-downloading-${app.id}`}
                                className="flex items-center gap-2"
                              >
                                <div className="relative flex items-center justify-center w-[30px] h-[30px]">
                                  <Win11ProgressRing
                                    progressPct={activeTask.progressPct}
                                    indeterminate={indet}
                                    paused={activeTask.paused}
                                    isDark={isDark}
                                    size={30}
                                  />
                                  {!indet && (
                                    <button
                                      type="button"
                                      data-testid={`store-pause-${app.id}`}
                                      onClick={() => togglePauseDownload(app.id)}
                                      title={activeTask.paused ? 'Resume download' : 'Pause download'}
                                      aria-label={activeTask.paused ? 'Resume download' : 'Pause download'}
                                      className="absolute inset-0 flex items-center justify-center rounded-full text-neutral-800 dark:text-neutral-100 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                                    >
                                      {activeTask.paused ? (
                                        <Play size={10} className="fill-current ml-[1px]" />
                                      ) : (
                                        <Pause size={10} className="fill-current" />
                                      )}
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  data-testid={`store-cancel-${app.id}`}
                                  onClick={() => cancelStoreDownload(app.id)}
                                  aria-label={`Cancel downloading ${app.name}`}
                                  title="Cancel download"
                                  className="w-7 h-7 rounded-[4px] win11-control flex items-center justify-center cursor-pointer"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            ) : installed ? (
                              <>
                                <button
                                  type="button"
                                  data-testid={`store-open-${app.id}`}
                                  onClick={() => onLaunchApp(app.appId, app.launchParams)}
                                  className="px-3.5 py-1.5 rounded-[4px] text-[12px] font-medium win11-control cursor-pointer"
                                >
                                  Open
                                </button>
                                {!app.isBuiltIn && onUninstallApp && (
                                  <button
                                    type="button"
                                    data-testid={`store-uninstall-${app.id}`}
                                    onClick={() => onUninstallApp(app.id)}
                                    aria-label={`Uninstall ${app.name}`}
                                    title={`Uninstall ${app.name}`}
                                    className="p-1.5 rounded-[4px] border border-[#dcdcdc] dark:border-[#424242] text-neutral-600 dark:text-neutral-300 hover:border-[#c42b1c] hover:text-white hover:bg-[#c42b1c] transition-colors cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                data-testid={`store-get-${app.id}`}
                                onClick={() => startStoreDownload(app)}
                                className="px-3.5 py-1.5 rounded-[4px] text-[12px] font-medium win11-accent-btn cursor-pointer flex items-center gap-1.5"
                              >
                                {inRecycleBin ? (
                                  <>
                                    <RotateCcw size={12} />
                                    <span>Reinstall</span>
                                  </>
                                ) : (
                                  <>
                                    <Download size={12} />
                                    <span>Get</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Authentic Windows 11 Microsoft Store Download Telemetry + WinUI 3 Rail ProgressBar */}
                        {activeTask && (
                          <div className="pt-1.5 border-t border-[#ececec] dark:border-[#3b3b3b] space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span
                                className={`font-medium truncate ${
                                  activeTask.paused
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-[#0067c0] dark:text-[#4cc2ff]'
                                }`}
                              >
                                {activeTask.statusText}
                                {activeTask.phase === 'downloading' && !activeTask.paused
                                  ? ` ${Math.round(activeTask.progressPct)}%`
                                  : ''}
                              </span>
                              <span className="text-neutral-500 dark:text-neutral-400 tabular-nums truncate">
                                {activeTask.phase === 'downloading'
                                  ? formatDownloadTransferText(
                                      activeTask.downloadedBytes,
                                      activeTask.totalBytes,
                                      activeTask.speedMbps
                                    )
                                  : activeTask.phase === 'installing'
                                  ? 'Applying package...'
                                  : 'Please wait...'}
                              </span>
                            </div>
                            <Win11FluentProgressBar
                              progressPct={activeTask.progressPct}
                              indeterminate={indet}
                              paused={activeTask.paused}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
