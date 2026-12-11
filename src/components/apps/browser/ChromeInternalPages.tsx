/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  History,
  Download,
  Bookmark,
  Settings,
  Puzzle,
  FlaskConical,
  Search,
  Trash2,
  Folder,
  ShieldCheck,
  Cookie,
  Globe,
  ExternalLink,
  Check,
  Plus,
  Pencil,
  Info,
  Home,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  RefreshCw,
  Link2,
  Cpu,
  RotateCcw,
} from 'lucide-react';
import { ChromeIcon } from '../../Win11Icons';
import { renderSiteFavicon } from './GoogleHome';
import type { CookieDomainSummary, CookiePolicy } from '../../../utils/browserCookies';
import type { SearchEngineId, TabCloakPreset } from '../../../utils/browserNavigation';
import { TAB_CLOAK_PRESETS } from '../../../utils/browserNavigation';
import {
  USER_AGENT_PRESETS,
  type UserAgentPreset,
} from '../../../utils/linwizeFeatures';
import {
  CHROME_INTERNAL_URL_DIRECTORY,
  DEFAULT_CHROME_FLAGS,
  DEFAULT_EXTENSION_STATE,
  generateStrongPassword,
  type ChromeExtensionToggleState,
  type ChromeFlagValue,
  type ChromeStartupMode,
  type SavedPasswordEntry,
} from '../../../utils/chromeUpgrades';
import { ZeroBackendAppsHub, ChromeLivePlayground } from './ZeroBackendStudio';
import {
  DEFAULT_STATIC_HOST_BACKEND_URL,
  getBackendConnectionState,
  getConfiguredBackendBaseUrl,
  isStaticHostingHostname,
  isStaticHostingWithoutBackend,
  markRuntimeBackendUnavailable,
  normalizeBackendBaseUrl,
  resetRuntimeBackendUnavailable,
  saveConfiguredBackendBaseUrl,
  subscribeBackendAvailability,
} from '../../../utils/githubHosting';

export interface ChromeBookmarkEntry {
  id: string;
  name: string;
  url: string;
  icon: string;
}

export interface ChromeDownloadEntry {
  id: string;
  fileName: string;
  size: string;
  progress: number;
  completed: boolean;
  date: string;
  url?: string;
  sourceUrl?: string;
}

export interface ChromeHistoryEntry {
  id: string;
  title: string;
  url: string;
  time: string;
}

export interface ChromeReadingEntry {
  id: string;
  title: string;
  url: string;
  read: boolean;
}

interface ChromeInternalPagesProps {
  url: string;
  isDark?: boolean;
  onNavigate: (url: string, title?: string) => void;
  historyLog: ChromeHistoryEntry[];
  onClearHistory: () => void;
  onDeleteHistoryItem: (id: string) => void;
  downloads: ChromeDownloadEntry[];
  onSaveDownload: (fileName: string) => void;
  onOpenDownload?: (fileName: string) => void;
  onShowInFolder?: () => void;
  onClearDownloads: () => void;
  onRemoveDownload: (id: string) => void;
  bookmarks: ChromeBookmarkEntry[];
  onAddBookmark: (name: string, url: string) => void;
  onUpdateBookmark: (id: string, name: string, url: string) => void;
  onRemoveBookmark: (id: string) => void;
  readingList: ChromeReadingEntry[];
  onToggleReadingRead: (id: string) => void;
  onRemoveReadingItem: (id: string) => void;
  searchEngine: SearchEngineId;
  onChangeSearchEngine: (engine: SearchEngineId) => void;
  cookiePolicy: CookiePolicy;
  onChangeCookiePolicy: (policy: CookiePolicy) => void;
  totalCookieCount: number;
  cookieDomains: CookieDomainSummary[];
  onDeleteDomainCookies: (domain: string) => void;
  onClearAllCookiesAndHistory: () => Promise<void>;
  showBookmarksBar: boolean;
  onToggleBookmarksBar: (next: boolean) => void;
  showHomeButton: boolean;
  onToggleHomeButton: (next: boolean) => void;
  cloakPresetId: TabCloakPreset['id'];
  onChangeCloakPreset: (id: TabCloakPreset['id']) => void;
  adBlockerEnabled?: boolean;
  onToggleAdBlocker?: (next: boolean) => void;
  blockedAdsCount?: number;
  forceDarkReader?: boolean;
  onToggleForceDarkReader?: (next: boolean) => void;
  userAgentPreset?: UserAgentPreset;
  onChangeUserAgentPreset?: (preset: UserAgentPreset) => void;
  stripReferer?: boolean;
  onToggleStripReferer?: (next: boolean) => void;
  startupMode?: ChromeStartupMode;
  onChangeStartupMode?: (mode: ChromeStartupMode) => void;
  flagsState?: Record<string, ChromeFlagValue>;
  onChangeFlag?: (id: string, value: ChromeFlagValue) => void;
  onResetFlags?: () => void;
  extensionState?: ChromeExtensionToggleState;
  onChangeExtensionState?: (patch: Partial<ChromeExtensionToggleState>) => void;
  savedPasswords?: SavedPasswordEntry[];
  onAddPassword?: (entry: Omit<SavedPasswordEntry, 'id' | 'updatedAt'>) => void;
  onDeletePassword?: (id: string) => void;
  onExportBookmarksHtml?: () => void;
  onImportBookmarksHtml?: (rawText: string) => number;
}

const SEARCH_ENGINE_OPTIONS: { id: SearchEngineId; label: string }[] = [
  { id: 'Google', label: 'Google (Default)' },
  { id: 'DuckDuckGo', label: 'DuckDuckGo' },
  { id: 'Bing', label: 'Microsoft Bing' },
  { id: 'Brave', label: 'Brave Search' },
  { id: 'Yahoo', label: 'Yahoo Search' },
];

