/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  Globe,
  FileText,
  Settings as SettingsIcon,
  ArrowRight,
  ChevronRight,
  FolderOpen,
  X,
  ExternalLink,
  Sliders,
  Play,
} from 'lucide-react';
import { AppId } from '../types';
import { buildYouTubeSearchUrl } from '../utils/browserNavigation';
import { VirtualFileSystem, FSItem } from '../utils/fileSystem';
import { DEFAULT_DESKTOP_SHORTCUTS } from '../utils/constants';
import { loadCustomShortcutNames, resolveShortcutName } from '../utils/win11Features';
import {
  InstalledAppsMap,
  MANAGED_APP_CATALOG,
  loadInstalledApps,
  isAppInstalled,
} from '../utils/appManagement';
import { renderAppIcon, SearchHighlightsIcon } from './Win11Icons';
import { handleFluentRevealMove } from '../utils/fluentHover';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchApp: (appId: AppId, params?: Record<string, any>) => void;
  onOpenFile: (file: FSItem) => void;
  fs: VirtualFileSystem;
  isDark?: boolean;
  installedApps?: InstalledAppsMap;
}

interface SearchAppEntry {
  shortcutId?: string;
  name: string;
  appId: AppId;
  icon: string;
  publisher: string;
  params?: Record<string, any>;
}

const BASE_APPS: SearchAppEntry[] = [
  { shortcutId: 'sc-browser', name: 'Google Chrome', appId: 'browser', icon: 'chrome', publisher: 'Google LLC • Web Browser' },
  { shortcutId: 'sc-explorer', name: 'File Explorer', appId: 'explorer', icon: 'explorer', publisher: 'Windows System App' },
  { shortcutId: 'sc-settings', name: 'Settings', appId: 'settings', icon: 'settings', publisher: 'Windows System Settings' },
  { shortcutId: 'sc-cmd', name: 'Terminal / CMD', appId: 'cmd', icon: 'terminal', publisher: 'Windows Terminal' },
  { name: 'Paint', appId: 'paint', icon: 'paint', publisher: 'Windows Creativity Studio' },
  { name: 'Photos', appId: 'photos', icon: 'photos', publisher: 'Windows Photo Gallery & Editor' },
  { name: 'Clock', appId: 'clock', icon: 'clock', publisher: 'Focus Sessions, Timer & World Clock' },
  { name: 'Sticky Notes', appId: 'stickynotes', icon: 'stickynotes', publisher: 'Quick Notes & Checklists' },
  { shortcutId: 'sc-chat', name: 'Local Chat', appId: 'chat', icon: 'chat', publisher: 'Local Multi-User Messaging' },
  { shortcutId: 'sc-blender', name: 'Blender 4.2', appId: 'blender', icon: 'blender', publisher: 'Blender Foundation' },
  { shortcutId: 'sc-notepad', name: 'Notepad', appId: 'notepad', icon: 'notepad', publisher: 'Windows Accessories' },
  { shortcutId: 'sc-calc', name: 'Calculator', appId: 'calc', icon: 'calc', publisher: 'Windows Accessories' },
  { shortcutId: 'sc-three3d', name: '3D Studio', appId: 'three3d', icon: 'threed', publisher: 'Interactive 3D Workspace' },
  { shortcutId: 'sc-onedrive', name: 'OneDrive', appId: 'explorer', icon: 'onedrive', publisher: 'Microsoft Cloud Storage', params: { initialFolderId: 'onedrive' } },
  { shortcutId: 'sc-store', name: 'Microsoft Store', appId: 'store', icon: 'store', publisher: 'Microsoft Corporation' },
  { shortcutId: 'sc-taskmgr', name: 'Task Manager', appId: 'taskmgr', icon: 'taskmgr', publisher: 'System Utility' },
  { shortcutId: 'sc-recycle', name: 'Recycle Bin', appId: 'explorer', icon: 'recycle', publisher: 'System Folder', params: { initialFolderId: 'recyclebin' } },
];

