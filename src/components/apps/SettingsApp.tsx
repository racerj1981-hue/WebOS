/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Home, Laptop, Palette, Wifi, Grid, User, Clock, 
  RotateCw, Sun, Moon, Volume2, Shield, Eye, 
  Check, Sliders, Monitor, Layers, Play, Zap, Trash2, Search, ChevronRight,
  ArrowLeft, Cloud
} from 'lucide-react';
import { SystemSettings, ThemeMode, TaskbarAlignment } from '../../types';
import { WALLPAPERS, ACCENT_COLORS } from '../../utils/constants';
import { resolvePublicAssetUrl } from '../../utils/githubHosting';
import { playSound } from '../../utils/soundEffects';
import { renderAppIcon } from '../Win11Icons';
import { SmoothFluentSlider } from '../SmoothFluentSlider';
import { useWindowChrome } from '../WindowFrame';
import {
  InstalledAppsMap,
  MANAGED_APP_CATALOG,
  loadInstalledApps,
  isAppInstalled,
} from '../../utils/appManagement';
import {
  CustomInstalledApp,
  CUSTOM_APPS_CHANGED_EVENT,
  loadCustomInstalledApps,
  getCustomAppIconName,
} from '../../utils/downloadedApps';
import {
  PerformanceReductionFlags,
  buildPerformancePresetPatch,
  buildReductionTogglePatch,
  computeEstimatedLagReduction,
  resolvePerformanceFlags,
} from '../../utils/performanceProfile';
import {
  STUDIO_THEMES,
  buildStudioThemePatch,
  detectActiveStudioThemeId,
} from '../../utils/visualThemes';
import { handleFluentRevealMove } from '../../utils/fluentHover';

type SettingsSection =
  | 'home'
  | 'system'
  | 'performance'
  | 'personalization'
  | 'network'
  | 'apps'
  | 'accounts'
  | 'time'
  | 'update';

interface SettingsAppProps {
  settings: SystemSettings;
  onUpdateSettings: (newSettings: Partial<SystemSettings>) => void;
  isDark?: boolean;
  installedApps?: InstalledAppsMap;
  onUninstallApp?: (appKey: string) => boolean;
  initialSection?: SettingsSection;
}