export const ChromeInternalPages: React.FC<ChromeInternalPagesProps> = ({
  url,
  isDark = false,
  onNavigate,
  historyLog,
  onClearHistory,
  onDeleteHistoryItem,
  downloads,
  onSaveDownload,
  onOpenDownload,
  onShowInFolder,
  onClearDownloads,
  onRemoveDownload,
  bookmarks,
  onAddBookmark,
  onUpdateBookmark,
  onRemoveBookmark,
  readingList,
  onToggleReadingRead,
  onRemoveReadingItem,
  searchEngine,
  onChangeSearchEngine,
  cookiePolicy,
  onChangeCookiePolicy,
  totalCookieCount,
  cookieDomains,
  onDeleteDomainCookies,
  onClearAllCookiesAndHistory,
  showBookmarksBar,
  onToggleBookmarksBar,
  showHomeButton,
  onToggleHomeButton,
  cloakPresetId,
  onChangeCloakPreset,
  adBlockerEnabled = true,
  onToggleAdBlocker,
  blockedAdsCount = 0,
  forceDarkReader = false,
  onToggleForceDarkReader,
  userAgentPreset = 'chrome-desktop',
  onChangeUserAgentPreset,
  stripReferer = false,
  onToggleStripReferer,
  startupMode = 'continue',
  onChangeStartupMode,
  flagsState: controlledFlags,
  onChangeFlag,
  onResetFlags,
  extensionState: controlledExtensions,
  onChangeExtensionState,
  savedPasswords = [],
  onAddPassword,
  onDeletePassword,
  onExportBookmarksHtml,
  onImportBookmarksHtml,
}) => {
  const lower = url.toLowerCase();
  const [filterText, setFilterText] = useState('');
  const [bookmarkTransferNote, setBookmarkTransferNote] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] = useState<
    'privacy' | 'search' | 'appearance' | 'proxy' | 'about'
  >(() => (lower.includes('/help') || lower.includes('/about') ? 'about' : 'privacy'));
  const [bookmarkFolder, setBookmarkFolder] = useState<'bar' | 'reading'>('bar');
  const [editingBmId, setEditingBmId] = useState<string | null>(null);
  const [editBmName, setEditBmName] = useState('');
  const [editBmUrl, setEditBmUrl] = useState('');
  const [addingBm, setAddingBm] = useState(false);
  const [newBmName, setNewBmName] = useState('');
  const [newBmUrl, setNewBmUrl] = useState('');
  const [clearedNote, setClearedNote] = useState(false);
  const [localExtensions, setLocalExtensions] = useState<ChromeExtensionToggleState>(DEFAULT_EXTENSION_STATE);
  const [localFlags, setLocalFlags] = useState<Record<string, ChromeFlagValue>>(DEFAULT_CHROME_FLAGS);
  const [revealedPwIds, setRevealedPwIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addingPw, setAddingPw] = useState(false);
  const [newPwSite, setNewPwSite] = useState('');
  const [newPwUser, setNewPwUser] = useState('');
  const [newPwPass, setNewPwPass] = useState('');
  const [newPwNote, setNewPwNote] = useState('');
  const [copiedDiagnostics, setCopiedDiagnostics] = useState(false);
  const [, setBackendTick] = useState(0);
  const [backendUrlInput, setBackendUrlInput] = useState<string>(
    () => getConfiguredBackendBaseUrl() || (isStaticHostingHostname() ? DEFAULT_STATIC_HOST_BACKEND_URL : '')
  );
  const [backendTestStatus, setBackendTestStatus] = useState<{
    kind: 'idle' | 'testing' | 'ok' | 'error';
    message: string;
  }>({ kind: 'idle', message: '' });

  useEffect(() => {
    return subscribeBackendAvailability(() => setBackendTick((t) => t + 1));
  }, []);

  const testProxyBackendUrl = async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    const normalized = trimmed ? normalizeBackendBaseUrl(trimmed) : '';
    if (trimmed && !normalized) {
      setBackendTestStatus({
        kind: 'error',
        message: 'Enter a valid server domain or URL (for example, webos-v4ud.onrender.com).',
      });
      return;
    }
    const targetBase = normalized || (isStaticHostingHostname() ? DEFAULT_STATIC_HOST_BACKEND_URL : '');
    setBackendTestStatus({ kind: 'testing', message: `Testing ${targetBase || 'same-origin server'}…` });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const endpoints = ['/s/cfg', '/api/linwize-config', '/api/health'];
      let connected = false;
      let lastStatus = 0;
      for (const ep of endpoints) {
        const probeUrl = targetBase ? `${targetBase}${ep}` : ep;
        const res = await fetch(probeUrl, { mode: 'cors', cache: 'no-store', signal: controller.signal });
        lastStatus = res.status;
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          connected = true;
          break;
        }
      }
      if (connected) {
        saveConfiguredBackendBaseUrl(normalized);
        resetRuntimeBackendUnavailable();
        setBackendUrlInput(targetBase);
        setBackendTestStatus({
          kind: 'ok',
          message: `Connected to ${targetBase || 'local server'}. Full proxy browsing is active.`,
        });
      } else {
        setBackendTestStatus({
          kind: 'error',
          message: `Server responded with HTTP ${lastStatus || 404}. Verify the backend domain or wait ~30s if Render is waking up.`,
        });
      }
    } catch (err: any) {
      setBackendTestStatus({
        kind: 'error',
        message:
          err?.name === 'AbortError'
            ? 'Connection timed out — Render free servers can take ~30s to wake up. Try again in a moment.'
            : 'Could not reach this server (blocked by network filter or offline). Use Chromebook Direct Mode or try another URL.',
      });
    } finally {
      window.clearTimeout(timer);
    }
  };

  const pageRouteKey = lower.split('?')[0].replace(/\/+$/, '');
  useEffect(() => {
    setFilterText('');
    if (lower.startsWith('chrome://settings')) {
      if (lower.includes('/help') || lower.includes('/about')) {
        setSettingsSection('about');
      } else if (lower.includes('/search')) {
        setSettingsSection('search');
      } else if (lower.includes('/appearance')) {
        setSettingsSection('appearance');
      } else if (lower.includes('/proxy') || lower.includes('/tunnel')) {
        setSettingsSection('proxy');
      } else {
        setSettingsSection('privacy');
      }
    }
  }, [pageRouteKey, lower]);

  const extensions = controlledExtensions ?? localExtensions;
  const updateExt = (patch: Partial<ChromeExtensionToggleState>) => {
    setLocalExtensions((prev) => ({ ...prev, ...patch }));
    onChangeExtensionState?.(patch);
  };
  const flagsState = controlledFlags ?? localFlags;
  const updateFlag = (id: string, val: ChromeFlagValue) => {
    setLocalFlags((prev) => ({ ...prev, [id]: val }));
    onChangeFlag?.(id, val);
  };
  const resetAllFlags = () => {
    setLocalFlags({ ...DEFAULT_CHROME_FLAGS });
    onResetFlags?.();
  };

  const copyWithToast = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const surfaceBg = isDark ? 'bg-[#202124] text-neutral-100' : 'bg-[#f8f9fa] text-neutral-900';
  const cardBg = isDark
    ? 'bg-[#292a2d] border-white/[0.08] text-neutral-100'
    : 'bg-white border-black/[0.08] text-neutral-800';
  const subtleText = isDark ? 'text-neutral-400' : 'text-neutral-500';
  const accentBlue = isDark ? 'text-[#8ab4f8]' : 'text-[#0b57d0]';

  // 0. chrome://apps & chrome://playground (Zero-Backend Chrome Tools)
  if (lower.startsWith('chrome://apps') || lower.startsWith('chrome://offline')) {
    return <ZeroBackendAppsHub isDark={isDark} onNavigate={onNavigate} />;
  }
  if (lower.startsWith('chrome://playground') || lower.startsWith('chrome://sandbox')) {
    return <ChromeLivePlayground isDark={isDark} />;
  }

  // 1. chrome://history
  if (lower.startsWith('chrome://history')) {
    const q = filterText.trim().toLowerCase();
    const filtered = historyLog.filter(
      (item) =>
        !q || item.title.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)
    );
    return (
      <div className={`min-h-full w-full flex ${surfaceBg} select-text`}>
        <aside
          className={`w-60 shrink-0 p-4 border-r hidden sm:flex flex-col gap-1 ${
            isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2.5 px-3 py-2 mb-3">
            <History size={20} className={accentBlue} />
            <h1 className="text-[18px] font-medium">History</h1>
          </div>
          <div
            className={`px-3 py-2 rounded-full text-xs font-medium flex items-center gap-2.5 ${
              isDark ? 'bg-[#8ab4f8]/15 text-[#8ab4f8]' : 'bg-[#d3e3fd] text-[#041e49]'
            }`}
          >
            <History size={15} />
            <span>Chrome history</span>
          </div>
          <button
            type="button"
            onClick={() => onClearHistory()}
            className="px-3 py-2 rounded-full text-xs font-medium flex items-center gap-2.5 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-left cursor-pointer"
          >
            <Trash2 size={15} className="text-red-500" />
            <span>Delete browsing data</span>
          </button>
        </aside>

        <div className="flex-1 flex flex-col items-center p-4 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-3xl flex flex-col gap-4">
            <div className="flex sm:hidden items-center gap-2 pb-1">
              <History size={18} className={accentBlue} />
              <h2 className="text-base font-semibold">History</h2>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <div
                className={`flex-1 min-w-[220px] flex items-center gap-2.5 px-4 py-2 rounded-full border ${
                  isDark ? 'bg-[#292a2d] border-white/[0.1]' : 'bg-white border-black/[0.1]'
                }`}
              >
                <Search size={15} className={subtleText} />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Search history"
                  className="flex-1 bg-transparent text-xs outline-none"
                />
              </div>
              <button
                type="button"
                onClick={onClearHistory}
                className="px-4 py-2 rounded-full border border-black/[0.12] dark:border-white/[0.14] text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                Clear browsing data
              </button>
            </div>

            <div className={`rounded-2xl border shadow-xs overflow-hidden ${cardBg}`}>
              <div className="px-5 py-3 border-b border-inherit text-xs font-semibold">
                Today
              </div>
              {filtered.length === 0 ? (
                <div className={`py-12 text-center text-xs ${subtleText}`}>
                  No history entries found
                </div>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {filtered.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] group"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigate(entry.url, entry.title)}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className={`text-[11px] tabular-nums w-16 shrink-0 ${subtleText}`}>
                          {entry.time}
                        </span>
                        <span className="shrink-0 flex items-center justify-center">
                          {renderSiteFavicon(entry.url, undefined, 16)}
                        </span>
                        <span className="text-xs font-medium truncate">{entry.title}</span>
                        <span className={`text-[11px] truncate hidden sm:inline ${subtleText}`}>
                          {entry.url}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHistoryItem(entry.id)}
                        title="Remove from history"
                        aria-label={`Remove ${entry.title} from history`}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Trash2 size={13} className={subtleText} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. chrome://downloads
  if (lower.startsWith('chrome://downloads')) {
    const q = filterText.trim().toLowerCase();
    const filtered = downloads.filter((d) => !q || d.fileName.toLowerCase().includes(q));
    return (
      <div className={`min-h-full w-full flex flex-col ${surfaceBg} select-text`}>
        <div
          className={`px-6 py-3 border-b flex items-center justify-between gap-4 ${
            isDark ? 'bg-[#292a2d] border-white/[0.08]' : 'bg-white border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Download size={20} className={accentBlue} />
            <h1 className="text-[18px] font-medium">Downloads</h1>
          </div>
          <div
            className={`w-full max-w-md flex items-center gap-2.5 px-4 py-1.5 rounded-full border ${
              isDark ? 'bg-[#202124] border-white/[0.1]' : 'bg-[#edf2fa] border-transparent'
            }`}
          >
            <Search size={14} className={subtleText} />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search downloads"
              className="flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onClearDownloads}
            className="text-xs font-medium text-red-500 hover:underline shrink-0 cursor-pointer"
          >
            Clear all
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center">
          <div className="w-full max-w-2xl flex flex-col gap-3">
            {filtered.length === 0 ? (
              <div className={`py-16 text-center text-xs ${subtleText}`}>
                Files you download appear here
              </div>
            ) : (
              filtered.map((dl) => {
                const isRunnable = /\.(?:exe|msi|msix|appx|dmg|pkg|appimage|deb|rpm|apk|jar|html?)$/i.test(dl.fileName);
                return (
                  <div
                    key={dl.id}
                    data-testid="chrome-download-item"
                    className={`p-4 rounded-2xl border shadow-2xs flex items-center justify-between gap-4 ${cardBg}`}
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-[#1a73e8]/12 text-[#1a73e8] dark:text-[#8ab4f8] flex items-center justify-center shrink-0">
                        <Download size={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => (onOpenDownload ? onOpenDownload(dl.fileName) : onSaveDownload(dl.fileName))}
                          className={`text-xs font-semibold truncate hover:underline text-left block max-w-full cursor-pointer ${accentBlue}`}
                        >
                          {dl.fileName}
                        </button>
                        <div className={`text-[11px] mt-0.5 truncate ${subtleText}`}>
                          {dl.completed ? `${dl.size} · ${dl.date} · Saved to Downloads` : `Downloading... ${dl.progress}%`}
                        </div>
                        {!dl.completed && (
                          <div className="mt-1.5 h-1.5 w-full max-w-[260px] rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#1a73e8] dark:bg-[#8ab4f8] transition-[width] duration-200"
                              style={{ width: `${Math.max(8, dl.progress)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {dl.completed && onOpenDownload && (
                        <button
                          type="button"
                          onClick={() => onOpenDownload(dl.fileName)}
                          className="px-3.5 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-[11px] font-medium cursor-pointer transition-colors"
                        >
                          {isRunnable ? 'Run / Install' : 'Open'}
                        </button>
                      )}
                      {onShowInFolder ? (
                        <button
                          type="button"
                          onClick={onShowInFolder}
                          className="px-3 py-1.5 rounded-full border border-black/[0.12] dark:border-white/[0.14] text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          Show in folder
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSaveDownload(dl.fileName)}
                          className="px-3 py-1.5 rounded-full border border-black/[0.12] dark:border-white/[0.14] text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          Save to Explorer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveDownload(dl.id)}
                        title="Remove from list"
                        className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Trash2 size={14} className={subtleText} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. chrome://bookmarks
  if (lower.startsWith('chrome://bookmarks')) {
    const q = filterText.trim().toLowerCase();
    const filteredBookmarks = bookmarks.filter(
      (b) => !q || b.name.toLowerCase().includes(q) || b.url.toLowerCase().includes(q)
    );
    const filteredReading = readingList.filter(
      (r) => !q || r.title.toLowerCase().includes(q) || r.url.toLowerCase().includes(q)
    );
    return (
      <div className={`min-h-full w-full flex flex-col ${surfaceBg} select-text`}>
        <div
          className={`px-6 py-3 border-b flex items-center justify-between gap-4 ${
            isDark ? 'bg-[#292a2d] border-white/[0.08]' : 'bg-white border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Bookmark size={20} className={accentBlue} />
            <h1 className="text-[18px] font-medium">Bookmarks</h1>
          </div>
          <div
            className={`w-full max-w-md flex items-center gap-2.5 px-4 py-1.5 rounded-full border ${
              isDark ? 'bg-[#202124] border-white/[0.1]' : 'bg-[#edf2fa] border-transparent'
            }`}
          >
            <Search size={14} className={subtleText} />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search bookmarks"
              className="flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setAddingBm(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium hover:bg-[#1557b0] cursor-pointer"
          >
            <Plus size={14} />
            <span>Add bookmark</span>
          </button>
        </div>

        <div className="flex-1 flex min-h-0">
          <aside
            className={`w-56 shrink-0 p-3 border-r flex flex-col gap-1 ${
              isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
            }`}
          >
            <button
              type="button"
              onClick={() => setBookmarkFolder('bar')}
              className={`px-3 py-2 rounded-full text-xs font-medium flex items-center gap-2.5 text-left cursor-pointer ${
                bookmarkFolder === 'bar'
                  ? isDark
                    ? 'bg-[#8ab4f8]/15 text-[#8ab4f8]'
                    : 'bg-[#d3e3fd] text-[#041e49]'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Folder size={15} />
              <span>Bookmarks bar ({bookmarks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setBookmarkFolder('reading')}
              className={`px-3 py-2 rounded-full text-xs font-medium flex items-center gap-2.5 text-left cursor-pointer ${
                bookmarkFolder === 'reading'
                  ? isDark
                    ? 'bg-[#8ab4f8]/15 text-[#8ab4f8]'
                    : 'bg-[#d3e3fd] text-[#041e49]'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Bookmark size={15} />
              <span>Reading list ({readingList.length})</span>
            </button>

            {(onExportBookmarksHtml || onImportBookmarksHtml) && (
              <div className="mt-4 pt-3 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-col gap-1.5">
                {onExportBookmarksHtml && (
                  <button
                    type="button"
                    data-testid="chrome-export-bookmarks-btn"
                    onClick={() => {
                      onExportBookmarksHtml();
                      setBookmarkTransferNote('Exported bookmarks.html to Downloads');
                      window.setTimeout(() => setBookmarkTransferNote(null), 2600);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
                  >
                    Export bookmarks (.html)
                  </button>
                )}
                {onImportBookmarksHtml && (
                  <label className="px-3 py-1.5 rounded-lg border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer">
                    <span>Import bookmarks (.html)</span>
                    <input
                      type="file"
                      accept=".html,.htm,.json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        file.text().then((content) => {
                          const count = onImportBookmarksHtml(content);
                          setBookmarkTransferNote(
                            count > 0
                              ? `Imported ${count} bookmark${count === 1 ? '' : 's'}`
                              : 'No new valid bookmarks found'
                          );
                          window.setTimeout(() => setBookmarkTransferNote(null), 3000);
                        });
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
                {bookmarkTransferNote && (
                  <div className="px-2 pt-1 text-[11px] text-[#1a73e8] dark:text-[#8ab4f8] font-medium">
                    {bookmarkTransferNote}
                  </div>
                )}
              </div>
            )}
          </aside>

          <div className="flex-1 p-6 overflow-y-auto flex flex-col items-center">
            {addingBm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBmUrl.trim()) return;
                  const cleanUrl = /^https?:\/\/|^chrome:\/\//i.test(newBmUrl.trim())
                    ? newBmUrl.trim()
                    : `https://${newBmUrl.trim()}`;
                  onAddBookmark(newBmName.trim() || cleanUrl, cleanUrl);
                  setNewBmName('');
                  setNewBmUrl('');
                  setAddingBm(false);
                }}
                className={`w-full max-w-2xl mb-4 p-4 rounded-2xl border shadow-sm flex flex-wrap gap-2 items-center ${cardBg}`}
              >
                <input
                  type="text"
                  value={newBmName}
                  onChange={(e) => setNewBmName(e.target.value)}
                  placeholder="Name"
                  className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                />
                <input
                  type="text"
                  value={newBmUrl}
                  onChange={(e) => setNewBmUrl(e.target.value)}
                  placeholder="https://example.com"
                  required
                  className="flex-[2] min-w-[200px] px-3 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setAddingBm(false)}
                  className="px-3 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            )}

            <div className={`w-full max-w-2xl rounded-2xl border divide-y divide-black/[0.06] dark:divide-white/[0.06] ${cardBg}`}>
              {bookmarkFolder === 'bar'
                ? filteredBookmarks.map((bm) => (
                    <div key={bm.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      {editingBmId === bm.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            onUpdateBookmark(bm.id, editBmName, editBmUrl);
                            setEditingBmId(null);
                          }}
                          className="flex-1 flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={editBmName}
                            onChange={(e) => setEditBmName(e.target.value)}
                            className="w-36 px-2.5 py-1 rounded border border-black/15 dark:border-white/15 bg-transparent text-xs"
                          />
                          <input
                            type="text"
                            value={editBmUrl}
                            onChange={(e) => setEditBmUrl(e.target.value)}
                            className="flex-1 px-2.5 py-1 rounded border border-black/15 dark:border-white/15 bg-transparent text-xs"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1 rounded-full bg-[#1a73e8] text-white text-[11px] cursor-pointer"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onNavigate(bm.url, bm.name)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            {renderSiteFavicon(bm.url, bm.icon, 16)}
                            <span className="text-xs font-medium truncate">{bm.name}</span>
                            <span className={`text-[11px] truncate ${subtleText}`}>{bm.url}</span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBmId(bm.id);
                                setEditBmName(bm.name);
                                setEditBmUrl(bm.url);
                              }}
                              title="Edit bookmark"
                              className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Pencil size={13} className={subtleText} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveBookmark(bm.id)}
                              title="Delete bookmark"
                              className="p-1.5 rounded-full hover:bg-red-500/15 text-neutral-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))
                : filteredReading.map((item) => (
                    <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate(item.url, item.title)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        {renderSiteFavicon(item.url, undefined, 16)}
                        <div className="min-w-0">
                          <div className={`text-xs font-medium truncate ${item.read ? 'line-through opacity-60' : ''}`}>
                            {item.title}
                          </div>
                          <div className={`text-[10px] truncate ${subtleText}`}>{item.url}</div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleReadingRead(item.id)}
                          className="px-2.5 py-1 rounded-full border border-black/10 dark:border-white/10 text-[10px] hover:bg-black/5 cursor-pointer"
                        >
                          {item.read ? 'Mark unread' : 'Mark read'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveReadingItem(item.id)}
                          className="p-1.5 rounded-full hover:bg-red-500/15 text-neutral-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4. chrome://extensions
  if (lower.startsWith('chrome://extensions')) {
    return (
      <div className={`min-h-full w-full flex flex-col ${surfaceBg} select-text`}>
        <div
          className={`px-6 py-3 border-b flex items-center justify-between ${
            isDark ? 'bg-[#292a2d] border-white/[0.08]' : 'bg-white border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Puzzle size={20} className={accentBlue} />
            <h1 className="text-[18px] font-medium">Extensions</h1>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <span>Developer mode</span>
            <input
              type="checkbox"
              checked={extensions.devMode}
              onChange={(e) => updateExt({ devMode: e.target.checked })}
              className="accent-[#1a73e8]"
            />
          </label>
        </div>

        <div className="p-6 max-w-4xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-3 ${cardBg}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <div className="text-sm font-semibold">Linwize Proxy Tunnel &amp; Ad Shield</div>
                  <div className={`text-[11px] ${subtleText}`}>Version 5.0 · {blockedAdsCount} blocked</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={adBlockerEnabled}
                onChange={(e) => {
                  onToggleAdBlocker?.(e.target.checked);
                  updateExt({ adShield: e.target.checked });
                }}
                aria-label="Enable Linwize Ad & Tracker Shield"
                className="accent-[#1a73e8] w-4 h-4 cursor-pointer"
              />
            </div>
            <p className={`text-xs leading-relaxed ${subtleText}`}>
              Routes HTTP/HTTPS pages, cookies, YouTube playback, and assets transparently while blocking ad networks and trackers.
            </p>
            <div className="flex flex-col gap-2 pt-2 border-t border-inherit text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className={subtleText}>Tab Cloak:</span>
                <select
                  value={cloakPresetId}
                  onChange={(e) => onChangeCloakPreset(e.target.value as TabCloakPreset['id'])}
                  className="px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                >
                  {TAB_CLOAK_PRESETS.map((p) => (
                    <option key={p.id} value={p.id} className="text-neutral-900">
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={subtleText}>User-Agent:</span>
                <select
                  value={userAgentPreset}
                  onChange={(e) => onChangeUserAgentPreset?.(e.target.value as UserAgentPreset)}
                  className="px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                >
                  {USER_AGENT_PRESETS.map((ua) => (
                    <option key={ua.id} value={ua.id} className="text-neutral-900">
                      {ua.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-3 ${cardBg}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <div className="text-sm font-semibold">Dark Reader (Force Dark)</div>
                  <div className={`text-[11px] ${subtleText}`}>Version 4.9.95</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={forceDarkReader}
                onChange={(e) => onToggleForceDarkReader?.(e.target.checked)}
                aria-label="Enable Dark Reader"
                className="accent-[#1a73e8] w-4 h-4 cursor-pointer"
              />
            </div>
            <p className={`text-xs leading-relaxed ${subtleText}`}>
              Applies real-time dark theme styling to light websites inside proxied tabs while preserving images and video colors.
            </p>
            <div className="flex items-center justify-between pt-2 border-t border-inherit text-xs">
              <span className={subtleText}>Strip Referer headers</span>
              <input
                type="checkbox"
                checked={stripReferer}
                onChange={(e) => onToggleStripReferer?.(e.target.checked)}
                aria-label="Strip Referer headers"
                className="accent-[#1a73e8] w-4 h-4 cursor-pointer"
              />
            </div>
          </div>

          <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-3 ${cardBg}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#1a73e8]/15 text-[#1a73e8] flex items-center justify-center">
                  <Globe size={20} />
                </div>
                <div>
                  <div className="text-sm font-semibold">Google Docs Offline</div>
                  <div className={`text-[11px] ${subtleText}`}>Version 1.79.1</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={extensions.docsOffline}
                onChange={(e) => updateExt({ docsOffline: e.target.checked })}
                aria-label="Enable Google Docs Offline"
                className="accent-[#1a73e8] w-4 h-4 cursor-pointer"
              />
            </div>
            <p className={`text-xs leading-relaxed ${subtleText}`}>
              Edit, create, and view documents, spreadsheets, and presentations offline.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 5. chrome://flags
  if (lower.startsWith('chrome://flags')) {
    const entries = [
      { id: 'chrome-refresh-2023', title: 'Chrome Refresh 2023', desc: 'Enables Material You refreshed tab strip, omnibox pill, and side panel.' },
      { id: 'smooth-scrolling', title: 'Smooth Scrolling', desc: 'Animate smoothly when scrolling page content.' },
      { id: 'parallel-downloading', title: 'Parallel downloading', desc: 'Enable parallel downloading to accelerate download speed.' },
      { id: 'linwize-script-rewrite', title: 'Linwize Script Rewrite Engine v5', desc: 'Rewrite external scripts, WebSockets, cookies, and dynamic requests inside proxied tabs.' },
      { id: 'hardware-media-keys', title: 'Global Media Controls Hub', desc: 'Enable toolbar play/pause and audio hub across active media tabs.' },
      { id: 'reading-mode-tts', title: 'Reader Mode Read Aloud (TTS)', desc: 'Enable speech synthesis narration and custom typography inside Reader Mode.' },
    ];
    return (
      <div className={`min-h-full w-full p-6 ${surfaceBg} select-text`}>
        <div className="max-w-3xl mx-auto flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <FlaskConical size={22} className={accentBlue} />
              <div>
                <h1 className="text-[18px] font-semibold">Experiments</h1>
                <p className={`text-xs ${subtleText}`}>WARNING: EXPERIMENTAL FEATURES AHEAD (Persisted across sessions)</p>
              </div>
            </div>
            <button
              type="button"
              onClick={resetAllFlags}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Reset all</span>
            </button>
          </div>
          <div className={`rounded-2xl border divide-y divide-black/[0.06] dark:divide-white/[0.06] ${cardBg}`}>
            {entries.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold">{item.title}</div>
                  <div className={`text-[11px] mt-0.5 ${subtleText}`}>{item.desc}</div>
                  <div className="text-[10px] font-mono opacity-60 mt-1">#{item.id}</div>
                </div>
                <select
                  value={flagsState[item.id] || 'Default'}
                  onChange={(e) => updateFlag(item.id, e.target.value as ChromeFlagValue)}
                  className="px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none shrink-0"
                >
                  <option value="Default" className="text-neutral-900">Default</option>
                  <option value="Enabled" className="text-neutral-900">Enabled</option>
                  <option value="Disabled" className="text-neutral-900">Disabled</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 5b. chrome://passwords (Google Password Manager)
  if (lower.startsWith('chrome://passwords')) {
    const q = filterText.trim().toLowerCase();
    const filtered = savedPasswords.filter(
      (p) =>
        !q ||
        p.site.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        (p.note || '').toLowerCase().includes(q)
    );
    return (
      <div className={`min-h-full w-full flex flex-col ${surfaceBg} select-text`} data-testid="chrome-passwords-page">
        <div
          className={`px-6 py-3 border-b flex items-center justify-between gap-4 flex-wrap ${
            isDark ? 'bg-[#292a2d] border-white/[0.08]' : 'bg-white border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <KeyRound size={20} className={accentBlue} />
            <h1 className="text-[18px] font-medium">Google Password Manager</h1>
          </div>
          <div
            className={`w-full max-w-md flex items-center gap-2.5 px-4 py-1.5 rounded-full border ${
              isDark ? 'bg-[#202124] border-white/[0.1]' : 'bg-[#edf2fa] border-transparent'
            }`}
          >
            <Search size={14} className={subtleText} />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search saved passwords"
              className="flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setAddingPw((v) => !v);
              if (!newPwPass) setNewPwPass(generateStrongPassword(16));
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium hover:bg-[#1557b0] cursor-pointer"
          >
            <Plus size={14} />
            <span>Add password</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center">
          <div className="w-full max-w-2xl flex flex-col gap-4">
            {addingPw && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleanSite = newPwSite.trim();
                  const cleanUser = newPwUser.trim();
                  const cleanPass = newPwPass.trim();
                  if (!cleanSite || !cleanUser || !cleanPass) return;
                  const origin = /^https?:\/\//i.test(cleanSite) ? cleanSite : `https://${cleanSite}`;
                  let host = cleanSite;
                  try {
                    host = new URL(origin).hostname.replace(/^www\./, '');
                  } catch {}
                  onAddPassword?.({
                    site: host,
                    origin,
                    username: cleanUser,
                    password: cleanPass,
                    note: newPwNote.trim() || undefined,
                  });
                  setNewPwSite('');
                  setNewPwUser('');
                  setNewPwPass('');
                  setNewPwNote('');
                  setAddingPw(false);
                }}
                className={`p-5 rounded-2xl border shadow-sm flex flex-col gap-3 ${cardBg}`}
              >
                <div className="text-sm font-semibold">Add new password</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newPwSite}
                    onChange={(e) => setNewPwSite(e.target.value)}
                    placeholder="Site (e.g. github.com)"
                    required
                    className="px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={newPwUser}
                    onChange={(e) => setNewPwUser(e.target.value)}
                    placeholder="Username or email"
                    required
                    className="px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newPwPass}
                    onChange={(e) => setNewPwPass(e.target.value)}
                    placeholder="Password"
                    required
                    className="flex-1 px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-xs font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setNewPwPass(generateStrongPassword(16))}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    <RefreshCw size={12} />
                    <span>Generate</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={newPwNote}
                  onChange={(e) => setNewPwNote(e.target.value)}
                  placeholder="Optional note"
                  className="px-3 py-2 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddingPw(false)}
                    className="px-4 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium hover:bg-[#1557b0] cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            <div className={`rounded-2xl border shadow-2xs overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06] ${cardBg}`}>
              <div className="px-5 py-3 flex items-center justify-between text-xs font-semibold">
                <span>Saved Passwords ({filtered.length})</span>
                <span className={`font-normal text-[11px] ${subtleText}`}>Stored locally in Chrome Profile</span>
              </div>
              {filtered.length === 0 ? (
                <div className={`py-12 text-center text-xs ${subtleText}`}>
                  No saved passwords match your filter.
                </div>
              ) : (
                filtered.map((entry) => {
                  const revealed = Boolean(revealedPwIds[entry.id]);
                  return (
                    <div key={entry.id} className="px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {renderSiteFavicon(entry.origin, undefined, 18)}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onNavigate(entry.origin, entry.site)}
                              className={`text-xs font-semibold hover:underline cursor-pointer ${accentBlue}`}
                            >
                              {entry.site}
                            </button>
                            <span className={`text-[10px] ${subtleText}`}>· {entry.updatedAt}</span>
                          </div>
                          <div className={`text-[11px] truncate ${subtleText}`}>{entry.username}</div>
                          <div className="text-[11px] font-mono mt-0.5">
                            {revealed ? entry.password : '••••••••••••'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedPwIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                          }
                          title={revealed ? 'Hide password' : 'Show password'}
                          className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                        >
                          {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyWithToast(entry.password, entry.id)}
                          title="Copy password"
                          className="px-2.5 py-1 rounded-full border border-black/10 dark:border-white/10 text-[11px] hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === entry.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          <span>{copiedId === entry.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePassword?.(entry.id)}
                          title="Delete saved password"
                          className="p-1.5 rounded-full hover:bg-red-500/15 text-neutral-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 5c. chrome://version (Authentic Chrome Version Diagnostics)
  if (lower.startsWith('chrome://version')) {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Chrome/131.0.6778.109';
    const platform = typeof navigator !== 'undefined' ? navigator.platform : 'Win32';
    const lang = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
    const viewport = typeof window !== 'undefined' ? `${window.innerWidth} x ${window.innerHeight}` : '1440 x 900';
    const rows: Array<[string, string]> = [
      ['Google Chrome', '131.0.6778.109 (Official Build) (64-bit)'],
      ['Revision', 'linwize-proxy-v5.2-win11'],
      ['OS', 'Windows 11 Pro Version 24H2 (OS Build 26100.2894)'],
      ['Proxy Engine', 'Linwize Full-Proxy Rewrite Engine v5 (Cookies · WebSockets · Media · Workers)'],
      ['Ad & Tracker Shield', `${adBlockerEnabled ? 'Active' : 'Paused'} (${blockedAdsCount} requests blocked)`],
      ['User Agent', ua],
      ['Platform / Locale', `${platform} · ${lang}`],
      ['Viewport', viewport],
      ['Default Search Engine', searchEngine],
      ['Active Cookies Stored', `${totalCookieCount} cookie(s) across ${cookieDomains.length} domain(s)`],
    ];
    return (
      <div className={`min-h-full w-full p-6 ${surfaceBg} select-text`} data-testid="chrome-version-page">
        <div className="max-w-3xl mx-auto flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <ChromeIcon size={32} />
              <div>
                <h1 className="text-[18px] font-semibold">About Version</h1>
                <p className={`text-xs ${subtleText}`}>Google Chrome Diagnostics &amp; Build Information</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const dump = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
                navigator.clipboard?.writeText(dump);
                setCopiedDiagnostics(true);
                window.setTimeout(() => setCopiedDiagnostics(false), 2000);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {copiedDiagnostics ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              <span>{copiedDiagnostics ? 'Copied' : 'Copy diagnostics'}</span>
            </button>
          </div>
          <div className={`rounded-2xl border overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06] ${cardBg}`}>
            {rows.map(([label, value]) => (
              <div key={label} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs">
                <span className={`w-44 shrink-0 font-semibold ${subtleText}`}>{label}</span>
                <span className="font-mono text-[11px] break-all">{value}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Cpu size={14} className={accentBlue} />
            <button
              type="button"
              onClick={() => onNavigate('chrome://urls', 'Chrome URLs')}
              className={`hover:underline font-medium cursor-pointer ${accentBlue}`}
            >
              View all chrome:// URLs
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5d. chrome://urls (List of all internal Chrome URLs)
  if (lower.startsWith('chrome://urls')) {
    return (
      <div className={`min-h-full w-full p-6 ${surfaceBg} select-text`} data-testid="chrome-urls-page">
        <div className="max-w-3xl mx-auto flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Link2 size={22} className={accentBlue} />
            <div>
              <h1 className="text-[18px] font-semibold">List of Chrome URLs</h1>
              <p className={`text-xs ${subtleText}`}>Built-in diagnostic, management, and interactive Chrome pages</p>
            </div>
          </div>
          <div className={`rounded-2xl border divide-y divide-black/[0.06] dark:divide-white/[0.06] ${cardBg}`}>
            {CHROME_INTERNAL_URL_DIRECTORY.map((item) => (
              <div key={item.url} className="px-5 py-3 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(item.url)}
                  className={`text-xs font-mono font-semibold hover:underline cursor-pointer ${accentBlue}`}
                >
                  {item.label}
                </button>
                <span className={`text-xs ${subtleText}`}>{item.description}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 6. chrome://settings (default internal route)
  const navItems: { id: typeof settingsSection; label: string; icon: React.ReactNode }[] = [
    { id: 'privacy', label: 'Privacy and security', icon: <ShieldCheck size={16} /> },
    { id: 'search', label: 'Search engine', icon: <Search size={16} /> },
    { id: 'appearance', label: 'Appearance', icon: <Home size={16} /> },
    { id: 'proxy', label: 'Linwize Tunnel', icon: <Globe size={16} /> },
    { id: 'about', label: 'About Chrome', icon: <Info size={16} /> },
  ];

  return (
    <div className={`min-h-full w-full flex ${surfaceBg} select-text`}>
      <aside
        className={`w-60 shrink-0 p-4 border-r hidden sm:flex flex-col gap-1 ${
          isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2.5 px-3 py-2 mb-3">
          <Settings size={20} className={accentBlue} />
          <h1 className="text-[18px] font-medium">Settings</h1>
        </div>
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSettingsSection(item.id)}
            className={`px-3 py-2 rounded-full text-xs font-medium flex items-center gap-2.5 text-left cursor-pointer ${
              settingsSection === item.id
                ? isDark
                  ? 'bg-[#8ab4f8]/15 text-[#8ab4f8]'
                  : 'bg-[#d3e3fd] text-[#041e49]'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </aside>

      <div className="flex-1 p-5 sm:p-8 overflow-y-auto flex flex-col items-center">
        <div className="w-full max-w-2xl flex flex-col gap-5">
          <div className="flex sm:hidden flex-col gap-2.5 pb-1">
            <div className="flex items-center gap-2">
              <Settings size={18} className={accentBlue} />
              <h2 className="text-base font-semibold">Settings</h2>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSettingsSection(item.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    settingsSection === item.id
                      ? isDark
                        ? 'bg-[#8ab4f8]/15 text-[#8ab4f8]'
                        : 'bg-[#d3e3fd] text-[#041e49]'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
          {settingsSection === 'about' ? (
            <div className={`p-6 rounded-2xl border shadow-2xs flex flex-col gap-4 ${cardBg}`}>
              <div className="flex items-center gap-4">
                <ChromeIcon size={40} />
                <div>
                  <h2 className="text-base font-semibold">Google Chrome</h2>
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">
                    <Check size={14} />
                    <span>Chrome is up to date</span>
                  </div>
                  <div className={`text-[11px] mt-1 ${subtleText}`}>
                    Version 131.0.6778.109 (Official Build) (64-bit)
                  </div>
                </div>
              </div>
              <div className={`text-[11px] pt-3 border-t border-inherit ${subtleText}`}>
                Google Chrome · Linwize Proxy Rewrite Engine v5.2 (Gzip/Brotli Compression · Ad Shield · Split View · Memory Saver)
              </div>
            </div>
          ) : settingsSection === 'proxy' ? (
            <div className="flex flex-col gap-4">
              {/* Companion Proxy Server & GitHub Pages Connection Card */}
              <div
                data-testid="chrome-proxy-backend-card"
                className={`p-5 rounded-[8px] border shadow-xs flex flex-col gap-3.5 ${cardBg}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Link2 size={16} className={accentBlue} />
                    <span>Proxy Server Connection (GitHub Pages &amp; Chromebook)</span>
                  </div>
                  {(() => {
                    const connState = getBackendConnectionState();
                    const staticFallback = isStaticHostingWithoutBackend();
                    const activeBase = getConfiguredBackendBaseUrl();
                    const label = staticFallback
                      ? 'Chromebook Direct Mode'
                      : connState === 'waking'
                      ? 'Waking Server…'
                      : activeBase
                      ? 'Connected (Remote Proxy)'
                      : 'Connected (Same-Origin)';
                    const tone = staticFallback
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                      : connState === 'waking'
                      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
                    return (
                      <span className={`px-2.5 py-0.5 rounded-[4px] text-[11px] font-medium border ${tone}`}>
                        {label}
                      </span>
                    );
                  })()}
                </div>

                <p className={`text-xs leading-relaxed ${subtleText}`}>
                  When hosted on GitHub Pages, Chrome routes full websites (YouTube, GitHub, CrazyGames, etc.) through your companion Node proxy server. If a school Chromebook blocks that server, Chrome switches to Chromebook Direct Mode automatically.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void testProxyBackendUrl(backendUrlInput);
                  }}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <input
                    type="text"
                    inputMode="url"
                    value={backendUrlInput}
                    onChange={(e) => setBackendUrlInput(e.target.value)}
                    placeholder={DEFAULT_STATIC_HOST_BACKEND_URL}
                    aria-label="Companion proxy backend URL"
                    className="flex-1 px-3 py-2 rounded-[6px] border border-black/15 dark:border-white/15 bg-white dark:bg-[#292a2d] text-xs outline-none focus:border-[#1a73e8]"
                  />
                  <button
                    type="submit"
                    disabled={backendTestStatus.kind === 'testing'}
                    className="px-4 py-2 rounded-[6px] bg-[#1a73e8] hover:bg-[#1765cc] disabled:opacity-60 text-white text-xs font-medium cursor-pointer transition shrink-0"
                  >
                    {backendTestStatus.kind === 'testing' ? 'Testing…' : 'Save & Test'}
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setBackendUrlInput(DEFAULT_STATIC_HOST_BACKEND_URL);
                      void testProxyBackendUrl(DEFAULT_STATIC_HOST_BACKEND_URL);
                    }}
                    className="px-3 py-1.5 rounded-[6px] border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 font-medium cursor-pointer transition"
                  >
                    Use Default ({DEFAULT_STATIC_HOST_BACKEND_URL.replace(/^https?:\/\//, '')})
                  </button>

                  {isStaticHostingWithoutBackend() ? (
                    <button
                      type="button"
                      onClick={() => {
                        resetRuntimeBackendUnavailable();
                        void testProxyBackendUrl(backendUrlInput || DEFAULT_STATIC_HOST_BACKEND_URL);
                      }}
                      className="px-3 py-1.5 rounded-[6px] border border-[#1a73e8]/35 bg-[#1a73e8]/10 text-[#1a73e8] dark:text-[#8ab4f8] font-medium cursor-pointer transition"
                    >
                      Reconnect Proxy Server
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        markRuntimeBackendUnavailable();
                        setBackendTestStatus({
                          kind: 'idle',
                          message: 'Switched to Chromebook Direct Mode (no proxy server required).',
                        });
                      }}
                      className="px-3 py-1.5 rounded-[6px] border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 font-medium cursor-pointer transition"
                    >
                      Switch to Chromebook Direct Mode
                    </button>
                  )}
                </div>

                {backendTestStatus.message && (
                  <div
                    className={`text-xs px-3 py-2 rounded-[6px] border ${
                      backendTestStatus.kind === 'ok'
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                        : backendTestStatus.kind === 'error'
                        ? 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-200'
                        : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/10 dark:border-white/10'
                    }`}
                  >
                    {backendTestStatus.message}
                  </div>
                )}
              </div>

              <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-4 ${cardBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Globe size={16} className={accentBlue} />
                    <span>Linwize Proxy &amp; Tunnel Engine</span>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    {blockedAdsCount} ads/trackers blocked
                  </span>
                </div>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Ad &amp; Tracker Shield (block ad networks &amp; telemetry)</span>
                <input
                  type="checkbox"
                  checked={adBlockerEnabled}
                  onChange={(e) => onToggleAdBlocker?.(e.target.checked)}
                  className="accent-[#1a73e8] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Force Dark Reader on proxied websites</span>
                <input
                  type="checkbox"
                  checked={forceDarkReader}
                  onChange={(e) => onToggleForceDarkReader?.(e.target.checked)}
                  className="accent-[#1a73e8] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span>Strip outbound Referer header on non-media sites</span>
                <input
                  type="checkbox"
                  checked={stripReferer}
                  onChange={(e) => onToggleStripReferer?.(e.target.checked)}
                  className="accent-[#1a73e8] w-4 h-4"
                />
              </label>

              <div>
                <label className="text-xs font-medium block mb-1.5">Browser User-Agent Profile</label>
                <select
                  aria-label="Browser User-Agent Profile"
                  value={userAgentPreset}
                  onChange={(e) => onChangeUserAgentPreset?.(e.target.value as UserAgentPreset)}
                  className="w-full p-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#292a2d] text-xs outline-none"
                >
                  {USER_AGENT_PRESETS.map((ua) => (
                    <option key={ua.id} value={ua.id}>
                      {ua.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium block mb-1.5">Tab Cloak Preset (Ctrl+Shift+X panic cloak)</label>
                <select
                  aria-label="Tab Cloak Preset"
                  value={cloakPresetId}
                  onChange={(e) => onChangeCloakPreset(e.target.value as TabCloakPreset['id'])}
                  className="w-full p-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#292a2d] text-xs outline-none"
                >
                  {TAB_CLOAK_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              </div>
            </div>
          ) : (
            <>
              {(settingsSection === 'privacy') && (
                <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-4 ${cardBg}`}>
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Cookie size={16} className={accentBlue} />
                    <span>Privacy, cookies, and site data</span>
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1.5">Cookies and site data policy</label>
                    <select
                      aria-label="Cookies and Site Data Policy"
                      data-testid="chrome-cookie-policy-select"
                      value={cookiePolicy}
                      onChange={(e) => onChangeCookiePolicy(e.target.value as CookiePolicy)}
                      className="w-full p-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#292a2d] text-xs outline-none"
                    >
                      <option value="all">Allow all cookies (Recommended)</option>
                      <option value="block-third-party">Block third-party cookies</option>
                      <option value="block-all">Block all cookies</option>
                    </select>
                  </div>

                  <div>
                    <div className="text-xs font-medium mb-1.5">
                      Stored site cookies ({totalCookieCount})
                    </div>
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-black/[0.08] dark:border-white/[0.1] divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                      {cookieDomains.length === 0 ? (
                        <div className={`px-3 py-2.5 text-xs ${subtleText}`}>
                          No active site cookies stored
                        </div>
                      ) : (
                        cookieDomains.map((dom) => (
                          <div key={dom.domain} className="flex items-center justify-between px-3 py-2 text-xs">
                            <span className="font-medium truncate">
                              {dom.domain}{' '}
                              <span className={subtleText}>({dom.count})</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteDomainCookies(dom.domain)}
                              className="p-1 rounded-full hover:bg-red-500/15 text-neutral-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await onClearAllCookiesAndHistory();
                        setClearedNote(true);
                        window.setTimeout(() => setClearedNote(false), 2600);
                      }}
                      className="px-4 py-1.5 rounded-full bg-red-500/12 text-red-600 dark:text-red-400 hover:bg-red-500/20 text-xs font-medium cursor-pointer"
                    >
                      Delete browsing data
                    </button>
                    {clearedNote && (
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                        Browsing data cleared
                      </span>
                    )}
                  </div>
                </div>
              )}

              {(settingsSection === 'privacy' || settingsSection === 'search') && (
                <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-3 ${cardBg}`}>
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Search size={16} className={accentBlue} />
                    <span>Search engine</span>
                  </div>
                  <select
                    aria-label="Default Search Engine"
                    value={searchEngine}
                    onChange={(e) => onChangeSearchEngine(e.target.value as SearchEngineId)}
                    className="w-full p-2 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#292a2d] text-xs outline-none"
                  >
                    {SEARCH_ENGINE_OPTIONS.map((se) => (
                      <option key={se.id} value={se.id}>
                        {se.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(settingsSection === 'privacy' || settingsSection === 'appearance') && (
                <>
                  <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-3 ${cardBg}`}>
                    <div className="font-semibold text-sm">Appearance</div>
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span>Show bookmarks bar</span>
                      <input
                        type="checkbox"
                        checked={showBookmarksBar}
                        onChange={(e) => onToggleBookmarksBar(e.target.checked)}
                        className="accent-[#1a73e8] w-4 h-4"
                      />
                    </label>
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span>Show home button</span>
                      <input
                        type="checkbox"
                        checked={showHomeButton}
                        onChange={(e) => onToggleHomeButton(e.target.checked)}
                        className="accent-[#1a73e8] w-4 h-4"
                      />
                    </label>
                  </div>

                  <div className={`p-5 rounded-2xl border shadow-2xs flex flex-col gap-3 ${cardBg}`}>
                    <div className="font-semibold text-sm">On startup</div>
                    <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                      <input
                        type="radio"
                        name="chrome-startup-mode"
                        checked={startupMode === 'newtab'}
                        onChange={() => onChangeStartupMode?.('newtab')}
                        className="accent-[#1a73e8]"
                      />
                      <span>Open the New Tab page</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                      <input
                        type="radio"
                        name="chrome-startup-mode"
                        checked={startupMode === 'continue'}
                        onChange={() => onChangeStartupMode?.('continue')}
                        className="accent-[#1a73e8]"
                      />
                      <span>Continue where you left off (restore open tabs)</span>
                    </label>
                  </div>
                </>
              )}

              <div className={`p-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between gap-2 flex-wrap`}>
                <span>Linwize Proxy Engine Active — Gzip compression, cookies, YouTube &amp; subresources enabled.</span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('chrome://passwords', 'Password Manager')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Passwords
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('chrome://version', 'About Version')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Version
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('chrome://extensions', 'Extensions')}
                    className="flex items-center gap-1 font-semibold underline cursor-pointer"
                  >
                    <span>Extensions</span>
                    <ExternalLink size={12} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
