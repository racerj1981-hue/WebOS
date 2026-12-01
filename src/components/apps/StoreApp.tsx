/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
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
} from 'lucide-react';
import { AppId } from '../../types';
import { renderAppIcon, StoreIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';
import {
  InstalledAppsMap,
  loadInstalledApps,
  isAppInstalled,
  getStoreCatalogEntries,
  ManagedAppCatalogEntry,
} from '../../utils/appManagement';

interface StoreAppProps {
  onLaunchApp: (appId: AppId, params?: Record<string, any>) => void;
  isDark?: boolean;
  installedApps?: InstalledAppsMap;
  trashedAppIds?: string[];
  onInstallApp?: (appKey: string) => boolean;
  onUninstallApp?: (appKey: string) => boolean;
  fpsBoost?: boolean;
}

type StoreTab = 'home' | 'apps' | 'gaming' | 'library';
type LibraryFilter = 'all' | 'installed' | 'recycled';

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

  const effectiveInstalled = installedApps ?? loadInstalledApps();
  const storeApps = useMemo(() => getStoreCatalogEntries(), []);
  const trashedSet = useMemo(() => new Set(trashedAppIds), [trashedAppIds]);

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

  const handleInstallClick = (appId: string) => {
    const ok = onInstallApp?.(appId);
    if (ok !== false) {
      setJustInstalledId(appId);
      window.setTimeout(() => {
        setJustInstalledId((cur) => (cur === appId ? null : cur));
      }, 1600);
    }
  };

  const shellBg = isDark ? 'bg-[#202020] text-neutral-100' : 'bg-[#f3f3f3] text-neutral-900';
  const canvasBg = isDark
    ? 'bg-[#242424] border-white/[0.06]'
    : 'bg-[#fafafa] border-black/[0.06]';
  const cardBg = isDark
    ? 'bg-[#2d2d2d] border-white/[0.07] hover:bg-[#323232] hover:border-white/[0.14]'
    : 'bg-white border-black/[0.06] hover:bg-[#fcfcfc] hover:border-black/[0.12] shadow-[0_1px_3px_rgba(0,0,0,0.03)]';

  const topNavItems: { id: StoreTab; label: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'apps', label: 'Apps', icon: LayoutGrid },
    { id: 'gaming', label: 'Gaming', icon: Gamepad2 },
  ];

  const featuredApp = storeApps.find((a) => a.id === 'blender') || storeApps[0];
  const sideSpotlights = storeApps.filter((a) => a.id !== featuredApp?.id).slice(0, 2);
  const isFeaturedInstalled = featuredApp
    ? isAppInstalled(effectiveInstalled, featuredApp.id)
    : false;

  return (
    <div
      data-testid="win11-store-app"
      className={`flex flex-col h-full w-full select-none text-xs font-sans overflow-hidden ${shellBg}`}
    >
      {/* 1. Authentic Windows 11 Microsoft Store Seamless Mica Top Bar */}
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
            className="w-full h-[32px] pl-3.5 pr-9 rounded-[6px] bg-white/95 dark:bg-[#2b2b2b] border border-black/[0.08] border-b-black/[0.2] dark:border-white/[0.08] dark:border-b-white/[0.22] text-[12px] outline-none win11-input-focus placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
          />
          <Search size={14} className="absolute right-3 text-neutral-500 dark:text-neutral-400 pointer-events-none" />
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

      {/* 2. Body: Left Slim 68px Mica Rail + Elevated Rounded Top-Left Store Canvas */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Navigation Rail (Home, Apps, Gaming top; Library bottom — exact MS Store layout) */}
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
                  onClick={() => setActiveTab(item.id)}
                  className={`relative w-[58px] h-[54px] rounded-[6px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white/90 dark:bg-white/[0.08] text-neutral-900 dark:text-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] font-medium'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  {isActive && (
                    <span
                      style={{ backgroundColor: 'var(--win-accent)' }}
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-full"
                    />
                  )}
                  <Icon size={18} strokeWidth={1.7} />
                  <span className="text-[10px] leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Library Anchored at Bottom */}
          <button
            type="button"
            data-testid="store-nav-library"
            onClick={() => setActiveTab('library')}
            className={`relative w-[58px] h-[54px] rounded-[6px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'library'
                ? 'bg-white/90 dark:bg-white/[0.08] text-neutral-900 dark:text-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] font-medium'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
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
        </nav>

        {/* Main Scrollable Store Canvas */}
        <div className={`flex-1 overflow-y-auto rounded-tl-[8px] border-t border-l p-6 flex flex-col gap-6 ${canvasBg}`}>
          {/* Notice when uninstalled apps exist in the Recycle Bin */}
          {recycledOrAvailableApps.length > 0 && activeTab !== 'library' && (
            <div
              data-testid="store-recycled-banner"
              className={`p-3.5 rounded-[8px] border flex flex-wrap items-center justify-between gap-3 ${
                isDark
                  ? 'bg-[#252c36] border-[#60cdff]/25'
                  : 'bg-[#eef6fd] border-[#0078d4]/20'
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
                style={{ backgroundColor: 'var(--win-accent)' }}
                className="px-3.5 py-1.5 rounded-[4px] text-white text-[12px] font-medium hover:brightness-110 transition cursor-pointer shrink-0"
              >
                View in Library
              </button>
            </div>
          )}

          {/* Authentic Microsoft Store Spotlight Hero + Side Editorial Cards */}
          {activeTab === 'home' && !normalizedQuery && featuredApp && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
              {/* Primary Dark-Scrim Editorial Spotlight */}
              <div className="lg:col-span-8 relative overflow-hidden rounded-[10px] min-h-[210px] p-6 bg-gradient-to-br from-[#0f172a] via-[#172554] to-[#0c4a6e] text-white flex flex-col justify-between shadow-sm">
                <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-sky-400/15 blur-2xl pointer-events-none" />
                <div className="flex items-start justify-between gap-4 relative z-10">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-sky-200/90">
                      Featured on Windows 11
                    </div>
                    <h2 className="text-[22px] font-semibold tracking-tight mt-1 leading-tight">
                      {featuredApp.name}
                    </h2>
                    <p className="text-[12px] text-slate-200/85 max-w-md mt-1.5 leading-relaxed">
                      {featuredApp.description}
                    </p>
                  </div>
                  <div className="hidden sm:flex items-center justify-center w-[72px] h-[72px] rounded-[12px] bg-white/12 border border-white/15 shrink-0">
                    {renderAppIcon(featuredApp.iconName, 48)}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 mt-5 relative z-10">
                  <div className="flex items-center gap-2.5">
                    {isFeaturedInstalled ? (
                      <button
                        type="button"
                        onClick={() => onLaunchApp(featuredApp.appId, featuredApp.launchParams)}
                        className="px-4 py-1.5 bg-white text-neutral-900 rounded-[4px] text-[12px] font-semibold hover:bg-neutral-100 transition cursor-pointer flex items-center gap-1.5"
                      >
                        <ExternalLink size={13} />
                        <span>Open</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleInstallClick(featuredApp.id)}
                        className="px-4 py-1.5 bg-white text-neutral-900 rounded-[4px] text-[12px] font-semibold hover:bg-neutral-100 transition cursor-pointer flex items-center gap-1.5"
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
                  return (
                    <div
                      key={spot.id}
                      className={`flex-1 rounded-[10px] p-4 border flex items-center justify-between gap-3 transition-colors ${
                        idx === 0
                          ? isDark
                            ? 'bg-gradient-to-br from-[#1f2937] to-[#27272a] border-white/[0.08]'
                            : 'bg-gradient-to-br from-[#eef4fb] to-[#ffffff] border-black/[0.07]'
                          : isDark
                          ? 'bg-gradient-to-br from-[#27272a] to-[#1e293b] border-white/[0.08]'
                          : 'bg-gradient-to-br from-[#f4f2fb] to-[#ffffff] border-black/[0.07]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-[8px] bg-black/[0.04] dark:bg-white/[0.08] flex items-center justify-center shrink-0">
                          {renderAppIcon(spot.iconName, 30)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[13px] truncate">{spot.name}</div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                            {spot.category}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          spotInstalled
                            ? onLaunchApp(spot.appId, spot.launchParams)
                            : handleInstallClick(spot.id)
                        }
                        className="px-3 py-1 rounded-[4px] text-[11px] font-medium win11-control shrink-0 cursor-pointer"
                      >
                        {spotInstalled ? 'Open' : 'Get'}
                      </button>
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
              <div className="flex items-center gap-1 p-1 rounded-[6px] bg-black/[0.04] dark:bg-white/[0.06]">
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
                    style={
                      libraryFilter === tab.id
                        ? { backgroundColor: 'var(--win-accent)' }
                        : undefined
                    }
                    className={`px-3 py-1 rounded-[4px] text-[12px] font-medium transition cursor-pointer ${
                      libraryFilter === tab.id
                        ? 'text-white'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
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
            <div className={`p-8 rounded-[8px] border text-center text-neutral-500 dark:text-neutral-400 ${cardBg}`}>
              No matching apps found in this view.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredApps.map((app) => {
                const installed = isAppInstalled(effectiveInstalled, app.id);
                const inRecycleBin = !installed && trashedSet.has(app.id);
                const wasJustInstalled = justInstalledId === app.id;

                return (
                  <div
                    key={app.id}
                    data-store-app={app.id}
                    className={`p-3.5 rounded-[8px] border flex items-center justify-between gap-4 transition-colors ${cardBg}`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-[8px] bg-black/[0.03] dark:bg-white/[0.06] flex items-center justify-center shrink-0">
                        {renderAppIcon(app.iconName, 34)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                          <h4 className="font-semibold text-[13px]">{app.name}</h4>
                          {inRecycleBin && (
                            <span
                              data-testid={`store-recycled-tag-${app.id}`}
                              className="px-1.5 py-0.5 rounded-[4px] bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-medium shrink-0"
                            >
                              In Recycle Bin
                            </span>
                          )}
                          {wasJustInstalled && (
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
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {installed ? 'Installed' : 'Free'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {installed ? (
                        <>
                          <button
                            type="button"
                            data-testid={`store-open-${app.id}`}
                            onClick={() => onLaunchApp(app.appId, app.launchParams)}
                            className="px-3.5 py-1.5 rounded-[4px] text-[12px] font-medium win11-control cursor-pointer"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            data-testid={`store-uninstall-${app.id}`}
                            onClick={() => onUninstallApp?.(app.id)}
                            aria-label={`Uninstall ${app.name}`}
                            title={`Uninstall ${app.name}`}
                            className="p-1.5 rounded-[4px] border border-black/[0.08] dark:border-white/[0.1] text-neutral-600 dark:text-neutral-300 hover:border-[#c42b1c]/40 hover:text-[#c42b1c] dark:hover:text-red-400 hover:bg-[#c42b1c]/10 transition cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          data-testid={`store-get-${app.id}`}
                          onClick={() => handleInstallClick(app.id)}
                          style={{ backgroundColor: 'var(--win-accent)' }}
                          className="px-3.5 py-1.5 rounded-[4px] text-[12px] font-medium text-white hover:brightness-110 transition cursor-pointer flex items-center gap-1.5"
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