const SYSTEM_SETTINGS_MATCHES = [
  { id: 'set-display', name: 'Display & Brightness settings', subtitle: 'Adjust brightness, night light, theme', appId: 'settings' as AppId },
  { id: 'set-personalize', name: 'Personalization & Wallpapers', subtitle: 'Background, accent color, taskbar', appId: 'settings' as AppId },
  { id: 'set-sound', name: 'Sound & Volume settings', subtitle: 'Master volume and system chimes', appId: 'settings' as AppId },
  { id: 'set-network', name: 'Network & internet status', subtitle: 'Ethernet, Wi-Fi, proxy connection', appId: 'settings' as AppId },
];

const QUICK_SEARCH_CHIPS = [
  { label: 'YouTube Trending', url: 'https://www.youtube.com' },
  { label: 'Wikipedia', url: 'https://en.wikipedia.org' },
  { label: 'Hacker News', url: 'https://news.ycombinator.com' },
  { label: 'Weather today', url: 'weather today' },
  { label: '3D Graphics', url: 'https://en.wikipedia.org/wiki/3D_computer_graphics' },
];

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onLaunchApp,
  onOpenFile,
  fs,
  isDark = false,
  installedApps,
}) => {
  const [query, setQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'apps' | 'docs' | 'settings' | 'web'>('all');
  const [customNames, setCustomNames] = useState<Record<string, string>>(() => loadCustomShortcutNames());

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
    if (!isOpen) {
      setQuery('');
      setActiveFilter('all');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const effectiveInstalledApps = installedApps ?? loadInstalledApps();

  const installedBaseApps = BASE_APPS.filter((entry) =>
    isAppInstalled(effectiveInstalledApps, entry.shortcutId || entry.appId)
  ).map((entry) => {
    const sc = entry.shortcutId
      ? DEFAULT_DESKTOP_SHORTCUTS.find((item) => item.id === entry.shortcutId)
      : undefined;
    const displayName = sc
      ? resolveShortcutName(sc.id, entry.name, customNames)
      : entry.name;
    return { ...entry, name: displayName };
  });

  const baseShortcutIds = new Set(
    BASE_APPS.map((a) => a.shortcutId).filter((id): id is string => Boolean(id))
  );

  const installedStoreApps: SearchAppEntry[] = MANAGED_APP_CATALOG.filter(
    (entry) =>
      entry.isStoreApp &&
      !(entry.shortcutId && baseShortcutIds.has(entry.shortcutId)) &&
      isAppInstalled(effectiveInstalledApps, entry.id)
  ).map((entry) => ({
    shortcutId: entry.shortcutId,
    name: entry.name,
    appId: entry.appId,
    icon: entry.iconName,
    publisher: entry.publisher,
    params: entry.launchParams,
  }));

  const resolvedApps = [...installedBaseApps, ...installedStoreApps];

  const q = query.trim().toLowerCase();

  const matchedApps = q
    ? resolvedApps.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.publisher.toLowerCase().includes(q) ||
          a.appId.toLowerCase().includes(q)
      )
    : resolvedApps;

  const matchedSettings = q
    ? SYSTEM_SETTINGS_MATCHES.filter(
        (s) => s.name.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q)
      )
    : SYSTEM_SETTINGS_MATCHES.slice(0, 2);

  const matchedFiles = q
    ? fs.search(query).filter((f) => f.type === 'file')
    : fs.getChildren('desktop').filter((f) => f.type === 'file').slice(0, 3);

  type BestMatch =
    | { kind: 'app'; item: SearchAppEntry }
    | { kind: 'setting'; item: (typeof SYSTEM_SETTINGS_MATCHES)[number] }
    | { kind: 'file'; item: FSItem }
    | { kind: 'web'; queryText: string };

  const computeBestMatch = (): BestMatch | null => {
    if (!q) return null;
    if (activeFilter === 'apps') return matchedApps[0] ? { kind: 'app', item: matchedApps[0] } : null;
    if (activeFilter === 'docs') return matchedFiles[0] ? { kind: 'file', item: matchedFiles[0] } : null;
    if (activeFilter === 'settings') return matchedSettings[0] ? { kind: 'setting', item: matchedSettings[0] } : null;
    if (activeFilter === 'web') return { kind: 'web', queryText: query.trim() };

    // Exact or prefix app match wins first, then files, then settings, then web
    const prefixApp = matchedApps.find((a) => a.name.toLowerCase().startsWith(q));
    if (prefixApp) return { kind: 'app', item: prefixApp };
    if (matchedApps[0]) return { kind: 'app', item: matchedApps[0] };
    if (matchedFiles[0]) return { kind: 'file', item: matchedFiles[0] };
    if (matchedSettings[0]) return { kind: 'setting', item: matchedSettings[0] };
    return { kind: 'web', queryText: query.trim() };
  };

  const bestMatch = computeBestMatch();

  const launchBestMatch = () => {
    if (!bestMatch) {
      if (query.trim()) {
        onLaunchApp('browser', { url: query.trim() });
        onClose();
      }
      return;
    }
    if (bestMatch.kind === 'app') {
      onLaunchApp(bestMatch.item.appId, bestMatch.item.params);
    } else if (bestMatch.kind === 'setting') {
      onLaunchApp(bestMatch.item.appId);
    } else if (bestMatch.kind === 'file') {
      onOpenFile(bestMatch.item);
    } else {
      onLaunchApp('browser', { url: bestMatch.queryText });
    }
    onClose();
  };

  const micaBg = isDark
    ? 'win11-acrylic border-white/[0.10] text-neutral-100 shadow-[0_28px_64px_-12px_rgba(0,0,0,0.74)]'
    : 'win11-acrylic border-black/[0.085] text-neutral-900 shadow-[0_26px_60px_-12px_rgba(0,0,0,0.22)]';

  const cardSurface = isDark
    ? 'bg-white/[0.055] border-white/[0.08]'
    : 'bg-white/82 border-black/[0.065]';

  const scopeTabs: { id: 'all' | 'apps' | 'docs' | 'settings' | 'web'; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'apps', label: 'Apps' },
    { id: 'docs', label: 'Documents' },
    { id: 'settings', label: 'Settings' },
    { id: 'web', label: 'Web' },
  ];

  return (
    <div
      data-flyout="true"
      data-search-modal="true"
      onPointerDown={(e) => e.stopPropagation()}
      style={{ bottom: 'var(--win-flyout-bottom, 56px)' }}
      className="fixed left-1/2 -translate-x-1/2 z-40"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-[700px] max-w-[95vw] h-[550px] max-h-[82vh] rounded-[8px] border flex flex-col overflow-hidden win11-flyout-bottom ${micaBg}`}
      >
        {/* Top Windows 11 Search Box & Underline Filter Tabs */}
        <div className="px-6 pt-5 pb-0 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="group relative flex items-center bg-white/94 dark:bg-[#1e2025]/92 rounded-full border border-black/[0.085] border-b-black/[0.20] dark:border-white/[0.09] dark:border-b-white/[0.20] shadow-[0_1px_2px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] px-4 h-[36px] win11-start-search">
            <Search size={15} strokeWidth={1.9} className="-scale-x-100 mr-2.5 shrink-0" style={{ color: isDark ? '#60CDFF' : 'var(--win-accent)' }} />
            <input
              type="text"
              data-testid="search-modal-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  launchBestMatch();
                }
              }}
              placeholder="Type here to search"
              className="w-full bg-transparent text-[13px] text-neutral-800 dark:text-neutral-100 outline-none placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-neutral-500 cursor-pointer"
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Authentic Windows 11 Scope Tabs with Bottom Accent Indicator */}
          <div className="flex items-center justify-between mt-3">
            <div className="flex items-center gap-1">
              {scopeTabs.map((tab) => {
                const isActive = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`relative px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'font-semibold text-neutral-900 dark:text-white'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isActive && (
                      <span
                        className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full"
                        style={{ backgroundColor: 'var(--win-accent)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="hidden sm:flex items-center gap-1.5 pb-1.5 pr-1 text-[11px] opacity-65">
              <SearchHighlightsIcon size={14} />
              <span>Search highlights</span>
            </div>
          </div>
        </div>

        {/* Two-Column Windows 11 Search Body */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Column: Recent / Best Match + Results */}
          <div className="md:col-span-6 p-4 overflow-y-auto border-r border-black/[0.06] dark:border-white/[0.07] flex flex-col gap-3">
            {!q ? (
              <>
                <div>
                  <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 px-1.5 mb-2">
                    Recent
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {(activeFilter === 'docs'
                      ? matchedFiles.map((file) => (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => {
                              onOpenFile(file);
                              onClose();
                            }}
                            className="flex items-center gap-3 px-2.5 py-2 win11-tile-hover text-left cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-[4px] bg-blue-500/12 flex items-center justify-center shrink-0">
                              <FileText size={15} className="text-blue-500" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">{file.name}</div>
                              <div className="text-[10px] opacity-60 truncate">Text Document</div>
                            </div>
                          </button>
                        ))
                      : resolvedApps.slice(0, 6).map((app, idx) => (
                          <button
                            key={`${app.appId}-${app.name}-${idx}`}
                            type="button"
                            onClick={() => {
                              onLaunchApp(app.appId, app.params);
                              onClose();
                            }}
                            className="flex items-center gap-3 px-2.5 py-2 win11-tile-hover text-left cursor-pointer"
                          >
                            {renderAppIcon(app.icon, 24)}
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">{app.name}</div>
                              <div className="text-[10px] opacity-60 truncate">App</div>
                            </div>
                          </button>
                        )))}
                  </div>
                </div>

                {activeFilter !== 'apps' && matchedFiles.length > 0 && activeFilter !== 'docs' && (
                  <div className="pt-1 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 px-1.5 mb-1.5">
                      Recent files
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {matchedFiles.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => {
                            onOpenFile(file);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 px-2.5 py-1.5 win11-tile-hover text-left cursor-pointer"
                        >
                          <FileText size={14} className="text-blue-500 shrink-0" />
                          <span className="text-xs truncate">{file.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Best Match Elevated Windows 11 Card */}
                {bestMatch && (
                  <div>
                    <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 px-1 mb-1.5">
                      Best match
                    </div>
                    <button
                      type="button"
                      onMouseMove={handleFluentRevealMove}
                      onClick={launchBestMatch}
                      className={`w-full p-3 rounded-[6px] border flex items-center justify-between gap-3 text-left win11-card-hover win11-reveal cursor-pointer ${cardSurface}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {bestMatch.kind === 'app' && renderAppIcon(bestMatch.item.icon, 32)}
                        {bestMatch.kind === 'setting' && (
                          <div className="w-8 h-8 rounded-[6px] bg-blue-500/15 flex items-center justify-center shrink-0">
                            <SettingsIcon size={18} style={{ color: 'var(--win-accent)' }} />
                          </div>
                        )}
                        {bestMatch.kind === 'file' && (
                          <div className="w-8 h-8 rounded-[6px] bg-blue-500/15 flex items-center justify-center shrink-0">
                            <FileText size={18} className="text-blue-500" />
                          </div>
                        )}
                        {bestMatch.kind === 'web' && (
                          <div className="w-8 h-8 rounded-[6px] bg-sky-500/15 flex items-center justify-center shrink-0">
                            <Globe size={18} className="text-sky-500" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold truncate">
                            {bestMatch.kind === 'web' ? bestMatch.queryText : bestMatch.item.name}
                          </div>
                          <div className="text-[11px] opacity-65 truncate">
                            {bestMatch.kind === 'app'
                              ? 'App'
                              : bestMatch.kind === 'setting'
                              ? 'System settings'
                              : bestMatch.kind === 'file'
                              ? 'Document'
                              : 'Search the web in Chrome'}
                          </div>
                        </div>
                      </div>
                      <span
                        className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold text-white shrink-0"
                        style={{ backgroundColor: 'var(--win-accent)' }}
                      >
                        Open
                      </span>
                    </button>
                  </div>
                )}

                {/* Secondary Matches */}
                {(activeFilter === 'all' || activeFilter === 'apps') && matchedApps.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold opacity-70 px-1 mb-1">Apps</div>
                    <div className="flex flex-col gap-0.5">
                      {matchedApps.slice(0, 5).map((app, idx) => (
                        <button
                          key={`${app.appId}-${app.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            onLaunchApp(app.appId, app.params);
                            onClose();
                          }}
                          className="flex items-center justify-between px-2.5 py-1.5 win11-tile-hover text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            {renderAppIcon(app.icon, 20)}
                            <span className="text-xs truncate">{app.name}</span>
                          </span>
                          <ChevronRight size={13} className="opacity-45 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(activeFilter === 'all' || activeFilter === 'settings') && matchedSettings.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold opacity-70 px-1 mb-1">Settings</div>
                    <div className="flex flex-col gap-0.5">
                      {matchedSettings.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            onLaunchApp(st.appId);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 px-2.5 py-1.5 win11-tile-hover text-left cursor-pointer"
                        >
                          <Sliders size={14} style={{ color: 'var(--win-accent)' }} className="shrink-0" />
                          <span className="text-xs truncate">{st.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(activeFilter === 'all' || activeFilter === 'docs') && matchedFiles.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold opacity-70 px-1 mb-1">Documents</div>
                    <div className="flex flex-col gap-0.5">
                      {matchedFiles.slice(0, 4).map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => {
                            onOpenFile(file);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 px-2.5 py-1.5 win11-tile-hover text-left cursor-pointer"
                        >
                          <FileText size={14} className="text-blue-500 shrink-0" />
                          <span className="text-xs truncate">{file.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(activeFilter === 'all' || activeFilter === 'web') && (
                  <div className="mt-auto flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onLaunchApp('browser', { url: query.trim() });
                        onClose();
                      }}
                      className="flex items-center justify-between p-2.5 rounded-[6px] bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/18 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Globe size={15} className="shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          Search the web for "{query.trim()}"
                        </span>
                      </div>
                      <ArrowRight size={13} className="shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onLaunchApp('browser', { url: buildYouTubeSearchUrl(query.trim()) });
                        onClose();
                      }}
                      className="flex items-center justify-between p-2.5 rounded-[6px] bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/18 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Play size={14} fill="currentColor" className="shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          Search YouTube for "{query.trim()}"
                        </span>
                      </div>
                      <ArrowRight size={13} className="shrink-0" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Column: Search Highlights (Empty Query) OR Match Details Preview (Active Query) */}
          <div className="hidden md:flex md:col-span-6 p-4 overflow-y-auto flex-col gap-3.5">
            {!q ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                    Search highlights
                  </span>
                  <span className="text-[10px] opacity-55">Today</span>
                </div>

                {/* Authentic Windows 11 24H2 Search Highlight Hero Card */}
                <button
                  type="button"
                  onMouseMove={handleFluentRevealMove}
                  onClick={() => {
                    onLaunchApp('browser', { url: 'https://en.wikipedia.org/wiki/Windows_11' });
                    onClose();
                  }}
                  className={`group rounded-[8px] border overflow-hidden text-left win11-card-hover win11-reveal cursor-pointer ${cardSurface}`}
                >
                  <div className="h-28 relative p-4 flex flex-col justify-between bg-gradient-to-br from-[#0078D4] via-[#005FB8] to-[#0f3466] text-white overflow-hidden">
                    <div
                      className="pointer-events-none absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/[0.10] blur-xl"
                      aria-hidden="true"
                    />
                    <div className="relative flex items-center justify-between">
                      <span className="text-[10.5px] font-medium text-white/80 tracking-[0.01em]">
                        Search highlight
                      </span>
                      <ExternalLink size={13} className="opacity-70 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <div className="relative">
                      <div className="text-[14px] font-semibold leading-snug">
                        Explore the Web with Google Chrome
                      </div>
                      <div className="text-[11px] text-white/80 mt-0.5">
                        Open fast articles, tools &amp; web apps in Chrome
                      </div>
                    </div>
                  </div>
                </button>

                {/* Quick Searches */}
                <div>
                  <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-2">
                    Quick searches
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_SEARCH_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onMouseMove={handleFluentRevealMove}
                        onClick={() => {
                          onLaunchApp('browser', { url: chip.url });
                          onClose();
                        }}
                        className={`px-2.5 py-1.5 rounded-[5px] border text-[11px] flex items-center gap-1.5 win11-card-hover win11-reveal cursor-pointer ${
                          isDark
                            ? 'border-white/[0.08] border-t-white/[0.12] bg-white/[0.06]'
                            : 'border-black/[0.075] border-b-black/[0.13] bg-white/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        }`}
                      >
                        <Search size={11} className="opacity-65" />
                        <span>{chip.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Top Apps 2x2 Grid */}
                <div>
                  <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-2">
                    Top apps
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {resolvedApps.slice(0, 4).map((app, idx) => (
                      <button
                        key={`${app.appId}-${app.name}-${idx}`}
                        type="button"
                        onMouseMove={handleFluentRevealMove}
                        onClick={() => {
                          onLaunchApp(app.appId, app.params);
                          onClose();
                        }}
                        className={`group p-2.5 rounded-[6px] border flex items-center gap-2.5 text-left win11-card-hover win11-reveal cursor-pointer ${
                          isDark
                            ? 'border-white/[0.08] border-t-white/[0.12] bg-white/[0.06]'
                            : 'border-black/[0.075] border-b-black/[0.13] bg-white/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                        }`}
                      >
                        <span className="transition-transform duration-150 ease-out group-hover:scale-[1.06] shrink-0">
                          {renderAppIcon(app.icon, 24)}
                        </span>
                        <span className="text-xs font-medium truncate">{app.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              /* Match Details Preview Pane */
              <div className={`p-4 rounded-[8px] border flex flex-col gap-3 h-full ${cardSurface}`}>
                {bestMatch ? (
                  <>
                    <div className="flex flex-col items-center text-center pt-4 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
                      <div className="mb-3">
                        {bestMatch.kind === 'app' && renderAppIcon(bestMatch.item.icon, 48)}
                        {bestMatch.kind === 'setting' && (
                          <div className="w-12 h-12 rounded-[10px] bg-blue-500/15 flex items-center justify-center">
                            <SettingsIcon size={26} style={{ color: 'var(--win-accent)' }} />
                          </div>
                        )}
                        {bestMatch.kind === 'file' && (
                          <div className="w-12 h-12 rounded-[10px] bg-blue-500/15 flex items-center justify-center">
                            <FileText size={26} className="text-blue-500" />
                          </div>
                        )}
                        {bestMatch.kind === 'web' && (
                          <div className="w-12 h-12 rounded-[10px] bg-sky-500/15 flex items-center justify-center">
                            <Globe size={26} className="text-sky-500" />
                          </div>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold">
                        {bestMatch.kind === 'web' ? bestMatch.queryText : bestMatch.item.name}
                      </h4>
                      <p className="text-[11px] opacity-65 mt-0.5">
                        {bestMatch.kind === 'app'
                          ? bestMatch.item.publisher
                          : bestMatch.kind === 'setting'
                          ? bestMatch.item.subtitle
                          : bestMatch.kind === 'file'
                          ? `Modified ${bestMatch.item.updatedAt}`
                          : 'Search the web in Chrome'}
                      </p>
                    </div>

                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={launchBestMatch}
                        className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs font-medium text-left cursor-pointer"
                      >
                        <ArrowRight size={14} style={{ color: 'var(--win-accent)' }} />
                        <span>Open</span>
                      </button>

                      {bestMatch.kind === 'file' && (
                        <button
                          type="button"
                          onClick={() => {
                            onLaunchApp('explorer', { initialFolderId: bestMatch.item.parentId || 'desktop' });
                            onClose();
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left cursor-pointer"
                        >
                          <FolderOpen size={14} className="text-amber-500" />
                          <span>Open file location</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          onLaunchApp('browser', { url: query.trim() });
                          onClose();
                        }}
                        className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left cursor-pointer"
                      >
                        <Globe size={14} className="text-sky-500" />
                        <span>See web results</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onLaunchApp('browser', { url: buildYouTubeSearchUrl(query.trim()) });
                          onClose();
                        }}
                        className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-xs text-left cursor-pointer"
                      >
                        <Play size={14} className="text-red-500" fill="currentColor" />
                        <span>Search on YouTube</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-xs opacity-60">
                    No local results found
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