export const SettingsApp: React.FC<SettingsAppProps> = ({
  settings,
  onUpdateSettings,
  isDark = false,
  installedApps,
  onUninstallApp,
  initialSection,
}) => {
  const windowChrome = useWindowChrome();
  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection || 'home');
  const [sectionHistory, setSectionHistory] = useState<SettingsSection[]>([]);
  const [sidebarQuery, setSidebarQuery] = useState<string>('');
  const [appSearch, setAppSearch] = useState<string>('');
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string>('');
  const [isCheckingUpdates, setIsCheckingUpdates] = useState<boolean>(false);
  const [updateStatus, setUpdateStatus] = useState<string>('You’re up to date');
  const [lastCheckedTime, setLastCheckedTime] = useState<string>(() => new Date().toLocaleTimeString());
  const [use24HourFormat, setUse24HourFormat] = useState<boolean>(false);
  const [autoTimeZone, setAutoTimeZone] = useState<boolean>(true);
  const [selectedTimeZone, setSelectedTimeZone] = useState<string>('(UTC-08:00) Pacific Time (US & Canada)');
  const [liveTimeLabel, setLiveTimeLabel] = useState<string>(() => new Date().toLocaleTimeString());
  const [customInstalledApps, setCustomInstalledApps] = useState<CustomInstalledApp[]>(() =>
    loadCustomInstalledApps()
  );
  const updateTimerRef = useRef<number | null>(null);

  const navigateSection = (next: SettingsSection) => {
    if (next === activeSection) return;
    setSectionHistory((prev) => [...prev.slice(-15), activeSection]);
    setActiveSection(next);
  };

  const handleGoBack = () => {
    setSectionHistory((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setActiveSection(target);
      return prev.slice(0, -1);
    });
  };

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
    if (initialSection) {
      setActiveSection(initialSection);
      setSectionHistory([]);
    }
  }, [initialSection]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveTimeLabel(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: !use24HourFormat,
        })
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [use24HourFormat]);

  useEffect(() => {
    return () => {
      if (updateTimerRef.current !== null) {
        window.clearTimeout(updateTimerRef.current);
      }
    };
  }, []);

  const handleCheckUpdates = () => {
    if (updateTimerRef.current !== null) {
      window.clearTimeout(updateTimerRef.current);
    }
    setIsCheckingUpdates(true);
    setUpdateStatus('Checking for updates...');
    updateTimerRef.current = window.setTimeout(() => {
      setIsCheckingUpdates(false);
      setUpdateStatus('You’re up to date as of today');
      setLastCheckedTime(new Date().toLocaleTimeString());
      updateTimerRef.current = null;
    }, 2000);
  };

  const navItems = [
    { id: 'home' as const, name: 'Home', icon: Home, keywords: 'overview device wallpaper quick settings recommended' },
    { id: 'system' as const, name: 'System', icon: Laptop, keywords: 'display brightness night light sound volume storage specs' },
    { id: 'performance' as const, name: 'Performance & Boost', icon: Zap, keywords: 'lag boost fps performance reduce blur shadow animation sleep tabs memory cpu gpu speed slow fast' },
    { id: 'network' as const, name: 'Network & internet', icon: Wifi, keywords: 'ethernet wifi internet proxy connection' },
    { id: 'personalization' as const, name: 'Personalization', icon: Palette, keywords: 'theme light dark accent color wallpaper taskbar alignment widgets' },
    { id: 'apps' as const, name: 'Apps', icon: Grid, keywords: 'installed apps uninstall remove packages' },
    { id: 'accounts' as const, name: 'Accounts', icon: User, keywords: 'user profile pin windows hello sign-in local account' },
    { id: 'time' as const, name: 'Time & language', icon: Clock, keywords: 'clock date time zone language region 24-hour' },
    { id: 'update' as const, name: 'Windows Update', icon: RotateCw, keywords: 'update security build check' },
  ];

  const normalizedSidebarQuery = sidebarQuery.trim().toLowerCase();
  const visibleNavItems = normalizedSidebarQuery
    ? navItems.filter(
        (item) =>
          item.name.toLowerCase().includes(normalizedSidebarQuery) ||
          item.keywords.includes(normalizedSidebarQuery)
      )
    : navItems;

  const themeBg = isDark
    ? 'bg-[#202020] text-neutral-100'
    : 'bg-[#f3f3f3] text-neutral-900';
  const sidebarBg = isDark
    ? 'bg-[#202020] border-[#2e2e2e]'
    : 'bg-[#f3f3f3] border-[#e5e5e5]';
  const cardBg = isDark
    ? 'bg-[#2b2b2b] border-[#383838] shadow-[0_1px_3px_rgba(0,0,0,0.22)]'
    : 'bg-white border-[#e5e5e5] shadow-[0_1px_2px_rgba(0,0,0,0.03)]';

  return (
    <div className={`flex flex-col h-full w-full select-none text-xs font-sans ${themeBg}`}>
      {/* Seamless Windows 11 24H2 Mica Integrated Title Bar */}
      <div
        data-testid="settings-titlebar"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          windowChrome?.startWindowDrag(e);
        }}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          windowChrome?.toggleMaximize();
        }}
        className="h-10 shrink-0 flex items-center gap-2 pl-2.5 pr-[140px]"
      >
        <button
          type="button"
          data-testid="settings-back-btn"
          aria-label="Back"
          disabled={sectionHistory.length === 0}
          onClick={handleGoBack}
          className="w-8 h-7 rounded-[4px] flex items-center justify-center win11-menu-item disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          title="Back"
        >
          <ArrowLeft size={14} />
        </button>
        <div className="flex items-center gap-2 pointer-events-none">
          {renderAppIcon('settings', 15)}
          <span className="text-[12px] font-normal tracking-[-0.005em] text-neutral-800 dark:text-neutral-200">
            Settings
          </span>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex flex-1 min-h-0">
      {/* Left Settings Sidebar */}
      <div className={`w-52 sm:w-60 border-r px-3 pb-3 pt-1 flex flex-col gap-2 shrink-0 ${sidebarBg}`}>
        {/* Clickable Windows 11 User Profile Row */}
        <button
          type="button"
          data-testid="settings-sidebar-account-btn"
          onMouseMove={handleFluentRevealMove}
          onClick={() => navigateSection('accounts')}
          className="flex items-center gap-3 p-2 rounded-[6px] win11-tile-hover win11-reveal text-left cursor-pointer mb-0.5"
        >
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2b9cf4] via-[#0078d4] to-[#005a9e] text-white flex items-center justify-center shadow-sm ring-1 ring-white/25 shrink-0">
            <svg width="20" height="20" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="5.5" r="2.6" fill="currentColor" />
              <path d="M3.2 13.4C3.55 10.9 5.45 9.6 8 9.6C10.55 9.6 12.45 10.9 12.8 13.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
          <div className="truncate">
            <h4 className="font-semibold text-xs truncate">User</h4>
            <p className="text-[10.5px] text-neutral-500 dark:text-neutral-400 truncate">user@windows11.local</p>
          </div>
        </button>

        {/* Windows 11 Sidebar Search Box */}
        <div className="relative mb-1">
          <Search size={13} className="absolute left-2.5 top-2 text-neutral-400 pointer-events-none" />
          <input
            type="text"
            data-testid="settings-sidebar-search"
            value={sidebarQuery}
            onChange={(e) => setSidebarQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && visibleNavItems.length > 0) {
                navigateSection(visibleNavItems[0].id);
              }
            }}
            placeholder="Find a setting"
            aria-label="Find a setting"
            className="w-full pl-8 pr-2.5 py-1.5 bg-white dark:bg-[#2b2b2b] border border-[#d6d6d6] border-b-[#bdbdbd] dark:border-[#3e3e3e] rounded-[5px] text-xs outline-none win11-input-focus text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
          />
        </div>

        {/* Navigation items */}
        <div className="flex flex-col gap-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onMouseMove={handleFluentRevealMove}
                onClick={() => navigateSection(item.id)}
                className={`relative flex items-center gap-3 px-3 py-2 text-left text-xs win11-menu-item win11-reveal cursor-pointer ${
                  isActive
                    ? 'bg-black/[0.06] dark:bg-white/[0.08] text-neutral-900 dark:text-neutral-100 font-semibold'
                    : 'text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {isActive && (
                  <span
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full"
                  />
                )}
                <Icon size={16} style={isActive ? { color: 'var(--win-accent)' } : undefined} className={isActive ? '' : 'text-neutral-400'} />
                <span className="truncate">{item.name}</span>
              </button>
            );
          })}
          {visibleNavItems.length === 0 && (
            <div className="px-3 py-2 text-[11px] text-neutral-400">No matching settings</div>
          )}
        </div>
      </div>

      {/* Right Content Area */}
      <div className="flex-1 px-6 pb-6 pt-2 overflow-y-auto max-w-4xl">
        {activeSection === 'home' && (
          <div className="flex flex-col gap-4" data-testid="settings-home-section">
            <h2 className="text-[22px] font-semibold tracking-[-0.015em]">Home</h2>

            {/* Windows 11 24H2 Home Device & Network Summary Banner */}
            <div className={`p-4 rounded-[8px] border flex flex-wrap items-center justify-between gap-4 ${cardBg}`}>
              <div className="flex items-center gap-3.5">
                <div className="w-20 h-12 p-0.5 rounded-[6px] border-2 border-neutral-800 dark:border-neutral-600 shadow-xs shrink-0 bg-neutral-900 overflow-hidden">
                  <img
                    src={resolvePublicAssetUrl(settings.wallpaper)}
                    alt="Current desktop wallpaper"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-[3px]"
                  />
                </div>
                <div>
                  <div className="font-semibold text-sm">WINDOWS11-DESKTOP</div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Windows 11 Pro · 24H2</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigateSection('accounts')}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] win11-menu-item cursor-pointer text-left"
                >
                  {renderAppIcon('onedrive', 16)}
                  <div>
                    <div className="font-medium text-[11px]">OneDrive</div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400">5 GB cloud storage</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => navigateSection('network')}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] win11-menu-item cursor-pointer text-left"
                >
                  <Wifi size={16} className="text-emerald-500" />
                  <div>
                    <div className="font-medium text-[11px]">Ethernet0</div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Connected</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => navigateSection('update')}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] win11-menu-item cursor-pointer text-left"
                >
                  <RotateCw size={16} style={{ color: 'var(--win-accent)' }} />
                  <div>
                    <div className="font-medium text-[11px]">Windows Update</div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400">{updateStatus}</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Windows 11 24H2 2-Column Home Bento Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Recommended settings card */}
              <div className={`p-4 rounded-[8px] border flex flex-col gap-2 win11-card-hover ${cardBg}`} data-testid="settings-recommended-card">
                <div>
                  <h3 className="font-semibold text-[13.5px]">Recommended settings</h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Recent and commonly used controls
                  </p>
                </div>
                <div className="flex flex-col divide-y divide-black/[0.06] dark:divide-white/[0.07] mt-0.5">
                  {[
                    { label: 'Display & Night light', icon: Monitor, target: 'system' as const },
                    { label: 'Sound & system volume', icon: Volume2, target: 'system' as const },
                    { label: 'Taskbar & personalization', icon: Layers, target: 'personalization' as const },
                    { label: 'Installed apps', icon: Grid, target: 'apps' as const },
                  ].map((row) => {
                    const RowIcon = row.icon;
                    return (
                      <button
                        key={row.label}
                        type="button"
                        onClick={() => navigateSection(row.target)}
                        className="flex items-center justify-between py-2 px-2 -mx-2 rounded-[5px] win11-menu-item text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <RowIcon size={14} className="text-neutral-500 dark:text-neutral-400 shrink-0" />
                          <span className="text-[12px] truncate">{row.label}</span>
                        </span>
                        <ChevronRight size={13} className="text-neutral-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Personalize your device quick card with 4-thumbnail wallpaper strip */}
              <div className={`p-4 rounded-[8px] border flex flex-col gap-3 win11-card-hover ${cardBg}`} data-testid="settings-personalize-card">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Palette size={16} style={{ color: 'var(--win-accent)' }} />
                    <h3 className="font-semibold text-[13.5px]">Personalize your device</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateSection('personalization')}
                    className="p-1 rounded win11-menu-item cursor-pointer"
                    aria-label="Open Personalization"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {WALLPAPERS.slice(0, 4).map((wp) => {
                    const isSelectedWp = settings.wallpaper === wp.url;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        data-home-wallpaper={wp.id}
                        aria-label={`Apply wallpaper ${wp.name}`}
                        aria-pressed={isSelectedWp}
                        onClick={() => onUpdateSettings({ wallpaper: wp.url })}
                        className={`relative aspect-[16/10] rounded-[5px] overflow-hidden border transition-all cursor-pointer ${
                          isSelectedWp
                            ? 'ring-2 ring-[var(--win-accent)] border-white/80 shadow-sm'
                            : 'border-black/[0.12] dark:border-white/[0.12] hover:brightness-105'
                        }`}
                        title={wp.name}
                      >
                        <img
                          src={resolvePublicAssetUrl(wp.thumbnail)}
                          alt={wp.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 mt-auto pt-1">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
                    className="px-2.5 py-1 rounded-[4px] win11-control text-[11px] font-medium cursor-pointer"
                  >
                    Mode: {settings.theme === 'dark' ? 'Dark' : 'Light'}
                  </button>
                  <div className="flex items-center gap-1.5 ml-auto">
                    {ACCENT_COLORS.slice(0, 5).map((col) => (
                      <button
                        key={col.hex}
                        type="button"
                        aria-label={`Accent color ${col.name}`}
                        onClick={() => onUpdateSettings({ accentColor: col.hex })}
                        className={`w-4 h-4 rounded-full cursor-pointer ${
                          settings.accentColor.toLowerCase() === col.hex.toLowerCase()
                            ? 'ring-2 ring-offset-1 ring-[var(--win-accent)]'
                            : 'hover:scale-110 transition-transform'
                        }`}
                        style={{ backgroundColor: col.hex }}
                        title={col.name}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Performance & Lag Boost quick card */}
              <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap size={16} className="text-emerald-500" />
                    <h3 className="font-semibold text-[13.5px]">Performance &amp; Lag Boost</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateSection('performance')}
                    className="p-1 rounded win11-menu-item cursor-pointer"
                    aria-label="Open Performance & Boost settings"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
                {(() => {
                  const est = computeEstimatedLagReduction(settings);
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-medium text-xs">
                            {est.preset === 'ultra'
                              ? 'Ultra No-Lag active'
                              : est.preset === 'boost'
                              ? 'Performance Boost active'
                              : est.preset === 'custom'
                              ? `Custom Boost (${est.activeReductionsCount}/6 active)`
                              : 'Balanced (Default)'}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            Reduce blur, shadows &amp; idle tabs to stop lag
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={est.activeReductionsCount > 0}
                          aria-label="Quick toggle Lag Boost"
                          onClick={() =>
                            onUpdateSettings(
                              buildPerformancePresetPatch(
                                est.activeReductionsCount > 0 ? 'balanced' : 'boost'
                              )
                            )
                          }
                          style={
                            est.activeReductionsCount > 0
                              ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' }
                              : undefined
                          }
                          className={`group relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer shrink-0 ${
                            est.activeReductionsCount > 0
                              ? 'hover:brightness-110'
                              : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45'
                          }`}
                        >
                          <span
                            className={`w-3 h-3 rounded-full transition-all duration-150 ${
                              est.activeReductionsCount > 0
                                ? 'translate-x-5 bg-white scale-105'
                                : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80'
                            }`}
                          />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateSection('performance')}
                        className="flex items-center justify-between pt-2 mt-auto border-t border-black/[0.06] dark:border-white/[0.08] text-left win11-menu-item px-1.5 py-1 rounded cursor-pointer"
                      >
                        <span className="text-[11px] font-medium">Choose what to reduce</span>
                        <ChevronRight size={13} className="text-neutral-400" />
                      </button>
                    </>
                  );
                })()}
              </div>

              {/* Cloud storage (OneDrive) card */}
              <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`} data-testid="settings-cloud-card">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cloud size={16} style={{ color: 'var(--win-accent)' }} />
                    <h3 className="font-semibold text-[13.5px]">Cloud storage</h3>
                  </div>
                  <span className="text-[11px] font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
                    28% used
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between text-[11.5px]">
                    <span className="font-medium">OneDrive</span>
                    <span className="tabular-nums text-neutral-500 dark:text-neutral-400">1.4 GB of 5 GB</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: '28%', backgroundColor: 'var(--win-accent)' }}
                    />
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Desktop, Documents, and Pictures backed up
                  </p>
                </div>
                <div className="mt-auto pt-1 flex items-center justify-between border-t border-black/[0.06] dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => navigateSection('accounts')}
                    className="px-2.5 py-1 rounded-[4px] win11-control text-[11px] font-medium cursor-pointer"
                  >
                    Manage storage
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateSection('accounts')}
                    className="text-[11px] text-[var(--win-accent)] hover:underline cursor-pointer"
                  >
                    View account
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'personalization' && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.015em] mb-1">Personalization</h2>
              <p className="text-neutral-500 dark:text-neutral-400 text-xs">
                Apply a curated Studio Theme or customize wallpaper, glass material, accent color, and taskbar
              </p>
            </div>

            {/* Curated Windows 11 Studio Themes Gallery */}
            <div className={`p-4 rounded-[10px] border ${cardBg}`}>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-sm">Studio Themes</h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    One-click coordinated wallpaper, lighting mode, accent color, glass refraction, and taskbar
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {STUDIO_THEMES.map((preset) => {
                  const activeThemeId = detectActiveStudioThemeId(settings);
                  const isActive = activeThemeId === preset.id;
                  const isPresetDark = preset.theme === 'dark';
                  const isPresetFloating = preset.taskbarStyle === 'floating';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-studio-theme={preset.id}
                      onClick={() => {
                        const patch = buildStudioThemePatch(preset.id);
                        if (patch) onUpdateSettings(patch);
                      }}
                      className={`group relative flex flex-col rounded-[10px] overflow-hidden border text-left transition-all duration-150 cursor-pointer ${
                        isActive
                          ? 'border-[var(--win-accent)] ring-2 ring-[var(--win-accent)]/30 shadow-sm'
                          : 'border-slate-900/[0.09] dark:border-white/[0.1] hover:border-slate-900/25 dark:hover:border-white/25'
                      }`}
                    >
                      <div className="h-24 w-full relative overflow-hidden bg-slate-900">
                        <img
                          src={resolvePublicAssetUrl(preset.wallpaper)}
                          alt={preset.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        {/* Miniature Desktop Window Preview */}
                        <div
                          className={`absolute top-2.5 right-3 w-20 h-11 rounded-[4px] border shadow-md p-1.5 flex flex-col justify-between backdrop-blur-md ${
                            isPresetDark
                              ? 'bg-[#1c1e26]/82 border-white/18'
                              : 'bg-white/84 border-white/80'
                          }`}
                        >
                          <span
                            className="w-8 h-1 rounded-full opacity-75"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                          <div className="space-y-1">
                            <span
                              className={`block w-12 h-1 rounded-full ${
                                isPresetDark ? 'bg-white/30' : 'bg-slate-400/50'
                              }`}
                            />
                            <span
                              className={`block w-9 h-1 rounded-full ${
                                isPresetDark ? 'bg-white/20' : 'bg-slate-300/60'
                              }`}
                            />
                          </div>
                        </div>
                        {/* Miniature Taskbar Preview (Edge vs Floating) */}
                        <div
                          className={`absolute h-2.5 backdrop-blur-md flex items-center justify-center gap-1 ${
                            isPresetFloating
                              ? 'bottom-1.5 left-3 right-3 rounded-full border'
                              : 'bottom-0 inset-x-0 border-t'
                          } ${
                            isPresetDark
                              ? 'bg-[#171920]/82 border-white/18'
                              : 'bg-white/82 border-white/80'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-[1px]"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                          <span className="w-3 h-1 rounded-full bg-current opacity-30" />
                          <span className="w-1.5 h-1.5 rounded-[1px] bg-amber-400" />
                        </div>
                        {isActive && (
                          <span
                            style={{ backgroundColor: 'var(--win-accent)' }}
                            className="absolute top-2 left-2 w-5 h-5 rounded-full text-white flex items-center justify-center shadow"
                          >
                            <Check size={11} strokeWidth={2.6} />
                          </span>
                        )}
                      </div>
                      <div className="px-3 py-2 bg-white/85 dark:bg-[#20232b]/90 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-xs truncate text-neutral-900 dark:text-neutral-100">
                            {preset.name}
                          </div>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                            {preset.subtitle}
                          </div>
                        </div>
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/20"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Light / Dark Mode selector */}
            <div className={`p-4 rounded-[10px] border ${cardBg}`}>
              <h3 className="font-semibold text-sm mb-3">Choose your mode</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                  className={`flex items-center gap-3 p-3 rounded-[6px] border text-neutral-900 dark:text-neutral-100 transition-colors duration-75 cursor-pointer ${
                    settings.theme === 'light'
                      ? 'border-[var(--win-accent)] bg-[color-mix(in_srgb,var(--win-accent)_8%,transparent)] ring-2 ring-[var(--win-accent)]/30'
                      : 'border-black/[0.09] dark:border-white/[0.1] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="w-16 h-10 rounded-[4px] border border-black/15 overflow-hidden relative shrink-0 bg-gradient-to-br from-[#d7ecff] via-[#88c2fb] to-[#2e78e8]">
                    <div className="absolute inset-x-2 top-1.5 bottom-3 rounded-[2px] bg-white/92 border border-black/10 shadow-xs flex flex-col justify-between p-1">
                      <span className="w-5 h-1 rounded-full bg-neutral-400/50" />
                      <span className="w-7 h-1 rounded-full bg-[#0078d4]/60" />
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-2 bg-white/85 border-t border-black/10 flex items-center justify-center gap-0.5">
                      <span className="w-1 h-1 rounded-[0.5px] bg-[#0078d4]" />
                      <span className="w-1 h-1 rounded-[0.5px] bg-amber-400" />
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                      <span>Light</span>
                      {settings.theme === 'light' && <Sun size={12} className="text-amber-500" />}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Clean, crisp daylight look</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                  className={`flex items-center gap-3 p-3 rounded-[6px] border text-neutral-900 dark:text-neutral-100 transition-colors duration-75 cursor-pointer ${
                    settings.theme === 'dark'
                      ? 'border-[var(--win-accent)] bg-[color-mix(in_srgb,var(--win-accent)_8%,transparent)] ring-2 ring-[var(--win-accent)]/30'
                      : 'border-black/[0.09] dark:border-white/[0.1] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="w-16 h-10 rounded-[4px] border border-white/15 overflow-hidden relative shrink-0 bg-gradient-to-br from-[#061539] via-[#0e3980] to-[#1164c4]">
                    <div className="absolute inset-x-2 top-1.5 bottom-3 rounded-[2px] bg-[#242424]/92 border border-white/12 shadow-xs flex flex-col justify-between p-1">
                      <span className="w-5 h-1 rounded-full bg-white/40" />
                      <span className="w-7 h-1 rounded-full bg-[#60cdff]/75" />
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-2 bg-[#1c1c1c]/90 border-t border-white/10 flex items-center justify-center gap-0.5">
                      <span className="w-1 h-1 rounded-[0.5px] bg-[#60cdff]" />
                      <span className="w-1 h-1 rounded-[0.5px] bg-amber-400" />
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                      <span>Dark</span>
                      {settings.theme === 'dark' && <Moon size={12} className="text-indigo-400" />}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Low-glare Fluent Mica palette</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Accent Color Picker */}
            <div className={`p-4 rounded-[6px] border ${cardBg}`}>
              <h3 className="font-semibold text-sm mb-1">Accent color</h3>
              <p className="text-[11px] text-neutral-400 mb-3">
                Applied to window focus, active toggles, and highlights
              </p>
              <div className="flex flex-wrap gap-3">
                {ACCENT_COLORS.map((col) => {
                  const isSelected = settings.accentColor.toLowerCase() === col.hex.toLowerCase();
                  return (
                    <button
                      key={col.hex}
                      onClick={() => onUpdateSettings({ accentColor: col.hex })}
                      className={`group relative w-8 h-8 rounded-[4px] flex items-center justify-center transition-[box-shadow,filter] duration-75 shadow-sm ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-[var(--win-accent)] dark:ring-offset-[#2b2b2b]'
                          : 'hover:ring-2 hover:ring-black/25 dark:hover:ring-white/40 hover:brightness-105'
                      }`}
                      style={{ backgroundColor: col.hex }}
                      title={col.name}
                    >
                      {isSelected && (
                        <Check size={14} className="text-white drop-shadow" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Wallpaper selection */}
            <div className={`p-4 rounded-[10px] border ${cardBg}`}>
              <h3 className="font-semibold text-sm mb-1">Background Wallpaper</h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-3">
                Choose from studio high-resolution Windows 11 wallpapers or enter an image URL
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {WALLPAPERS.map((wp) => {
                  const isSelected = settings.wallpaper === wp.url;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onUpdateSettings({ wallpaper: wp.url })}
                      className={`group relative flex flex-col rounded-[8px] overflow-hidden border text-left transition-all duration-100 cursor-pointer ${
                        isSelected
                          ? 'border-[var(--win-accent)] ring-2 ring-[var(--win-accent)]/35 shadow-sm'
                          : 'border-slate-900/[0.1] dark:border-white/[0.1] hover:border-black/30 dark:hover:border-white/35'
                      }`}
                    >
                      <div className="h-24 w-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden relative">
                        <img
                          src={resolvePublicAssetUrl(wp.thumbnail)}
                          alt={wp.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        {isSelected && (
                          <span
                            style={{ backgroundColor: 'var(--win-accent)' }}
                            className="absolute top-2 right-2 p-1 text-white rounded-full shadow"
                          >
                            <Check size={12} />
                          </span>
                        )}
                      </div>
                      <div className="p-2 font-medium text-xs truncate">
                        {wp.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom wallpaper URL */}
              <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-700">
                <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                  Custom Image URL:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customWallpaperUrl}
                    onChange={(e) => setCustomWallpaperUrl(e.target.value)}
                    placeholder="https://example.com/wallpaper.jpg"
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-neutral-800 border border-black/[0.12] dark:border-white/[0.12] rounded-[4px] text-xs outline-none win11-input-focus"
                  />
                  <button
                    onClick={() => {
                      if (customWallpaperUrl.trim()) {
                        onUpdateSettings({ wallpaper: customWallpaperUrl.trim() });
                      }
                    }}
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    className="px-3.5 py-1.5 text-white rounded-[4px] hover:brightness-110 active:brightness-90 font-semibold transition-[filter] duration-75"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>

            {/* Taskbar & Glass Appearance */}
            <div className={`p-4 rounded-[10px] border ${cardBg}`}>
              <h3 className="font-semibold text-sm mb-3">Taskbar & glass appearance</h3>

              {/* Taskbar Style (Edge to edge vs Floating glass) */}
              <div className="flex items-center justify-between py-2.5 border-b border-neutral-200 dark:border-neutral-700/60">
                <div>
                  <div className="font-medium text-xs">Taskbar style</div>
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                    Choose classic edge-to-edge or detached floating glass dock
                  </div>
                </div>
                <div className="flex bg-neutral-100 dark:bg-neutral-800/90 p-1 rounded-[7px] border border-neutral-300/80 dark:border-neutral-700 gap-0.5">
                  <button
                    type="button"
                    data-testid="settings-taskbar-style-edge"
                    onClick={() => onUpdateSettings({ taskbarStyle: 'edge' })}
                    style={(settings.taskbarStyle ?? 'edge') === 'edge' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`px-3 py-1 rounded-[5px] text-xs transition-colors duration-75 cursor-pointer ${
                      (settings.taskbarStyle ?? 'edge') === 'edge'
                        ? 'text-white font-semibold shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Edge to edge
                  </button>
                  <button
                    type="button"
                    data-testid="settings-taskbar-style-floating"
                    onClick={() => onUpdateSettings({ taskbarStyle: 'floating' })}
                    style={settings.taskbarStyle === 'floating' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`px-3 py-1 rounded-[5px] text-xs transition-colors duration-75 cursor-pointer ${
                      settings.taskbarStyle === 'floating'
                        ? 'text-white font-semibold shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Floating glass
                  </button>
                </div>
              </div>

              {/* Glass Material (Mica Frosted vs Crystal Glass) */}
              <div className="flex items-center justify-between py-2.5 border-b border-neutral-200 dark:border-neutral-700/60">
                <div>
                  <div className="font-medium text-xs">Glass material</div>
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                    Adjust Acrylic blur refraction across flyouts, taskbar, and windows
                  </div>
                </div>
                <div className="flex bg-neutral-100 dark:bg-neutral-800/90 p-1 rounded-[7px] border border-neutral-300/80 dark:border-neutral-700 gap-0.5">
                  <button
                    type="button"
                    data-testid="settings-glass-mica"
                    onClick={() => onUpdateSettings({ glassMaterial: 'mica' })}
                    style={(settings.glassMaterial ?? 'mica') === 'mica' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`px-3 py-1 rounded-[5px] text-xs transition-colors duration-75 cursor-pointer ${
                      (settings.glassMaterial ?? 'mica') === 'mica'
                        ? 'text-white font-semibold shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Mica Frosted
                  </button>
                  <button
                    type="button"
                    data-testid="settings-glass-crystal"
                    onClick={() => onUpdateSettings({ glassMaterial: 'crystal' })}
                    style={settings.glassMaterial === 'crystal' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`px-3 py-1 rounded-[5px] text-xs transition-colors duration-75 cursor-pointer ${
                      settings.glassMaterial === 'crystal'
                        ? 'text-white font-semibold shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Crystal Glass
                  </button>
                </div>
              </div>

              {/* Taskbar Alignment */}
              <div className="flex items-center justify-between py-2.5 border-b border-neutral-200 dark:border-neutral-700/60">
                <div>
                  <div className="font-medium text-xs">Taskbar alignment</div>
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Position icons at center or left</div>
                </div>
                <div className="flex bg-neutral-100 dark:bg-neutral-800/90 p-1 rounded-[7px] border border-neutral-300/80 dark:border-neutral-700 gap-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ taskbarAlignment: 'left' })}
                    style={settings.taskbarAlignment === 'left' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`px-3 py-1 rounded-[5px] text-xs transition-colors duration-75 cursor-pointer ${
                      settings.taskbarAlignment === 'left' ? 'text-white font-semibold shadow-xs' : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Left
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ taskbarAlignment: 'center' })}
                    style={settings.taskbarAlignment === 'center' ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`px-3 py-1 rounded-[5px] text-xs transition-colors duration-75 cursor-pointer ${
                      settings.taskbarAlignment === 'center' ? 'text-white font-semibold shadow-xs' : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Center
                  </button>
                </div>
              </div>

              {/* Taskbar Items & Fluent Toggles */}
              {[
                {
                  key: 'showSearchButton' as const,
                  label: 'Search button',
                  desc: 'Show search box on the taskbar',
                  checked: Boolean(settings.showSearchButton),
                },
                {
                  key: 'showTaskViewButton' as const,
                  label: 'Task View button',
                  desc: 'Show virtual desktops button',
                  checked: Boolean(settings.showTaskViewButton),
                },
                {
                  key: 'showWidgetsButton' as const,
                  label: 'Widgets button',
                  desc: 'Show weather & news flyout button',
                  checked: Boolean(settings.showWidgetsButton),
                },
                {
                  key: 'autoHideTaskbar' as const,
                  label: 'Automatically hide the taskbar',
                  desc: 'Taskbar hides and reveals on mouse hover',
                  checked: Boolean(settings.autoHideTaskbar),
                },
                {
                  key: 'transparencyEnabled' as const,
                  label: 'Transparency effects',
                  desc: 'Windows 11 Acrylic and Mica glass surfaces',
                  checked: settings.transparencyEnabled !== false,
                },
                {
                  key: 'animationsEnabled' as const,
                  label: 'Animation effects',
                  desc: 'Fluent window open/close, minimize, and flyout motion',
                  checked: settings.animationsEnabled !== false,
                },
              ].map((item, idx, arr) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between py-2.5 ${
                    idx < arr.length - 1 ? 'border-b border-neutral-200 dark:border-neutral-700/60' : ''
                  }`}
                >
                  <div>
                    <div className="font-medium text-xs">{item.label}</div>
                    <div className="text-[10px] text-neutral-400">{item.desc}</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 w-6 text-right">
                      {item.checked ? 'On' : 'Off'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.checked}
                      aria-label={item.label}
                      onClick={() => onUpdateSettings({ [item.key]: !item.checked })}
                      style={item.checked ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
                      className={`group relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
                        item.checked
                          ? 'hover:brightness-110 active:brightness-90'
                          : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span
                        className={`w-3 h-3 rounded-full transition-all duration-150 ${
                          item.checked
                            ? 'translate-x-5 bg-white scale-105'
                            : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80 group-hover:scale-110'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSection === 'system' && (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-xl font-semibold mb-1">System</h2>
              <p className="text-neutral-400 text-xs">
                Display, sound, notifications, power and system specifications
              </p>
            </div>

            {/* Display & Brightness */}
            <div className={`p-4 rounded-[6px] border ${cardBg}`}>
              <div className="flex items-center gap-2 mb-3">
                <Sun size={18} className="text-amber-500" />
                <h3 className="font-semibold text-sm">Display & Brightness</h3>
              </div>
              <div className="flex flex-col gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span>Brightness</span>
                    <span className="tabular-nums">{Math.round(settings.brightness)}%</span>
                  </div>
                  <SmoothFluentSlider
                    value={settings.brightness}
                    onChange={(nextVal) => onUpdateSettings({ brightness: nextVal })}
                    ariaLabel="Brightness"
                    testId="settings-brightness-slider"
                    isDark={isDark}
                  />
                </div>

                {/* Night Light */}
                <div className="flex items-center justify-between pt-2 border-t border-neutral-200 dark:border-neutral-700">
                  <div>
                    <div className="font-medium text-xs">Night light</div>
                    <div className="text-[10px] text-neutral-400">Use warmer colors to help you sleep</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 w-6 text-right">
                      {settings.nightLight ? 'On' : 'Off'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.nightLight)}
                      aria-label="Night light"
                      onClick={() => onUpdateSettings({ nightLight: !settings.nightLight })}
                      style={settings.nightLight ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
                      className={`group relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
                        settings.nightLight
                          ? 'hover:brightness-110 active:brightness-90'
                          : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span
                        className={`w-3 h-3 rounded-full transition-all duration-150 ${
                          settings.nightLight
                            ? 'translate-x-5 bg-white scale-105'
                            : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80 group-hover:scale-110'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Performance & Lag Boost Shortcut Card */}
            <div className={`p-4 rounded-[6px] border ${cardBg}`}>
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-2.5">
                  <Zap size={18} className="text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-sm">Performance & Lag Boost</h3>
                    <p className="text-[10px] text-neutral-400 mt-0.5">
                      Reduce glass blur, window shadows, animations, 3D scale, or sleep background browser tabs to stop lag
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveSection('performance')}
                    className="px-2.5 py-1 rounded-[4px] win11-control text-[11px] font-medium cursor-pointer"
                  >
                    Customize
                  </button>
                  <button
                    type="button"
                    role="switch"
                    data-testid="settings-fps-boost-switch"
                    aria-checked={Boolean(settings.fpsBoost)}
                    aria-label="FPS Boost"
                    onClick={() =>
                      onUpdateSettings(
                        buildPerformancePresetPatch(settings.fpsBoost ? 'balanced' : 'ultra')
                      )
                    }
                    style={settings.fpsBoost ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
                    className={`group relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
                      settings.fpsBoost
                        ? 'hover:brightness-110 active:brightness-90'
                        : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span
                      className={`w-3 h-3 rounded-full transition-all duration-150 ${
                        settings.fpsBoost
                          ? 'translate-x-5 bg-white scale-105'
                          : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80 group-hover:scale-110'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Sound & Chimes */}
            <div className={`p-4 rounded-[6px] border ${cardBg}`}>
              <div className="flex items-center gap-2 mb-3">
                <Volume2 size={18} className="text-blue-500" />
                <h3 className="font-semibold text-sm">Sound & Chimes</h3>
              </div>
              <div className="flex flex-col gap-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span>Master Volume</span>
                    <span className="tabular-nums">{Math.round(settings.volume)}%</span>
                  </div>
                  <SmoothFluentSlider
                    value={settings.volume}
                    onChange={(nextVal) => onUpdateSettings({ volume: nextVal })}
                    ariaLabel="Master Volume"
                    testId="settings-volume-slider"
                    isDark={isDark}
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-neutral-200 dark:border-neutral-700">
                  <div>
                    <div className="font-medium text-xs">Windows 11 Startup & System Chimes</div>
                    <div className="text-[10px] text-neutral-400">Web Audio API synthesized sound cues</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => playSound('startup', true)}
                      className="flex items-center gap-1 px-2.5 py-1 win11-control text-xs cursor-pointer"
                      title="Test startup chime"
                    >
                      <Play size={11} />
                      <span>Test Sound</span>
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.soundsEnabled)}
                      aria-label="System chimes"
                      onClick={() => onUpdateSettings({ soundsEnabled: !settings.soundsEnabled })}
                      style={settings.soundsEnabled ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
                      className={`group relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
                        settings.soundsEnabled
                          ? 'hover:brightness-110 active:brightness-90'
                          : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span
                        className={`w-3 h-3 rounded-full transition-all duration-150 ${
                          settings.soundsEnabled
                            ? 'translate-x-5 bg-white scale-105'
                            : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80 group-hover:scale-110'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Storage (Local Disk C:) */}
            <div className={`p-4 rounded-[6px] border ${cardBg}`} data-testid="settings-storage-card">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-sm">Storage — Local Disk (C:)</h3>
                <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--win-accent)' }}>
                  168 GB used of 512 GB
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden mb-3">
                <div className="h-full flex">
                  <div className="h-full" style={{ width: '21%', backgroundColor: 'var(--win-accent)' }} title="Installed apps (108 GB)" />
                  <div className="h-full bg-amber-500" style={{ width: '8%' }} title="System & reserved (41 GB)" />
                  <div className="h-full bg-emerald-500" style={{ width: '4%' }} title="Documents & desktop (19 GB)" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--win-accent)' }} />
                  <span>Apps: 108 GB</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>System: 41 GB</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Files: 19 GB</span>
                </div>
              </div>
            </div>

            {/* About System */}
            <div className={`p-4 rounded-[6px] border ${cardBg}`}>
              <h3 className="font-semibold text-sm mb-3">Device specifications</h3>
              <div className="grid grid-cols-2 gap-y-2 text-xs">
                <span className="text-neutral-400">Device name:</span>
                <span className="font-medium">WINDOWS11-DESKTOP</span>
                <span className="text-neutral-400">Processor:</span>
                <span>Intel(R) Core(TM) i9-14900K @ 3.60GHz</span>
                <span className="text-neutral-400">Installed RAM:</span>
                <span>16.0 GB (15.8 GB usable)</span>
                <span className="text-neutral-400">Edition:</span>
                <span className="font-medium text-blue-500">Windows 11 Pro</span>
                <span className="text-neutral-400">Version:</span>
                <span>24H2 (OS Build 26100.2894)</span>
                <span className="text-neutral-400">Experience:</span>
                <span>Windows Feature Experience Pack 1000.26100</span>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'performance' && (() => {
          const flags = resolvePerformanceFlags(settings);
          const est = computeEstimatedLagReduction(settings);
          const presetOptions = [
            {
              id: 'balanced' as const,
              title: 'Balanced',
              badge: 'Default',
              desc: 'Full Windows 11 glass blur, shadows, smooth animations, and live background tabs',
            },
            {
              id: 'boost' as const,
              title: 'Performance Boost',
              badge: 'Recommended',
              desc: 'Reduces glass blur, heavy shadows, and sleeps idle browser tabs while keeping smooth animations',
            },
            {
              id: 'ultra' as const,
              title: 'Ultra No-Lag',
              badge: 'Max FPS',
              desc: 'Reduces everything — blur, animations, shadows, 3D resolution, and background tabs for fastest speed',
            },
          ];

          const reductionControls: Array<{
            key: keyof PerformanceReductionFlags;
            title: string;
            desc: string;
            impact: string;
          }> = [
            {
              key: 'reduceBlur',
              title: 'Reduce glass blur & transparency',
              desc: 'Replaces heavy acrylic backdrop-blur on Taskbar, Start Menu, Search, and flyouts with solid surfaces',
              impact: 'High GPU boost',
            },
            {
              key: 'suspendBackgroundTabs',
              title: 'Sleep background browser tabs',
              desc: 'Unloads inactive Chrome tabs and minimized browser iframes so YouTube, Roblox, and web apps stop using CPU & RAM in the background',
              impact: 'High RAM & CPU boost',
            },
            {
              key: 'reduceAnimations',
              title: 'Reduce window & menu animations',
              desc: 'Turns off open, close, minimize, and flyout motion curves so every click responds instantly',
              impact: 'Medium FPS boost',
            },
            {
              key: 'reduceShadows',
              title: 'Reduce drop shadows & icon glow',
              desc: 'Replaces multi-layer window drop-shadows and desktop icon filters with crisp lightweight edges for smoother dragging',
              impact: 'Medium GPU boost',
            },
            {
              key: 'reduceWallpaperEffects',
              title: 'Reduce 3D & wallpaper GPU load',
              desc: 'Caps 3D Studio & Blender render resolution to 1x and lowers compositor layer memory',
              impact: 'High 3D boost',
            },
            {
              key: 'reduceBackgroundRefresh',
              title: 'Reduce background refresh rate',
              desc: 'Throttles non-essential background UI updates and telemetry ticks while apps are open',
              impact: 'Low CPU boost',
            },
          ];

          return (
            <div className="flex flex-col gap-5" data-testid="settings-performance-section">
              <div>
                <h2 className="text-xl font-semibold mb-1">Performance & Lag Boost</h2>
                <p className="text-neutral-400 text-xs">
                  Choose a speed preset or reduce individual visual and background features to eliminate lag
                </p>
              </div>

              {/* Live Impact Summary Banner */}
              <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`} data-testid="perf-summary-card">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-[8px] bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                      <Zap size={18} />
                    </div>
                    <div>
                      <div className="font-semibold text-sm">{est.summaryLabel}</div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {est.activeReductionsCount} of {est.totalReductionsCount} lag reducers turned on
                      </div>
                    </div>
                  </div>
                  {est.activeReductionsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings(buildPerformancePresetPatch('balanced'))}
                      className="px-2.5 py-1 rounded-[4px] win11-control text-[11px] font-medium cursor-pointer"
                    >
                      Reset to Balanced
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-2.5 rounded-[6px] bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06]">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-neutral-500 dark:text-neutral-400">GPU Load Reduction</span>
                      <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400" data-testid="perf-gpu-savings">
                        -{est.gpuSavingsPct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-200"
                        style={{ width: `${est.gpuSavingsPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06]">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-neutral-500 dark:text-neutral-400">RAM & CPU Savings</span>
                      <span className="font-semibold tabular-nums text-blue-600 dark:text-blue-400" data-testid="perf-ram-savings">
                        -{est.ramSavingsPct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                      <div
                        className="h-full transition-all duration-200"
                        style={{ width: `${est.ramSavingsPct}%`, backgroundColor: 'var(--win-accent)' }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* One-Click Performance Presets */}
              <div className={`p-4 rounded-[8px] border ${cardBg}`}>
                <h3 className="font-semibold text-sm mb-3">Quick boost preset</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {presetOptions.map((preset) => {
                    const isSelected = est.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`perf-preset-${preset.id}`}
                        onClick={() => onUpdateSettings(buildPerformancePresetPatch(preset.id))}
                        className={`p-3 rounded-[6px] border text-left flex flex-col gap-1.5 transition-colors duration-75 cursor-pointer ${
                          isSelected
                            ? 'border-[var(--win-accent)] bg-[color-mix(in_srgb,var(--win-accent)_8%,transparent)] ring-2 ring-[var(--win-accent)]/25'
                            : 'border-black/[0.09] dark:border-white/[0.1] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-[4px] font-medium whitespace-nowrap ${
                              isSelected
                                ? 'bg-[var(--win-accent)] text-white'
                                : 'bg-black/[0.06] dark:bg-white/[0.08] text-neutral-600 dark:text-neutral-300'
                            }`}
                          >
                            {preset.badge}
                          </span>
                          <span className="font-semibold text-xs leading-snug">{preset.title}</span>
                        </div>
                        <p className="text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {preset.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Granular "Choose What to Reduce" Toggles */}
              <div className={`p-4 rounded-[8px] border ${cardBg}`}>
                <h3 className="font-semibold text-sm mb-1">Choose what to reduce</h3>
                <p className="text-[11px] text-neutral-400 mb-3">
                  Turn on specific reductions to customize the trade-off between visuals and speed
                </p>
                <div className="flex flex-col">
                  {reductionControls.map((ctrl, idx) => {
                    const checked = flags[ctrl.key];
                    return (
                      <div
                        key={ctrl.key}
                        className={`flex items-center justify-between gap-4 py-3 ${
                          idx < reductionControls.length - 1
                            ? 'border-b border-neutral-200 dark:border-neutral-700/60'
                            : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-xs">{ctrl.title}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium">
                              {ctrl.impact}
                            </span>
                          </div>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {ctrl.desc}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 w-6 text-right">
                            {checked ? 'On' : 'Off'}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            data-testid={`perf-toggle-${ctrl.key}`}
                            aria-checked={checked}
                            aria-label={ctrl.title}
                            onClick={() =>
                              onUpdateSettings(
                                buildReductionTogglePatch(settings, ctrl.key, !checked)
                              )
                            }
                            style={
                              checked
                                ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' }
                                : undefined
                            }
                            className={`group relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
                              checked
                                ? 'hover:brightness-110 active:brightness-90'
                                : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span
                              className={`w-3 h-3 rounded-full transition-all duration-150 ${
                                checked
                                  ? 'translate-x-5 bg-white scale-105'
                                  : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80 group-hover:scale-110'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {activeSection === 'network' && (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-xl font-semibold mb-1">Network & internet</h2>
              <p className="text-neutral-400 text-xs">
                Ethernet, Wi-Fi, proxy settings, and data usage
              </p>
            </div>
            <div className={`p-4 rounded-[6px] border flex items-center justify-between ${cardBg}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                  <Wifi size={20} />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">Ethernet0</h4>
                  <p className="text-neutral-400 text-xs">Connected • Unrestricted</p>
                </div>
              </div>
              <span className="text-emerald-500 font-semibold text-xs">Internet access</span>
            </div>
          </div>
        )}

        {activeSection === 'apps' && (() => {
          const effectiveInstalled = installedApps ?? loadInstalledApps();
          const customRows = customInstalledApps.map((app) => ({
            id: app.id,
            name: app.name,
            publisher: app.publisher,
            version: app.version,
            size: app.sizeLabel || '24.6 MB',
            iconName: getCustomAppIconName(app),
            isBuiltIn: false,
          }));
          const installedCatalog = [
            ...customRows,
            ...MANAGED_APP_CATALOG.filter((app) => isAppInstalled(effectiveInstalled, app.id)),
          ];
          const q = appSearch.trim().toLowerCase();
          const filteredCatalog = q
            ? installedCatalog.filter(
                (app) =>
                  app.name.toLowerCase().includes(q) ||
                  app.publisher.toLowerCase().includes(q)
              )
            : installedCatalog;

          return (
            <div className="flex flex-col gap-5" data-testid="settings-installed-apps">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-xl font-semibold mb-1">Installed apps</h2>
                  <p className="text-neutral-400 text-xs">
                    {installedCatalog.length} installed applications and built-in system packages
                  </p>
                </div>
                <div className="relative w-56">
                  <Search size={13} className="absolute left-2.5 top-2 text-neutral-400" />
                  <input
                    type="text"
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Search installed apps"
                    aria-label="Search installed apps"
                    className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-neutral-800 border border-black/[0.12] dark:border-white/[0.12] rounded-[4px] text-xs outline-none win11-input-focus"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {filteredCatalog.map((app) => (
                  <div
                    key={app.id}
                    data-installed-app-row={app.id}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${cardBg}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 flex items-center justify-center shrink-0">
                        {renderAppIcon(app.iconName, 26)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-semibold text-xs truncate">{app.name}</h4>
                        <p className="text-[10px] text-neutral-400 truncate">
                          {app.publisher} • Version {app.version}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-neutral-400 tabular-nums">{app.size}</span>
                      {app.isBuiltIn ? (
                        <span
                          data-testid={`system-badge-${app.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-black/[0.05] dark:bg-white/[0.07] text-[10px] font-medium text-neutral-500 dark:text-neutral-400"
                          title="Built-in Windows system app cannot be uninstalled"
                        >
                          <Shield size={11} />
                          System
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`uninstall-app-${app.id}`}
                          onClick={() => onUninstallApp?.(app.id)}
                          aria-label={`Uninstall ${app.name}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-[#c42b1c]/30 text-[#c42b1c] dark:text-red-400 hover:bg-[#c42b1c]/10 text-[11px] font-medium transition cursor-pointer"
                        >
                          <Trash2 size={12} />
                          <span>Uninstall</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {activeSection === 'accounts' && (
          <div className="flex flex-col gap-5" data-testid="settings-accounts-section">
            <div>
              <h2 className="text-xl font-semibold mb-1">Accounts</h2>
              <p className="text-neutral-400 text-xs">Your Windows 11 profile, sign-in options, and OneDrive sync</p>
            </div>

            <div className={`p-4 rounded-[8px] border flex items-center gap-4 ${cardBg}`}>
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#2b9cf4] via-[#0078d4] to-[#005a9e] text-white flex items-center justify-center shadow-sm ring-1 ring-white/25 shrink-0">
                <svg width="28" height="28" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <circle cx="8" cy="5.5" r="2.6" fill="currentColor" />
                  <path d="M3.2 13.4C3.55 10.9 5.45 9.6 8 9.6C10.55 9.6 12.45 10.9 12.8 13.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-base">User</h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">user@windows11.local • Local Administrator</p>
              </div>
              <span className="px-2.5 py-1 rounded-[4px] bg-emerald-500/15 text-emerald-500 text-[11px] font-semibold">
                Signed in
              </span>
            </div>

            <div className={`p-4 rounded-[6px] border flex flex-col gap-3 ${cardBg}`}>
              <h3 className="font-semibold text-sm">Sign-in options</h3>
              <div className="flex items-center justify-between py-2 border-b border-black/[0.06] dark:border-white/[0.08]">
                <div>
                  <div className="font-medium text-xs">PIN (Windows Hello)</div>
                  <div className="text-[10px] text-neutral-400">Lock Screen PIN active (1234)</div>
                </div>
                <span className="text-[11px] font-medium text-emerald-500">Configured</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <div>
                  <div className="font-medium text-xs">Windows Backup & OneDrive</div>
                  <div className="text-[10px] text-neutral-400">Desktop shortcuts, settings, and clipboard preferences synced</div>
                </div>
                <span className="text-[11px] text-neutral-400">Active</span>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'time' && (
          <div className="flex flex-col gap-5" data-testid="settings-time-section">
            <div>
              <h2 className="text-xl font-semibold mb-1">Time & language</h2>
              <p className="text-neutral-400 text-xs">Date & time display format, time zone, and regional language</p>
            </div>

            <div className={`p-4 rounded-[6px] border flex items-center justify-between ${cardBg}`}>
              <div>
                <div className="text-[11px] text-neutral-400">Current time</div>
                <div className="text-2xl font-semibold tabular-nums mt-0.5">{liveTimeLabel}</div>
                <div className="text-[11px] text-neutral-400 mt-0.5">
                  {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </div>
              </div>
              <Clock size={28} style={{ color: 'var(--win-accent)' }} />
            </div>

            <div className={`p-4 rounded-[6px] border flex flex-col gap-3 ${cardBg}`}>
              <div className="flex items-center justify-between py-2 border-b border-black/[0.06] dark:border-white/[0.08]">
                <div>
                  <div className="font-medium text-xs">Set time zone automatically</div>
                  <div className="text-[10px] text-neutral-400">Adjust time zone based on system locale</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoTimeZone}
                  aria-label="Set time zone automatically"
                  onClick={() => setAutoTimeZone((v) => !v)}
                  style={autoTimeZone ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
                  className={`relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
                    autoTimeZone ? '' : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full transition-all duration-150 ${autoTimeZone ? 'translate-x-5 bg-white' : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80'}`} />
                </button>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-black/[0.06] dark:border-white/[0.08]">
                <div>
                  <div className="font-medium text-xs">24-hour clock preview</div>
                  <div className="text-[10px] text-neutral-400">Toggle 12-hour vs 24-hour format above</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={use24HourFormat}
                  aria-label="24-hour clock preview"
                  onClick={() => setUse24HourFormat((v) => !v)}
                  style={use24HourFormat ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
                  className={`relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
                    use24HourFormat ? '' : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/45'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full transition-all duration-150 ${use24HourFormat ? 'translate-x-5 bg-white' : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80'}`} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <label htmlFor="win11-timezone-select" className="font-medium text-xs">Time zone</label>
                <select
                  id="win11-timezone-select"
                  value={selectedTimeZone}
                  disabled={autoTimeZone}
                  onChange={(e) => setSelectedTimeZone(e.target.value)}
                  className="px-2.5 py-1 rounded-[4px] border border-black/[0.12] dark:border-white/[0.12] bg-white dark:bg-[#222] text-xs outline-none disabled:opacity-60"
                >
                  <option>(UTC-08:00) Pacific Time (US & Canada)</option>
                  <option>(UTC-05:00) Eastern Time (US & Canada)</option>
                  <option>(UTC+00:00) Coordinated Universal Time</option>
                  <option>(UTC+01:00) Central European Time</option>
                  <option>(UTC+09:00) Osaka, Sapporo, Tokyo</option>
                </select>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                <span className="font-medium text-xs">Windows display language</span>
                <span className="text-xs text-neutral-400">English (United States)</span>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'update' && (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-xl font-semibold mb-1">Windows Update</h2>
              <p className="text-neutral-400 text-xs">Check for new security updates and feature builds</p>
            </div>
            <div className={`p-6 rounded-[6px] border flex flex-col items-start gap-4 ${cardBg}`}>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-500/15 text-blue-500 flex items-center justify-center">
                  <Check size={24} />
                </div>
                <div>
                  <h3 className="text-base font-semibold">{updateStatus}</h3>
                  <p className="text-xs text-neutral-400">Last checked: Today, {lastCheckedTime}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCheckUpdates}
                disabled={isCheckingUpdates}
                style={{ backgroundColor: 'var(--win-accent)' }}
                className="flex items-center gap-2 px-4 py-2 text-white font-semibold rounded-[4px] hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
              >
                <RotateCw size={14} className={isCheckingUpdates ? 'animate-spin' : ''} />
                <span>{isCheckingUpdates ? 'Checking...' : 'Check for updates'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
};
