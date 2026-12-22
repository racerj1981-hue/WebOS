/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Star,
  ShieldCheck,
  Plus,
  X,
  Search,
  Globe,
  BookOpen,
  Gamepad2,
  Code,
  MoreVertical,
  Download,
  History,
  Settings,
  Terminal,
  Printer,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Volume2,
  VolumeX,
  Folder,
  SlidersHorizontal,
  Puzzle,
  PanelRight,
  RotateCcw,
  Cookie,
  Trash2,
  Check,
  User,
  Maximize2,
  Clock,
  Bookmark,
  Layers,
  FlaskConical,
  Info,
  Pencil,
  Columns2,
  Cpu,
  Moon,
  AlertTriangle,
  Calculator,
  Sparkles,
  ArrowLeftRight,
  MonitorDown,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Share2,
  QrCode,
  Music,
  Play,
  Pause,
  KeyRound,
  Link2,
  Languages,
  PictureInPicture2,
  Crown,
  Command,
  Gauge,
  PanelLeft,
  Lock,
} from 'lucide-react';

import { ChromeIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';
import { GoogleHome, renderSiteFavicon } from './browser/GoogleHome';
import { GoogleSearchResults } from './browser/GoogleSearchResults';
import { WikipediaViewer } from './browser/WikipediaViewer';
import { UnblockedGames } from './browser/UnblockedGames';
import {
  ChromeDevTools,
  type DevToolsConsoleEntry,
  type DevToolsNetworkEvent,
  type InspectedElementInfo,
} from './browser/ChromeDevTools';
import { ChromeTaskManagerModal } from './browser/ChromeTaskManagerModal';
import { UnblockedWebReader, WebReaderViewMode } from './browser/UnblockedWebReader';
import { shouldKeepWebTabMounted } from '../../utils/performanceProfile';
import {
  BROWSER_RENDER_ENGINES,
  BrowserRenderEngine,
  isDirectFrameBlockedHost,
  resolveSafeRenderEngine,
  sanitizeContextMenuPayload,
  type SanitizedWebContextMenu,
} from '../../utils/siteCompatibility';
import {
  ChromeInternalPages,
  ChromeBookmarkEntry,
  ChromeDownloadEntry,
  ChromeHistoryEntry,
  ChromeReadingEntry,
} from './browser/ChromeInternalPages';
import type { CookieDomainSummary, CookiePolicy } from '../../utils/browserCookies';
import {
  BrowserTabState,
  BrowserTabGroup,
  TabGroupColor,
  TAB_GROUP_COLORS,
  SearchEngineId,
  TabCloakPreset,
  TAB_CLOAK_PRESETS,
  resolveBrowserDestination,
  pushTabNavigation,
  upgradeFallbackTabsForLiveProxy,
  downgradeWebTabsForClientFallback,
  stepTabHistory,
  buildDownloadFilename,
  buildYouTubeSearchUrl,
  unwrapLinwizeProxyUrl,
  getCanonicalOmniboxUrl,
  formatOmniboxFullDisplayParts,
} from '../../utils/browserNavigation';
import {
  USER_AGENT_PRESETS,
  DEVICE_EMULATION_PRESETS,
  CLOAK_FAVICON_DATA_URLS,
  evaluateOmniboxBangOrMath,
  computeLiveTabIdsToKeepMounted,
  type UserAgentPreset,
  type DeviceEmulationId,
} from '../../utils/linwizeFeatures';
import {
  clearManualDirectMode,
  decideBackendProbeTransition,
  getBackendConnectionState,
  getConfiguredBackendBaseUrl,
  getProxyFrameTargetOrigin,
  isExplicitStaticModeQuery,
  isManualDirectMode,
  isStaticHostingWithoutBackend,
  isTrustedProxyMessageOrigin,
  markManualDirectMode,
  markRuntimeBackendUnavailable,
  resetRuntimeBackendUnavailable,
  resolveBackendUrl,
  resolveStealthBackendUrl,
  resolveFaviconUrl,
  setBackendConnectionState,
  subscribeBackendAvailability,
} from '../../utils/githubHosting';
import { encodeStealthProxyUrl } from '../../utils/stealthTransport';
import { fetchServerlessSuggestions } from '../../utils/serverlessWeb';
import {
  isDownloadableUrl,
  extractFilenameFromHeadersOrUrl,
  parseDownloadedPackage,
  serializeDownloadFileContent,
  formatFileSize,
  installCustomApp,
  type CustomInstalledApp,
} from '../../utils/downloadedApps';
import {
  DEFAULT_CHROME_FLAGS,
  DEFAULT_EXTENSION_STATE,
  DEFAULT_PRINT_OPTIONS,
  DEFAULT_SAVED_PASSWORDS,
  buildPrintableDocumentHtml,
  buildQrSvgString,
  encodeQrMatrix,
  extractOriginKey,
  getSitePermissions,
  getZoomForUrl,
  loadPersistedChromeProfile,
  resetSitePermissions,
  resetZoomForUrl,
  savePersistedChromeProfile,
  stepZoomForUrl,
  updateSitePermissions,
  type ChromeExtensionToggleState,
  type ChromeFlagValue,
  type ChromeStartupMode,
  type PrintDocumentOptions,
  type SavedPasswordEntry,
  type SitePermissionEntry,
} from '../../utils/chromeUpgrades';
import {
  GUEST_CHROME_PROFILE,
  createChromeProfile,
  evaluateUnitConversion,
  exportBookmarksToNetscapeHtml,
  getProfileStorageKey,
  getProfileTheme,
  importBookmarksFromNetscapeHtml,
  loadActiveProfileId,
  loadChromeProfiles,
  parseOmniboxColorPreview,
  parseOmniboxScope,
  saveActiveProfileId,
  saveChromeProfiles,
  type ChromeProfileMeta,
} from '../../utils/chromeAdvanced';
import {
  ChromeAutofillPopover,
  ChromePipMiniWindow,
  ChromeProfileSwitcherPopover,
  ChromeTabGroupEditorPopover,
  ChromeTabHoverCard,
  ChromeTranslatePopover,
  type PendingPasswordCapture,
  type TranslateTabState,
} from './browser/ChromeAdvancedPopovers';
import {
  ChromeCommandPalette,
  ChromeMediaSpeedPopover,
  ChromePageNotesPanel,
  ChromePerformanceHudBar,
  ChromeVerticalTabsSidebar,
} from './browser/ChromePowerOverlay';
import {
  buildWorkspaceFromTabs,
  clampMediaPlaybackRate,
  loadPageNotes,
  loadSavedWorkspaces,
  savePageNotesToStorage,
  saveWorkspacesToStorage,
  upsertPageNote,
  type ChromeCommandItem,
  type ChromePageNote,
  type ChromeWorkspace,
} from '../../utils/chromePowerSuite';

type Tab = BrowserTabState;

interface ClosedTabEntry {
  title: string;
  url: string;
  type: Tab['type'];
}

const BOOKMARKS_STORAGE_KEY = 'linwize_chrome_bookmarks_v2';
const READING_STORAGE_KEY = 'linwize_chrome_reading_v1';

const DEFAULT_BOOKMARKS: ChromeBookmarkEntry[] = [
  { id: 'bm-1', name: 'Google', url: 'https://www.google.com/', icon: '' },
  { id: 'bm-2', name: 'YouTube', url: 'https://www.youtube.com', icon: '' },
  { id: 'bm-3', name: 'Poki', url: 'https://poki.com', icon: '' },
  { id: 'bm-4', name: 'CrazyGames', url: 'https://www.crazygames.com', icon: '' },
  { id: 'bm-5', name: 'Wikipedia', url: 'https://en.wikipedia.org', icon: '' },
  { id: 'bm-6', name: 'GitHub', url: 'https://github.com', icon: '' },
  { id: 'bm-7', name: 'Hacker News', url: 'https://news.ycombinator.com', icon: '' },
  { id: 'bm-8', name: 'DuckDuckGo', url: 'https://duckduckgo.com', icon: '' },
];

const DEFAULT_READING_LIST: ChromeReadingEntry[] = [
  {
    id: 'rl-1',
    title: 'GitHub Trending Repositories',
    url: 'https://github.com/trending',
    read: false,
  },
  {
    id: 'rl-2',
    title: 'Wikipedia: Fluent Design System',
    url: 'https://en.wikipedia.org/wiki/Fluent_Design_System',
    read: false,
  },
];

const ChromeSpinnerSvg: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    className="animate-spin shrink-0 text-[#1a73e8] dark:text-[#8ab4f8]"
    aria-hidden="true"
  >
    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
    <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const BrowserApp: React.FC<{
  isDark?: boolean;
  initialUrl?: string;
  suspendBackgroundTabs?: boolean;
  isWindowMinimized?: boolean;
  onCloseWindow?: () => void;
  onSaveDownloadToFs?: (fileName: string, content: string) => void;
  onOpenDownloadedFile?: (fileName: string) => void;
  onOpenDownloadsFolder?: () => void;
  onLaunchCustomApp?: (app: CustomInstalledApp) => void;
}> = ({
  isDark = false,
  initialUrl,
  suspendBackgroundTabs = false,
  isWindowMinimized = false,
  onCloseWindow,
  onSaveDownloadToFs,
  onOpenDownloadedFile,
  onOpenDownloadsFolder,
  onLaunchCustomApp,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;

  const [profiles, setProfiles] = useState<ChromeProfileMeta[]>(() => loadChromeProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string>(() => loadActiveProfileId());
  const activeProfile: ChromeProfileMeta =
    activeProfileId === 'guest'
      ? GUEST_CHROME_PROFILE
      : profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const activeProfileTheme = getProfileTheme(activeProfile.themeId);

  const initialProfileRef = useRef<ReturnType<typeof loadPersistedChromeProfile> | null>(null);
  if (initialProfileRef.current === null) {
    initialProfileRef.current = loadPersistedChromeProfile(getProfileStorageKey(activeProfileId));
  }
  const initialProfile = initialProfileRef.current;

  const [startupMode, setStartupMode] = useState<ChromeStartupMode>(
    initialProfile.startupMode ?? 'continue'
  );

  const [tabs, setTabs] = useState<Tab[]>(() => {
    if (
      !initialUrl &&
      (initialProfile.startupMode ?? 'continue') === 'continue' &&
      Array.isArray(initialProfile.savedTabs) &&
      initialProfile.savedTabs.length > 0
    ) {
      return initialProfile.savedTabs;
    }
    const resolved = resolveBrowserDestination(initialUrl || 'chrome://newtab') || {
      url: 'chrome://newtab',
      title: 'New Tab',
      type: 'home' as const,
    };
    return [
      {
        id: 'tab-1',
        title: resolved.type === 'home' && !initialUrl ? 'New Tab' : resolved.title,
        url: resolved.url,
        type: resolved.type,
        searchQuery: resolved.searchQuery,
        historyStack: [resolved.url],
        historyIndex: 0,
      },
    ];
  });

  const [activeTabId, setActiveTabId] = useState<string>(() => {
    if (
      !initialUrl &&
      (initialProfile.startupMode ?? 'continue') === 'continue' &&
      initialProfile.activeTabId &&
      initialProfile.savedTabs?.some((t) => t.id === initialProfile.activeTabId)
    ) {
      return initialProfile.activeTabId;
    }
    return 'tab-1';
  });
  const [loadingTabIds, setLoadingTabIds] = useState<Record<string, boolean>>({});
  const [recentlyClosedTabs, setRecentlyClosedTabs] = useState<ClosedTabEntry[]>(() =>
    Array.isArray(initialProfile.recentlyClosedTabs)
      ? initialProfile.recentlyClosedTabs.map((c) => ({
          title: c.title,
          url: c.url,
          type: resolveBrowserDestination(c.url)?.type || 'web',
        }))
      : []
  );
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<string | null>(null);
  const [inputUrl, setInputUrl] = useState<string>(() => {
    if (
      !initialUrl &&
      (initialProfile.startupMode ?? 'continue') === 'continue' &&
      Array.isArray(initialProfile.savedTabs) &&
      initialProfile.savedTabs.length > 0
    ) {
      const active =
        initialProfile.savedTabs.find((t) => t.id === initialProfile.activeTabId) ||
        initialProfile.savedTabs[0];
      return active.type === 'home' ? '' : active.url;
    }
    const resolved = resolveBrowserDestination(initialUrl || 'chrome://newtab');
    return resolved?.type === 'home' && !initialUrl ? '' : resolved?.url || '';
  });
  const [protocolBanner, setProtocolBanner] = useState<{
    protocolUrl: string;
    appName: string;
    launchUrl: string;
  } | null>(null);
  const [justInstalledAppName, setJustInstalledAppName] = useState<string | null>(null);

  const [bookmarks, setBookmarks] = useState<ChromeBookmarkEntry[]>(() => {
    try {
      const saved = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((entry: ChromeBookmarkEntry) => {
            const lowerUrl = String(entry?.url || '').toLowerCase();
            if (lowerUrl === 'chrome://code/editor') {
              return { ...entry, name: 'VS Code', url: 'https://vscode.dev' };
            }
            if (lowerUrl === 'chrome://games/2048' || lowerUrl === 'chrome://2048') {
              return { ...entry, name: 'Poki', url: 'https://poki.com' };
            }
            return entry;
          });
        }
      }
    } catch {}
    return DEFAULT_BOOKMARKS;
  });

  const [readingList, setReadingList] = useState<ChromeReadingEntry[]>(() => {
    try {
      const saved = localStorage.getItem(READING_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return DEFAULT_READING_LIST;
  });

  const [liveSuggestions, setLiveSuggestions] = useState<string[]>([]);
  const [showBookmarksBar, setShowBookmarksBar] = useState<boolean>(
    initialProfile.showBookmarksBar ?? true
  );
  const [showHomeButton, setShowHomeButton] = useState<boolean>(
    initialProfile.showHomeButton ?? true
  );
  const [isIncognito, setIsIncognito] = useState<boolean>(false);
  const [zoomByOrigin, setZoomByOrigin] = useState<Record<string, number>>(
    initialProfile.zoomByOrigin ?? {}
  );
  const [sitePermissions, setSitePermissions] = useState<Record<string, SitePermissionEntry>>(
    initialProfile.sitePermissions ?? {}
  );
  const [flagsState, setFlagsState] = useState<Record<string, ChromeFlagValue>>(
    initialProfile.flags ?? DEFAULT_CHROME_FLAGS
  );
  const [extensionState, setExtensionState] = useState<ChromeExtensionToggleState>(
    initialProfile.extensions ?? DEFAULT_EXTENSION_STATE
  );
  const [savedPasswords, setSavedPasswords] = useState<SavedPasswordEntry[]>(
    initialProfile.savedPasswords ?? DEFAULT_SAVED_PASSWORDS
  );
  const [reloadKeyByTab, setReloadKeyByTab] = useState<Record<string, number>>({});

  // Chrome & Linwize features state
  const [searchEngine, setSearchEngine] = useState<SearchEngineId>(() => {
    try {
      if (localStorage.getItem('linwize_ddg_default_migrated_v1')) {
        localStorage.removeItem('linwize_ddg_default_migrated_v1');
        return 'Google';
      }
    } catch {}
    return initialProfile.searchEngine ?? 'Google';
  });
  const [cloakPresetId, setCloakPresetId] = useState<TabCloakPreset['id']>(() => {
    try {
      const saved = localStorage.getItem('win11_tab_cloak_v1') as TabCloakPreset['id'] | null;
      if (saved && TAB_CLOAK_PRESETS.some((p) => p.id === saved)) {
        return saved;
      }
    } catch {}
    return 'off';
  });
  const [quickProxyUrl, setQuickProxyUrl] = useState<string>('');
  const [tabSearchQuery, setTabSearchQuery] = useState<string>('');
  const [showTabSearchPopover, setShowTabSearchPopover] = useState<boolean>(false);
  const [showExtensionsPopover, setShowExtensionsPopover] = useState<boolean>(false);
  const [showDownloadsPopover, setShowDownloadsPopover] = useState<boolean>(false);
  const [showMediaHubPopover, setShowMediaHubPopover] = useState<boolean>(false);
  const [showSharePopover, setShowSharePopover] = useState<boolean>(false);
  const [shareCopied, setShareCopied] = useState<boolean>(false);
  const [showTranslatePopover, setShowTranslatePopover] = useState<boolean>(false);
  const [translateByTab, setTranslateByTab] = useState<Record<string, TranslateTabState>>({});
  const [showAutofillPopover, setShowAutofillPopover] = useState<boolean>(false);
  const [pendingPasswordCapture, setPendingPasswordCapture] = useState<PendingPasswordCapture | null>(null);
  const [autofillFeedback, setAutofillFeedback] = useState<string | null>(null);
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Record<string, boolean>>({});
  const [groupEditor, setGroupEditor] = useState<{
    x: number;
    y: number;
    groupId: string;
    title: string;
    color: TabGroupColor;
  } | null>(null);
  const [hoveredTabCard, setHoveredTabCard] = useState<{
    tabId: string;
    left: number;
    top: number;
  } | null>(null);
  const tabHoverTimerRef = useRef<number | null>(null);
  const [pipTabId, setPipTabId] = useState<string | null>(null);
  const [printOptions, setPrintOptions] = useState<PrintDocumentOptions>(DEFAULT_PRINT_OPTIONS);
  const [showProfilePopover, setShowProfilePopover] = useState<boolean>(false);
  const [showBookmarkEditor, setShowBookmarkEditor] = useState<boolean>(false);
  const [bookmarkEditName, setBookmarkEditName] = useState<string>('');
  const [bookmarkContextMenu, setBookmarkContextMenu] = useState<{
    x: number;
    y: number;
    bookmark: ChromeBookmarkEntry;
  } | null>(null);
  const [bookmarkModalEdit, setBookmarkModalEdit] = useState<ChromeBookmarkEntry | null>(null);

  const [viewModes, setViewModes] = useState<Record<string, WebReaderViewMode>>({});
  const [showSidePanel, setShowSidePanel] = useState<boolean>(false);
  const [sidePanelTab, setSidePanelTab] = useState<'bookmarks' | 'reading' | 'history' | 'notes'>('bookmarks');
  const [sidePanelFilter, setSidePanelFilter] = useState<string>('');

  // Chrome Power Suite State (100% Free & Unlocked)
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [verticalTabsMode, setVerticalTabsMode] = useState<boolean>(false);
  const [showPerformanceHud, setShowPerformanceHud] = useState<boolean>(false);
  const [showMediaSpeedPopover, setShowMediaSpeedPopover] = useState<boolean>(false);
  const [mediaPlaybackRate, setMediaPlaybackRate] = useState<number>(1);
  const [cinemaDimmer, setCinemaDimmer] = useState<boolean>(false);
  const [workspaces, setWorkspaces] = useState<ChromeWorkspace[]>(() => loadSavedWorkspaces());
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [pageNotes, setPageNotes] = useState<ChromePageNote[]>(() => loadPageNotes());

  // Menus & Modals
  const [showChromeMenu, setShowChromeMenu] = useState<boolean>(false);
  const [chromeMenuSub, setChromeMenuSub] = useState<'none' | 'bookmarks' | 'tools' | 'share'>('none');
  const [showSecurityModal, setShowSecurityModal] = useState<boolean>(false);
  const [showEngineMenu, setShowEngineMenu] = useState<boolean>(false);
  const [isMinimizedSettled, setIsMinimizedSettled] = useState<boolean>(isWindowMinimized);

  // Wait until the 205ms Windows 11 minimize flight finishes before sleeping Chrome's web iframes
  useEffect(() => {
    if (!isWindowMinimized) {
      setIsMinimizedSettled(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsMinimizedSettled(true);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [isWindowMinimized]);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [showFindInPage, setShowFindInPage] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>('');
  const [findCount, setFindCount] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [showDevTools, setShowDevTools] = useState<boolean>(false);
  const [devToolsDock, setDevToolsDock] = useState<'bottom' | 'right'>('bottom');
  const [deviceEmulation, setDeviceEmulation] = useState<DeviceEmulationId>('responsive');
  const [inspectMode, setInspectMode] = useState<boolean>(false);
  const [inspectedElement, setInspectedElement] = useState<InspectedElementInfo | null>(null);
  const [iframeConsoleLogs, setIframeConsoleLogs] = useState<DevToolsConsoleEntry[]>([]);
  const [iframeNetworkEvents, setIframeNetworkEvents] = useState<DevToolsNetworkEvent[]>([]);
  const [showTaskManager, setShowTaskManager] = useState<boolean>(false);
  const [hoverLinkUrl, setHoverLinkUrl] = useState<string>('');
  const [historyDropdownDir, setHistoryDropdownDir] = useState<'back' | 'forward' | null>(null);

  // Split-Screen Dual Pane + Memory Saver Live Multi-Tab State
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [splitRatio, setSplitRatio] = useState<number>(50);
  const [mruTabOrder, setMruTabOrder] = useState<string[]>(['tab-1']);
  const [sleepingTabIds, setSleepingTabIds] = useState<Set<string>>(() => new Set());

  // Linwize Proxy Engine v5 Runtime State (synced with /api/linwize-config)
  const [adBlockerEnabled, setAdBlockerEnabled] = useState<boolean>(true);
  const [blockedAdsCount, setBlockedAdsCount] = useState<number>(0);
  const [recentBlockedDomains, setRecentBlockedDomains] = useState<string[]>([]);
  const [userAgentPreset, setUserAgentPreset] = useState<UserAgentPreset>('chrome-desktop');
  const [stripReferer, setStripReferer] = useState<boolean>(false);
  const [forceDarkReader, setForceDarkReader] = useState<boolean>(false);

  const [isOmniboxFocused, setIsOmniboxFocused] = useState<boolean>(false);
  const [omniboxActiveIdx, setOmniboxActiveIdx] = useState<number>(-1);
  const [cookiePolicy, setCookiePolicy] = useState<CookiePolicy>('all');
  const [siteCookieCount, setSiteCookieCount] = useState<number>(0);
  const [totalCookieCount, setTotalCookieCount] = useState<number>(0);
  const [cookieDomains, setCookieDomains] = useState<CookieDomainSummary[]>([]);

  // Tab Context Menu & Proxied Web Page Context Menu
  const [tabContextMenu, setTabContextMenu] = useState<{ x: number; y: number; tabId: string } | null>(null);
  const [webContextMenu, setWebContextMenu] = useState<(SanitizedWebContextMenu & { tabId: string }) | null>(null);
  const [groupSubmenuOpen, setGroupSubmenuOpen] = useState<boolean>(false);
  const [newGroupName, setNewGroupName] = useState<string>('Work');

  const browserRootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const omniboxRef = useRef<HTMLInputElement>(null);
  const tabIframesRef = useRef<Map<string, HTMLIFrameElement>>(new Map());
  const isOmniboxFocusedRef = useRef<boolean>(false);
  isOmniboxFocusedRef.current = isOmniboxFocused;
  const omniboxPointerGestureRef = useRef<{
    active: boolean;
    startX: number;
    wasUnfocused: boolean;
    dragged: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {}
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(READING_STORAGE_KEY, JSON.stringify(readingList));
    } catch {}
  }, [readingList]);

  useEffect(() => {
    setOmniboxActiveIdx(-1);
    if (!isOmniboxFocused) {
      setLiveSuggestions([]);
      return;
    }
    const q = inputUrl.trim();
    if (!q || q.length < 2 || /^https?:\/\//i.test(q) || /^chrome:\/\//i.test(q)) {
      setLiveSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      if (isStaticHostingWithoutBackend()) {
        fetchServerlessSuggestions(q)
          .then((list) => {
            if (active) setLiveSuggestions(list);
          })
          .catch(() => {});
        return;
      }
      fetch(resolveStealthBackendUrl(`/api/suggest?q=${encodeURIComponent(q)}`))
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((data) => {
          if (active && Array.isArray(data?.suggestions)) {
            setLiveSuggestions(data.suggestions.slice(0, 6).map(String));
          }
        })
        .catch(() => {});
    }, 160);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [inputUrl, isOmniboxFocused]);

  // History & Downloads State (persisted in Chrome profile)
  const [historyLog, setHistoryLog] = useState<ChromeHistoryEntry[]>(() =>
    Array.isArray(initialProfile.historyLog) && initialProfile.historyLog.length > 0
      ? initialProfile.historyLog
      : [{ id: 'hist-1', title: 'Google', url: 'https://www.google.com', time: 'Just now' }]
  );

  const [downloads, setDownloads] = useState<ChromeDownloadEntry[]>(() =>
    Array.isArray(initialProfile.downloads) && initialProfile.downloads.length > 0
      ? initialProfile.downloads
      : [
          { id: 'dl-1', fileName: 'chrome_bookmarks_backup.html', size: '18 KB', progress: 100, completed: true, date: 'Today' },
        ]
  );

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const zoomLevel = getZoomForUrl(zoomByOrigin, activeTab.url);
  const activeSitePerms = getSitePermissions(sitePermissions, activeTab.url);
  const activeOriginKey = extractOriginKey(activeTab.url);
  const isTabCloakActive = cloakPresetId !== 'off';
  const activeCloakPreset = TAB_CLOAK_PRESETS.find((p) => p.id === cloakPresetId) || TAB_CLOAK_PRESETS[0];

  // Persist Chrome profile per active profile ID (never persists Incognito or Guest sessions).
  useEffect(() => {
    if (isIncognito || activeProfile.isGuest) return;
    const storageKey = getProfileStorageKey(activeProfile.id);
    const timer = window.setTimeout(() => {
      savePersistedChromeProfile(
        {
          version: 2,
          startupMode,
          searchEngine,
          showBookmarksBar,
          showHomeButton,
          zoomByOrigin,
          sitePermissions,
          historyLog,
          downloads,
          recentlyClosedTabs: recentlyClosedTabs.map((c) => ({
            title: c.title,
            url: c.url,
            closedAt: 'Earlier',
          })),
          savedTabs: tabs,
          activeTabId,
          flags: flagsState,
          extensions: extensionState,
          savedPasswords,
        },
        storageKey
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    isIncognito,
    activeProfile.id,
    activeProfile.isGuest,
    startupMode,
    searchEngine,
    showBookmarksBar,
    showHomeButton,
    zoomByOrigin,
    sitePermissions,
    historyLog,
    downloads,
    recentlyClosedTabs,
    tabs,
    activeTabId,
    flagsState,
    extensionState,
    savedPasswords,
  ]);

  const handleSwitchProfile = (target: ChromeProfileMeta) => {
    setActiveProfileId(target.id);
    if (!target.isGuest) {
      saveActiveProfileId(target.id);
    }
    setShowProfilePopover(false);
    const loaded = target.isGuest
      ? {}
      : loadPersistedChromeProfile(getProfileStorageKey(target.id));
    setStartupMode(loaded.startupMode ?? 'continue');
    setSearchEngine(loaded.searchEngine ?? 'Google');
    setShowBookmarksBar(loaded.showBookmarksBar ?? true);
    setShowHomeButton(loaded.showHomeButton ?? true);
    setZoomByOrigin(loaded.zoomByOrigin ?? {});
    setSitePermissions(loaded.sitePermissions ?? {});
    setFlagsState(loaded.flags ?? DEFAULT_CHROME_FLAGS);
    setExtensionState(loaded.extensions ?? DEFAULT_EXTENSION_STATE);
    setSavedPasswords(loaded.savedPasswords ?? DEFAULT_SAVED_PASSWORDS);
    if (Array.isArray(loaded.savedTabs) && loaded.savedTabs.length > 0) {
      setTabs(loaded.savedTabs);
      const nextActive =
        loaded.savedTabs.find((t) => t.id === loaded.activeTabId) || loaded.savedTabs[0];
      setActiveTabId(nextActive.id);
      setInputUrl(nextActive.type === 'home' ? '' : nextActive.url);
    } else {
      const freshTab: Tab = {
        id: `tab-${Date.now()}`,
        title: 'New Tab',
        url: 'chrome://newtab',
        type: 'home',
        historyStack: ['chrome://newtab'],
        historyIndex: 0,
      };
      setTabs([freshTab]);
      setActiveTabId(freshTab.id);
      setInputUrl('');
    }
    setSplitTabId(null);
    setPipTabId(null);
  };

  const handleCreateProfile = (name: string, themeId: string) => {
    const created = createChromeProfile(name, themeId);
    const nextList = [...profiles, created];
    setProfiles(nextList);
    saveChromeProfiles(nextList);
    handleSwitchProfile(created);
  };

  // Tab Cloak: persist selection & disguise host browser document.title & favicon from screen monitors
  useEffect(() => {
    try {
      localStorage.setItem('win11_tab_cloak_v1', cloakPresetId);
    } catch {}
    document.title = activeCloakPreset.pageTitle;
    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const originalHref = iconLink?.getAttribute('href') || '';
    const cloakFavicon = CLOAK_FAVICON_DATA_URLS[cloakPresetId];
    if (cloakFavicon) {
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        document.head.appendChild(iconLink);
      }
      iconLink.href = cloakFavicon;
    }
    return () => {
      document.title = 'Windows 11 Desktop';
      if (iconLink && originalHref) {
        iconLink.href = originalHref;
      }
    };
  }, [activeCloakPreset, cloakPresetId]);

  // Track MRU order & wake active/split tabs from Memory Saver automatically
  useEffect(() => {
    setMruTabOrder((prev) => [activeTabId, ...prev.filter((id) => id !== activeTabId)].slice(0, 24));
    setSleepingTabIds((prev) => {
      if (!prev.has(activeTabId) && (!splitTabId || !prev.has(splitTabId))) return prev;
      const next = new Set(prev);
      next.delete(activeTabId);
      if (splitTabId) next.delete(splitTabId);
      return next;
    });
    setHoverLinkUrl('');
  }, [activeTabId, splitTabId]);

  const [, setBackendStatusTick] = useState(0);
  const prevBackendConnStateRef = useRef(getBackendConnectionState());
  const wakeProbeInFlightRef = useRef(false);
  useEffect(() => {
    return subscribeBackendAvailability(() => {
      const nextState = getBackendConnectionState();
      const prevState = prevBackendConnStateRef.current;
      prevBackendConnStateRef.current = nextState;
      setBackendStatusTick((t) => t + 1);
      // When the live proxy server comes back online, restore Direct-mode tabs to Proxy and upgrade fallback search/wiki tabs
      if (nextState === 'ready' && prevState !== 'ready' && !isStaticHostingWithoutBackend()) {
        setViewModes((prev) => {
          let changed = false;
          const next: Record<string, WebReaderViewMode> = { ...prev };
          for (const [tabId, mode] of Object.entries(prev)) {
            if (mode === 'direct') {
              next[tabId] = 'proxy';
              changed = true;
            }
          }
          return changed ? next : prev;
        });
        setTabs((prev) => {
          const upgraded = upgradeFallbackTabsForLiveProxy(prev);
          return upgraded.changed ? upgraded.tabs : prev;
        });
      } else if (nextState === 'unavailable' && prevState !== 'unavailable') {
        // When the proxy server becomes unavailable (e.g. restricted school network), switch open search/wiki web tabs to built-in client views
        setTabs((prev) => {
          const downgraded = downgradeWebTabsForClientFallback(prev);
          return downgraded.changed ? downgraded.tabs : prev;
        });
      }
    });
  }, []);

  // Sync Linwize Proxy Engine v5 runtime config & patiently wake Render on GitHub Pages without dropping real Chrome mode
  const fetchLinwizeEngineConfig = async (options?: { forceProbe?: boolean; silent?: boolean }) => {
    const remoteBackend = getConfiguredBackendBaseUrl();
    if (!options?.forceProbe && isManualDirectMode()) return;
    if (!options?.forceProbe && !remoteBackend && isStaticHostingWithoutBackend()) return;
    if (!options?.silent && !options?.forceProbe && wakeProbeInFlightRef.current) return;

    const applyEngineConfig = (data: any) => {
      if (options?.forceProbe && !options?.silent) {
        clearManualDirectMode();
      } else if (!isManualDirectMode()) {
        resetRuntimeBackendUnavailable();
      }
      if (typeof data.adBlockerEnabled === 'boolean') setAdBlockerEnabled(data.adBlockerEnabled);
      if (typeof data.blockedCount === 'number') setBlockedAdsCount(data.blockedCount);
      if (Array.isArray(data.recentBlockedDomains)) setRecentBlockedDomains(data.recentBlockedDomains);
      if (typeof data.userAgentPreset === 'string') setUserAgentPreset(data.userAgentPreset as UserAgentPreset);
      if (typeof data.stripReferer === 'boolean') setStripReferer(data.stripReferer);
    };

    const probeOnce = async (
      timeoutMs: number
    ): Promise<{ ok: boolean; data?: any; blockedOrOffline: boolean; coldStartLikely: boolean }> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      const startedAt = Date.now();
      try {
        let res = await fetch(resolveStealthBackendUrl('/api/linwize-config'), {
          signal: controller.signal,
          mode: 'cors',
          cache: 'no-store',
        });
        let contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          for (const fallbackUrl of [
            resolveStealthBackendUrl('/api/health'),
          ]) {
            try {
              const directRes = await fetch(fallbackUrl, {
                signal: controller.signal,
                mode: 'cors',
                cache: 'no-store',
              });
              const directCt = directRes.headers.get('content-type') || '';
              if (directRes.ok && directCt.includes('application/json')) {
                res = directRes;
                contentType = directCt;
                break;
              }
            } catch {}
          }
        }
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          return { ok: true, data, blockedOrOffline: false, coldStartLikely: false };
        }
        const isTransientGateway = res.status === 502 || res.status === 503 || res.status === 504;
        return {
          ok: false,
          blockedOrOffline:
            !isTransientGateway &&
            (res.status === 403 || res.status === 404 || contentType.includes('text/html')),
          coldStartLikely: isTransientGateway,
        };
      } catch (err: any) {
        const elapsed = Date.now() - startedAt;
        const isAbort = err?.name === 'AbortError';
        // Fast network failure (<3.5s, non-abort) typically means a school Chromebook filter blocked onrender.com
        return {
          ok: false,
          blockedOrOffline: !isAbort && elapsed < 3500,
          coldStartLikely: isAbort || elapsed >= 3500,
        };
      } finally {
        window.clearTimeout(timer);
      }
    };

    // If hitting a remote companion backend (GitHub Pages -> Render), mark 'waking' if it takes >2s
    let wakingTimer: number | null = null;
    if (!options?.silent && remoteBackend && getBackendConnectionState() !== 'unavailable') {
      wakingTimer = window.setTimeout(() => {
        if (getBackendConnectionState() === 'ready') {
          setBackendConnectionState('waking');
        }
      }, 2000);
    }

    const wakeScheduleMs = remoteBackend ? [12000, 16000, 20000, 22000, 24000] : [9000, 14000];
    if (!options?.silent) {
      wakeProbeInFlightRef.current = true;
    }

    try {
      const first = await probeOnce(wakeScheduleMs[0]);
      if (wakingTimer) {
        window.clearTimeout(wakingTimer);
        wakingTimer = null;
      }

      if (first.ok && first.data) {
        applyEngineConfig(first.data);
        return;
      }

      if (options?.silent) {
        return;
      }

      const firstDecision = decideBackendProbeTransition({
        hasRemoteBackend: Boolean(remoteBackend),
        probe: first,
        attemptIndex: 0,
        maxWakeAttempts: wakeScheduleMs.length,
        consecutiveBlockedCount: 0,
      });

      if (firstDecision.nextState === 'unavailable') {
        markRuntimeBackendUnavailable();
        return;
      }

      // Keep Chrome in REAL proxied browser mode ('waking' keeps isStaticHostingWithoutBackend() === false)
      // while the companion backend finishes its cold start, or fail over rapidly if blocked twice in a row.
      setBackendConnectionState('waking');

      let consecutiveBlocked = firstDecision.nextConsecutiveBlockedCount;
      let lastBlockedOrOffline = first.blockedOrOffline;
      for (let idx = 1; idx < wakeScheduleMs.length; idx += 1) {
        const retryDelayMs = lastBlockedOrOffline ? 1200 : 2500;
        await new Promise((r) => window.setTimeout(r, retryDelayMs));
        // Stop early if another probe or live iframe bridge already proved the server ready,
        // or if the user manually switched to Direct/Offline mode while waiting.
        if (getBackendConnectionState() !== 'waking') return;
        const attempt = await probeOnce(wakeScheduleMs[idx]);
        if (attempt.ok && attempt.data) {
          applyEngineConfig(attempt.data);
          return;
        }
        lastBlockedOrOffline = attempt.blockedOrOffline;
        const decision = decideBackendProbeTransition({
          hasRemoteBackend: Boolean(remoteBackend),
          probe: attempt,
          attemptIndex: idx,
          maxWakeAttempts: wakeScheduleMs.length,
          consecutiveBlockedCount: consecutiveBlocked,
        });
        consecutiveBlocked = decision.nextConsecutiveBlockedCount;
        if (!decision.shouldContinueWaking) {
          if (decision.nextState === 'unavailable') {
            markRuntimeBackendUnavailable();
          }
          return;
        }
      }
    } finally {
      if (wakingTimer) window.clearTimeout(wakingTimer);
      if (!options?.silent) {
        wakeProbeInFlightRef.current = false;
      }
    }
  };

  const updateLinwizeEngineConfig = async (patch: {
    adBlockerEnabled?: boolean;
    userAgentPreset?: UserAgentPreset;
    stripReferer?: boolean;
    resetBlockedStats?: boolean;
  }) => {
    if (typeof patch.adBlockerEnabled === 'boolean') setAdBlockerEnabled(patch.adBlockerEnabled);
    if (patch.userAgentPreset) setUserAgentPreset(patch.userAgentPreset);
    if (typeof patch.stripReferer === 'boolean') setStripReferer(patch.stripReferer);
    if (patch.resetBlockedStats) {
      setBlockedAdsCount(0);
      setRecentBlockedDomains([]);
    }
    if (isStaticHostingWithoutBackend()) return;
    try {
      const res = await fetch(resolveStealthBackendUrl('/api/linwize-config'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        const data = await res.json();
        if (typeof data.blockedCount === 'number') setBlockedAdsCount(data.blockedCount);
        if (Array.isArray(data.recentBlockedDomains)) setRecentBlockedDomains(data.recentBlockedDomains);
      }
    } catch {}
  };

  useEffect(() => {
    void fetchLinwizeEngineConfig();
  }, []);

  // Automatic gentle background recovery: whenever the local or remote proxy server comes back online,
  // automatically restore full proxy mode unless the user explicitly enabled Direct Mode.
  useEffect(() => {
    if (isExplicitStaticModeQuery()) return;
    const timer = window.setInterval(() => {
      if (!isManualDirectMode() && getBackendConnectionState() === 'unavailable') {
        void fetchLinwizeEngineConfig({ forceProbe: true, silent: true });
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!showExtensionsPopover && !showDevTools && !showTaskManager) return;
    void fetchLinwizeEngineConfig();
    const timer = window.setInterval(() => void fetchLinwizeEngineConfig(), 3000);
    return () => window.clearInterval(timer);
  }, [showExtensionsPopover, showDevTools, showTaskManager]);

  const liveWebTabIds = computeLiveTabIdsToKeepMounted(
    tabs,
    activeTabId,
    splitTabId,
    mruTabOrder,
    sleepingTabIds,
    6
  );

  const triggerPanicCloak = () => {
    closeAllChromePopovers();
    setCloakPresetId('classroom');
    setSplitTabId(null);
    setShowDevTools(false);
    setTabs((prev) => prev.map((t) => ({ ...t, isMuted: true })));
    const safeUrl = 'https://en.wikipedia.org/wiki/Mathematics';
    const existingSafe = tabs.find((t) => t.url === safeUrl);
    if (existingSafe) {
      setActiveTabId(existingSafe.id);
      setInputUrl(existingSafe.url);
    } else {
      createTab(safeUrl, 'Mathematics - Wikipedia', 'web');
    }
  };

  useEffect(() => {
    if (activeTab && !isOmniboxFocused) {
      setInputUrl(activeTab.type === 'home' ? '' : activeTab.url);
    }
  }, [activeTabId, activeTab?.url, activeTab?.type, isOmniboxFocused]);

  useEffect(() => {
    windowChrome?.setForceDarkCaption?.(isIncognito);
    return () => {
      windowChrome?.setForceDarkCaption?.(false);
    };
  }, [isIncognito, windowChrome]);

  const toggleIncognitoWindow = () => {
    if (!isIncognito) {
      setIsIncognito(true);
      createTab('chrome://newtab');
    } else {
      setIsIncognito(false);
    }
  };

  const fetchCookieJarStatus = async (targetUrl?: string) => {
    if (isStaticHostingWithoutBackend()) return;
    try {
      const q = targetUrl ? `?url=${encodeURIComponent(targetUrl)}` : '';
      const res = await fetch(resolveStealthBackendUrl(`/api/proxy-cookies${q}`));
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) return;
      const data = await res.json();
      if (data.policy === 'all' || data.policy === 'block-third-party' || data.policy === 'block-all') {
        setCookiePolicy(data.policy);
      }
      if (typeof data.totalCount === 'number') setTotalCookieCount(data.totalCount);
      if (typeof data.siteCookieCount === 'number') setSiteCookieCount(data.siteCookieCount);
      if (Array.isArray(data.domains)) setCookieDomains(data.domains);
    } catch {}
  };

  useEffect(() => {
    if (isStaticHostingWithoutBackend()) return;
    if (showSecurityModal || activeTab?.url === 'chrome://settings') {
      fetchCookieJarStatus(activeTab?.type === 'web' ? activeTab.url : undefined);
      return;
    }
    if (activeTab?.type === 'web') {
      const timer = window.setTimeout(() => {
        fetchCookieJarStatus(activeTab.url);
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [showSecurityModal, activeTab?.url, activeTab?.type]);

  const handleCookiePolicyChange = async (nextPolicy: CookiePolicy) => {
    setCookiePolicy(nextPolicy);
    if (isStaticHostingWithoutBackend()) return;
    try {
      const res = await fetch(resolveStealthBackendUrl('/api/proxy-cookies'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ policy: nextPolicy }),
      });
      if (res.ok) {
        await fetchCookieJarStatus(activeTab?.type === 'web' ? activeTab.url : undefined);
      }
    } catch {}
  };

  const handleDeleteDomainCookies = async (domain: string) => {
    if (isStaticHostingWithoutBackend()) return;
    try {
      const res = await fetch(
        resolveStealthBackendUrl(`/api/proxy-cookies?domain=${encodeURIComponent(domain)}`),
        {
          method: 'DELETE',
        }
      );
      if (res.ok) {
        await fetchCookieJarStatus(activeTab?.type === 'web' ? activeTab.url : undefined);
      }
      const activeFrame = activeTab ? tabIframesRef.current.get(activeTab.id) : null;
      if (activeFrame?.contentWindow && activeTab?.url.toLowerCase().includes(domain.toLowerCase())) {
        activeFrame.contentWindow.postMessage({ type: 'LINWIZE_CLEAR_SITE_STORAGE' }, getProxyFrameTargetOrigin());
      }
    } catch {}
  };

  const handleClearAllCookiesAndHistory = async () => {
    setHistoryLog([]);
    if (isStaticHostingWithoutBackend()) return;
    try {
      await fetch(resolveStealthBackendUrl('/api/proxy-cookies'), { method: 'DELETE' });
      await fetchCookieJarStatus(activeTab?.type === 'web' ? activeTab.url : undefined);
      for (const frame of tabIframesRef.current.values()) {
        try {
          frame?.contentWindow?.postMessage({ type: 'LINWIZE_CLEAR_SITE_STORAGE' }, getProxyFrameTargetOrigin());
        } catch {}
      }
    } catch {}
  };

  const closeAllChromePopovers = () => {
    setTabContextMenu(null);
    setWebContextMenu(null);
    setGroupSubmenuOpen(false);
    setGroupEditor(null);
    setBookmarkContextMenu(null);
    setShowChromeMenu(false);
    setChromeMenuSub('none');
    setShowSecurityModal(false);
    setShowEngineMenu(false);
    setShowTabSearchPopover(false);
    setShowExtensionsPopover(false);
    setShowDownloadsPopover(false);
    setShowMediaHubPopover(false);
    setShowSharePopover(false);
    setShowTranslatePopover(false);
    setShowAutofillPopover(false);
    setShowProfilePopover(false);
    setShowBookmarkEditor(false);
    setShowMediaSpeedPopover(false);
    setHistoryDropdownDir(null);
    setIsOmniboxFocused(false);
    setOmniboxActiveIdx(-1);
  };

  const applyPlaybackRateToActiveTab = (nextRateRaw: number) => {
    const rate = clampMediaPlaybackRate(nextRateRaw);
    setMediaPlaybackRate(rate);
    const frame = tabIframesRef.current.get(activeTab.id);
    if (frame?.contentWindow) {
      try {
        frame.contentWindow.postMessage({ type: 'LINWIZE_SET_PLAYBACK_RATE', rate }, '*');
      } catch {
        // ignore cross-origin postMessage restrictions
      }
    }
  };

  const handleSaveCurrentWorkspace = (name: string, colorHex: string) => {
    const ws = buildWorkspaceFromTabs(name, colorHex, tabs);
    setWorkspaces((prev) => {
      const next = [ws, ...prev];
      saveWorkspacesToStorage(next);
      return next;
    });
    setActiveWorkspaceId(ws.id);
  };

  const handleLoadWorkspace = (workspace: ChromeWorkspace) => {
    if (!workspace.tabs.length) return;
    const restored: Tab[] = workspace.tabs.map((snap, idx) => ({
      id: `ws-tab-${Date.now()}-${idx}`,
      title: snap.title,
      url: snap.url,
      type: snap.type,
      isPinned: Boolean(snap.pinned),
      historyStack: [snap.url],
      historyIndex: 0,
      navVersion: 0,
    }));
    setTabs(restored);
    setActiveTabId(restored[0].id);
    setInputUrl(restored[0].type === 'home' ? '' : restored[0].url);
    setActiveWorkspaceId(workspace.id);
  };

  const handleDeleteWorkspace = (workspaceId: string) => {
    setWorkspaces((prev) => {
      const next = prev.filter((w) => w.id !== workspaceId);
      saveWorkspacesToStorage(next);
      return next;
    });
    if (activeWorkspaceId === workspaceId) {
      setActiveWorkspaceId(null);
    }
  };

  const handleSavePageNote = (url: string, title: string, body: string) => {
    setPageNotes((prev) => {
      const next = upsertPageNote(prev, url, title, body);
      savePageNotesToStorage(next);
      return next;
    });
  };

  const handleCapturePageSnapshot = () => {
    const safeHost = (activeTab.title || 'webpage').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 36);
    const fileName = `snapshot_${safeHost}_${Date.now().toString().slice(-4)}.html`;
    const htmlSummary = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${activeTab.title}</title></head><body><h1>${activeTab.title}</h1><p>Captured URL: <a href="${activeTab.url}">${activeTab.url}</a></p><p>Captured at: ${new Date().toISOString()}</p></body></html>`;
    onSaveDownloadToFs?.(fileName, htmlSummary);
    setDownloads((prev) => [
      {
        id: `dl-${Date.now()}`,
        fileName,
        url: activeTab.url,
        size: `${Math.max(1, Math.round(htmlSummary.length / 1024))} KB`,
        date: new Date().toLocaleTimeString(),
        progress: 100,
        completed: true,
      },
      ...prev,
    ]);
    setShowDownloadsPopover(true);
  };

  const handleTranslateActivePage = (langCode: string) => {
    const frame = tabIframesRef.current.get(activeTab.id);
    if (!frame?.contentWindow) {
      setTranslateByTab((prev) => ({
        ...prev,
        [activeTab.id]: { status: 'error', targetLang: langCode, count: 0 },
      }));
      return;
    }
    setTranslateByTab((prev) => ({
      ...prev,
      [activeTab.id]: { status: 'translating', targetLang: langCode, count: 0 },
    }));
    try {
      frame.contentWindow.postMessage(
        { type: 'LINWIZE_TRANSLATE_PAGE', targetLang: langCode },
        getProxyFrameTargetOrigin()
      );
    } catch {
      setTranslateByTab((prev) => ({
        ...prev,
        [activeTab.id]: { status: 'error', targetLang: langCode, count: 0 },
      }));
    }
  };

  const handleRestoreTranslation = () => {
    const frame = tabIframesRef.current.get(activeTab.id);
    try {
      frame?.contentWindow?.postMessage(
        { type: 'LINWIZE_RESTORE_TRANSLATION' },
        getProxyFrameTargetOrigin()
      );
    } catch {}
    setTranslateByTab((prev) => ({
      ...prev,
      [activeTab.id]: { status: 'idle', targetLang: 'original', count: 0 },
    }));
  };

  const handleAutofillIntoActiveTab = (entry: SavedPasswordEntry) => {
    const frame = tabIframesRef.current.get(activeTab.id);
    if (!frame?.contentWindow) {
      setAutofillFeedback('Open a login page to autofill credentials.');
      return;
    }
    try {
      frame.contentWindow.postMessage(
        {
          type: 'LINWIZE_AUTOFILL_CREDENTIALS',
          username: entry.username,
          password: entry.password,
        },
        getProxyFrameTargetOrigin()
      );
      setAutofillFeedback(`Filling login for ${entry.username}…`);
    } catch {
      setAutofillFeedback('Could not access form fields on this page.');
    }
  };

  useEffect(() => {
    const onMediaCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: 'play-pause' | 'prev' | 'next' }>).detail;
      if (!detail?.action) return;
      const frame = tabIframesRef.current.get(activeTab.id);
      try {
        frame?.contentWindow?.postMessage(
          { type: 'WIN11_MEDIA_COMMAND', action: detail.action },
          getProxyFrameTargetOrigin()
        );
      } catch {}
    };
    window.addEventListener('win11-media-command', onMediaCmd);
    return () => window.removeEventListener('win11-media-command', onMediaCmd);
  }, [activeTab.id]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('win11-media-session-update', {
        detail: {
          title: activeTab.title || 'Google Chrome',
          url: activeTab.url || '',
        },
      })
    );
  }, [activeTab.id, activeTab.title, activeTab.url]);

  const handleSavePendingPassword = () => {
    if (!pendingPasswordCapture) return;
    const cap = pendingPasswordCapture;
    setSavedPasswords((prev) => {
      const existingIdx = prev.findIndex(
        (p) =>
          p.site.toLowerCase() === cap.site.toLowerCase() &&
          p.username.toLowerCase() === cap.username.toLowerCase()
      );
      if (existingIdx !== -1) {
        return prev.map((p, i) =>
          i === existingIdx ? { ...p, password: cap.password, updatedAt: 'Just now' } : p
        );
      }
      return [
        {
          id: `pw-${Date.now()}`,
          site: cap.site,
          origin: /^https?:\/\//i.test(cap.site) ? cap.site : `https://${cap.site}`,
          username: cap.username,
          password: cap.password,
          note: 'Saved from sign-in',
          updatedAt: 'Just now',
        },
        ...prev,
      ];
    });
    setPendingPasswordCapture(null);
    setAutofillFeedback('Saved to Google Password Manager.');
  };

  const handleExportBookmarksHtml = () => {
    const html = exportBookmarksToNetscapeHtml(bookmarks);
    const fileName = 'bookmarks.html';
    onSaveDownloadToFs?.(fileName, html);
    setDownloads((prev) => [
      {
        id: 'dl-' + Date.now(),
        fileName,
        size: `${Math.max(1, Math.round(html.length / 1024))} KB`,
        progress: 100,
        completed: true,
        date: 'Just now',
        sourceUrl: 'chrome://bookmarks',
      },
      ...prev,
    ]);
  };

  const handleImportBookmarksHtml = (rawText: string): number => {
    const parsed = importBookmarksFromNetscapeHtml(rawText);
    if (parsed.length === 0) return 0;
    const existingUrls = new Set(bookmarks.map((b) => b.url.toLowerCase()));
    const fresh = parsed.filter((b) => !existingUrls.has(b.url.toLowerCase()));
    if (fresh.length > 0) {
      setBookmarks((prev) => [...prev, ...fresh]);
    }
    return fresh.length;
  };

  const sendMediaControlToTab = (tabId: string, action: 'play' | 'pause' | 'toggle') => {
    try {
      const frame = tabIframesRef.current.get(tabId);
      frame?.contentWindow?.postMessage(
        { type: 'LINWIZE_MEDIA_CONTROL', action },
        getProxyFrameTargetOrigin()
      );
    } catch {}
  };

  const handleClearSiteDataAndReload = async () => {
    try {
      const originHost = activeOriginKey;
      if (originHost && !originHost.startsWith('chrome://')) {
        await handleDeleteDomainCookies(originHost);
      }
      const frame = tabIframesRef.current.get(activeTab.id);
      frame?.contentWindow?.postMessage(
        { type: 'LINWIZE_CLEAR_SITE_STORAGE' },
        getProxyFrameTargetOrigin()
      );
    } catch {}
    setShowSecurityModal(false);
    handleReload();
  };

  const handlePrintExecute = async () => {
    let bodyText = `Captured from ${activeTab.url}`;
    try {
      const frame = tabIframesRef.current.get(activeTab.id);
      const docText = frame?.contentDocument?.body?.innerText?.trim();
      if (docText) {
        bodyText = docText.slice(0, 18000);
      }
    } catch {}

    const htmlDoc = buildPrintableDocumentHtml(
      { title: activeTab.title || 'Untitled Page', url: activeTab.url, bodyText },
      printOptions
    );

    if (printOptions.destination === 'print') {
      try {
        const frame = tabIframesRef.current.get(activeTab.id);
        if (frame?.contentWindow) {
          frame.contentWindow.focus();
          frame.contentWindow.print();
          setShowPrintModal(false);
          return;
        }
      } catch {}
      try {
        const printFrame = document.createElement('iframe');
        printFrame.style.position = 'fixed';
        printFrame.style.width = '0';
        printFrame.style.height = '0';
        printFrame.style.border = '0';
        printFrame.srcdoc = htmlDoc;
        document.body.appendChild(printFrame);
        printFrame.onload = () => {
          try {
            printFrame.contentWindow?.focus();
            printFrame.contentWindow?.print();
          } catch {}
          window.setTimeout(() => printFrame.remove(), 1200);
        };
      } catch {}
      setShowPrintModal(false);
      return;
    }

    if (printOptions.destination === 'text') {
      const fileName = buildDownloadFilename(activeTab.title || 'webpage', 'txt');
      const plain = `${activeTab.title}\n${activeTab.url}\n${'='.repeat(40)}\n\n${bodyText}`;
      onSaveDownloadToFs?.(fileName, plain);
      setDownloads((prev) => [
        {
          id: 'dl-' + Date.now(),
          fileName,
          size: `${Math.max(1, Math.round(plain.length / 1024))} KB`,
          progress: 100,
          completed: true,
          date: 'Just now',
          sourceUrl: activeTab.url,
        },
        ...prev,
      ]);
      setShowPrintModal(false);
      return;
    }

    const fileName = buildDownloadFilename(activeTab.title || 'webpage', 'html');
    onSaveDownloadToFs?.(fileName, htmlDoc);
    setDownloads((prev) => [
      {
        id: 'dl-' + Date.now(),
        fileName,
        size: `${Math.max(2, Math.round(htmlDoc.length / 1024))} KB`,
        progress: 100,
        completed: true,
        date: 'Just now',
        sourceUrl: activeTab.url,
      },
      ...prev,
    ]);
    setShowPrintModal(false);
  };

  // Tab Drag & Drop Reordering
  const handleDropTab = (sourceId: string | null, targetId: string) => {
    if (!sourceId || sourceId === targetId) {
      setDraggedTabId(null);
      setDragOverTabId(null);
      return;
    }
    setTabs((prev) => {
      const srcIndex = prev.findIndex((t) => t.id === sourceId);
      const tgtIndex = prev.findIndex((t) => t.id === targetId);
      if (srcIndex === -1 || tgtIndex === -1) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(srcIndex, 1);
      updated.splice(tgtIndex, 0, moved);
      return updated;
    });
    setDraggedTabId(null);
    setDragOverTabId(null);
  };

  // Navigate Active Tab (or explicit targetTabId) using pure navigation logic + omnibox bangs
  const navigateTo = (destination: string, customTitle?: string, targetTabId?: string) => {
    const bangEval = evaluateOmniboxBangOrMath(destination);
    const effectiveDest =
      bangEval && bangEval.kind === 'bang' ? bangEval.url : destination;
    const effectiveTitle =
      customTitle || (bangEval && bangEval.kind === 'bang' ? bangEval.title : undefined);

    const resolved = resolveBrowserDestination(effectiveDest, effectiveTitle, searchEngine);
    if (!resolved) return;

    // If the user navigated directly to a downloadable installer/file URL, download it immediately via Linwize
    if (resolved.type === 'web' && isDownloadableUrl(resolved.url)) {
      setIsOmniboxFocused(false);
      omniboxRef.current?.blur();
      closeAllChromePopovers();
      void handleLinwizeDownloadRef.current({
        url: resolved.url,
        fileName: '',
        sourceUrl: activeTabRef.current?.url || resolved.url,
      });
      return;
    }

    const destTabId = targetTabId || activeTabId;
    setIsOmniboxFocused(false);
    omniboxRef.current?.blur();
    closeAllChromePopovers();

    if (!isIncognito && resolved.type !== 'internal') {
      setHistoryLog((prev) => [
        {
          id: `hist-${Date.now()}`,
          title: resolved.title,
          url: resolved.url,
          time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        },
        ...prev.slice(0, 99),
      ]);
    }

    setViewModes((prev) => {
      const current = prev[destTabId];
      if (current !== 'reader' && current !== 'source') return prev;
      return { ...prev, [destTabId]: 'proxy' };
    });

    setTabs((prev) =>
      prev.map((t) => (t.id === destTabId ? { ...pushTabNavigation(t, resolved), isAudible: false } : t))
    );
    if (destTabId === activeTabId) {
      setInputUrl(resolved.type === 'home' ? '' : resolved.url);
      setHoverLinkUrl('');
    }
  };

  const openOrFocusInternalPage = (url: string, title: string) => {
    closeAllChromePopovers();
    const existing = tabs.find((t) => t.url.toLowerCase() === url.toLowerCase());
    if (existing) {
      setActiveTabId(existing.id);
      setInputUrl(existing.url);
      return;
    }
    createTab(url, title, 'internal');
  };

  const handleBack = () => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const stepped = stepTabHistory(activeTab, -1);
    setViewModes((prev) => {
      const current = prev[activeTabId];
      if (current !== 'reader' && current !== 'source') return prev;
      return { ...prev, [activeTabId]: 'proxy' };
    });
    setLoadingTabIds((prev) => (prev[activeTabId] ? { ...prev, [activeTabId]: false } : prev));
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...stepTabHistory(t, -1), isAudible: false } : t))
    );
    setInputUrl(stepped.type === 'home' ? '' : stepped.url);
    setHoverLinkUrl('');
  };

  const handleForward = () => {
    if (!activeTab || activeTab.historyIndex >= activeTab.historyStack.length - 1) return;
    const stepped = stepTabHistory(activeTab, 1);
    setViewModes((prev) => {
      const current = prev[activeTabId];
      if (current !== 'reader' && current !== 'source') return prev;
      return { ...prev, [activeTabId]: 'proxy' };
    });
    setLoadingTabIds((prev) => (prev[activeTabId] ? { ...prev, [activeTabId]: false } : prev));
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTabId ? { ...stepTabHistory(t, 1), isAudible: false } : t))
    );
    setInputUrl(stepped.type === 'home' ? '' : stepped.url);
    setHoverLinkUrl('');
  };

  const jumpToHistoryIndex = (targetIdx: number) => {
    if (!activeTab || targetIdx < 0 || targetIdx >= activeTab.historyStack.length) return;
    const targetUrl = activeTab.historyStack[targetIdx];
    const resolved = resolveBrowserDestination(targetUrl, undefined, searchEngine);
    if (!resolved) return;
    setViewModes((prev) => {
      const current = prev[activeTabId];
      if (current !== 'reader' && current !== 'source') return prev;
      return { ...prev, [activeTabId]: 'proxy' };
    });
    setLoadingTabIds((prev) => (prev[activeTabId] ? { ...prev, [activeTabId]: false } : prev));
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabId
          ? {
              ...t,
              title: resolved.title,
              url: resolved.url,
              type: resolved.type,
              searchQuery: resolved.searchQuery,
              historyIndex: targetIdx,
              navVersion: (t.navVersion ?? 0) + 1,
              isAudible: false,
            }
          : t
      )
    );
    setInputUrl(resolved.type === 'home' ? '' : resolved.url);
    setHistoryDropdownDir(null);
    setHoverLinkUrl('');
  };

  const handleReload = () => {
    setHoverLinkUrl('');
    const targetId = activeTabId;
    if (!targetId) return;
    setReloadKeyByTab((prev) => ({ ...prev, [targetId]: (prev[targetId] || 0) + 1 }));
  };

  const updateTabTitle = (tabId: string, nextTitle: string) => {
    const cleanTitle = nextTitle.trim();
    if (!cleanTitle) return;
    setTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, title: cleanTitle.slice(0, 64) } : t))
    );
  };

  const navigateRef = useRef(navigateTo);
  navigateRef.current = navigateTo;

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const searchEngineRef = useRef(searchEngine);
  searchEngineRef.current = searchEngine;
  const lastOpenTabRef = useRef<{ url: string; at: number } | null>(null);

  // Listen for postMessage bridge events from ALL live mounted proxied iframes (attributed per tab!)
  useEffect(() => {
    const resolveSourceTabId = (source: MessageEventSource | null): string | null => {
      if (!source) return null;
      for (const [tid, frame] of tabIframesRef.current.entries()) {
        if (frame && frame.contentWindow === source) {
          return tid;
        }
      }
      const fallbackFrame = viewportRef.current?.querySelector<HTMLIFrameElement>('iframe[data-linwize-frame="true"]');
      if (fallbackFrame && fallbackFrame.contentWindow === source) {
        return fallbackFrame.getAttribute('data-tab-id') || activeTabRef.current?.id || null;
      }
      return null;
    };

    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedProxyMessageOrigin(event.origin)) return;
      const sourceTabId = resolveSourceTabId(event.source);
      if (!sourceTabId) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      const isFromActiveTab = sourceTabId === activeTabRef.current?.id;

      // Any verified bridge message from the trusted proxy origin proves the live proxy backend is awake
      if (
        data.type === 'LINWIZE_PROXY_READY' ||
        data.type === 'LINWIZE_PROXY_TITLE' ||
        data.type === 'LINWIZE_PROXY_URL_CHANGE'
      ) {
        if (!isManualDirectMode()) {
          resetRuntimeBackendUnavailable();
        }
        if (data.type === 'LINWIZE_PROXY_READY' || data.type === 'LINWIZE_PROXY_TITLE') {
          setLoadingTabIds((prev) => (prev[sourceTabId] ? { ...prev, [sourceTabId]: false } : prev));
        }
      }

      if (data.type === 'LINWIZE_PROXY_NAVIGATE' && typeof data.url === 'string') {
        navigateRef.current(
          data.url,
          typeof data.title === 'string' && data.title.trim() ? data.title : undefined,
          sourceTabId
        );
      } else if (data.type === 'LINWIZE_PROXY_URL_CHANGE' && typeof data.url === 'string') {
        const cleanUrl = unwrapLinwizeProxyUrl(data.url);
        const resolved = resolveBrowserDestination(
          cleanUrl,
          typeof data.title === 'string' && data.title.trim() ? data.title : undefined,
          searchEngineRef.current
        );
        if (resolved) {
          const nextFavicon = typeof data.favicon === 'string' && data.favicon.trim() ? data.favicon.trim() : undefined;
          setTabs((prev) =>
            prev.map((t) => {
              if (t.id !== sourceTabId) return t;
              const pushed = pushTabNavigation(t, resolved, { softSync: true, replace: Boolean(data.replace) });
              return nextFavicon ? { ...pushed, favicon: nextFavicon } : pushed;
            })
          );
          if (isFromActiveTab && !isOmniboxFocusedRef.current) {
            setInputUrl(getCanonicalOmniboxUrl(resolved.url, resolved.type));
          }
        }
      } else if (
        (data.type === 'LINWIZE_PROXY_TITLE' || data.type === 'LINWIZE_PROXY_READY') &&
        (typeof data.title === 'string' || typeof data.favicon === 'string' || typeof data.url === 'string')
      ) {
        const cleanTitle = typeof data.title === 'string' ? data.title.trim().slice(0, 64) : '';
        const nextFavicon = typeof data.favicon === 'string' && data.favicon.trim() ? data.favicon.trim() : '';
        const rawIncomingUrl = typeof data.url === 'string' ? unwrapLinwizeProxyUrl(data.url) : '';
        const resolvedReadyUrl =
          rawIncomingUrl && /^https?:\/\//i.test(rawIncomingUrl)
            ? resolveBrowserDestination(rawIncomingUrl, cleanTitle || undefined, searchEngineRef.current)
            : null;
        if (cleanTitle || nextFavicon || resolvedReadyUrl) {
          setTabs((prev) =>
            prev.map((t) => {
              if (t.id !== sourceTabId) return t;
              let updated = t;
              if (resolvedReadyUrl && resolvedReadyUrl.url !== t.url) {
                updated = pushTabNavigation(t, resolvedReadyUrl, {
                  softSync: true,
                  replace: data.type === 'LINWIZE_PROXY_TITLE',
                });
              }
              return {
                ...updated,
                title: cleanTitle || updated.title,
                favicon: nextFavicon || updated.favicon,
              };
            })
          );
          if (resolvedReadyUrl && isFromActiveTab && !isOmniboxFocusedRef.current) {
            setInputUrl(getCanonicalOmniboxUrl(resolvedReadyUrl.url, resolvedReadyUrl.type));
          }
        }
      } else if (data.type === 'LINWIZE_AUDIO_STATE') {
        const isPlaying = Boolean(data.playing);
        setTabs((prev) =>
          prev.map((t) =>
            t.id === sourceTabId && Boolean(t.isAudible) !== isPlaying
              ? { ...t, isAudible: isPlaying }
              : t
          )
        );
      } else if (data.type === 'LINWIZE_HOVER_LINK' && typeof data.href === 'string' && isFromActiveTab) {
        setHoverLinkUrl(data.href ? unwrapLinwizeProxyUrl(data.href) : '');
      } else if (data.type === 'LINWIZE_INSPECTED_ELEMENT' && data.info && typeof data.info === 'object') {
        setInspectMode(false);
        setInspectedElement(data.info as InspectedElementInfo);
        setShowDevTools(true);
      } else if (data.type === 'LINWIZE_CONSOLE_EVENT' && typeof data.text === 'string' && isFromActiveTab) {
        const lvl = data.level === 'error' ? 'error' : data.level === 'warn' ? 'warn' : 'info';
        setIframeConsoleLogs((prev) => [
          ...prev.slice(-60),
          { id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, kind: lvl, text: data.text },
        ]);
      } else if (data.type === 'LINWIZE_NETWORK_EVENT' && data.entry && typeof data.entry === 'object' && isFromActiveTab) {
        const entry = data.entry as Partial<DevToolsNetworkEvent>;
        const entryUrl = typeof entry.url === 'string' ? entry.url : '';
        if (entryUrl) {
          setIframeNetworkEvents((prev) => [
            ...prev.slice(-80),
            {
              method: String(entry.method || 'GET'),
              url: entryUrl,
              status: String(entry.status || '200'),
              duration: Number(entry.duration) || 1,
              initiatorType: String(entry.initiatorType || 'fetch'),
            },
          ]);
        }
      } else if (data.type === 'LINWIZE_FIND_RESULT' && isFromActiveTab) {
        setFindCount({
          current: typeof data.current === 'number' ? data.current : 0,
          total: typeof data.total === 'number' ? data.total : 0,
        });
      } else if (data.type === 'LINWIZE_SWITCH_ENGINE' && typeof data.engine === 'string') {
        const valid: BrowserRenderEngine[] = ['proxy', 'direct', 'mobile', 'archive', 'reader', 'source'];
        if (valid.includes(data.engine as BrowserRenderEngine)) {
          const targetId = activeTabRef.current?.id;
          const targetUrl = activeTabRef.current?.url || '';
          if (targetId) {
            const safe = resolveSafeRenderEngine(targetUrl, data.engine as BrowserRenderEngine);
            setViewModes((prev) => ({ ...prev, [targetId]: safe.effectiveEngine }));
          }
        }
      } else if (data.type === 'LINWIZE_DOWNLOAD_REQUEST' && typeof data.url === 'string') {
        void handleLinwizeDownloadRef.current({
          url: data.url,
          fileName: typeof data.fileName === 'string' ? data.fileName : '',
          sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : activeTabRef.current?.url,
          contentType: typeof data.contentType === 'string' ? data.contentType : undefined,
          sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined,
          dataUrl: typeof data.dataUrl === 'string' ? data.dataUrl : undefined,
        });
      } else if (data.type === 'LINWIZE_OPEN_TAB' && typeof data.url === 'string') {
        const resolved = resolveBrowserDestination(
          data.url,
          typeof data.title === 'string' && data.title.trim() ? data.title : undefined,
          searchEngineRef.current
        );
        if (resolved) {
          const nowMs = Date.now();
          const lastOpen = lastOpenTabRef.current;
          if (lastOpen && lastOpen.url === resolved.url && nowMs - lastOpen.at < 1500) {
            return;
          }
          lastOpenTabRef.current = { url: resolved.url, at: nowMs };
          const newId = 'tab-' + nowMs + '-' + Math.floor(Math.random() * 1000);
          const nextTab: Tab = {
            id: newId,
            title: resolved.title,
            url: resolved.url,
            type: resolved.type,
            searchQuery: resolved.searchQuery,
            historyStack: [resolved.url],
            historyIndex: 0,
          };
          const openInBackground = Boolean(data.background);
          setTabs((prev) => {
            const srcIdx = prev.findIndex((t) => t.id === sourceTabId);
            if (srcIdx !== -1) {
              const copy = [...prev];
              copy.splice(srcIdx + 1, 0, nextTab);
              return copy;
            }
            return [...prev, nextTab];
          });
          if (!openInBackground) {
            setActiveTabId(newId);
            setInputUrl(resolved.url);
          }
        }
      } else if (data.type === 'LINWIZE_CONTEXT_MENU') {
        const frameEl =
          tabIframesRef.current.get(sourceTabId) ||
          viewportRef.current?.querySelector<HTMLIFrameElement>(`iframe[data-tab-id="${sourceTabId}"]`);
        const rect = frameEl?.getBoundingClientRect() || { left: 0, top: 88 };
        const sanitized = sanitizeContextMenuPayload(
          data,
          { left: rect.left, top: rect.top },
          { width: window.innerWidth, height: window.innerHeight }
        );
        if (sanitized) {
          setTabContextMenu(null);
          setBookmarkContextMenu(null);
          setShowChromeMenu(false);
          setShowSecurityModal(false);
          setShowEngineMenu(false);
          setShowTabSearchPopover(false);
          setShowExtensionsPopover(false);
          setShowDownloadsPopover(false);
          setShowProfilePopover(false);
          setShowBookmarkEditor(false);
          setHistoryDropdownDir(null);
          setWebContextMenu({ ...sanitized, tabId: sourceTabId });
        }
      } else if (data.type === 'LINWIZE_CUSTOM_PROTOCOL' && typeof data.protocolUrl === 'string') {
        const rawProto = data.protocolUrl.trim();
        const scheme = (rawProto.split(':')[0] || '').toLowerCase();
        const friendlyName =
          scheme.startsWith('roblox')
            ? 'Roblox'
            : scheme === 'discord'
            ? 'Discord'
            : scheme === 'spotify'
            ? 'Spotify'
            : scheme === 'steam'
            ? 'Steam'
            : scheme.toUpperCase();
        const fallbackUrl =
          typeof data.sourceUrl === 'string' && /^https?:\/\//i.test(data.sourceUrl)
            ? data.sourceUrl
            : scheme.startsWith('roblox')
            ? 'https://www.roblox.com'
            : activeTabRef.current?.url || 'https://www.roblox.com';
        setProtocolBanner({
          protocolUrl: rawProto,
          appName: friendlyName,
          launchUrl: fallbackUrl,
        });
      } else if (data.type === 'LINWIZE_TRANSLATE_STATUS' && typeof data.state === 'string') {
        const targetId = sourceTabId || activeTabRef.current?.id;
        if (targetId) {
          const st =
            data.state === 'translating' || data.state === 'translated' || data.state === 'error'
              ? data.state
              : 'idle';
          setTranslateByTab((prev) => ({
            ...prev,
            [targetId]: {
              status: st,
              targetLang: String(data.targetLang || 'original'),
              count: Number(data.count || 0),
            },
          }));
        }
      } else if (data.type === 'LINWIZE_AUTOFILL_RESULT') {
        const filled = Number(data.filled || 0);
        setAutofillFeedback(
          filled > 0
            ? `Autofilled ${filled} field${filled === 1 ? '' : 's'} on this page.`
            : 'No visible sign-in inputs detected on this page.'
        );
      } else if (
        data.type === 'LINWIZE_CAPTURE_LOGIN_SUBMIT' &&
        typeof data.site === 'string' &&
        typeof data.password === 'string'
      ) {
        setPendingPasswordCapture({
          site: data.site.slice(0, 120),
          username: String(data.username || 'user').slice(0, 120),
          password: data.password.slice(0, 128),
        });
        setShowAutofillPopover(true);
      } else if (data.type === 'LINWIZE_PROXY_SHORTCUT' && typeof data.key === 'string') {
        shortcutHandlerRef.current(data);
      }
    };

    window.addEventListener('message', handleMessage);
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || typeof e.key !== 'string') return;
      const rootEl = browserRootRef.current;
      if (!viewportRef.current || !rootEl || rootEl.offsetParent === null) return;
      const targetEl = e.target as HTMLElement | null;
      const inOtherInput =
        targetEl instanceof HTMLElement &&
        !rootEl.contains(targetEl) &&
        (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.isContentEditable);
      if (inOtherInput) return;

      const lower = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'F12' || (mod && e.shiftKey && lower === 'i')) {
        e.preventDefault();
        setShowDevTools((v) => !v);
      } else if (e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        setShowTaskManager((v) => !v);
      } else if (mod && e.shiftKey && lower === 'x') {
        e.preventDefault();
        shortcutHandlerRef.current({ key: 'x', ctrlKey: true, shiftKey: true });
      } else if (
        e.key === 'F5' ||
        (e.altKey && !mod && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || lower === 'd')) ||
        (mod && !e.altKey && ['d', 'f', 'h', 'j', 'l', 'r', 's', 't', 'u', 'w'].includes(lower))
      ) {
        shortcutHandlerRef.current(e);
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);

    // Host-window Navigation API guard: if any same-origin proxied page or game sitelock
    // attempts `window.parent.location = 'https://poki.com/...'` or `window.top.location = ...`,
    // intercept it here so it NEVER replaces the Windows 11 app / preview iframe with "refused to connect."
    const navApi = (window as unknown as { navigation?: EventTarget }).navigation;
    const handleHostNavigate = (ev: Event) => {
      try {
        const navEv = ev as Event & {
          cancelable?: boolean;
          hashChange?: boolean;
          downloadRequest?: string | null;
          destination?: { url?: string };
        };
        if (!navEv.cancelable || navEv.hashChange || navEv.downloadRequest) return;
        const destUrl = navEv.destination?.url;
        if (!destUrl) return;
        const parsed = new URL(destUrl, window.location.origin);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
        if (parsed.origin.toLowerCase() !== window.location.origin.toLowerCase()) {
          navEv.preventDefault();
          navigateRef.current(parsed.toString());
        }
      } catch {}
    };
    navApi?.addEventListener?.('navigate', handleHostNavigate);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('keydown', onWindowKeyDown);
      navApi?.removeEventListener?.('navigate', handleHostNavigate);
    };
  }, []);

  const activeTabReloadCount = reloadKeyByTab[activeTab?.id || ''] || 0;

  // Reset captured live network events, hover link pill, and web context menu when active tab/URL/type changes
  useEffect(() => {
    setIframeNetworkEvents([]);
    setHoverLinkUrl('');
    setWebContextMenu(null);
  }, [activeTab?.id, activeTab?.url, activeTab?.type, activeTabReloadCount]);

  // Live Highlight-All Find-in-Page against active tab's proxied iframe or native DOM viewport
  const hadActiveFindRef = useRef(false);
  useEffect(() => {
    const activeFrame = activeTab?.type === 'web' ? tabIframesRef.current.get(activeTab.id) : null;
    if (!showFindInPage || !findQuery.trim()) {
      setFindCount({ current: 0, total: 0 });
      if (hadActiveFindRef.current) {
        hadActiveFindRef.current = false;
        try {
          activeFrame?.contentWindow?.postMessage({ type: 'LINWIZE_FIND_CLEAR' }, getProxyFrameTargetOrigin());
        } catch {}
      }
      return;
    }

    hadActiveFindRef.current = true;
    if (activeFrame?.contentWindow) {
      try {
        activeFrame.contentWindow.postMessage(
          { type: 'LINWIZE_FIND_QUERY', query: findQuery.trim() },
          getProxyFrameTargetOrigin()
        );
        return;
      } catch {}
    }

    const container = viewportRef.current;
    if (!container) {
      setFindCount({ current: 0, total: 0 });
      return;
    }
    const text = (container.innerText || '').toLowerCase();
    const needle = findQuery.trim().toLowerCase();
    let count = 0;
    let pos = 0;
    while (needle.length > 0) {
      const idx = text.indexOf(needle, pos);
      if (idx === -1) break;
      count += 1;
      pos = idx + needle.length;
    }
    setFindCount({ current: count > 0 ? 1 : 0, total: count });
  }, [findQuery, showFindInPage, activeTab?.id, activeTab?.url, activeTab?.type]);

  const stepFindMatch = (delta: -1 | 1) => {
    if (!findQuery.trim() || findCount.total === 0) return;
    const activeFrame = activeTab?.type === 'web' ? tabIframesRef.current.get(activeTab.id) : null;
    if (activeFrame?.contentWindow) {
      try {
        activeFrame.contentWindow.postMessage(
          { type: 'LINWIZE_FIND_STEP', delta },
          getProxyFrameTargetOrigin()
        );
        return;
      } catch {}
    }
    setFindCount((prev) => {
      if (prev.total <= 0) return { current: 0, total: 0 };
      const nextCurrent =
        delta > 0
          ? prev.current >= prev.total
            ? 1
            : prev.current + 1
          : prev.current <= 1
          ? prev.total
          : prev.current - 1;
      return { ...prev, current: nextCurrent };
    });
    try {
      (window as any).find?.(findQuery, false, delta < 0, true, false, false, false);
    } catch {}
  };

  const createTab = (
    url = 'chrome://newtab',
    title = 'New Tab',
    type: Tab['type'] = 'home',
    insertAfterTabId?: string
  ) => {
    const id = 'tab-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    const newTab: Tab = {
      id,
      title,
      url,
      type,
      historyStack: [url],
      historyIndex: 0,
    };
    setTabs((prev) => {
      if (insertAfterTabId) {
        const idx = prev.findIndex((t) => t.id === insertAfterTabId);
        if (idx !== -1) {
          const copy = [...prev];
          copy.splice(idx + 1, 0, newTab);
          return copy;
        }
      }
      return [...prev, newTab];
    });
    setActiveTabId(id);
    setInputUrl(type === 'home' ? '' : url);
  };

  const closeTab = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const closingTab = tabs.find((t) => t.id === id);
    if (closingTab) {
      setRecentlyClosedTabs((prev) => [
        { title: closingTab.title, url: closingTab.url, type: closingTab.type },
        ...prev.slice(0, 7),
      ]);
    }
    if (tabs.length === 1) {
      if (onCloseWindow) {
        onCloseWindow();
        return;
      }
      cleanupClosedTabsState([id]);
      setTabs([
        {
          id: 'tab-1',
          title: 'New Tab',
          url: 'chrome://newtab',
          type: 'home',
          historyStack: ['chrome://newtab'],
          historyIndex: 0,
        },
      ]);
      setActiveTabId('tab-1');
      setInputUrl('');
      return;
    }

    const idx = tabs.findIndex((t) => t.id === id);
    const newTabs = tabs.filter((t) => t.id !== id);
    cleanupClosedTabsState([id]);
    setTabs(newTabs);
    if (activeTabId === id) {
      const nextTab = newTabs[Math.max(0, idx - 1)];
      setActiveTabId(nextTab.id);
      setInputUrl(nextTab.type === 'home' ? '' : nextTab.url);
    }
  };

  const cleanupClosedTabsState = (closedIds: string[]) => {
    if (closedIds.length === 0) return;
    const closedSet = new Set(closedIds);
    closedIds.forEach((cid) => tabIframesRef.current.delete(cid));
    if (splitTabId && closedSet.has(splitTabId)) {
      setSplitTabId(null);
    }
    setLoadingTabIds((prev) => {
      const next = { ...prev };
      let changed = false;
      closedIds.forEach((cid) => {
        if (cid in next) { delete next[cid]; changed = true; }
      });
      return changed ? next : prev;
    });
    setViewModes((prev) => {
      const next = { ...prev };
      let changed = false;
      closedIds.forEach((cid) => {
        if (cid in next) { delete next[cid]; changed = true; }
      });
      return changed ? next : prev;
    });
    setTranslateByTab((prev) => {
      const next = { ...prev };
      let changed = false;
      closedIds.forEach((cid) => {
        if (cid in next) { delete next[cid]; changed = true; }
      });
      return changed ? next : prev;
    });
    setReloadKeyByTab((prev) => {
      const next = { ...prev };
      let changed = false;
      closedIds.forEach((cid) => {
        if (cid in next) { delete next[cid]; changed = true; }
      });
      return changed ? next : prev;
    });
  };

  const reopenClosedTab = (entry?: ClosedTabEntry) => {
    const target = entry || recentlyClosedTabs[0];
    if (!target) return;
    setRecentlyClosedTabs((prev) => prev.filter((item) => item !== target));
    const resolved = resolveBrowserDestination(target.url, target.title, searchEngine);
    if (resolved) {
      createTab(resolved.url, resolved.title, resolved.type);
    } else {
      createTab(target.url, target.title, target.type);
    }
  };

  const duplicateTab = (id: string) => {
    const target = tabs.find((t) => t.id === id);
    if (!target) return;
    const newId = `tab-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newTab: Tab = {
      ...target,
      id: newId,
      historyStack: [...target.historyStack],
    };
    const idx = tabs.findIndex((t) => t.id === id);
    setTabs((prev) => {
      const copy = [...prev];
      copy.splice(idx + 1, 0, newTab);
      return copy;
    });
    setActiveTabId(newId);
    setInputUrl(target.type === 'home' ? '' : target.url);
  };

  const togglePinTab = (id: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isPinned: !t.isPinned } : t))
    );
  };

  const toggleMuteTab = (id: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isMuted: !t.isMuted } : t))
    );
  };

  const assignTabGroup = (tabId: string, color: TabGroupColor, labelText?: string) => {
    const group: BrowserTabGroup = {
      id: `grp-${Date.now()}`,
      title: (labelText ?? newGroupName).trim() || TAB_GROUP_COLORS[color].label,
      color,
    };
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, group } : t)));
    setTabContextMenu(null);
    setGroupSubmenuOpen(false);
  };

  const removeTabFromGroup = (tabId: string) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, group: undefined } : t))
    );
    setTabContextMenu(null);
    setGroupSubmenuOpen(false);
  };

  const handleUpdateGroup = (groupId: string, nextTitle: string, nextColor: TabGroupColor) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.group?.id === groupId
          ? { ...t, group: { ...t.group, title: nextTitle, color: nextColor } }
          : t
      )
    );
    setGroupEditor((prev) =>
      prev && prev.groupId === groupId ? { ...prev, title: nextTitle, color: nextColor } : prev
    );
  };

  const handleToggleGroupCollapse = (groupId: string) => {
    setCollapsedGroupIds((prev) => {
      const nextCollapsed = !prev[groupId];
      if (nextCollapsed && activeTab.group?.id === groupId) {
        const outside = tabs.find((t) => t.group?.id !== groupId);
        if (outside) {
          setActiveTabId(outside.id);
          setInputUrl(outside.type === 'home' ? '' : outside.url);
        }
      }
      return { ...prev, [groupId]: nextCollapsed };
    });
  };

  const handleNewTabInGroup = (groupId: string) => {
    const sample = tabs.find((t) => t.group?.id === groupId);
    if (!sample?.group) return;
    const newTab: Tab = {
      id: `tab-${Date.now()}`,
      title: 'New Tab',
      url: 'chrome://newtab',
      type: 'home',
      historyStack: ['chrome://newtab'],
      historyIndex: 0,
      group: { ...sample.group },
    };
    setCollapsedGroupIds((prev) => ({ ...prev, [groupId]: false }));
    setTabs((prev) => {
      let lastIdx = -1;
      prev.forEach((t, i) => {
        if (t.group?.id === groupId) lastIdx = i;
      });
      if (lastIdx === -1) return [...prev, newTab];
      const next = [...prev];
      next.splice(lastIdx + 1, 0, newTab);
      return next;
    });
    setActiveTabId(newTab.id);
    setInputUrl('');
  };

  const handleUngroupAll = (groupId: string) => {
    setTabs((prev) => prev.map((t) => (t.group?.id === groupId ? { ...t, group: undefined } : t)));
    setCollapsedGroupIds((prev) => {
      const next = { ...prev };
      delete next[groupId];
      return next;
    });
  };

  const handleCloseGroup = (groupId: string) => {
    const closedIds = tabs.filter((t) => t.group?.id === groupId).map((t) => t.id);
    const remaining = tabs.filter((t) => t.group?.id !== groupId);
    cleanupClosedTabsState(closedIds);
    setCollapsedGroupIds((prev) => {
      if (!(groupId in prev)) return prev;
      const next = { ...prev };
      delete next[groupId];
      return next;
    });
    if (remaining.length === 0) {
      const fresh: Tab = {
        id: `tab-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        title: 'New Tab',
        url: 'chrome://newtab',
        type: 'home',
        historyStack: ['chrome://newtab'],
        historyIndex: 0,
      };
      setTabs([fresh]);
      setActiveTabId(fresh.id);
      setInputUrl('');
      return;
    }
    setTabs(remaining);
    if (!remaining.some((t) => t.id === activeTabId)) {
      const next = remaining[remaining.length - 1];
      setActiveTabId(next.id);
      setInputUrl(next.type === 'home' ? '' : next.url);
    }
  };

  const closeOtherTabs = (id: string) => {
    const kept = tabs.find((t) => t.id === id);
    if (!kept) return;
    const closedIds = tabs.filter((t) => t.id !== id).map((t) => t.id);
    cleanupClosedTabsState(closedIds);
    setTabs([kept]);
    setActiveTabId(id);
    setInputUrl(kept.type === 'home' ? '' : kept.url);
  };

  const closeTabsToRight = (id: string) => {
    const idx = tabs.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const kept = tabs.slice(0, idx + 1);
    const closedIds = tabs.slice(idx + 1).map((t) => t.id);
    cleanupClosedTabsState(closedIds);
    setTabs(kept);
    if (!kept.some((t) => t.id === activeTabId)) {
      const target = kept[kept.length - 1];
      setActiveTabId(target.id);
      setInputUrl(target.type === 'home' ? '' : target.url);
    }
  };

  const existingBookmark = bookmarks.find((b) => b.url === activeTab.url);
  const isBookmarked = Boolean(existingBookmark);

  const handleBookmarkStarClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const currentlySaved = bookmarks.find((b) => b.url === activeTab.url);
    closeAllChromePopovers();
    if (!currentlySaved) {
      const cleanName = activeTab.title.slice(0, 28) || activeTab.url;
      setBookmarks((prev) => [
        ...prev,
        {
          id: `bm-${Date.now()}`,
          name: cleanName,
          url: activeTab.url,
          icon: '',
        },
      ]);
      setBookmarkEditName(cleanName);
    } else {
      setBookmarkEditName(currentlySaved.name);
    }
    setShowBookmarkEditor(true);
  };

  const addBookmarkExplicit = (name: string, url: string) => {
    setBookmarks((prev) => {
      if (prev.some((b) => b.url === url)) return prev;
      return [...prev, { id: `bm-${Date.now()}`, name: name.slice(0, 32), url, icon: '' }];
    });
  };

  const updateBookmarkById = (id: string, name: string, url: string) => {
    setBookmarks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, name: name.trim() || b.name, url: url.trim() || b.url } : b))
    );
  };

  const removeBookmarkById = (id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  const addCurrentTabToReadingList = () => {
    if (!activeTab) return;
    setReadingList((prev) => {
      if (prev.some((r) => r.url === activeTab.url)) return prev;
      return [
        { id: `rl-${Date.now()}`, title: activeTab.title, url: activeTab.url, read: false },
        ...prev,
      ];
    });
  };

  const handleLinwizeDownloadRequest = async (req: {
    url: string;
    fileName?: string;
    sourceUrl?: string;
    contentType?: string;
    sizeBytes?: number;
    dataUrl?: string;
  }) => {
    const dlId = `dl-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const initialName = extractFilenameFromHeadersOrUrl(
      req.url,
      req.fileName ? `attachment; filename="${req.fileName}"` : undefined,
      req.fileName || undefined
    );

    const pendingItem: DownloadItemAlias = {
      id: dlId,
      fileName: initialName,
      size: req.sizeBytes ? formatFileSize(req.sizeBytes) : 'Fetching...',
      progress: 22,
      completed: false,
      date: 'Downloading...',
      url: req.url,
      sourceUrl: req.sourceUrl,
    };

    setDownloads((prev) => [pendingItem, ...prev]);
    closeAllChromePopovers();
    setShowDownloadsPopover(true);

    let finalFileName = initialName;
    let finalSizeBytes = req.sizeBytes || 0;
    let finalContentType = req.contentType || 'application/octet-stream';
    let textContent: string | undefined;
    let dataUrl: string | undefined = req.dataUrl;
    let resolvedDownloadUrl = req.url;

    try {
      if (!dataUrl && /^https?:\/\//i.test(req.url)) {
        window.setTimeout(() => {
          setDownloads((prev) =>
            prev.map((d) => (d.id === dlId && !d.completed ? { ...d, progress: 64 } : d))
          );
        }, 180);

        if (!isStaticHostingWithoutBackend()) {
          const apiUrl = resolveStealthBackendUrl(
            `/api/linwize-download?url=${encodeURIComponent(req.url)}&name=${encodeURIComponent(
              req.fileName || ''
            )}&sourceUrl=${encodeURIComponent(req.sourceUrl || '')}`
          );
          const resp = await fetch(apiUrl);
          if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
            const payload = await resp.json();
            if (payload.fileName) finalFileName = String(payload.fileName);
            if (typeof payload.sizeBytes === 'number' && payload.sizeBytes > 0) {
              finalSizeBytes = payload.sizeBytes;
            }
            if (payload.contentType) finalContentType = String(payload.contentType);
            if (typeof payload.textContent === 'string') textContent = payload.textContent;
            if (typeof payload.dataUrl === 'string') dataUrl = payload.dataUrl;
            if (typeof payload.downloadUrl === 'string') resolvedDownloadUrl = payload.downloadUrl;
          }
        }
      }
    } catch {}

    const effectiveSizeBytes = finalSizeBytes || (textContent ? textContent.length : 14_820_000);
    const sizeLabel = formatFileSize(effectiveSizeBytes);
    const parsedPkg = parseDownloadedPackage(
      finalFileName,
      textContent || '',
      req.sourceUrl || resolvedDownloadUrl,
      resolvedDownloadUrl,
      finalContentType,
      effectiveSizeBytes
    );
    const pkg = {
      ...parsedPkg,
      sizeLabel,
      dataUrl: dataUrl || parsedPkg.dataUrl,
    };

    const serialized = serializeDownloadFileContent(
      pkg,
      textContent ||
        `Downloaded via Linwize Chrome\nFile: ${finalFileName}\nSource: ${req.sourceUrl || resolvedDownloadUrl}\nSize: ${sizeLabel}`
    );

    onSaveDownloadToFs?.(finalFileName, serialized);

    setDownloads((prev) =>
      prev.map((d) =>
        d.id === dlId
          ? {
              ...d,
              fileName: finalFileName,
              size: sizeLabel,
              progress: 100,
              completed: true,
              date: 'Just now',
              url: resolvedDownloadUrl,
            }
          : d
      )
    );
  };

  const handleLinwizeDownloadRef = useRef(handleLinwizeDownloadRequest);
  handleLinwizeDownloadRef.current = handleLinwizeDownloadRequest;

  const handleSaveDownload = async (name: string, size = '18 KB', content?: string) => {
    let fileContent = content || '';
    if (!fileContent) {
      if (activeTab.type === 'web') {
        try {
          const iframe = tabIframesRef.current.get(activeTab.id) || viewportRef.current?.querySelector<HTMLIFrameElement>('iframe[data-linwize-frame="true"]');
          const liveHtml = iframe?.contentDocument?.documentElement?.outerHTML;
          if (liveHtml && liveHtml.length > 100) {
            fileContent = liveHtml;
          } else {
            const resp = await fetch(resolveBackendUrl(encodeStealthProxyUrl(activeTab.url)));
            if (resp.ok) {
              fileContent = await resp.text();
            }
          }
        } catch {}
      } else if (viewportRef.current?.innerText) {
        fileContent = `${activeTab.title}\nURL: ${activeTab.url}\nSaved: ${new Date().toLocaleString()}\n\n${viewportRef.current.innerText}`;
      }
      if (!fileContent) {
        fileContent = `Saved Web Resource: ${activeTab.title}\nURL: ${activeTab.url}\nSaved at: ${new Date().toLocaleString()}\nEngine: Linwize Browser`;
      }
    }
    const actualSize =
      fileContent.length < 1024
        ? `${fileContent.length} B`
        : `${Math.max(1, Math.ceil(fileContent.length / 1024))} KB`;
    onSaveDownloadToFs?.(name, fileContent);
    const newDl: DownloadItemAlias = {
      id: `dl-${Date.now()}`,
      fileName: name,
      size: fileContent.length > 0 ? actualSize : size,
      progress: 100,
      completed: true,
      date: 'Just now',
    };
    setDownloads((prev) => [newDl, ...prev]);
    setShowDownloadsPopover(true);
  };

  const triggerSaveActivePage = () => {
    const ext = activeTab.type === 'web' ? 'html' : 'txt';
    const fileName = buildDownloadFilename(activeTab.title || activeTab.url, ext);
    void handleSaveDownload(fileName);
  };

  const isProxiedSite = activeTab.type === 'web';
  const isActiveTabLoading = Boolean(loadingTabIds[activeTab.id]);
  const activeViewMode: WebReaderViewMode = viewModes[activeTab.id] || 'proxy';
  const setActiveViewMode = (nextMode: WebReaderViewMode) => {
    setViewModes((prev) => ({ ...prev, [activeTab.id]: nextMode }));
  };

  // Authentic Material You Chrome Refresh Color Schemes (Light / Dark / Incognito)
  const isDarkTheme = isIncognito || isDark;
  const chromeToolbarHex = isIncognito ? '#2b2b2e' : isDarkTheme ? '#35363a' : '#ffffff';
  const chromeHeaderBg = isIncognito
    ? 'bg-[#1a1a1c] text-neutral-200'
    : isDarkTheme
    ? 'bg-[#1f2020] text-neutral-100'
    : 'bg-[#d3e3fd] text-[#1f1f1f]';

  const chromeToolbarBg = isIncognito
    ? 'bg-[#2b2b2e] border-white/[0.08] text-white'
    : isDarkTheme
    ? 'bg-[#35363a] border-white/[0.08] text-white'
    : 'bg-white border-black/[0.08] text-[#1f1f1f]';

  const tabActiveBg = isIncognito
    ? 'bg-[#2b2b2e] text-white'
    : isDarkTheme
    ? 'bg-[#35363a] text-white'
    : 'bg-white text-[#1f1f1f]';

  const tabInactiveBg = isIncognito
    ? 'hover:bg-white/[0.09] text-[#9aa0a6] hover:text-neutral-200'
    : isDarkTheme
    ? 'hover:bg-white/[0.09] text-[#9aa0a6] hover:text-neutral-200'
    : 'hover:bg-[#a8c7fa]/45 text-[#444746]';

  const omniboxBg = isIncognito
    ? 'bg-[#1e1e20] border-transparent text-neutral-100'
    : isDarkTheme
    ? 'bg-[#202124] border-transparent text-neutral-100'
    : 'bg-[#edf2fa] border-transparent text-[#1f1f1f]';

  const applyChromeShortcut = (ev: {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    shiftKey?: boolean;
    altKey?: boolean;
    preventDefault?: () => void;
  }) => {
    if (typeof ev.key !== 'string') return;
    if (typeof ev.key !== 'string') return;
    const mod = Boolean(ev.ctrlKey || ev.metaKey);
    const lower = ev.key.toLowerCase();
    if (ev.key === 'Escape' && webContextMenu) {
      ev.preventDefault?.();
      setWebContextMenu(null);
      return;
    }
    if (ev.altKey && !mod && ev.key === 'ArrowLeft') {
      ev.preventDefault?.();
      handleBack();
      return;
    }
    if (ev.altKey && !mod && ev.key === 'ArrowRight') {
      ev.preventDefault?.();
      handleForward();
      return;
    }
    if (ev.altKey && !mod && lower === 'd') {
      ev.preventDefault?.();
      omniboxRef.current?.focus();
      omniboxRef.current?.select();
      return;
    }
    if (ev.key === 'F5' && !ev.altKey) {
      ev.preventDefault?.();
      handleReload();
      return;
    }
    if (mod && !ev.shiftKey && lower === 'k') {
      ev.preventDefault?.();
      closeAllChromePopovers();
      setShowCommandPalette((v) => !v);
      return;
    }
    if (ev.key === 'F12' || (mod && ev.shiftKey && lower === 'i')) {
      ev.preventDefault?.();
      setShowDevTools((v) => !v);
    } else if (ev.shiftKey && ev.key === 'Escape') {
      ev.preventDefault?.();
      setShowTaskManager((v) => !v);
    } else if (mod && ev.shiftKey && lower === 'x') {
      ev.preventDefault?.();
      triggerPanicCloak();
    } else if (mod && !ev.shiftKey && /^[1-9]$/.test(ev.key)) {
      ev.preventDefault?.();
      const idx = ev.key === '9' ? tabs.length - 1 : Math.min(tabs.length - 1, Number(ev.key) - 1);
      const target = tabs[idx];
      if (target) {
        setActiveTabId(target.id);
        setInputUrl(target.type === 'home' ? '' : target.url);
      }
    } else if (mod && ev.shiftKey && lower === 't') {
      ev.preventDefault?.();
      reopenClosedTab();
    } else if (mod && ev.shiftKey && lower === 'n') {
      ev.preventDefault?.();
      toggleIncognitoWindow();
    } else if (mod && ev.shiftKey && lower === 'b') {
      ev.preventDefault?.();
      setShowBookmarksBar((v) => !v);
    } else if (mod && ev.shiftKey && lower === 'o') {
      ev.preventDefault?.();
      openOrFocusInternalPage('chrome://bookmarks', 'Bookmarks');
    } else if (mod && ev.key === 'Tab') {
      ev.preventDefault?.();
      const idx = tabs.findIndex((t) => t.id === activeTabId);
      if (idx !== -1 && tabs.length > 1) {
        const nextIdx = ev.shiftKey
          ? (idx - 1 + tabs.length) % tabs.length
          : (idx + 1) % tabs.length;
        const target = tabs[nextIdx];
        setActiveTabId(target.id);
        setInputUrl(target.type === 'home' ? '' : target.url);
      }
    } else if (mod && lower === 't') {
      ev.preventDefault?.();
      createTab();
    } else if (mod && lower === 'w') {
      ev.preventDefault?.();
      if (activeTab && !activeTab.isPinned) {
        closeTab(activeTab.id);
      }
    } else if (mod && lower === 'l') {
      ev.preventDefault?.();
      omniboxRef.current?.focus();
      omniboxRef.current?.select();
    } else if (mod && lower === 'f') {
      ev.preventDefault?.();
      setShowFindInPage(true);
    } else if (mod && lower === 'h') {
      ev.preventDefault?.();
      openOrFocusInternalPage('chrome://history', 'History');
    } else if (mod && lower === 'j') {
      ev.preventDefault?.();
      openOrFocusInternalPage('chrome://downloads', 'Downloads');
    } else if (mod && lower === 'p') {
      ev.preventDefault?.();
      setShowPrintModal(true);
    } else if (mod && lower === 'r') {
      ev.preventDefault?.();
      handleReload();
    } else if (mod && lower === 's') {
      ev.preventDefault?.();
      triggerSaveActivePage();
    } else if (mod && !ev.shiftKey && lower === 'd') {
      ev.preventDefault?.();
      if (activeTab.type === 'web') {
        const existing = bookmarks.find((b) => b.url === activeTab.url);
        const cleanName = existing?.name || activeTab.title.slice(0, 28) || activeTab.url;
        if (!existing) {
          addBookmarkExplicit(cleanName, activeTab.url);
        }
        setBookmarkEditName(cleanName);
        closeAllChromePopovers();
        setShowBookmarkEditor(true);
      }
    } else if (mod && !ev.shiftKey && lower === 'u') {
      ev.preventDefault?.();
      if (activeTab.type === 'web') {
        setViewModes((prev) => ({
          ...prev,
          [activeTab.id]: prev[activeTab.id] === 'source' ? 'proxy' : 'source',
        }));
      }
    } else if (mod && (ev.key === '=' || ev.key === '+')) {
      ev.preventDefault?.();
      setZoomByOrigin((prev) => stepZoomForUrl(prev, activeTab.url, 1).nextMap);
    } else if (mod && ev.key === '-') {
      ev.preventDefault?.();
      setZoomByOrigin((prev) => stepZoomForUrl(prev, activeTab.url, -1).nextMap);
    } else if (mod && ev.key === '0') {
      ev.preventDefault?.();
      setZoomByOrigin((prev) => resetZoomForUrl(prev, activeTab.url));
    }
  };
  const shortcutHandlerRef = useRef(applyChromeShortcut);
  shortcutHandlerRef.current = applyChromeShortcut;

  const handleBrowserKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    applyChromeShortcut(e);
  };

  const canonicalActiveUrl = getCanonicalOmniboxUrl(activeTab.url, activeTab.type);

  // Guarantee the omnibox <input> ALWAYS stays strictly synced to the active tab's canonical URL when unfocused
  useEffect(() => {
    if (!isOmniboxFocused) {
      setInputUrl(canonicalActiveUrl);
    }
  }, [activeTab.id, canonicalActiveUrl, isOmniboxFocused]);

  const omniboxDisplayParts = formatOmniboxFullDisplayParts(canonicalActiveUrl);

  const renderTabFaviconSlot = (tab: Tab) => {
    if (loadingTabIds[tab.id]) {
      return <ChromeSpinnerSvg size={14} />;
    }
    if (tab.type === 'home') return <ChromeIcon size={16} className="shrink-0" />;
    if (tab.type === 'search') return renderSiteFavicon(tab.url, undefined, 16);
    if (tab.type === 'wiki') return renderSiteFavicon('https://en.wikipedia.org', undefined, 16);
    if (tab.type === 'internal') return renderSiteFavicon(tab.url, undefined, 16);
    if (tab.type === 'game') return <Gamepad2 size={15} className="text-amber-500 shrink-0" />;
    if (tab.type === 'code') return <Code size={15} className="text-blue-500 shrink-0" />;
    return renderSiteFavicon(tab.url, undefined, 16, tab.favicon);
  };

  return (
    <div
      ref={browserRootRef}
      tabIndex={-1}
      onKeyDown={handleBrowserKeyDown}
      onClick={closeAllChromePopovers}
      className={`flex flex-col h-full w-full select-none text-xs font-sans relative outline-none ${
        isDarkTheme ? 'dark bg-[#202124]' : 'bg-white'
      }`}
    >
      {/* 1. Unified Chrome Refresh Material You Tab Strip (acts as Windows 11 titlebar; pr-[144px] clears - □ ×) */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        style={
          !isIncognito
            ? {
                backgroundColor: isDarkTheme
                  ? activeProfileTheme.stripDarkHex
                  : activeProfileTheme.stripLightHex,
              }
            : undefined
        }
        className={`flex items-end gap-0.5 pl-2 pr-[144px] h-[40px] pt-1.5 shrink-0 ${chromeHeaderBg} relative z-40 transition-colors duration-200`}
      >
        {/* Vertical Tabs / Workspaces Toggle Button */}
        <button
          type="button"
          data-testid="chrome-vertical-tabs-toggle"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setVerticalTabsMode((v) => !v);
          }}
          className={`mb-1 mr-1 w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            verticalTabsMode
              ? 'bg-[#1a73e8] text-white'
              : isDarkTheme
              ? 'bg-white/[0.08] hover:bg-white/[0.16] text-neutral-200'
              : 'bg-[#a8c7fa]/35 hover:bg-[#a8c7fa]/65 text-[#041e49]'
          }`}
          title="Vertical Tabs & Workspaces"
          aria-label="Toggle Vertical Tabs and Workspaces"
        >
          <PanelLeft size={13} />
        </button>

        {/* Tab Search Button (v) - authentic Chrome Refresh circular badge */}
        <div className="relative mb-1 mr-1 shrink-0">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              const next = !showTabSearchPopover;
              closeAllChromePopovers();
              setTabSearchQuery('');
              setShowTabSearchPopover(next);
            }}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isDarkTheme
                ? 'bg-white/[0.1] hover:bg-white/[0.18] text-neutral-200'
                : 'bg-[#a8c7fa]/45 hover:bg-[#a8c7fa]/75 text-[#041e49]'
            }`}
            title="Search tabs"
            aria-label="Search tabs"
          >
            <ChevronDown size={14} />
          </button>

          {showTabSearchPopover && (
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute top-9 left-0 w-76 p-2.5 rounded-2xl border shadow-2xl z-50 win11-menu-pop ${
                isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-800'
              }`}
            >
              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full mb-2 ${
                  isDarkTheme ? 'bg-[#202124]' : 'bg-[#edf2fa]'
                }`}
              >
                <Search size={13} className="text-neutral-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={tabSearchQuery}
                  onChange={(e) => setTabSearchQuery(e.target.value)}
                  placeholder="Search tabs"
                  className="flex-1 bg-transparent text-xs outline-none"
                />
              </div>

              <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 px-2 pb-1">
                Open tabs ({tabs.length})
              </div>
              <div className="flex flex-col gap-0.5 max-h-44 overflow-y-auto">
                {tabs
                  .filter(
                    (t) =>
                      !tabSearchQuery.trim() ||
                      t.title.toLowerCase().includes(tabSearchQuery.toLowerCase()) ||
                      t.url.toLowerCase().includes(tabSearchQuery.toLowerCase())
                  )
                  .map((t) => (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-xs transition ${
                        t.id === activeTabId
                          ? 'bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8] font-medium'
                          : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTabId(t.id);
                          setInputUrl(t.type === 'home' ? '' : t.url);
                          setShowTabSearchPopover(false);
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left px-0.5 py-0.5 cursor-pointer"
                      >
                        <span className="shrink-0">{renderTabFaviconSlot(t)}</span>
                        <span className="truncate">{t.title}</span>
                      </button>
                      {!t.isPinned && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            closeTab(t.id, e);
                          }}
                          aria-label={`Close ${t.title}`}
                          className="p-0.5 rounded-full hover:bg-black/15 dark:hover:bg-white/15 shrink-0 cursor-pointer"
                          title="Close tab"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  ))}
              </div>

              {recentlyClosedTabs.length > 0 && (
                <>
                  <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-2" />
                  <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 px-2 pb-1">
                    Recently closed
                  </div>
                  <div className="flex flex-col gap-0.5 max-h-32 overflow-y-auto">
                    {recentlyClosedTabs.map((closed, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          reopenClosedTab(closed);
                          setShowTabSearchPopover(false);
                        }}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left text-xs cursor-pointer"
                      >
                        <RotateCcw size={12} className="text-neutral-400 shrink-0" />
                        <span className="truncate">{closed.title}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Tab Strip with Authentic Chrome Inverted Bottom Curves + Tab Groups */}
        <div className="flex-1 flex items-end gap-0 min-w-0 overflow-x-auto no-scrollbar h-full px-0.5">
          {tabs.map((tab, tabIdx) => {
            const isActive = tab.id === activeTabId;
            const isDragging = tab.id === draggedTabId;
            const isDragOver = tab.id === dragOverTabId && tab.id !== draggedTabId;
            const nextTab = tabs[tabIdx + 1];
            const prevTab = tabs[tabIdx - 1];
            const showRightDivider = !isActive && (!nextTab || nextTab.id !== activeTabId);
            const hasMediaAudio = Boolean(tab.isAudible) || tab.url.includes('youtube.com') || Boolean(tab.isMuted);
            const showGroupChip = Boolean(tab.group && prevTab?.group?.id !== tab.group.id);
            const groupMeta = tab.group ? TAB_GROUP_COLORS[tab.group.color] : null;
            const isGroupCollapsed = Boolean(tab.group && collapsedGroupIds[tab.group.id]);
            const groupTabCount = tab.group
              ? tabs.filter((t) => t.group?.id === tab.group?.id).length
              : 0;

            return (
              <React.Fragment key={tab.id}>
                {showGroupChip && tab.group && groupMeta && (
                  <button
                    type="button"
                    data-testid={`chrome-tab-group-pill-${tab.group.id}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleGroupCollapse(tab.group!.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      closeAllChromePopovers();
                      setGroupEditor({
                        x: e.clientX,
                        y: e.clientY + 12,
                        groupId: tab.group!.id,
                        title: tab.group!.title,
                        color: tab.group!.color,
                      });
                    }}
                    style={{ backgroundColor: groupMeta.hex }}
                    className="h-[20px] mb-[7px] mr-1 px-2 rounded-[6px] text-[10px] font-medium text-white shrink-0 shadow-2xs hover:brightness-110 transition cursor-pointer flex items-center gap-1"
                    title={`${tab.group.title} · Click to ${isGroupCollapsed ? 'expand' : 'collapse'}, right-click to edit`}
                  >
                    <span>{tab.group.title}</span>
                    {isGroupCollapsed && (
                      <span className="opacity-85 tabular-nums">({groupTabCount})</span>
                    )}
                  </button>
                )}

                {!isGroupCollapsed && (
                <div
                  data-testid={`chrome-tab-${tab.id}`}
                  draggable={!tab.isPinned}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (tabHoverTimerRef.current) window.clearTimeout(tabHoverTimerRef.current);
                    tabHoverTimerRef.current = window.setTimeout(() => {
                      setHoveredTabCard({ tabId: tab.id, left: rect.left, top: rect.bottom + 6 });
                    }, 260);
                  }}
                  onMouseLeave={() => {
                    if (tabHoverTimerRef.current) {
                      window.clearTimeout(tabHoverTimerRef.current);
                      tabHoverTimerRef.current = null;
                    }
                    setHoveredTabCard((prev) => (prev?.tabId === tab.id ? null : prev));
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setHoveredTabCard(null);
                    if (e.button === 1 && !tab.isPinned) {
                      e.preventDefault();
                      closeTab(tab.id);
                    }
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setHoveredTabCard(null);
                    closeAllChromePopovers();
                    setNewGroupName(tab.group?.title || 'Group');
                    setTabContextMenu({ x: e.clientX, y: e.clientY, tabId: tab.id });
                  }}
                  onDragStart={(e) => {
                    if ((e.target as HTMLElement).closest('button')) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.setData('text/plain', tab.id);
                    setDraggedTabId(tab.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverTabId !== tab.id) {
                      setDragOverTabId(tab.id);
                    }
                  }}
                  onDragEnd={() => {
                    setDraggedTabId(null);
                    setDragOverTabId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropTab(draggedTabId, tab.id);
                  }}
                  onClick={() => {
                    setHoveredTabCard(null);
                    setActiveTabId(tab.id);
                    setInputUrl(tab.type === 'home' ? '' : tab.url);
                  }}
                  onAuxClick={(e) => {
                    if (e.button === 1 && !tab.isPinned) {
                      e.preventDefault();
                      e.stopPropagation();
                      closeTab(tab.id, e);
                    }
                  }}
                  className={`group/tab relative flex items-center gap-2 px-3 select-none cursor-default transition-colors duration-75 ${
                    tab.isPinned
                      ? 'w-10 justify-center px-1 shrink-0'
                      : 'max-w-[236px] min-w-[116px] flex-1'
                  } ${
                    isActive
                      ? `h-[34px] rounded-t-[10px] z-10 ${tabActiveBg}`
                      : `h-[28px] mb-[3px] rounded-[8px] ${tabInactiveBg}`
                  } ${isDragging ? 'opacity-40 scale-95' : 'opacity-100'} ${
                    isDragOver ? 'ring-2 ring-[#1a73e8]' : ''
                  }`}
                >
                  {/* Group underline / top accent line */}
                  {groupMeta && (
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: groupMeta.hex }}
                      className={`absolute left-1.5 right-1.5 h-[2px] rounded-full pointer-events-none ${
                        isActive ? 'top-0' : 'bottom-0'
                      }`}
                    />
                  )}

                  {/* Inverted Chrome bottom-left and bottom-right corner flares on active tab */}
                  {isActive && (
                    <>
                      <svg
                        width="8"
                        height="8"
                        viewBox="0 0 8 8"
                        aria-hidden="true"
                        className="absolute -left-[8px] bottom-0 pointer-events-none"
                      >
                        <path d="M 8 0 L 8 8 L 0 8 A 8 8 0 0 0 8 0 Z" fill={chromeToolbarHex} />
                      </svg>
                      <svg
                        width="8"
                        height="8"
                        viewBox="0 0 8 8"
                        aria-hidden="true"
                        className="absolute -right-[8px] bottom-0 pointer-events-none"
                      >
                        <path d="M 0 0 L 0 8 L 8 8 A 8 8 0 0 1 0 0 Z" fill={chromeToolbarHex} />
                      </svg>
                    </>
                  )}

                  {/* Authentic Real Chrome Website Favicon, Spinner, or Memory Saver Sleep Ring */}
                  <span
                    className={`shrink-0 flex items-center justify-center w-4 h-4 ${
                      tab.type === 'web' && !liveWebTabIds.has(tab.id)
                        ? 'rounded-full border border-dashed border-neutral-500/80 opacity-65'
                        : ''
                    }`}
                    title={
                      tab.type === 'web' && !liveWebTabIds.has(tab.id)
                        ? 'Memory Saver: tab is inactive to save memory'
                        : undefined
                    }
                  >
                    {renderTabFaviconSlot(tab)}
                  </span>

                  {!tab.isPinned && (
                    <span className="truncate flex-1 text-[12px] font-normal tracking-[-0.005em] pointer-events-none">
                      {tab.title}
                    </span>
                  )}

                  {/* Clickable Chrome Tab Audio / Mute Badge */}
                  {hasMediaAudio && (
                    <button
                      type="button"
                      data-testid="tab-audio-toggle"
                      data-audio-playing={tab.isAudible ? 'true' : 'false'}
                      data-audio-muted={tab.isMuted ? 'true' : 'false'}
                      draggable={false}
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMuteTab(tab.id);
                      }}
                      title={tab.isMuted ? 'Unmute site' : 'Mute site'}
                      aria-label={tab.isMuted ? `Unmute ${tab.title}` : `Mute ${tab.title}`}
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                        tab.isMuted
                          ? 'text-red-500 hover:bg-red-500/15'
                          : 'text-neutral-500 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/15'
                      }`}
                    >
                      {tab.isMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                    </button>
                  )}

                  {/* Close Tab Button */}
                  {!tab.isPinned && (
                    <button
                      type="button"
                      draggable={false}
                      aria-label={`Close tab ${tab.title}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => closeTab(tab.id, e)}
                      className={`w-4 h-4 rounded-full flex items-center justify-center hover:bg-black/15 dark:hover:bg-white/20 transition-opacity duration-75 shrink-0 cursor-pointer ${
                        isActive ? 'opacity-80 hover:opacity-100' : 'opacity-0 group-hover/tab:opacity-100'
                      }`}
                      title="Close tab"
                    >
                      <X size={11} className="pointer-events-none" />
                    </button>
                  )}
                </div>
                )}

                {!isGroupCollapsed && showRightDivider && (
                  <span
                    aria-hidden="true"
                    className={`w-px h-4 mb-[9px] mx-0.5 shrink-0 transition-opacity ${
                      isDarkTheme ? 'bg-white/[0.16]' : 'bg-[#041e49]/18'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}

          {/* New Tab Button (+) */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={() => createTab()}
            className="w-7 h-7 mb-[4px] ml-0.5 rounded-full hover:bg-black/[0.08] dark:hover:bg-white/[0.12] flex items-center justify-center text-neutral-700 dark:text-neutral-300 transition shrink-0 cursor-pointer"
            title="New tab (Ctrl+T)"
            aria-label="New tab"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>

      {/* 2. Chrome Material You Toolbar & Pill Omnibox */}
      <div className={`flex items-center gap-1.5 px-2.5 h-[40px] border-b shrink-0 relative z-30 ${chromeToolbarBg}`}>
        {/* Navigation buttons: Back, Forward, Reload/Stop, Home */}
        <div className="flex items-center gap-0.5 text-neutral-700 dark:text-neutral-200 relative">
          <button
            type="button"
            onClick={handleBack}
            onContextMenu={(e) => {
              if (activeTab.historyIndex <= 0) return;
              e.preventDefault();
              e.stopPropagation();
              closeAllChromePopovers();
              setHistoryDropdownDir('back');
            }}
            disabled={activeTab.historyIndex <= 0}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
              activeTab.historyIndex <= 0
                ? 'opacity-30 cursor-not-allowed'
                : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer'
            }`}
            title="Click to go back, right-click to see history"
            aria-label="Back"
          >
            <ArrowLeft size={15} />
          </button>

          <button
            type="button"
            onClick={handleForward}
            onContextMenu={(e) => {
              if (activeTab.historyIndex >= activeTab.historyStack.length - 1) return;
              e.preventDefault();
              e.stopPropagation();
              closeAllChromePopovers();
              setHistoryDropdownDir('forward');
            }}
            disabled={activeTab.historyIndex >= activeTab.historyStack.length - 1}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
              activeTab.historyIndex >= activeTab.historyStack.length - 1
                ? 'opacity-30 cursor-not-allowed'
                : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer'
            }`}
            title="Click to go forward, right-click to see history"
            aria-label="Forward"
          >
            <ArrowRight size={15} />
          </button>

          {/* Back / Forward Tab History Stack Dropdown */}
          {historyDropdownDir && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute top-9 left-0 w-72 p-1.5 rounded-xl border shadow-2xl z-50 flex flex-col gap-0.5 text-xs win11-menu-pop ${
                isDarkTheme
                  ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
                  : 'bg-white border-neutral-200 text-neutral-800'
              }`}
            >
              {(historyDropdownDir === 'back'
                ? activeTab.historyStack
                    .slice(0, activeTab.historyIndex)
                    .map((u, idx) => ({ u, idx }))
                    .reverse()
                : activeTab.historyStack
                    .slice(activeTab.historyIndex + 1)
                    .map((u, offset) => ({ u, idx: activeTab.historyIndex + 1 + offset }))
              ).map((entry) => (
                <button
                  key={`${entry.idx}-${entry.u}`}
                  type="button"
                  onClick={() => jumpToHistoryIndex(entry.idx)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left truncate cursor-pointer"
                >
                  <span className="shrink-0">{renderSiteFavicon(entry.u, undefined, 14)}</span>
                  <span className="truncate">{entry.u}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (isActiveTabLoading) {
                try {
                  tabIframesRef.current
                    .get(activeTab.id)
                    ?.contentWindow?.postMessage({ type: 'LINWIZE_STOP_LOADING' }, getProxyFrameTargetOrigin());
                } catch {}
                setLoadingTabIds((prev) => ({ ...prev, [activeTab.id]: false }));
              } else {
                handleReload();
              }
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition cursor-pointer"
            title={isActiveTabLoading ? 'Stop loading this page' : 'Reload this page'}
            aria-label={isActiveTabLoading ? 'Stop loading' : 'Reload'}
          >
            {isActiveTabLoading ? <X size={14} /> : <RotateCw size={14} />}
          </button>

          {showHomeButton && (
            <button
              type="button"
              onClick={() => navigateTo('chrome://newtab')}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition cursor-pointer"
              title="Open the home page"
              aria-label="Home"
            >
              <Home size={14} />
            </button>
          )}
        </div>

        {/* Authentic Chrome Material You Pill Omnibox */}
        <div className="flex-1 relative">
          {(() => {
            const trimmedOmni = inputUrl.trim();
            const lowerOmni = trimmedOmni.toLowerCase();
            const parsedScope = parseOmniboxScope(trimmedOmni);
            const isLikelyUrl =
              !parsedScope &&
              ((lowerOmni.includes('.') && !lowerOmni.includes(' ')) || lowerOmni.startsWith('chrome://'));

            type OmniboxItem = {
              text: string;
              display: string;
              type:
                | 'url'
                | 'search'
                | 'youtube'
                | 'bookmark'
                | 'history'
                | 'internal'
                | 'math'
                | 'bang'
                | 'switch-tab'
                | 'color';
              tabId?: string;
              colorHex?: string;
            };

            const scopeQuery = parsedScope ? parsedScope.query.toLowerCase() : lowerOmni;

            const matchingOpenTabs: OmniboxItem[] =
              parsedScope?.scope === 'tabs' || (trimmedOmni.length >= 2 && !parsedScope)
                ? tabs
                    .filter(
                      (t) =>
                        t.id !== activeTab.id &&
                        (!scopeQuery ||
                          t.title.toLowerCase().includes(scopeQuery) ||
                          t.url.toLowerCase().includes(scopeQuery))
                    )
                    .slice(0, parsedScope?.scope === 'tabs' ? 6 : 2)
                    .map((t) => ({
                      text: t.url,
                      display: `${t.title} — ${t.url}`,
                      type: 'switch-tab' as const,
                      tabId: t.id,
                    }))
                : [];

            const matchingBookmarks: OmniboxItem[] =
              parsedScope?.scope === 'bookmarks' || (trimmedOmni && !parsedScope)
                ? bookmarks
                    .filter(
                      (b) =>
                        !scopeQuery ||
                        b.name.toLowerCase().includes(scopeQuery) ||
                        b.url.toLowerCase().includes(scopeQuery)
                    )
                    .slice(0, parsedScope?.scope === 'bookmarks' ? 6 : 2)
                    .map((b) => ({
                      text: b.url,
                      display: `${b.name} — ${b.url}`,
                      type: 'bookmark' as const,
                    }))
                : [];

            const matchingHistory: OmniboxItem[] =
              parsedScope?.scope === 'history' || (trimmedOmni && !parsedScope)
                ? historyLog
                    .filter(
                      (h) =>
                        !scopeQuery ||
                        h.title.toLowerCase().includes(scopeQuery) ||
                        h.url.toLowerCase().includes(scopeQuery)
                    )
                    .slice(0, parsedScope?.scope === 'history' ? 6 : 2)
                    .map((h) => ({
                      text: h.url,
                      display: `${h.title} — ${h.url}`,
                      type: 'history' as const,
                    }))
                : [];

            const defaultSuggestions: OmniboxItem[] = [
              { text: 'https://www.youtube.com', display: 'youtube.com — YouTube', type: 'url' },
              { text: 'https://en.wikipedia.org', display: 'en.wikipedia.org — Wikipedia', type: 'url' },
              { text: 'https://poki.com', display: 'poki.com — Poki Games', type: 'url' },
              { text: 'https://github.com', display: 'github.com — GitHub', type: 'url' },
              { text: 'chrome://passwords', display: 'chrome://passwords — Password Manager', type: 'internal' },
              { text: 'chrome://settings', display: 'chrome://settings — Chrome Settings', type: 'internal' },
              { text: 'chrome://history', display: 'chrome://history — Browsing History', type: 'internal' },
            ];

            const quickResult = !parsedScope ? evaluateOmniboxBangOrMath(trimmedOmni) : null;
            const unitConv = !parsedScope && !quickResult ? evaluateUnitConversion(trimmedOmni) : null;
            const colorPrev = !parsedScope ? parseOmniboxColorPreview(trimmedOmni) : null;

            const quickRows: OmniboxItem[] = [];
            if (quickResult) {
              if (quickResult.kind === 'math') {
                quickRows.push({
                  text: `= ${quickResult.formatted}`,
                  display: `${quickResult.expression} = ${quickResult.formatted}`,
                  type: 'math',
                });
              } else {
                quickRows.push({
                  text: quickResult.url,
                  display: quickResult.label,
                  type: 'bang',
                });
              }
            }
            if (unitConv) {
              quickRows.push({
                text: `= ${unitConv.formatted}`,
                display: `${unitConv.expression} = ${unitConv.formatted}`,
                type: 'math',
              });
            }
            if (colorPrev) {
              quickRows.push({
                text: colorPrev.hex,
                display: `${colorPrev.hex} · ${colorPrev.rgb}`,
                type: 'color',
                colorHex: colorPrev.hex,
              });
            }

            const candidateItems: OmniboxItem[] = parsedScope
              ? parsedScope.scope === 'tabs'
                ? matchingOpenTabs
                : parsedScope.scope === 'bookmarks'
                ? matchingBookmarks
                : matchingHistory
              : trimmedOmni
              ? [
                  ...quickRows,
                  ...matchingOpenTabs,
                  {
                    text: trimmedOmni,
                    display: isLikelyUrl
                      ? trimmedOmni
                      : `${trimmedOmni} — ${searchEngine} Search`,
                    type: lowerOmni.startsWith('chrome://')
                      ? 'internal'
                      : isLikelyUrl
                      ? 'url'
                      : 'search',
                  },
                  ...matchingBookmarks,
                  ...matchingHistory,
                  ...liveSuggestions.map((text) => ({ text, display: text, type: 'search' as const })),
                  ...(!isLikelyUrl && !quickResult && !unitConv
                    ? [
                        {
                          text: buildYouTubeSearchUrl(trimmedOmni),
                          display: `Search YouTube for "${trimmedOmni}"`,
                          type: 'youtube' as const,
                        },
                      ]
                    : []),
                ]
              : defaultSuggestions;

            const seenSugg = new Set<string>();
            const omniboxItems = candidateItems
              .filter((item) => {
                const key = `${item.type}:${item.tabId || item.text.toLowerCase()}`;
                if (seenSugg.has(key)) return false;
                seenSugg.add(key);
                return true;
              })
              .slice(0, 8);

            const showFormattedOverlay = !isOmniboxFocused && activeTab.type !== 'home';

            return (
              <>
                <form
                  onClick={(e) => e.stopPropagation()}
                  onSubmit={(e) => {
                    e.preventDefault();
                    setIsOmniboxFocused(false);
                    setOmniboxActiveIdx(-1);
                    omniboxRef.current?.blur();
                    if (inputUrl.trim()) {
                      navigateTo(inputUrl);
                    }
                  }}
                  className={`w-full h-[32px] flex items-center gap-2 pl-1 pr-2 rounded-full border transition-all relative z-20 ${omniboxBg} ${
                    isOmniboxFocused
                      ? 'border-[#1a73e8] ring-2 ring-[#1a73e8]/25 bg-white dark:bg-[#202124] shadow-sm'
                      : 'hover:brightness-[0.98] dark:hover:brightness-110'
                  }`}
                >
                  {/* Chrome Refresh Site Info / Chrome Icon / Search Badge */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = !showSecurityModal;
                      closeAllChromePopovers();
                      setShowSecurityModal(next);
                    }}
                    className={`w-6 h-6 rounded-full flex items-center justify-center transition shrink-0 cursor-pointer ${
                      activeTab.type === 'home'
                        ? 'text-neutral-500 dark:text-neutral-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
                        : 'bg-white dark:bg-[#292a2d] shadow-2xs text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-white/15'
                    }`}
                    title="View site information"
                    aria-label="View site information"
                  >
                    {activeTab.type === 'home' ? (
                      <Search size={12} />
                    ) : activeTab.type === 'internal' ? (
                      <ChromeIcon size={13} />
                    ) : (
                      <SlidersHorizontal size={12} />
                    )}
                  </button>

                  {/* Chrome Scoped Site-Search Pill (@tabs, @bookmarks, @history) */}
                  {parsedScope && isOmniboxFocused && (
                    <span
                      data-testid="chrome-omnibox-scope-chip"
                      className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8] shrink-0 whitespace-nowrap"
                    >
                      {parsedScope.label}
                    </span>
                  )}

                  {/* Input + Unfocused Chrome Domain-Emphasis Overlay (1:1 character-aligned) */}
                  <div className="flex-1 relative min-w-0 h-full flex items-center">
                    {showFormattedOverlay && (
                      <div
                        data-testid="chrome-omnibox-display"
                        aria-hidden="true"
                        className="absolute inset-0 flex items-center text-[13px] pointer-events-none truncate select-none whitespace-pre"
                      >
                        {omniboxDisplayParts.scheme && (
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {omniboxDisplayParts.scheme}
                          </span>
                        )}
                        <span className="text-neutral-900 dark:text-neutral-100 font-normal">
                          {omniboxDisplayParts.host}
                        </span>
                        {omniboxDisplayParts.rest && (
                          <span className="text-neutral-500 dark:text-neutral-400 truncate">
                            {omniboxDisplayParts.rest}
                          </span>
                        )}
                      </div>
                    )}
                    <input
                      ref={omniboxRef}
                      data-testid="chrome-omnibox"
                      type="text"
                      value={isOmniboxFocused ? inputUrl : canonicalActiveUrl}
                      onPointerDown={(e) => {
                        const wasUnfocused = !isOmniboxFocused;
                        omniboxPointerGestureRef.current = {
                          active: true,
                          startX: e.clientX,
                          wasUnfocused,
                          dragged: false,
                        };
                        if (wasUnfocused) {
                          setInputUrl(canonicalActiveUrl);
                          setIsOmniboxFocused(true);
                        }
                      }}
                      onPointerMove={(e) => {
                        const g = omniboxPointerGestureRef.current;
                        if (g && g.active && !g.dragged && Math.abs(e.clientX - g.startX) > 4) {
                          g.dragged = true;
                        }
                      }}
                      onMouseUp={(e) => {
                        const g = omniboxPointerGestureRef.current;
                        omniboxPointerGestureRef.current = null;
                        const el = e.currentTarget;
                        if (
                          g &&
                          g.wasUnfocused &&
                          !g.dragged &&
                          el.selectionStart === el.selectionEnd
                        ) {
                          el.select();
                        }
                      }}
                      onFocus={(e) => {
                        const wasFocused = isOmniboxFocusedRef.current;
                        if (!wasFocused) {
                          setInputUrl(canonicalActiveUrl);
                          setIsOmniboxFocused(true);
                        }
                        // Keyboard focus (Ctrl+L / Tab) selects the full URL; pointer focus waits for mouseup so drag-highlighting works
                        if (!omniboxPointerGestureRef.current?.active) {
                          const el = e.currentTarget;
                          window.requestAnimationFrame(() => {
                            if (document.activeElement === el) el.select();
                          });
                        }
                      }}
                      onBlur={() => {
                        omniboxPointerGestureRef.current = null;
                        setIsOmniboxFocused(false);
                        setOmniboxActiveIdx(-1);
                        setInputUrl(canonicalActiveUrl);
                      }}
                      onChange={(e) => setInputUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Tab' && isOmniboxFocused) {
                          const token = inputUrl.trim().toLowerCase();
                          const tabShortcuts: Record<string, string> = {
                            youtube: '!yt ',
                            'youtube.com': '!yt ',
                            wikipedia: '!w ',
                            'wikipedia.org': '!w ',
                            github: '!gh ',
                            'github.com': '!gh ',
                            google: '!g ',
                            'google.com': '!g ',
                            bing: '!b ',
                            'bing.com': '!b ',
                            ddg: '!ddg ',
                            duckduckgo: '!ddg ',
                            '@tabs': '@tabs ',
                            '@bookmarks': '@bookmarks ',
                            '@history': '@history ',
                          };
                          if (tabShortcuts[token]) {
                            e.preventDefault();
                            setInputUrl(tabShortcuts[token]);
                            setOmniboxActiveIdx(-1);
                            return;
                          }
                        }
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          omniboxPointerGestureRef.current = null;
                          setInputUrl(canonicalActiveUrl);
                          setIsOmniboxFocused(false);
                          setOmniboxActiveIdx(-1);
                          omniboxRef.current?.blur();
                          return;
                        }
                        if (!isOmniboxFocused || omniboxItems.length === 0) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setOmniboxActiveIdx((prev) => (prev + 1) % omniboxItems.length);
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setOmniboxActiveIdx((prev) => (prev <= 0 ? omniboxItems.length - 1 : prev - 1));
                        } else if (e.key === 'Enter' && omniboxActiveIdx >= 0 && omniboxItems[omniboxActiveIdx]) {
                          e.preventDefault();
                          const chosen = omniboxItems[omniboxActiveIdx];
                          if (chosen.type === 'switch-tab' && chosen.tabId) {
                            const targetTab = tabs.find((t) => t.id === chosen.tabId);
                            if (targetTab) {
                              setActiveTabId(targetTab.id);
                              setInputUrl(getCanonicalOmniboxUrl(targetTab.url, targetTab.type));
                            }
                            setIsOmniboxFocused(false);
                            setOmniboxActiveIdx(-1);
                            omniboxRef.current?.blur();
                            return;
                          }
                          setIsOmniboxFocused(false);
                          setOmniboxActiveIdx(-1);
                          omniboxRef.current?.blur();
                          navigateTo(chosen.text);
                        }
                      }}
                      placeholder={`Search ${searchEngine} or type a URL`}
                      aria-label="Address and search bar"
                      className={`w-full bg-transparent text-[13px] outline-none min-w-0 select-text placeholder:text-neutral-500 dark:placeholder:text-neutral-400 ${
                        showFormattedOverlay
                          ? 'text-transparent caret-transparent'
                          : 'text-neutral-900 dark:text-neutral-100'
                      }`}
                    />
                  </div>

                  {/* Universal Site Render Engine Switcher (always accessible on web tabs and Direct Mode fallback search/wiki tabs) */}
                  {(isProxiedSite ||
                    ((activeTab.type === 'search' || activeTab.type === 'wiki') &&
                      /^https?:\/\//i.test(activeTab.url))) && (() => {
                    const effectiveDirectBadge =
                      (isManualDirectMode() ||
                        activeViewMode === 'direct' ||
                        (isStaticHostingWithoutBackend() && activeViewMode === 'proxy')) &&
                      activeViewMode !== 'reader' &&
                      activeViewMode !== 'source';
                    const badgeLabel = effectiveDirectBadge
                      ? 'Direct'
                      : activeViewMode !== 'proxy'
                      ? BROWSER_RENDER_ENGINES.find((e) => e.id === activeViewMode)?.shortLabel
                      : '';
                    const availableEngines = BROWSER_RENDER_ENGINES;
                    return (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        data-testid="chrome-engine-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = !showEngineMenu;
                          closeAllChromePopovers();
                          setShowEngineMenu(next);
                        }}
                        className={`rounded-full text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
                          badgeLabel
                            ? 'px-2 py-0.5 bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]'
                            : 'p-1 hover:bg-black/5 dark:hover:bg-white/10 text-neutral-500 dark:text-neutral-400'
                        }`}
                        title="Switch website compatibility engine (Proxy, Direct Mode, Mobile, Web Archive, Reader)"
                        aria-label="Switch site render engine"
                      >
                        <Layers size={12.5} />
                        {badgeLabel && (
                          <span className="hidden sm:inline">{badgeLabel}</span>
                        )}
                      </button>

                      {showEngineMenu && (
                        <div
                          data-testid="chrome-engine-menu"
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute top-9 right-0 w-72 p-2 rounded-2xl border shadow-2xl z-50 flex flex-col gap-1 win11-menu-pop ${
                            isDarkTheme
                              ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
                              : 'bg-white border-neutral-200 text-neutral-800'
                          }`}
                        >
                          <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08] mb-0.5">
                            <span className="text-[11.5px] font-semibold">Universal Site Engine</span>
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                              {effectiveDirectBadge ? 'Direct Mode' : 'Proxy Ready'}
                            </span>
                          </div>
                          {availableEngines.map((eng) => {
                            const manualDirect = isManualDirectMode() || isStaticHostingWithoutBackend();
                            const selected =
                              eng.id === 'direct'
                                ? (manualDirect || activeViewMode === 'direct') &&
                                  activeViewMode !== 'reader' &&
                                  activeViewMode !== 'source'
                                : eng.id === 'proxy'
                                ? !manualDirect && activeViewMode === 'proxy'
                                : activeViewMode === eng.id;
                            return (
                              <button
                                key={eng.id}
                                type="button"
                                data-testid={`chrome-engine-option-${eng.id}`}
                                onClick={() => {
                                  if (eng.id === 'direct') {
                                    markManualDirectMode();
                                    setActiveViewMode('direct');
                                    setTabs((prev) => {
                                      const downgraded = downgradeWebTabsForClientFallback(prev);
                                      return downgraded.changed ? downgraded.tabs : prev;
                                    });
                                  } else if (eng.id === 'proxy' || eng.id === 'mobile' || eng.id === 'archive') {
                                    clearManualDirectMode();
                                    setTabs((prev) => {
                                      const upgraded = upgradeFallbackTabsForLiveProxy(prev);
                                      return upgraded.changed ? upgraded.tabs : prev;
                                    });
                                    setActiveViewMode(eng.id);
                                    if (eng.id === 'proxy') {
                                      void fetchLinwizeEngineConfig({ forceProbe: true });
                                    }
                                  } else {
                                    const safe = resolveSafeRenderEngine(activeTab.url, eng.id);
                                    if (activeTab.type === 'search' || activeTab.type === 'wiki') {
                                      setTabs((prev) =>
                                        prev.map((t) =>
                                          t.id === activeTab.id && /^https?:\/\//i.test(t.url)
                                            ? { ...t, type: 'web', navVersion: (t.navVersion ?? 0) + 1 }
                                            : t
                                        )
                                      );
                                    }
                                    setActiveViewMode(safe.effectiveEngine);
                                  }
                                  setShowEngineMenu(false);
                                }}
                                className={`w-full px-2.5 py-2 rounded-xl text-left flex items-start justify-between gap-2 transition cursor-pointer ${
                                  selected
                                    ? 'bg-[#1a73e8]/12 text-[#1a73e8] dark:text-[#8ab4f8]'
                                    : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold leading-tight flex items-center gap-1.5">
                                    <span>
                                      {eng.id === 'direct' ? 'Direct Mode (No Proxy)' : eng.label}
                                    </span>
                                  </div>
                                  <div className="text-[10.5px] opacity-70 leading-snug mt-0.5">
                                    {eng.id === 'direct'
                                      ? 'Client-side direct & reader view (recommended on restricted school networks)'
                                      : eng.description}
                                  </div>
                                </div>
                                {selected && <Check size={14} className="shrink-0 mt-0.5" />}
                              </button>
                            );
                          })}
                          <div className="pt-1 mt-0.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                            <button
                              type="button"
                              data-testid="chrome-save-snapshot-btn"
                              onClick={async () => {
                                setShowEngineMenu(false);
                                try {
                                  const res = await fetch(resolveBackendUrl(encodeStealthProxyUrl(activeTab.url)));
                                  const html = await res.text();
                                  const fileName = buildDownloadFilename(
                                    activeTab.url,
                                    activeTab.title || 'webpage'
                                  );
                                  onSaveDownloadToFs?.(fileName, html.slice(0, 180000));
                                } catch {}
                              }}
                              className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-medium flex items-center gap-2 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Download size={13} className="text-[#1a73e8] dark:text-[#8ab4f8]" />
                              <span>Save page snapshot to Downloads</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    );
                  })()}

                  {/* Chrome Live Google Translate Button + Popover (shown when active/open) */}
                  {isProxiedSite && activeViewMode === 'proxy' && (() => {
                    const trState: TranslateTabState = translateByTab[activeTab.id] || {
                      status: 'idle',
                      targetLang: 'es',
                      count: 0,
                    };
                    if (!showTranslatePopover && trState.status !== 'translated') return null;
                    return (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          data-testid="chrome-translate-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = !showTranslatePopover;
                            closeAllChromePopovers();
                            setShowTranslatePopover(next);
                          }}
                          className={`p-1 rounded-full transition shrink-0 cursor-pointer ${
                            showTranslatePopover || trState.status === 'translated'
                              ? 'bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]'
                              : 'hover:bg-black/5 dark:hover:bg-white/10 text-neutral-500 dark:text-neutral-400'
                          }`}
                          title="Translate this page"
                          aria-label="Translate this page"
                        >
                          <Languages size={13.5} />
                        </button>
                        {showTranslatePopover && (
                          <ChromeTranslatePopover
                            isDark={isDarkTheme}
                            state={trState}
                            onTranslate={handleTranslateActivePage}
                            onRestoreOriginal={handleRestoreTranslation}
                            onClose={() => setShowTranslatePopover(false)}
                          />
                        )}
                      </div>
                    );
                  })()}

                  {/* Chrome Password Autofill / Save Key inside Omnibox (only when site has saved/pending credentials) */}
                  {isProxiedSite && (() => {
                    const matchingPws = savedPasswords.filter(
                      (p) =>
                        activeOriginKey &&
                        (p.site.toLowerCase().includes(activeOriginKey.toLowerCase()) ||
                          activeOriginKey.toLowerCase().includes(p.site.toLowerCase().replace(/^www\./, '')))
                    );
                    const hasHighlight = Boolean(pendingPasswordCapture) || matchingPws.length > 0;
                    if (!hasHighlight && !showAutofillPopover) return null;
                    return (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          data-testid="chrome-autofill-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = !showAutofillPopover;
                            closeAllChromePopovers();
                            setAutofillFeedback(null);
                            setShowAutofillPopover(next);
                          }}
                          className={`p-1 rounded-full transition shrink-0 cursor-pointer ${
                            showAutofillPopover || hasHighlight
                              ? 'bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]'
                              : 'hover:bg-black/5 dark:hover:bg-white/10 text-neutral-500 dark:text-neutral-400'
                          }`}
                          title="Manage and autofill passwords for this site"
                          aria-label="Passwords for this site"
                        >
                          <KeyRound size={13} />
                        </button>
                        {showAutofillPopover && (
                          <ChromeAutofillPopover
                            isDark={isDarkTheme}
                            originKey={activeOriginKey}
                            matchingPasswords={matchingPws}
                            pendingCapture={pendingPasswordCapture}
                            autofillFeedback={autofillFeedback}
                            onAutofill={handleAutofillIntoActiveTab}
                            onSavePending={handleSavePendingPassword}
                            onDismissPending={() => setPendingPasswordCapture(null)}
                            onOpenPasswordManager={() => {
                              setShowAutofillPopover(false);
                              openOrFocusInternalPage('chrome://passwords', 'Password Manager');
                            }}
                            onClose={() => setShowAutofillPopover(false)}
                          />
                        )}
                      </div>
                    );
                  })()}

                  {/* Share & QR Code Popover (triggered from Chrome 3-dot menu > Save and share) */}
                  {activeTab.type !== 'home' && showSharePopover && (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        data-testid="chrome-share-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowSharePopover(false);
                        }}
                        className="p-1 rounded-full transition shrink-0 cursor-pointer bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]"
                        title="Share this page & create QR code"
                        aria-label="Share this page"
                      >
                        <Share2 size={13} />
                      </button>

                      {(() => {
                        const qrMatrix = encodeQrMatrix(activeTab.url);
                        const qrSize = qrMatrix.length;
                        const quiet = 2;
                        const viewDim = qrSize + quiet * 2;
                        return (
                          <div
                            data-testid="chrome-share-popover"
                            role="dialog"
                            aria-label="Share and QR code"
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute top-9 right-0 w-72 p-4 rounded-2xl border shadow-2xl z-50 flex flex-col gap-3 win11-menu-pop ${
                              isDarkTheme
                                ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
                                : 'bg-white border-neutral-200 text-neutral-800'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-[13px] font-semibold">
                                <QrCode size={15} className="text-[#1a73e8]" />
                                <span>Share &amp; QR Code</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setShowSharePopover(false)}
                                className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                aria-label="Close share popover"
                              >
                                <X size={13} />
                              </button>
                            </div>

                            <div className="flex flex-col items-center gap-2 p-3 rounded-xl bg-white border border-black/10">
                              <svg
                                viewBox={`0 0 ${viewDim} ${viewDim}`}
                                width="152"
                                height="152"
                                shapeRendering="crispEdges"
                                aria-label={`QR code for ${activeTab.url}`}
                              >
                                <rect width={viewDim} height={viewDim} fill="#ffffff" />
                                {qrMatrix.map((row, r) =>
                                  row.map((cell, c) =>
                                    cell ? (
                                      <rect
                                        key={`${r}-${c}`}
                                        x={c + quiet}
                                        y={r + quiet}
                                        width="1"
                                        height="1"
                                        fill="#111827"
                                      />
                                    ) : null
                                  )
                                )}
                              </svg>
                              <div className="text-[10.5px] text-neutral-500 truncate max-w-full px-1">
                                {activeTab.url}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                data-testid="chrome-share-copy-btn"
                                onClick={() => {
                                  navigator.clipboard?.writeText(activeTab.url);
                                  setShareCopied(true);
                                  window.setTimeout(() => setShareCopied(false), 1800);
                                }}
                                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium cursor-pointer"
                              >
                                {shareCopied ? <Check size={13} /> : <Copy size={13} />}
                                <span>{shareCopied ? 'Copied!' : 'Copy link'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const svgStr = buildQrSvgString(activeTab.url);
                                  const fileName = buildDownloadFilename(
                                    `${activeOriginKey}_qr`,
                                    'svg'
                                  );
                                  onSaveDownloadToFs?.(fileName, svgStr);
                                  setDownloads((prev) => [
                                    {
                                      id: 'dl-' + Date.now(),
                                      fileName,
                                      size: `${Math.max(1, Math.round(svgStr.length / 1024))} KB`,
                                      progress: 100,
                                      completed: true,
                                      date: 'Just now',
                                      sourceUrl: activeTab.url,
                                    },
                                    ...prev,
                                  ]);
                                  setShowSharePopover(false);
                                }}
                                className="px-3 py-1.5 rounded-full border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-xs font-medium cursor-pointer"
                              >
                                Download QR
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Per-Origin Zoom Indicator if changed */}
                  {zoomLevel !== 100 && (
                    <button
                      type="button"
                      data-testid="chrome-zoom-indicator"
                      onClick={() => setZoomByOrigin((prev) => resetZoomForUrl(prev, activeTab.url))}
                      className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-black/5 dark:bg-white/10 hover:bg-black/10 text-neutral-600 dark:text-neutral-300 shrink-0 cursor-pointer"
                      title={`Zoom ${zoomLevel}% for ${activeOriginKey} — click to reset to 100%`}
                    >
                      {zoomLevel}%
                    </button>
                  )}

                  {/* Bookmark Star -> Opens Chrome Bookmark Added / Edit Popover */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      data-testid="chrome-bookmark-star"
                      onClick={handleBookmarkStarClick}
                      className={`p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0 cursor-pointer ${
                        isBookmarked ? 'text-[#1a73e8] dark:text-[#8ab4f8]' : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                      title={isBookmarked ? 'Edit bookmark for this tab' : 'Bookmark this tab'}
                      aria-label={isBookmarked ? 'Edit bookmark' : 'Bookmark this tab'}
                    >
                      <Star size={14} className={isBookmarked ? 'fill-current' : ''} />
                    </button>

                    {showBookmarkEditor && (
                      <div
                        data-testid="chrome-bookmark-popover"
                        role="dialog"
                        aria-label="Bookmark editor"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (existingBookmark) {
                              updateBookmarkById(existingBookmark.id, bookmarkEditName, existingBookmark.url);
                            }
                            setShowBookmarkEditor(false);
                          }
                        }}
                        className={`absolute top-9 right-0 w-72 p-4 rounded-2xl border shadow-2xl z-50 flex flex-col gap-3 win11-menu-pop ${
                          isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-semibold">
                            {existingBookmark ? 'Bookmark added' : 'Add bookmark'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowBookmarkEditor(false)}
                            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            aria-label="Close bookmark popover"
                          >
                            <X size={13} />
                          </button>
                        </div>
                        <div className="flex flex-col gap-2 text-xs">
                          <label className="flex items-center gap-2">
                            <span className="w-12 text-[11px] text-neutral-500 shrink-0">Name</span>
                            <input
                              type="text"
                              value={bookmarkEditName}
                              onChange={(e) => setBookmarkEditName(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
                            />
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="w-12 text-[11px] text-neutral-500 shrink-0">Folder</span>
                            <div className="flex-1 px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/10 text-xs opacity-80">
                              Bookmarks bar
                            </div>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                          {existingBookmark && (
                            <button
                              type="button"
                              onClick={() => {
                                removeBookmarkById(existingBookmark.id);
                                setShowBookmarkEditor(false);
                              }}
                              className="px-3.5 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (existingBookmark) {
                                updateBookmarkById(existingBookmark.id, bookmarkEditName, existingBookmark.url);
                              }
                              setShowBookmarkEditor(false);
                            }}
                            className="px-4 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium hover:bg-[#1557b0] cursor-pointer"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </form>

                {/* Site Info / Security, Permissions & Cookies Flyout */}
                {showSecurityModal && (
                  <div
                    data-testid="chrome-site-info-popover"
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute top-10 left-0 w-80 p-4 rounded-2xl border shadow-2xl z-50 win11-menu-pop flex flex-col gap-3 ${
                      isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs mb-1">
                        <ShieldCheck size={16} />
                        <span>
                          {activeTab.type === 'internal'
                            ? 'Chrome Internal Page'
                            : 'Connection is secure (Linwize Tunnel)'}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium truncate opacity-80">{activeOriginKey}</div>
                      <p className="text-[10.5px] text-neutral-500 dark:text-neutral-400 leading-relaxed mt-1">
                        {activeTab.type === 'internal'
                          ? 'You are viewing a built-in Google Chrome page.'
                          : 'HTML, scripts, cookies, WebSockets, and media are routed securely through Linwize.'}
                      </p>
                    </div>

                    {activeTab.type !== 'internal' && (
                      <div
                        className={`p-2.5 rounded-xl border text-[11px] flex flex-col gap-2 ${
                          isDarkTheme
                            ? 'bg-white/[0.03] border-white/[0.08]'
                            : 'bg-neutral-50 border-black/[0.08]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Sound</span>
                          <select
                            aria-label="Site sound permission"
                            value={activeSitePerms.sound}
                            onChange={(e) => {
                              const nextVal = e.target.value as 'allow' | 'mute';
                              setSitePermissions((prev) =>
                                updateSitePermissions(prev, activeTab.url, { sound: nextVal })
                              );
                              setTabs((prev) =>
                                prev.map((t) =>
                                  extractOriginKey(t.url) === activeOriginKey
                                    ? { ...t, isMuted: nextVal === 'mute' }
                                    : t
                                )
                              );
                            }}
                            className="px-2 py-0.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-[11px] outline-none"
                          >
                            <option value="allow" className="text-neutral-900">Allow</option>
                            <option value="mute" className="text-neutral-900">Mute site</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="font-medium">Force Dark Mode</span>
                          <select
                            aria-label="Site force dark mode"
                            value={activeSitePerms.forceDark}
                            onChange={(e) => {
                              const nextVal = e.target.value as 'default' | 'on' | 'off';
                              setSitePermissions((prev) =>
                                updateSitePermissions(prev, activeTab.url, { forceDark: nextVal })
                              );
                            }}
                            className="px-2 py-0.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-[11px] outline-none"
                          >
                            <option value="default" className="text-neutral-900">Global default</option>
                            <option value="on" className="text-neutral-900">Always dark</option>
                            <option value="off" className="text-neutral-900">Always light</option>
                          </select>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="font-medium">Pop-ups &amp; redirects</span>
                          <select
                            aria-label="Site pop-ups permission"
                            value={activeSitePerms.popups}
                            onChange={(e) => {
                              const nextVal = e.target.value as 'block' | 'allow';
                              setSitePermissions((prev) =>
                                updateSitePermissions(prev, activeTab.url, { popups: nextVal })
                              );
                            }}
                            className="px-2 py-0.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-[11px] outline-none"
                          >
                            <option value="block" className="text-neutral-900">Blocked</option>
                            <option value="allow" className="text-neutral-900">Allowed</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div
                      className={`p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                        isDarkTheme
                          ? 'bg-white/[0.04] border-white/[0.08] text-neutral-200'
                          : 'bg-neutral-50 border-black/[0.08] text-neutral-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Cookie size={14} className="text-[#1a73e8] shrink-0" />
                        <div className="truncate">
                          <div className="font-medium truncate">
                            {cookiePolicy === 'block-all'
                              ? 'Cookies blocked'
                              : cookiePolicy === 'block-third-party'
                              ? 'First-party cookies accepted'
                              : 'Cookies and site data'}
                          </div>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                            {siteCookieCount} on this site · {totalCookieCount} stored
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openOrFocusInternalPage('chrome://settings', 'Settings')}
                        className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-black/[0.06] dark:bg-white/[0.08] hover:bg-black/10 dark:hover:bg-white/15 shrink-0 cursor-pointer"
                      >
                        Settings
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {activeTab.type !== 'internal' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSitePermissions((prev) => resetSitePermissions(prev, activeTab.url));
                            void handleClearSiteDataAndReload();
                          }}
                          className="flex-1 py-1.5 rounded-full border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] font-medium cursor-pointer"
                        >
                          Clear data &amp; reload
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowSecurityModal(false)}
                        className="flex-1 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium hover:bg-[#1557b0] transition cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}

                {/* Unified Omnibox Autocomplete Dropdown */}
                {isOmniboxFocused && omniboxItems.length > 0 && (
                    <div
                      className={`absolute top-10 left-0 right-0 rounded-2xl border shadow-2xl z-30 overflow-hidden py-1.5 flex flex-col ${
                        isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-800'
                      }`}
                    >
                      {omniboxItems.map((sugg, i) => {
                        const isHighlighted = i === omniboxActiveIdx;
                        return (
                          <button
                            key={`${sugg.type}-${sugg.text}-${i}`}
                            type="button"
                            onMouseEnter={() => setOmniboxActiveIdx(i)}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                if (sugg.type === 'switch-tab' && sugg.tabId) {
                                  const targetTab = tabs.find((t) => t.id === sugg.tabId);
                                  if (targetTab) {
                                    setActiveTabId(targetTab.id);
                                    setInputUrl(targetTab.type === 'home' ? '' : targetTab.url);
                                  }
                                  setIsOmniboxFocused(false);
                                  setOmniboxActiveIdx(-1);
                                  omniboxRef.current?.blur();
                                  return;
                                }
                                if (sugg.type === 'math' || sugg.type === 'color') {
                                  const ans = sugg.text.replace(/^=\s*/, '');
                                  navigator.clipboard?.writeText(ans).catch(() => {});
                                  setInputUrl(ans);
                                  return;
                                }
                                setIsOmniboxFocused(false);
                                setOmniboxActiveIdx(-1);
                                omniboxRef.current?.blur();
                                navigateTo(sugg.text);
                              }}
                              className={`flex items-center justify-between px-4 py-2 transition text-left text-xs cursor-pointer ${
                                isHighlighted
                                  ? 'bg-[#1a73e8]/15 dark:bg-[#8ab4f8]/20'
                                  : 'hover:bg-black/5 dark:hover:bg-white/10'
                              }`}
                            >
                              <div className="flex items-center gap-3 truncate">
                                {sugg.type === 'color' && sugg.colorHex ? (
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                                    style={{ backgroundColor: sugg.colorHex }}
                                  />
                                ) : sugg.type === 'switch-tab' ? (
                                  <ArrowLeftRight size={13} className="text-[#1a73e8] shrink-0" />
                                ) : sugg.type === 'math' ? (
                                  <Calculator size={13} className="text-emerald-500 shrink-0" />
                                ) : sugg.type === 'bang' ? (
                                  <Sparkles size={13} className="text-[#1a73e8] shrink-0" />
                                ) : sugg.type === 'bookmark' ? (
                                  <Star size={13} className="text-[#1a73e8] fill-current shrink-0" />
                                ) : sugg.type === 'history' ? (
                                  <Clock size={13} className="text-neutral-400 shrink-0" />
                                ) : sugg.type === 'internal' ? (
                                  <ChromeIcon size={13} className="shrink-0" />
                                ) : sugg.type === 'url' ? (
                                  <Globe size={13} className="text-emerald-500 shrink-0" />
                                ) : sugg.type === 'youtube' ? (
                                  renderSiteFavicon('https://www.youtube.com', undefined, 14)
                                ) : (
                                  <Search size={13} className="text-neutral-400 shrink-0" />
                                )}
                                <span
                                  className={`truncate ${
                                    sugg.type === 'math'
                                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                      : i === 0 && trimmedOmni
                                      ? 'font-semibold text-[#1a73e8] dark:text-[#8ab4f8]'
                                      : ''
                                  }`}
                                >
                                  {sugg.display}
                                </span>
                              </div>
                              {sugg.type === 'switch-tab' ? (
                                <span
                                  data-testid="chrome-switch-to-tab-badge"
                                  className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-[#1a73e8]/40 text-[#1a73e8] dark:text-[#8ab4f8] shrink-0 ml-2"
                                >
                                  Switch to this tab
                                </span>
                              ) : (
                                <span className="text-[10px] text-neutral-400 shrink-0 ml-2">
                                  {sugg.type === 'math'
                                    ? 'Instant Answer · Click to copy'
                                    : sugg.type === 'color'
                                    ? 'Color · Click to copy'
                                    : sugg.type === 'bang'
                                    ? 'Quick Shortcut'
                                    : sugg.type === 'bookmark'
                                    ? 'Bookmark'
                                    : sugg.type === 'history'
                                    ? 'History'
                                    : sugg.type === 'internal'
                                    ? 'Chrome page'
                                    : sugg.type === 'url'
                                    ? 'Proxy Web'
                                    : sugg.type === 'youtube'
                                    ? 'YouTube'
                                    : `${searchEngine} Search`}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                  )}
              </>
            );
          })()}
        </div>

        {/* Right Chrome Actions: Extensions (Linwize Tunnel), Side Panel, Downloads, Profile, 3-dot Menu */}
        <div className="flex items-center gap-0.5 text-neutral-700 dark:text-neutral-200 relative">
          {/* Extensions Puzzle Icon (Linwize Proxy v5 + Ad Shield + Dark Reader + Stealth UA) */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const next = !showExtensionsPopover;
                closeAllChromePopovers();
                setShowExtensionsPopover(next);
              }}
              className={`relative w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
                isTabCloakActive || forceDarkReader
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
              }`}
              title="Extensions · Linwize Proxy v5"
              aria-label="Extensions"
            >
              <Puzzle size={15} />
              {adBlockerEnabled && blockedAdsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-emerald-600 text-white text-[8px] font-bold flex items-center justify-center tabular-nums">
                  {blockedAdsCount > 99 ? '99+' : blockedAdsCount}
                </span>
              )}
            </button>

            {showExtensionsPopover && (
              <div
                onClick={(e) => e.stopPropagation()}
                data-testid="linwize-extensions-popover"
                className={`absolute top-9 right-0 w-80 p-3.5 rounded-2xl border shadow-2xl z-50 flex flex-col gap-2.5 win11-menu-pop max-h-[82vh] overflow-y-auto ${
                  isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                      <ShieldCheck size={15} />
                    </div>
                    <div>
                      <div className="text-xs font-semibold">Linwize Proxy Engine v5</div>
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                        {adBlockerEnabled
                          ? `Shield Active · ${blockedAdsCount} ads/trackers blocked`
                          : 'Ad Shield Paused'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={triggerPanicCloak}
                    title="Instant Panic Cloak (Ctrl+Shift+X)"
                    aria-label="Panic cloak"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/12 text-red-600 dark:text-red-400 hover:bg-red-500/20 text-[10px] font-semibold cursor-pointer"
                  >
                    <AlertTriangle size={11} />
                    <span>Panic</span>
                  </button>
                </div>

                {/* Real Toggleable Extensions: Ad Shield & Dark Reader */}
                <div className="grid grid-cols-1 gap-1.5">
                  <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] cursor-pointer">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium">Ad &amp; Tracker Shield</div>
                        <div className="text-[10px] opacity-65">Blocks ads &amp; telemetry on proxied sites</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="linwize-adblock-toggle"
                      checked={adBlockerEnabled}
                      onChange={(e) => void updateLinwizeEngineConfig({ adBlockerEnabled: e.target.checked })}
                      className="accent-[#1a73e8] w-4 h-4 cursor-pointer shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] cursor-pointer">
                    <div className="flex items-center gap-2 min-w-0">
                      <Moon size={14} className="text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium">Dark Reader (Force Dark)</div>
                        <div className="text-[10px] opacity-65">Universal dark mode on light websites</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="linwize-dark-reader-toggle"
                      checked={forceDarkReader}
                      onChange={(e) => setForceDarkReader(e.target.checked)}
                      className="accent-[#1a73e8] w-4 h-4 cursor-pointer shrink-0"
                    />
                  </label>
                </div>

                {/* Stealth User-Agent Spoofer & Referer Privacy */}
                <div className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">Stealth User-Agent</span>
                    <label className="flex items-center gap-1.5 text-[10px] opacity-80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stripReferer}
                        onChange={(e) => void updateLinwizeEngineConfig({ stripReferer: e.target.checked })}
                        className="accent-[#1a73e8] w-3.5 h-3.5"
                      />
                      <span>Strip Referer</span>
                    </label>
                  </div>
                  <select
                    aria-label="Stealth User-Agent Preset"
                    data-testid="linwize-ua-select"
                    value={userAgentPreset}
                    onChange={(e) => {
                      const nextPreset = e.target.value as UserAgentPreset;
                      void updateLinwizeEngineConfig({ userAgentPreset: nextPreset });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#202124] text-xs outline-none focus:border-[#1a73e8]"
                  >
                    {USER_AGENT_PRESETS.map((ua) => (
                      <option key={ua.id} value={ua.id}>
                        {ua.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tab Cloak Preset Switcher (Title + Favicon) */}
                <div className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05]">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-medium">Tab Cloak (Title + Favicon)</div>
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        Disguise tab title &amp; icon · Panic: Ctrl+Shift+X
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        isTabCloakActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-neutral-300 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {isTabCloakActive ? 'Active' : 'Off'}
                    </span>
                  </div>
                  <select
                    aria-label="Tab Cloak Preset"
                    data-testid="tab-cloak-select"
                    value={cloakPresetId}
                    onChange={(e) => setCloakPresetId(e.target.value as TabCloakPreset['id'])}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#202124] text-xs outline-none focus:border-[#1a73e8]"
                  >
                    {TAB_CLOAK_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quick Unblock Launch */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!quickProxyUrl.trim()) return;
                    const dest = quickProxyUrl.startsWith('http')
                      ? quickProxyUrl.trim()
                      : `https://${quickProxyUrl.trim()}`;
                    navigateTo(dest);
                    setQuickProxyUrl('');
                    setShowExtensionsPopover(false);
                  }}
                  className="flex flex-col gap-1.5"
                >
                  <label className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    Direct Proxy Tunnel Launch
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={quickProxyUrl}
                      onChange={(e) => setQuickProxyUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium cursor-pointer"
                    >
                      Go
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  onClick={() => openOrFocusInternalPage('chrome://extensions', 'Extensions')}
                  className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center gap-2 text-xs text-[#1a73e8] dark:text-[#8ab4f8] hover:underline cursor-pointer"
                >
                  <Settings size={13} />
                  <span>Manage extensions</span>
                </button>
              </div>
            )}
          </div>

          {/* Split-Screen Dual Pane Toggle (shown only when split-screen is active) */}
          {splitTabId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSplitTabId(null);
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]"
              title="Exit split-screen view"
              aria-label="Exit split-screen view"
            >
              <Columns2 size={15} />
            </button>
          )}

          {/* Global Media Controls Hub (Chrome Toolbar Music Note — shown when audio is playing, like real Chrome) */}
          {(() => {
            const mediaTabs = tabs.filter((t) => t.type === 'web' || t.isAudible || t.isMuted);
            const audibleCount = tabs.filter((t) => t.isAudible && !t.isMuted).length;
            if (audibleCount === 0 && !showMediaHubPopover) return null;
            return (
              <div className="relative">
                <button
                  type="button"
                  data-testid="chrome-media-hub-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = !showMediaHubPopover;
                    closeAllChromePopovers();
                    setShowMediaHubPopover(next);
                  }}
                  className={`relative w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
                    showMediaHubPopover || audibleCount > 0
                      ? 'bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]'
                      : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
                  }`}
                  title="Control your music, videos, and more"
                  aria-label="Global media controls"
                >
                  <Music size={14} />
                  {audibleCount > 0 && (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  )}
                </button>

                {showMediaHubPopover && (
                  <div
                    data-testid="chrome-media-hub-popover"
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute top-9 right-0 w-76 p-3 rounded-2xl border shadow-2xl z-50 flex flex-col gap-2 win11-menu-pop ${
                      isDarkTheme
                        ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
                        : 'bg-white border-neutral-200 text-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-1.5 border-b border-black/[0.08] dark:border-white/[0.08]">
                      <span className="text-xs font-semibold">Media Controls</span>
                      <span className="text-[10px] text-neutral-500">
                        {audibleCount > 0 ? `${audibleCount} playing` : 'Ready'}
                      </span>
                    </div>

                    {mediaTabs.length === 0 ? (
                      <div className="py-4 text-center text-[11px] text-neutral-500">
                        Open a website or video to control playback here.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto">
                        {mediaTabs.map((mt) => (
                          <div
                            key={mt.id}
                            className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                              isDarkTheme
                                ? 'bg-white/[0.04] border-white/[0.08]'
                                : 'bg-neutral-50 border-black/[0.08]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTabId(mt.id);
                                setInputUrl(mt.type === 'home' ? '' : mt.url);
                                setShowMediaHubPopover(false);
                              }}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span className="shrink-0">
                                {renderSiteFavicon(mt.url, undefined, 15, mt.favicon)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold truncate">{mt.title}</div>
                                <div className="text-[10px] opacity-65 truncate">
                                  {mt.isMuted
                                    ? 'Muted'
                                    : mt.isAudible
                                    ? 'Playing audio'
                                    : extractOriginKey(mt.url)}
                                </div>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => sendMediaControlToTab(mt.id, 'toggle')}
                                title={mt.isAudible ? 'Pause media' : 'Play media'}
                                className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                              >
                                {mt.isAudible ? <Pause size={12} /> : <Play size={12} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleMuteTab(mt.id)}
                                title={mt.isMuted ? 'Unmute tab' : 'Mute tab'}
                                className={`p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer ${
                                  mt.isMuted ? 'text-red-500' : ''
                                }`}
                              >
                                {mt.isMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                              </button>
                              <button
                                type="button"
                                data-testid="chrome-media-pip-btn"
                                onClick={() => {
                                  setPipTabId((prev) => (prev === mt.id ? null : mt.id));
                                  setShowMediaHubPopover(false);
                                }}
                                title="Pop out in Picture-in-Picture"
                                aria-label="Pop out in Picture-in-Picture"
                                className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                              >
                                <PictureInPicture2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Side Panel Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowSidePanel((v) => !v);
            }}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
              showSidePanel
                ? 'bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]'
                : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
            }`}
            title="Show side panel"
            aria-label="Show side panel"
          >
            <PanelRight size={15} />
          </button>

          {/* Chrome Toolbar Downloads Button + Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const next = !showDownloadsPopover;
                closeAllChromePopovers();
                setShowDownloadsPopover(next);
              }}
              className={`relative w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
                showDownloadsPopover
                  ? 'bg-[#1a73e8]/15 text-[#1a73e8] dark:text-[#8ab4f8]'
                  : 'hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
              }`}
              title="Downloads (Ctrl+J)"
              aria-label="Downloads"
            >
              <Download size={15} />
              {downloads.length > 0 && (
                <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-[#1a73e8]" />
              )}
            </button>

            {showDownloadsPopover && (
              <div
                data-testid="chrome-downloads-popover"
                onClick={(e) => e.stopPropagation()}
                className={`absolute top-9 right-0 w-80 p-3 rounded-2xl border shadow-2xl z-50 flex flex-col gap-2 win11-menu-pop ${
                  isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Recent download history</span>
                  <button
                    type="button"
                    onClick={() => openOrFocusInternalPage('chrome://downloads', 'Downloads')}
                    className="text-[11px] text-[#1a73e8] dark:text-[#8ab4f8] hover:underline cursor-pointer"
                  >
                    Full page
                  </button>
                </div>
                {downloads.length === 0 ? (
                  <div className="py-4 text-center text-[11px] text-neutral-500">
                    Files you download appear here
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto">
                    {downloads.slice(0, 5).map((dl) => {
                      const isRunnable = /\.(?:exe|msi|msix|appx|dmg|pkg|appimage|deb|rpm|apk|jar|html?)$/i.test(dl.fileName);
                      return (
                        <div
                          key={dl.id}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div className="w-7 h-7 rounded-lg bg-[#1a73e8]/10 text-[#1a73e8] dark:text-[#8ab4f8] flex items-center justify-center shrink-0">
                              <Download size={14} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-medium truncate">{dl.fileName}</div>
                              <div className="text-[10px] text-neutral-400">
                                {dl.completed ? `${dl.size} · ${dl.date}` : `Downloading ${dl.progress}%`}
                              </div>
                              {!dl.completed && (
                                <div className="mt-1 h-1 w-full rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                                  <div
                                    className="h-full bg-[#1a73e8] transition-[width] duration-200"
                                    style={{ width: `${Math.max(10, dl.progress)}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                          {dl.completed && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                data-testid="chrome-download-run-btn"
                                onClick={() => {
                                  setShowDownloadsPopover(false);
                                  if (onOpenDownloadedFile) {
                                    onOpenDownloadedFile(dl.fileName);
                                  } else {
                                    void handleSaveDownload(dl.fileName);
                                  }
                                }}
                                className="text-[10px] font-medium px-2 py-1 rounded-md bg-[#1a73e8] text-white hover:bg-[#1557b0] cursor-pointer"
                              >
                                {isRunnable ? 'Run' : 'Open'}
                              </button>
                              {onOpenDownloadsFolder && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowDownloadsPopover(false);
                                    onOpenDownloadsFolder();
                                  }}
                                  title="Show in folder"
                                  className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                                >
                                  <Folder size={13} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Video Speed & Cinema Controller Indicator (shown only when speed != 1x, cinema dimmer on, or popover open) */}
          {(mediaPlaybackRate !== 1 || cinemaDimmer || showMediaSpeedPopover) && (
            <div className="relative">
              <button
                type="button"
                data-testid="chrome-speed-controller-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !showMediaSpeedPopover;
                  closeAllChromePopovers();
                  setShowMediaSpeedPopover(next);
                }}
                className="h-7 px-1.5 rounded-full flex items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer bg-amber-500/15 text-amber-600 dark:text-amber-400"
                title="Video Speed & Cinema Controller (YouTube & HTML5 Video)"
                aria-label="Video Speed Controller"
              >
                <Gauge size={13} />
                {mediaPlaybackRate !== 1 && <span>{mediaPlaybackRate}x</span>}
              </button>
              {showMediaSpeedPopover && (
                <ChromeMediaSpeedPopover
                  isDark={isDarkTheme}
                  playbackRate={mediaPlaybackRate}
                  cinemaDimmer={cinemaDimmer}
                  onChangeSpeed={(rate) => applyPlaybackRateToActiveTab(rate)}
                  onToggleCinema={() => setCinemaDimmer((v) => !v)}
                  onClose={() => setShowMediaSpeedPopover(false)}
                />
              )}
            </div>
          )}

          {/* Clickable Chrome Profile Avatar or Authentic Chrome Incognito Pill */}
          <div className="relative">
            <button
              type="button"
              data-testid="chrome-profile-btn"
              onClick={(e) => {
                e.stopPropagation();
                const next = !showProfilePopover;
                closeAllChromePopovers();
                setShowProfilePopover(next);
              }}
              style={
                !isIncognito
                  ? { backgroundColor: activeProfileTheme.accentHex }
                  : undefined
              }
              className={`h-6 rounded-full font-medium flex items-center justify-center gap-1.5 text-[11px] shadow-2xs transition hover:brightness-110 cursor-pointer ${
                isIncognito
                  ? 'px-2.5 bg-[#3c4043] text-white'
                  : activeProfile.isGuest
                  ? 'px-2 text-white text-[10px]'
                  : 'w-6 mx-0.5 text-white text-[10px]'
              }`}
              title={isIncognito ? 'Incognito' : `Profile: ${activeProfile.name}`}
              aria-label="Chrome profile"
            >
              {isIncognito ? (
                <>
                  <EyeOff size={12} />
                  <span>Incognito</span>
                </>
              ) : activeProfile.isGuest ? (
                <>
                  <User size={11} />
                  <span>Guest</span>
                </>
              ) : (
                activeProfile.initial
              )}
            </button>

            {showProfilePopover && (
              <ChromeProfileSwitcherPopover
                isDark={isDarkTheme}
                isIncognito={isIncognito}
                profiles={profiles}
                activeProfile={activeProfile}
                onSwitchProfile={handleSwitchProfile}
                onCreateProfile={handleCreateProfile}
                onToggleIncognito={() => {
                  toggleIncognitoWindow();
                  setShowProfilePopover(false);
                }}
                onOpenInternal={(url, title) => {
                  setShowProfilePopover(false);
                  openOrFocusInternalPage(url, title);
                }}
              />
            )}
          </div>

          {/* Chrome 3-Dots Customize and Control Menu */}
          <button
            type="button"
            data-testid="chrome-menu-button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !showChromeMenu;
              closeAllChromePopovers();
              setShowChromeMenu(next);
            }}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition cursor-pointer"
            title="Customize and control Google Chrome"
            aria-label="Customize and control Google Chrome"
          >
            <MoreVertical size={15} />
          </button>

          {showChromeMenu && (
            <div
              data-testid="chrome-three-dot-menu"
              onClick={(e) => e.stopPropagation()}
              className={`absolute top-9 right-0 w-72 p-1.5 rounded-2xl border shadow-2xl z-50 flex flex-col gap-0.5 win11-menu-pop ${
                isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-800'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  createTab();
                  setShowChromeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <span>New tab</span>
                <span className="text-[10px] text-neutral-400">Ctrl+T</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleIncognitoWindow();
                  setShowChromeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <EyeOff size={13} className="text-neutral-400" />
                  <span>{isIncognito ? 'Exit Incognito' : 'New Incognito window'}</span>
                </div>
                <span className="text-[10px] text-neutral-400">Ctrl+Shift+N</span>
              </button>

              {recentlyClosedTabs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    reopenClosedTab();
                    setShowChromeMenu(false);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
                >
                  <span>Reopen closed tab</span>
                  <span className="text-[10px] text-neutral-400">Ctrl+Shift+T</span>
                </button>
              )}

              <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />

              <button
                type="button"
                onClick={() => openOrFocusInternalPage('chrome://history', 'History')}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <History size={13} className="text-neutral-400" />
                  <span>History</span>
                </div>
                <span className="text-[10px] text-neutral-400">Ctrl+H</span>
              </button>

              <button
                type="button"
                onClick={() => openOrFocusInternalPage('chrome://downloads', 'Downloads')}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Download size={13} className="text-neutral-400" />
                  <span>Downloads</span>
                </div>
                <span className="text-[10px] text-neutral-400">Ctrl+J</span>
              </button>

              {/* Bookmarks and lists expandable */}
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => setChromeMenuSub((s) => (s === 'bookmarks' ? 'none' : 'bookmarks'))}
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Bookmark size={13} className="text-neutral-400" />
                    <span>Bookmarks and lists</span>
                  </div>
                  <ChevronRight size={13} className={`text-neutral-400 transition-transform ${chromeMenuSub === 'bookmarks' ? 'rotate-90' : ''}`} />
                </button>
                {chromeMenuSub === 'bookmarks' && (
                  <div className="ml-5 pl-2 border-l border-black/10 dark:border-white/10 flex flex-col gap-0.5 my-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowBookmarksBar((v) => !v);
                        setShowChromeMenu(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <span>{showBookmarksBar ? 'Hide bookmarks bar' : 'Show bookmarks bar'}</span>
                      <span className="text-[10px] text-neutral-400">Ctrl+Shift+B</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openOrFocusInternalPage('chrome://bookmarks', 'Bookmarks')}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <span>Bookmark manager</span>
                      <span className="text-[10px] text-neutral-400">Ctrl+Shift+O</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addCurrentTabToReadingList();
                        setSidePanelTab('reading');
                        setShowSidePanel(true);
                        setShowChromeMenu(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      Add tab to reading list
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSidePanelTab('bookmarks');
                        setShowSidePanel(true);
                        setShowChromeMenu(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      Show all bookmarks in side panel
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => openOrFocusInternalPage('chrome://passwords', 'Password Manager')}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <KeyRound size={13} className="text-neutral-400" />
                <span>Passwords and autofill</span>
              </button>

              <button
                type="button"
                onClick={() => openOrFocusInternalPage('chrome://extensions', 'Extensions')}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <Puzzle size={13} className="text-neutral-400" />
                <span>Extensions</span>
              </button>

              <button
                type="button"
                onClick={() => openOrFocusInternalPage('chrome://settings', 'Settings')}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <Trash2 size={13} className="text-neutral-400" />
                <span>Delete browsing data...</span>
              </button>

              <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />

              {/* Per-Origin Zoom Row + Fullscreen */}
              <div className="flex items-center justify-between px-3 py-1 text-xs">
                <span>Zoom</span>
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-2 bg-black/5 dark:bg-white/10 rounded-full px-2.5 py-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomByOrigin((prev) => stepZoomForUrl(prev, activeTab.url, -1).nextMap)
                      }
                      className="hover:font-bold px-1 cursor-pointer"
                      aria-label="Zoom out"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setZoomByOrigin((prev) => resetZoomForUrl(prev, activeTab.url))
                      }
                      className="font-mono text-[11px] min-w-[34px] text-center cursor-pointer"
                      title="Reset zoom to 100%"
                    >
                      {zoomLevel}%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setZoomByOrigin((prev) => stepZoomForUrl(prev, activeTab.url, 1).nextMap)
                      }
                      className="hover:font-bold px-1 cursor-pointer"
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                  </div>
                  {toggleMaximize && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleMaximize();
                        setShowChromeMenu(false);
                      }}
                      title="Toggle full screen"
                      aria-label="Toggle full screen"
                      className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Maximize2 size={12} />
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowPrintModal(true);
                  setShowChromeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Printer size={13} className="text-neutral-400" />
                  <span>Print...</span>
                </div>
                <span className="text-[10px] text-neutral-400">Ctrl+P</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowFindInPage(true);
                  setShowChromeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Search size={13} className="text-neutral-400" />
                  <span>Find and edit</span>
                </div>
                <span className="text-[10px] text-neutral-400">Ctrl+F</span>
              </button>

              {/* Save & Share */}
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => setChromeMenuSub((s) => (s === 'share' ? 'none' : 'share'))}
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Download size={13} className="text-neutral-400" />
                    <span>Save and share</span>
                  </div>
                  <ChevronRight size={13} className={`text-neutral-400 transition-transform ${chromeMenuSub === 'share' ? 'rotate-90' : ''}`} />
                </button>
                {chromeMenuSub === 'share' && (
                  <div className="ml-5 pl-2 border-l border-black/10 dark:border-white/10 flex flex-col gap-0.5 my-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeTab.url);
                        setShowChromeMenu(false);
                      }}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <Copy size={11} className="text-neutral-400" />
                      <span>Copy link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowChromeMenu(false);
                        setShowSharePopover(true);
                      }}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <QrCode size={11} className="text-[#1a73e8]" />
                      <span>Create QR code...</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerSaveActivePage();
                        setShowChromeMenu(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <span>Save page as...</span>
                      <span className="text-[10px] text-neutral-400">Ctrl+S</span>
                    </button>
                    {isProxiedSite && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveViewMode(activeViewMode === 'reader' ? 'proxy' : 'reader');
                            setShowChromeMenu(false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                        >
                          {activeViewMode === 'reader' ? 'Live website view' : 'Open reading mode'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveViewMode(activeViewMode === 'source' ? 'proxy' : 'source');
                            setShowChromeMenu(false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                        >
                          View page source
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* More tools */}
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => setChromeMenuSub((s) => (s === 'tools' ? 'none' : 'tools'))}
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Terminal size={13} className="text-sky-500" />
                    <span>More tools</span>
                  </div>
                  <ChevronRight size={13} className={`text-neutral-400 transition-transform ${chromeMenuSub === 'tools' ? 'rotate-90' : ''}`} />
                </button>
                {chromeMenuSub === 'tools' && (
                  <div className="ml-5 pl-2 border-l border-black/10 dark:border-white/10 flex flex-col gap-0.5 my-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDevTools((v) => !v);
                        setShowChromeMenu(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <span>Developer tools</span>
                      <span className="text-[10px] text-neutral-400">F12</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTaskManager(true);
                        setShowChromeMenu(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Cpu size={11} className="text-emerald-500" />
                        <span>Task manager</span>
                      </span>
                      <span className="text-[10px] text-neutral-400">Shift+Esc</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openOrFocusInternalPage('chrome://flags', 'Experiments')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <FlaskConical size={11} className="text-amber-500" />
                      <span>Experiments (flags)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openOrFocusInternalPage('chrome://urls', 'Chrome URLs')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[11px] text-left cursor-pointer"
                    >
                      <Link2 size={11} className="text-[#1a73e8]" />
                      <span>Chrome URLs</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />

              <button
                type="button"
                onClick={() => openOrFocusInternalPage('chrome://settings', 'Settings')}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <Settings size={13} className="text-neutral-400" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={() => openOrFocusInternalPage('chrome://settings/help', 'About Chrome')}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <Info size={13} className="text-neutral-400" />
                <span>About Google Chrome</span>
              </button>

              {onCloseWindow && (
                <button
                  type="button"
                  onClick={() => {
                    setShowChromeMenu(false);
                    onCloseWindow();
                  }}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
                >
                  <X size={13} className="text-neutral-400" />
                  <span>Exit</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. Bookmarks Bar (with Context Menu & All Bookmarks folder) */}
      {showBookmarksBar && (
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-1 border-b text-[11px] shrink-0 ${
            isDarkTheme
              ? 'bg-[#35363a] border-white/[0.08] text-neutral-200'
              : 'bg-white border-black/[0.08] text-[#444746]'
          }`}
        >
          <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0">
            {bookmarks.map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() => navigateTo(bm.url, bm.name)}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    e.stopPropagation();
                    const resolved = resolveBrowserDestination(bm.url, bm.name, searchEngine);
                    if (resolved) createTab(resolved.url, resolved.title, resolved.type);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  closeAllChromePopovers();
                  setBookmarkContextMenu({ x: e.clientX, y: e.clientY, bookmark: bm });
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition whitespace-nowrap cursor-pointer shrink-0"
                title={bm.url}
              >
                <span className="shrink-0 flex items-center justify-center">
                  {renderSiteFavicon(bm.url, bm.icon, 16)}
                </span>
                <span className="truncate max-w-[116px]">{bm.name}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openOrFocusInternalPage('chrome://bookmarks', 'Bookmarks')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition whitespace-nowrap shrink-0 cursor-pointer"
            title="All bookmarks (Ctrl+Shift+O)"
          >
            <Folder size={13} className="text-neutral-500 dark:text-neutral-400" />
            <span>All Bookmarks</span>
          </button>
        </div>
      )}

      {/* Protocol Handler Banner (e.g., Roblox Player / Discord app launch links) & Install Toast */}
      {protocolBanner && (
        <div
          data-testid="chrome-protocol-banner"
          className={`flex items-center justify-between gap-3 px-3.5 py-2 border-b text-[12px] shrink-0 ${
            isDarkTheme
              ? 'bg-[#292a2d] border-white/[0.1] text-neutral-100'
              : 'bg-[#f1f6fe] border-[#c2d7fa] text-neutral-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <MonitorDown size={15} className="text-[#1a73e8] dark:text-[#8ab4f8] shrink-0" />
            <span className="truncate">
              <strong>Open {protocolBanner.appName}?</strong> This site requested a Windows 11 desktop app ({protocolBanner.protocolUrl.split(':')[0]}:).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const pkg = parseDownloadedPackage(
                  `${protocolBanner.appName}Setup.exe`,
                  '',
                  protocolBanner.launchUrl,
                  protocolBanner.launchUrl
                );
                const installed = installCustomApp(
                  {
                    ...pkg,
                    appName: protocolBanner.appName,
                    launchUrl: protocolBanner.launchUrl,
                    sourceUrl: protocolBanner.launchUrl,
                  },
                  { showOnDesktop: true }
                );
                setProtocolBanner(null);
                onLaunchCustomApp?.(installed);
              }}
              className="px-3 py-1 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-[11.5px] font-medium cursor-pointer"
            >
              Open {protocolBanner.appName} App
            </button>
            <button
              type="button"
              onClick={() => setProtocolBanner(null)}
              className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Dismiss"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {justInstalledAppName && (
        <div
          data-testid="chrome-app-installed-banner"
          className={`flex items-center justify-between gap-2 px-3.5 py-1.5 border-b text-[11.5px] shrink-0 ${
            isDarkTheme
              ? 'bg-[#1f2d24] border-emerald-500/30 text-emerald-200'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2">
            <Check size={13} className="text-emerald-500 shrink-0" />
            <span>
              Installed <strong>{justInstalledAppName}</strong> as a Windows 11 app (added to Desktop &amp; Start Menu).
            </span>
          </span>
          <button
            type="button"
            onClick={() => setJustInstalledAppName(null)}
            className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* 4. Find in page floating bar (Ctrl+F) */}
      {showFindInPage && (
        <div
          className={`absolute top-[84px] right-6 z-40 flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-xl win11-menu-pop ${
            isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-300 text-neutral-800'
          }`}
        >
          <input
            type="text"
            autoFocus
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                stepFindMatch(e.shiftKey ? -1 : 1);
              } else if (e.key === 'Escape') {
                setShowFindInPage(false);
              }
            }}
            placeholder="Find in page..."
            aria-label="Find in page"
            className="w-44 bg-transparent text-xs outline-none"
          />
          <span className="text-[10px] text-neutral-400 font-mono">
            {findQuery ? `${findCount.current}/${findCount.total}` : '0/0'}
          </span>
          <button
            type="button"
            onClick={() => stepFindMatch(-1)}
            aria-label="Previous match"
            className="p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded cursor-pointer"
          >
            ▲
          </button>
          <button
            type="button"
            onClick={() => stepFindMatch(1)}
            aria-label="Next match"
            className="p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded cursor-pointer"
          >
            ▼
          </button>
          <button
            type="button"
            onClick={() => setShowFindInPage(false)}
            aria-label="Close find bar"
            className="p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* 5. Main Chrome Body (Vertical Tabs + Persistent Multi-Tab Live Web Engine + Split View + Optional Side Panel + Right DevTools) */}
      <div className={`flex-1 flex min-h-0 overflow-hidden relative ${cinemaDimmer ? 'bg-black' : ''}`}>
        {verticalTabsMode && (
          <ChromeVerticalTabsSidebar
            isDark={isDarkTheme}
            tabs={tabs}
            activeTabId={activeTab.id}
            workspaces={workspaces}
            activeWorkspaceId={activeWorkspaceId}
            onSelectTab={(tid) => {
              const target = tabs.find((t) => t.id === tid);
              if (target) {
                setActiveTabId(target.id);
                setInputUrl(target.type === 'home' ? '' : target.url);
              }
            }}
            onCloseTab={(tid) => closeTab(tid)}
            onNewTab={() => createTab()}
            onSaveWorkspace={handleSaveCurrentWorkspace}
            onLoadWorkspace={handleLoadWorkspace}
            onDeleteWorkspace={handleDeleteWorkspace}
            onCollapse={() => setVerticalTabsMode(false)}
          />
        )}
        {isActiveTabLoading && (
          <div
            data-testid="chrome-loading-bar"
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 h-[2px] z-40 overflow-hidden pointer-events-none bg-[#1a73e8]/15 dark:bg-[#8ab4f8]/15"
          >
            <div className="h-full w-1/2 bg-[#1a73e8] dark:bg-[#8ab4f8] chrome-loading-bar" />
          </div>
        )}
        {(() => {
          const splitTab = splitTabId && splitTabId !== activeTab.id
            ? tabs.find((t) => t.id === splitTabId) || null
            : null;
          const activeDevicePreset =
            DEVICE_EMULATION_PRESETS.find((p) => p.id === deviceEmulation) || DEVICE_EMULATION_PRESETS[0];

          const renderNonWebTab = (tab: Tab, isSplitPane: boolean) => {
            const onNavForTab = (u: string, title?: string) => navigateTo(u, title, tab.id);
            if (tab.type === 'home') {
              return (
                <GoogleHome
                  onSearch={(q) => onNavForTab(q)}
                  onNavigate={onNavForTab}
                  searchEngineName={searchEngine}
                  onChangeSearchEngine={setSearchEngine}
                  isDark={isDarkTheme}
                  isIncognito={isIncognito}
                  showBookmarksBar={showBookmarksBar}
                  onToggleBookmarksBar={setShowBookmarksBar}
                  blockThirdPartyCookies={cookiePolicy !== 'all'}
                  onToggleBlockThirdPartyCookies={(blocked) =>
                    void handleCookiePolicyChange(blocked ? 'block-third-party' : 'all')
                  }
                  profileName={activeProfile.name}
                  profileAvatarLetter={activeProfile.initial}
                  profileAccentHex={activeProfileTheme.accentHex}
                />
              );
            }
            if (tab.type === 'internal') {
              return (
                <ChromeInternalPages
                  url={tab.url}
                  isDark={isDarkTheme}
                  onNavigate={onNavForTab}
                  historyLog={historyLog}
                  onClearHistory={() => setHistoryLog([])}
                  onDeleteHistoryItem={(id) => setHistoryLog((prev) => prev.filter((h) => h.id !== id))}
                  downloads={downloads}
                  onSaveDownload={(fn) => void handleSaveDownload(fn)}
                  onOpenDownload={onOpenDownloadedFile}
                  onShowInFolder={onOpenDownloadsFolder}
                  onClearDownloads={() => setDownloads([])}
                  onRemoveDownload={(id) => setDownloads((prev) => prev.filter((d) => d.id !== id))}
                  bookmarks={bookmarks}
                  onAddBookmark={addBookmarkExplicit}
                  onUpdateBookmark={updateBookmarkById}
                  onRemoveBookmark={removeBookmarkById}
                  readingList={readingList}
                  onToggleReadingRead={(id) =>
                    setReadingList((prev) =>
                      prev.map((item) => (item.id === id ? { ...item, read: !item.read } : item))
                    )
                  }
                  onRemoveReadingItem={(id) =>
                    setReadingList((prev) => prev.filter((item) => item.id !== id))
                  }
                  searchEngine={searchEngine}
                  onChangeSearchEngine={setSearchEngine}
                  cookiePolicy={cookiePolicy}
                  onChangeCookiePolicy={(p) => void handleCookiePolicyChange(p)}
                  totalCookieCount={totalCookieCount}
                  cookieDomains={cookieDomains}
                  onDeleteDomainCookies={(dom) => void handleDeleteDomainCookies(dom)}
                  onClearAllCookiesAndHistory={handleClearAllCookiesAndHistory}
                  showBookmarksBar={showBookmarksBar}
                  onToggleBookmarksBar={setShowBookmarksBar}
                  showHomeButton={showHomeButton}
                  onToggleHomeButton={setShowHomeButton}
                  cloakPresetId={cloakPresetId}
                  onChangeCloakPreset={setCloakPresetId}
                  adBlockerEnabled={adBlockerEnabled}
                  onToggleAdBlocker={(next) => void updateLinwizeEngineConfig({ adBlockerEnabled: next })}
                  blockedAdsCount={blockedAdsCount}
                  forceDarkReader={forceDarkReader}
                  onToggleForceDarkReader={setForceDarkReader}
                  userAgentPreset={userAgentPreset}
                  onChangeUserAgentPreset={(ua) => void updateLinwizeEngineConfig({ userAgentPreset: ua })}
                  stripReferer={stripReferer}
                  onToggleStripReferer={(next) => void updateLinwizeEngineConfig({ stripReferer: next })}
                  startupMode={startupMode}
                  onChangeStartupMode={setStartupMode}
                  flagsState={flagsState}
                  onChangeFlag={(id, val) => setFlagsState((prev) => ({ ...prev, [id]: val }))}
                  onResetFlags={() => setFlagsState({ ...DEFAULT_CHROME_FLAGS })}
                  extensionState={extensionState}
                  onChangeExtensionState={(patch) =>
                    setExtensionState((prev) => ({ ...prev, ...patch }))
                  }
                  savedPasswords={savedPasswords}
                  onAddPassword={(entry) =>
                    setSavedPasswords((prev) => [
                      {
                        ...entry,
                        id: 'pw-' + Date.now(),
                        updatedAt: 'Just now',
                      },
                      ...prev,
                    ])
                  }
                  onDeletePassword={(id) =>
                    setSavedPasswords((prev) => prev.filter((p) => p.id !== id))
                  }
                  onExportBookmarksHtml={handleExportBookmarksHtml}
                  onImportBookmarksHtml={handleImportBookmarksHtml}
                />
              );
            }
            if (tab.type === 'search') {
              return (
                <GoogleSearchResults
                  key={`${tab.id}-${reloadKeyByTab[tab.id] || 0}`}
                  query={tab.searchQuery || tab.title.replace(/\s*-\s*(Google Search|Bing|DuckDuckGo|Brave Search)$/i, '')}
                  searchEngineName={searchEngine}
                  onSearch={(q) => onNavForTab(q)}
                  onNavigate={onNavForTab}
                  isDark={isDarkTheme}
                />
              );
            }
            if (tab.type === 'wiki') {
              return (
                <WikipediaViewer
                  key={`${tab.id}-${reloadKeyByTab[tab.id] || 0}`}
                  url={tab.url}
                  onNavigate={onNavForTab}
                  isDark={isDarkTheme}
                />
              );
            }
            if (tab.type === 'game') {
              return (
                <UnblockedGames
                  initialApp={tab.url.includes('dino') ? 'dino' : '2048'}
                  isDark={isDarkTheme}
                />
              );
            }
            if (tab.type === 'code') {
              return <UnblockedGames initialApp="code" isDark={isDarkTheme} />;
            }
            return isSplitPane ? null : null;
          };

          const liveMountedWebTabs = tabs.filter(
            (t) =>
              t.type === 'web' &&
              liveWebTabIds.has(t.id) &&
              t.id !== splitTab?.id &&
              shouldKeepWebTabMounted({
                isActiveTab: t.id === activeTab.id,
                isSplitTab: t.id === splitTab?.id,
                isWindowMinimized: isMinimizedSettled,
                suspendBackgroundTabs,
              })
          );

          return (
            <div className="flex-1 flex min-w-0 min-h-0 relative overflow-hidden">
              {/* Primary Active Pane */}
              <div
                ref={viewportRef}
                style={
                  splitTab
                    ? { width: `${splitRatio}%`, flex: 'none' }
                    : activeTab.type !== 'web' && zoomLevel !== 100
                    ? {
                        transform: `scale(${zoomLevel / 100})`,
                        transformOrigin: 'top left',
                        width: `${10000 / zoomLevel}%`,
                        height: `${10000 / zoomLevel}%`,
                      }
                    : undefined
                }
                className={`${
                  splitTab ? 'h-full' : 'flex-1'
                } overflow-y-auto relative flex flex-col min-w-0 ${
                  activeDevicePreset.width
                    ? isDarkTheme
                      ? 'bg-[#17171a] items-center py-3'
                      : 'bg-[#e8eaed] items-center py-3'
                    : ''
                }`}
              >
                <div
                  style={
                    activeDevicePreset.width
                      ? {
                          width: `${activeDevicePreset.width}px`,
                          height: activeDevicePreset.height ? `${activeDevicePreset.height}px` : '100%',
                          maxWidth: '100%',
                        }
                      : undefined
                  }
                  className={
                    activeDevicePreset.width
                      ? 'relative flex flex-col overflow-hidden rounded-2xl border-2 border-neutral-500/40 shadow-2xl bg-white dark:bg-[#202124] shrink-0'
                      : 'flex-1 flex flex-col min-h-0 w-full relative'
                  }
                >
                  {/* Non-web active tab */}
                  {activeTab.type !== 'web' && renderNonWebTab(activeTab, false)}

                  {/* Persistent Multi-Tab Live Web Layer (instant switching without reload!) */}
                  {liveMountedWebTabs.map((wTab) => {
                    const isVisible = wTab.id === activeTab.id;
                    const tabViewMode = viewModes[wTab.id] || 'proxy';
                    const tabZoom = getZoomForUrl(zoomByOrigin, wTab.url);
                    const tabSitePerms = getSitePermissions(sitePermissions, wTab.url);
                    const tabForceDark =
                      tabSitePerms.forceDark === 'on'
                        ? true
                        : tabSitePerms.forceDark === 'off'
                        ? false
                        : forceDarkReader;
                    const tabEffectiveMuted = Boolean(wTab.isMuted || tabSitePerms.sound === 'mute');
                    return (
                      <div
                        key={wTab.id}
                        className={isVisible ? 'flex-1 flex flex-col min-h-0 w-full h-full' : 'hidden'}
                      >
                        <UnblockedWebReader
                          tabId={wTab.id}
                          url={wTab.url}
                          title={wTab.title}
                          navVersion={wTab.navVersion ?? 0}
                          reloadKey={reloadKeyByTab[wTab.id] || 0}
                          isMuted={tabEffectiveMuted}
                          viewMode={tabViewMode}
                          onViewModeChange={(mode) =>
                            setViewModes((prev) => ({ ...prev, [wTab.id]: mode }))
                          }
                          zoomLevel={tabZoom}
                          hideToolbar={true}
                          forceDarkMode={tabForceDark}
                          inspectMode={isVisible && inspectMode}
                          iframeRefCallback={(el) => {
                            if (el) tabIframesRef.current.set(wTab.id, el);
                            else tabIframesRef.current.delete(wTab.id);
                          }}
                          onNavigate={(u, title) => navigateTo(u, title, wTab.id)}
                          onTitleChange={(t) => updateTabTitle(wTab.id, t)}
                          onLoadingChange={(loading) =>
                            setLoadingTabIds((prev) =>
                              Boolean(prev[wTab.id]) === loading
                                ? prev
                                : { ...prev, [wTab.id]: loading }
                            )
                          }
                          isDark={isDarkTheme}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Authentic Chrome Bottom-Left Hover Link URL Preview Pill */}
                {hoverLinkUrl && (
                  <div
                    data-testid="chrome-hover-link-preview"
                    className={`pointer-events-none absolute bottom-0 left-0 z-40 max-w-[65%] truncate px-2.5 py-0.5 rounded-tr-md border-t border-r text-[11px] shadow-sm ${
                      isDarkTheme
                        ? 'bg-[#292a2d] border-white/[0.12] text-neutral-300'
                        : 'bg-[#f1f3f4] border-black/[0.12] text-neutral-700'
                    }`}
                  >
                    {hoverLinkUrl}
                  </div>
                )}
              </div>

              {/* Draggable Split-Screen Divider + Secondary Dual Pane */}
              {splitTab && (
                <>
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    title="Drag to resize split view"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const parent = e.currentTarget.parentElement;
                      if (!parent) return;
                      const rect = parent.getBoundingClientRect();
                      const onMove = (ev: MouseEvent) => {
                        const pct = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100;
                        setSplitRatio(Math.max(25, Math.min(75, pct)));
                      };
                      const onUp = () => {
                        window.removeEventListener('mousemove', onMove);
                        window.removeEventListener('mouseup', onUp);
                      };
                      window.addEventListener('mousemove', onMove);
                      window.addEventListener('mouseup', onUp);
                    }}
                    className={`w-1.5 shrink-0 cursor-col-resize transition-colors ${
                      isDarkTheme
                        ? 'bg-white/[0.08] hover:bg-[#8ab4f8]/60'
                        : 'bg-black/[0.08] hover:bg-[#1a73e8]/60'
                    }`}
                  />

                  <div
                    data-testid="chrome-split-pane"
                    className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden"
                  >
                    <div
                      className={`h-8 px-2.5 border-b flex items-center justify-between gap-2 shrink-0 text-[11px] ${
                        isDarkTheme
                          ? 'bg-[#292a2d] border-white/[0.08] text-neutral-200'
                          : 'bg-[#f1f3f4] border-black/[0.08] text-neutral-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="shrink-0">
                          {renderSiteFavicon(splitTab.url, undefined, 13, splitTab.favicon)}
                        </span>
                        <span className="font-medium truncate">{splitTab.title}</span>
                        <span className="opacity-50 truncate hidden lg:inline">{splitTab.url}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const prevActive = activeTab.id;
                            setActiveTabId(splitTab.id);
                            setSplitTabId(prevActive);
                            setInputUrl(splitTab.type === 'home' ? '' : splitTab.url);
                          }}
                          title="Swap left and right panes"
                          className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <ArrowLeftRight size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSplitTabId(null)}
                          title="Close split view"
                          aria-label="Close split view"
                          className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto relative flex flex-col min-h-0">
                      {splitTab.type === 'web' ? (
                        <UnblockedWebReader
                          tabId={splitTab.id}
                          url={splitTab.url}
                          title={splitTab.title}
                          navVersion={splitTab.navVersion ?? 0}
                          reloadKey={reloadKeyByTab[splitTab.id] || 0}
                          isMuted={Boolean(splitTab.isMuted)}
                          viewMode={viewModes[splitTab.id] || 'proxy'}
                          onViewModeChange={(mode) =>
                            setViewModes((prev) => ({ ...prev, [splitTab.id]: mode }))
                          }
                          zoomLevel={getZoomForUrl(zoomByOrigin, splitTab.url)}
                          hideToolbar={true}
                          forceDarkMode={
                            getSitePermissions(sitePermissions, splitTab.url).forceDark === 'on'
                              ? true
                              : getSitePermissions(sitePermissions, splitTab.url).forceDark === 'off'
                              ? false
                              : forceDarkReader
                          }
                          iframeRefCallback={(el) => {
                            if (el) tabIframesRef.current.set(splitTab.id, el);
                            else tabIframesRef.current.delete(splitTab.id);
                          }}
                          onNavigate={(u, title) => navigateTo(u, title, splitTab.id)}
                          onTitleChange={(t) => updateTabTitle(splitTab.id, t)}
                          onLoadingChange={(loading) =>
                            setLoadingTabIds((prev) =>
                              Boolean(prev[splitTab.id]) === loading
                                ? prev
                                : { ...prev, [splitTab.id]: loading }
                            )
                          }
                          isDark={isDarkTheme}
                        />
                      ) : (
                        renderNonWebTab(splitTab, true)
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* Authentic Chrome Side Panel (Bookmarks | Reading list | History) */}
        {showSidePanel && (
          <aside
            data-testid="chrome-side-panel"
            className={`w-72 border-l flex flex-col shrink-0 ${
              isDarkTheme
                ? 'bg-[#292a2d] border-white/[0.08] text-neutral-100'
                : 'bg-[#f8f9fa] border-black/[0.08] text-neutral-800'
            }`}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-inherit">
              <div className="flex items-center gap-0.5 bg-black/[0.05] dark:bg-white/[0.06] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSidePanelTab('bookmarks')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    sidePanelTab === 'bookmarks'
                      ? 'bg-white dark:bg-[#35363a] shadow-2xs'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  Bookmarks
                </button>
                <button
                  type="button"
                  onClick={() => setSidePanelTab('reading')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    sidePanelTab === 'reading'
                      ? 'bg-white dark:bg-[#35363a] shadow-2xs'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  Reading list
                </button>
                <button
                  type="button"
                  onClick={() => setSidePanelTab('history')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    sidePanelTab === 'history'
                      ? 'bg-white dark:bg-[#35363a] shadow-2xs'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  History
                </button>
                <button
                  type="button"
                  onClick={() => setSidePanelTab('notes')}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    sidePanelTab === 'notes'
                      ? 'bg-white dark:bg-[#35363a] shadow-2xs'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  Notes
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowSidePanel(false)}
                className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close side panel"
              >
                <X size={13} />
              </button>
            </div>

            <div className="px-2.5 pt-2">
              <div
                className={`flex items-center gap-2 px-3 py-1 rounded-full border ${
                  isDarkTheme ? 'bg-[#202124] border-white/[0.08]' : 'bg-white border-black/[0.08]'
                }`}
              >
                <Search size={12} className="text-neutral-400 shrink-0" />
                <input
                  type="text"
                  value={sidePanelFilter}
                  onChange={(e) => setSidePanelFilter(e.target.value)}
                  placeholder={`Filter ${sidePanelTab}...`}
                  className="flex-1 bg-transparent text-[11px] outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
              {sidePanelTab === 'bookmarks' &&
                bookmarks
                  .filter(
                    (b) =>
                      !sidePanelFilter.trim() ||
                      b.name.toLowerCase().includes(sidePanelFilter.toLowerCase()) ||
                      b.url.toLowerCase().includes(sidePanelFilter.toLowerCase())
                  )
                  .map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-xs transition group"
                    >
                      <button
                        type="button"
                        onClick={() => navigateTo(bm.url, bm.name)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className="shrink-0 flex items-center justify-center">
                          {renderSiteFavicon(bm.url, bm.icon, 14)}
                        </span>
                        <span className="truncate font-medium">{bm.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBookmarkById(bm.id)}
                        aria-label={`Remove bookmark ${bm.name}`}
                        title="Remove bookmark"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 text-neutral-400 hover:text-red-500 transition shrink-0 cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}

              {sidePanelTab === 'reading' && (
                <>
                  <button
                    type="button"
                    onClick={addCurrentTabToReadingList}
                    className="mb-1.5 w-full py-1.5 rounded-full bg-[#1a73e8]/12 text-[#1a73e8] dark:text-[#8ab4f8] hover:bg-[#1a73e8]/20 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Add current tab</span>
                  </button>
                  {readingList
                    .filter(
                      (r) =>
                        !sidePanelFilter.trim() ||
                        r.title.toLowerCase().includes(sidePanelFilter.toLowerCase())
                    )
                    .map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-xs group"
                      >
                        <button
                          type="button"
                          onClick={() => navigateTo(item.url, item.title)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          {renderSiteFavicon(item.url, undefined, 14)}
                          <span className={`truncate ${item.read ? 'line-through opacity-60' : 'font-medium'}`}>
                            {item.title}
                          </span>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setReadingList((prev) =>
                                prev.map((r) => (r.id === item.id ? { ...r, read: !r.read } : r))
                              )
                            }
                            title={item.read ? 'Mark unread' : 'Mark as read'}
                            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Check size={11} className={item.read ? 'text-emerald-500' : 'text-neutral-400'} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReadingList((prev) => prev.filter((r) => r.id !== item.id))
                            }
                            title="Delete"
                            className="p-1 rounded hover:bg-red-500/15 text-neutral-400 hover:text-red-500 cursor-pointer"
                          >
                            <X size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                </>
              )}

              {sidePanelTab === 'history' &&
                historyLog
                  .filter(
                    (h) =>
                      !sidePanelFilter.trim() ||
                      h.title.toLowerCase().includes(sidePanelFilter.toLowerCase()) ||
                      h.url.toLowerCase().includes(sidePanelFilter.toLowerCase())
                  )
                  .map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => navigateTo(entry.url, entry.title)}
                      className="px-2.5 py-2 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-medium truncate">{entry.title}</div>
                      <div className="text-[10px] text-neutral-400 truncate">{entry.url}</div>
                    </button>
                  ))}

              {sidePanelTab === 'notes' && (
                <ChromePageNotesPanel
                  activeUrl={activeTab.url}
                  activeTitle={activeTab.title}
                  notes={pageNotes}
                  isDark={isDarkTheme}
                  onSaveNote={handleSavePageNote}
                  onNavigate={(url, title) => navigateTo(url, title)}
                />
              )}
            </div>
          </aside>
        )}
        {/* Right-Docked Chrome DevTools */}
        {showDevTools && devToolsDock === 'right' && (
          <ChromeDevTools
            activeUrl={activeTab.url}
            activeTitle={activeTab.title}
            isDark={isDarkTheme}
            iframeEl={tabIframesRef.current.get(activeTab.id) || null}
            dockPosition="right"
            onToggleDock={() => setDevToolsDock('bottom')}
            devicePreset={deviceEmulation}
            onChangeDevicePreset={setDeviceEmulation}
            inspectMode={inspectMode}
            onToggleInspectMode={() => setInspectMode((v) => !v)}
            inspectedElement={inspectedElement}
            externalConsoleLogs={iframeConsoleLogs}
            onClearExternalLogs={() => setIframeConsoleLogs([])}
            externalNetworkEvents={iframeNetworkEvents}
            cookieDomains={cookieDomains}
            onDeleteDomainCookies={(dom) => void handleDeleteDomainCookies(dom)}
            blockedCount={blockedAdsCount}
            recentBlockedDomains={recentBlockedDomains}
            onClose={() => {
              setShowDevTools(false);
              setInspectMode(false);
            }}
          />
        )}
      </div>

      {/* 6. Bottom-Docked Chrome DevTools Drawer (F12) */}
      {showDevTools && devToolsDock === 'bottom' && (
        <ChromeDevTools
          activeUrl={activeTab.url}
          activeTitle={activeTab.title}
          isDark={isDarkTheme}
          iframeEl={tabIframesRef.current.get(activeTab.id) || null}
          dockPosition="bottom"
          onToggleDock={() => setDevToolsDock('right')}
          devicePreset={deviceEmulation}
          onChangeDevicePreset={setDeviceEmulation}
          inspectMode={inspectMode}
          onToggleInspectMode={() => setInspectMode((v) => !v)}
          inspectedElement={inspectedElement}
          externalConsoleLogs={iframeConsoleLogs}
          onClearExternalLogs={() => setIframeConsoleLogs([])}
          externalNetworkEvents={iframeNetworkEvents}
          cookieDomains={cookieDomains}
          onDeleteDomainCookies={(dom) => void handleDeleteDomainCookies(dom)}
          blockedCount={blockedAdsCount}
          recentBlockedDomains={recentBlockedDomains}
          onClose={() => {
            setShowDevTools(false);
            setInspectMode(false);
          }}
        />
      )}

      {/* 7. Tab Right-Click Context Menu (with Tab Groups!) */}
      {tabContextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`fixed w-56 p-1.5 rounded-xl border shadow-2xl z-50 flex flex-col gap-0.5 text-xs win11-menu-pop ${
            isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-800'
          }`}
          style={{ top: tabContextMenu.y, left: Math.min(tabContextMenu.x, window.innerWidth - 235) }}
        >
          <button
            type="button"
            onClick={() => {
              createTab('chrome://newtab', 'New Tab', 'home', tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            New tab to the right
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTabId(tabContextMenu.tabId);
              handleReload();
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={() => {
              duplicateTab(tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            Duplicate
          </button>

          {/* Chrome Tab Groups Creator */}
          <button
            type="button"
            onClick={() => setGroupSubmenuOpen((v) => !v)}
            className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Layers size={12} className="text-[#1a73e8]" />
              <span>Add tab to group</span>
            </span>
            <ChevronRight size={12} className={`transition-transform ${groupSubmenuOpen ? 'rotate-90' : ''}`} />
          </button>

          {groupSubmenuOpen && (
            <div className="p-2 mx-1 my-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] flex flex-col gap-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Name this group"
                className="w-full px-2 py-1 rounded border border-black/15 dark:border-white/15 bg-transparent text-[11px] outline-none"
              />
              <div className="flex items-center justify-between gap-1">
                {(Object.keys(TAB_GROUP_COLORS) as TabGroupColor[]).map((colorKey) => (
                  <button
                    key={colorKey}
                    type="button"
                    onClick={() => assignTabGroup(tabContextMenu.tabId, colorKey)}
                    style={{ backgroundColor: TAB_GROUP_COLORS[colorKey].hex }}
                    className="w-4 h-4 rounded-full hover:scale-125 transition cursor-pointer"
                    title={TAB_GROUP_COLORS[colorKey].label}
                    aria-label={`Group color ${TAB_GROUP_COLORS[colorKey].label}`}
                  />
                ))}
              </div>
              {tabs.find((t) => t.id === tabContextMenu.tabId)?.group && (
                <button
                  type="button"
                  onClick={() => removeTabFromGroup(tabContextMenu.tabId)}
                  className="text-[11px] text-red-500 hover:underline text-left cursor-pointer"
                >
                  Ungroup tab
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              togglePinTab(tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            {tabs.find((t) => t.id === tabContextMenu.tabId)?.isPinned ? 'Unpin' : 'Pin'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (splitTabId === tabContextMenu.tabId) {
                setSplitTabId(null);
              } else if (tabContextMenu.tabId !== activeTabId) {
                setSplitTabId(tabContextMenu.tabId);
              } else {
                const other = tabs.find((t) => t.id !== tabContextMenu.tabId);
                if (other) setSplitTabId(other.id);
              }
              setTabContextMenu(null);
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            <Columns2 size={12} className="text-[#1a73e8]" />
            <span>
              {splitTabId === tabContextMenu.tabId ? 'Close split view' : 'Open in split view'}
            </span>
          </button>
          {tabs.find((t) => t.id === tabContextMenu.tabId)?.type === 'web' && (
            <button
              type="button"
              onClick={() => {
                setPipTabId((prev) => (prev === tabContextMenu.tabId ? null : tabContextMenu.tabId));
                setTabContextMenu(null);
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
            >
              <PictureInPicture2 size={12} className="text-[#1a73e8]" />
              <span>
                {pipTabId === tabContextMenu.tabId
                  ? 'Close Picture-in-Picture'
                  : 'Pop out in Picture-in-Picture'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (tabContextMenu.tabId !== activeTabId && tabContextMenu.tabId !== splitTabId) {
                setSleepingTabIds((prev) => new Set(prev).add(tabContextMenu.tabId));
              }
              setTabContextMenu(null);
            }}
            disabled={tabContextMenu.tabId === activeTabId || tabContextMenu.tabId === splitTabId}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 text-left cursor-pointer"
          >
            <Moon size={12} className="text-amber-500" />
            <span>Put tab to sleep</span>
          </button>
          <button
            type="button"
            onClick={() => {
              toggleMuteTab(tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            {tabs.find((t) => t.id === tabContextMenu.tabId)?.isMuted ? 'Unmute site' : 'Mute site'}
          </button>
          <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />
          <button
            type="button"
            onClick={() => {
              closeTab(tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left text-red-500 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              closeOtherTabs(tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            Close other tabs
          </button>
          <button
            type="button"
            onClick={() => {
              closeTabsToRight(tabContextMenu.tabId);
              setTabContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            Close tabs to the right
          </button>
        </div>
      )}

      {/* 8. Bookmarks Bar Right-Click Context Menu */}
      {bookmarkContextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`fixed w-52 p-1.5 rounded-xl border shadow-2xl z-50 flex flex-col gap-0.5 text-xs win11-menu-pop ${
            isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-800'
          }`}
          style={{ top: bookmarkContextMenu.y, left: Math.min(bookmarkContextMenu.x, window.innerWidth - 220) }}
        >
          <button
            type="button"
            onClick={() => {
              const bm = bookmarkContextMenu.bookmark;
              const resolved = resolveBrowserDestination(bm.url, bm.name, searchEngine);
              if (resolved) createTab(resolved.url, resolved.title, resolved.type);
              setBookmarkContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            Open in new tab
          </button>
          <button
            type="button"
            onClick={() => {
              setBookmarkModalEdit(bookmarkContextMenu.bookmark);
              setBookmarkContextMenu(null);
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            <Pencil size={12} className="text-neutral-400" />
            <span>Edit...</span>
          </button>
          <button
            type="button"
            onClick={() => {
              removeBookmarkById(bookmarkContextMenu.bookmark.id);
              setBookmarkContextMenu(null);
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left text-red-500 cursor-pointer"
          >
            <Trash2 size={12} />
            <span>Delete</span>
          </button>
          <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />
          <button
            type="button"
            onClick={() => {
              addBookmarkExplicit(activeTab.title, activeTab.url);
              setBookmarkContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            Add page...
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBookmarksBar(false);
              setBookmarkContextMenu(null);
            }}
            className="px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
          >
            Hide bookmarks bar
          </button>
        </div>
      )}

      {/* 9. Edit Bookmark Modal */}
      {bookmarkModalEdit && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setBookmarkModalEdit(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              updateBookmarkById(bookmarkModalEdit.id, bookmarkModalEdit.name, bookmarkModalEdit.url);
              setBookmarkModalEdit(null);
            }}
            className={`w-full max-w-sm p-5 rounded-2xl border shadow-2xl flex flex-col gap-3 ${
              isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-800'
            }`}
          >
            <h3 className="text-sm font-semibold">Edit bookmark</h3>
            <label className="text-[11px] text-neutral-500">
              Name
              <input
                type="text"
                value={bookmarkModalEdit.name}
                onChange={(e) => setBookmarkModalEdit({ ...bookmarkModalEdit, name: e.target.value })}
                className="mt-1 w-full px-3 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
              />
            </label>
            <label className="text-[11px] text-neutral-500">
              URL
              <input
                type="text"
                value={bookmarkModalEdit.url}
                onChange={(e) => setBookmarkModalEdit({ ...bookmarkModalEdit, url: e.target.value })}
                className="mt-1 w-full px-3 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookmarkModalEdit(null)}
                className="px-4 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 10. Interactive Chrome Print Preview Modal (Ctrl+P) */}
      {showPrintModal && (
        <div
          data-testid="chrome-print-modal"
          className="fixed inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setShowPrintModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col sm:flex-row ${
              isDarkTheme ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-800'
            }`}
          >
            {/* Live Visual Page Preview */}
            <div className="flex-1 bg-neutral-200/80 dark:bg-[#1e1f22] p-5 flex flex-col items-center justify-center min-h-[260px]">
              <div
                data-testid="chrome-print-preview-sheet"
                className={`bg-white text-neutral-900 shadow-lg border border-black/10 p-4 flex flex-col justify-between transition-all duration-200 overflow-hidden ${
                  printOptions.layout === 'landscape' ? 'w-64 h-44' : 'w-44 h-60'
                } ${printOptions.color === 'bw' ? 'grayscale' : ''}`}
              >
                {printOptions.headersFooters && (
                  <div className="flex items-center justify-between text-[7px] text-neutral-400 border-b border-neutral-200 pb-1">
                    <span>{new Date().toLocaleDateString()}</span>
                    <span className="truncate max-w-[100px]">{activeTab.title}</span>
                  </div>
                )}
                <div
                  className="flex-1 py-2 flex flex-col gap-1.5 overflow-hidden origin-top-left"
                  style={{ transform: `scale(${Math.max(0.7, Math.min(1.25, printOptions.scale / 100))})` }}
                >
                  <div className="text-[10px] font-bold text-[#1a73e8] truncate">
                    {activeTab.title || 'Untitled Page'}
                  </div>
                  <div className="text-[7px] text-neutral-500 truncate">{activeTab.url}</div>
                  <div className="mt-1 space-y-1">
                    <div className="h-1.5 bg-neutral-200 rounded w-full" />
                    <div className="h-1.5 bg-neutral-200 rounded w-11/12" />
                    <div className="h-1.5 bg-neutral-200 rounded w-4/5" />
                    <div className="h-1.5 bg-neutral-200 rounded w-9/12" />
                  </div>
                </div>
                {printOptions.headersFooters && (
                  <div className="flex items-center justify-between text-[7px] text-neutral-400 border-t border-neutral-200 pt-1">
                    <span className="truncate max-w-[115px]">{activeTab.url}</span>
                    <span>1/1</span>
                  </div>
                )}
              </div>
              <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 mt-3">
                1 sheet · {printOptions.layout === 'landscape' ? 'Landscape' : 'Portrait'} · {printOptions.scale}%
              </span>
            </div>

            {/* Interactive Print Settings Panel */}
            <div className="w-full sm:w-72 p-5 flex flex-col justify-between gap-4 border-t sm:border-t-0 sm:border-l border-black/[0.08] dark:border-white/[0.08]">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between pb-2 border-b border-inherit">
                  <div className="flex items-center gap-2">
                    <Printer size={16} className="text-[#1a73e8]" />
                    <h3 className="text-sm font-bold">Print</h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Close print preview"
                    onClick={() => setShowPrintModal(false)}
                    className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-[11px] opacity-75">Destination</span>
                  <select
                    aria-label="Print destination"
                    value={printOptions.destination}
                    onChange={(e) =>
                      setPrintOptions((prev) => ({
                        ...prev,
                        destination: e.target.value as PrintDocumentOptions['destination'],
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                  >
                    <option value="html" className="text-neutral-900">Save as Printable HTML</option>
                    <option value="print" className="text-neutral-900">Print via System Dialog</option>
                    <option value="text" className="text-neutral-900">Save as Plain Text</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-[11px] opacity-75">Layout</span>
                  <select
                    aria-label="Print layout"
                    value={printOptions.layout}
                    onChange={(e) =>
                      setPrintOptions((prev) => ({
                        ...prev,
                        layout: e.target.value as PrintDocumentOptions['layout'],
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                  >
                    <option value="portrait" className="text-neutral-900">Portrait</option>
                    <option value="landscape" className="text-neutral-900">Landscape</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-[11px] opacity-75">Color</span>
                  <select
                    aria-label="Print color"
                    value={printOptions.color}
                    onChange={(e) =>
                      setPrintOptions((prev) => ({
                        ...prev,
                        color: e.target.value as PrintDocumentOptions['color'],
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none"
                  >
                    <option value="color" className="text-neutral-900">Color</option>
                    <option value="bw" className="text-neutral-900">Black and white</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="opacity-75">Scale</span>
                    <span className="font-mono">{printOptions.scale}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={printOptions.scale}
                    onChange={(e) =>
                      setPrintOptions((prev) => ({ ...prev, scale: Number(e.target.value) }))
                    }
                    className="accent-[#1a73e8]"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={printOptions.headersFooters}
                    onChange={(e) =>
                      setPrintOptions((prev) => ({ ...prev, headersFooters: e.target.checked }))
                    }
                    className="accent-[#1a73e8]"
                  />
                  <span>Headers and footers</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-inherit">
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="px-3.5 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="chrome-print-confirm-btn"
                  onClick={() => void handlePrintExecute()}
                  className="px-4 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-semibold hover:bg-[#1557b0] cursor-pointer"
                >
                  {printOptions.destination === 'print' ? 'Print' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 11. Chrome Task Manager Modal (Shift+Esc) */}
      {showTaskManager && (
        <ChromeTaskManagerModal
          isDark={isDarkTheme}
          tabs={tabs}
          activeTabId={activeTab.id}
          splitTabId={splitTabId}
          liveWebTabIds={liveWebTabIds}
          sleepingTabIds={sleepingTabIds}
          blockedAdsCount={blockedAdsCount}
          onFocusTab={(tid) => {
            const target = tabs.find((t) => t.id === tid);
            if (target) {
              setActiveTabId(target.id);
              setInputUrl(target.type === 'home' ? '' : target.url);
            }
          }}
          onSleepTab={(tid) => {
            if (tid !== activeTab.id && tid !== splitTabId) {
              setSleepingTabIds((prev) => new Set(prev).add(tid));
            }
          }}
          onEndTabProcess={(tid) => closeTab(tid)}
          onClose={() => setShowTaskManager(false)}
        />
      )}

      {/* 12. Proxied Web Page Right-Click Context Menu */}
      {webContextMenu && (
        <div
          className="fixed inset-0 z-[120]"
          onClick={() => setWebContextMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setWebContextMenu(null);
          }}
        >
          <div
            data-testid="linwize-web-context-menu"
            style={{ left: webContextMenu.x, top: webContextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            className={`fixed w-64 rounded-xl border shadow-2xl py-1.5 text-[12px] select-none ${
              isDarkTheme
                ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
                : 'bg-white border-neutral-200 text-neutral-800'
            }`}
          >
            {webContextMenu.linkUrl && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const resolved = resolveBrowserDestination(webContextMenu.linkUrl!, undefined, searchEngine);
                    if (resolved) {
                      createTab(resolved.url, resolved.title, resolved.type, webContextMenu.tabId);
                    }
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ExternalLink size={13} className="text-neutral-500" />
                    <span>Open link in new tab</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const resolved = resolveBrowserDestination(webContextMenu.linkUrl!, undefined, searchEngine);
                    if (resolved) {
                      const newId = 'tab-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
                      const nextTab: Tab = {
                        id: newId,
                        title: resolved.title,
                        url: resolved.url,
                        type: resolved.type,
                        searchQuery: resolved.searchQuery,
                        historyStack: [resolved.url],
                        historyIndex: 0,
                      };
                      setTabs((prev) => [...prev, nextTab]);
                      setSplitTabId(newId);
                    }
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Columns2 size={13} className="text-neutral-500" />
                    <span>Open link in split view</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      void navigator.clipboard?.writeText(webContextMenu.linkUrl!);
                    } catch {}
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Copy size={13} className="text-neutral-500" />
                    <span>Copy link address</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleLinwizeDownloadRef.current({
                      url: webContextMenu.linkUrl!,
                      fileName: '',
                      sourceUrl: webContextMenu.pageUrl,
                    });
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download size={13} className="text-neutral-500" />
                    <span>Save link as...</span>
                  </span>
                </button>
                <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
              </>
            )}

            {webContextMenu.imageUrl && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    createTab(webContextMenu.imageUrl!, 'Image', 'web', webContextMenu.tabId);
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ImageIcon size={13} className="text-neutral-500" />
                    <span>Open image in new tab</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleLinwizeDownloadRef.current({
                      url: webContextMenu.imageUrl!,
                      fileName: '',
                      sourceUrl: webContextMenu.pageUrl,
                    });
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download size={13} className="text-neutral-500" />
                    <span>Save image as...</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      void navigator.clipboard?.writeText(webContextMenu.imageUrl!);
                    } catch {}
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Copy size={13} className="text-neutral-500" />
                    <span>Copy image address</span>
                  </span>
                </button>
                <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
              </>
            )}

            {webContextMenu.selectionText && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      void navigator.clipboard?.writeText(webContextMenu.selectionText);
                    } catch {}
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Copy size={13} className="text-neutral-500" />
                    <span>Copy</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">Ctrl+C</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const resolved = resolveBrowserDestination(webContextMenu.selectionText, undefined, searchEngine);
                    if (resolved) {
                      createTab(resolved.url, resolved.title, resolved.type, webContextMenu.tabId);
                    }
                    setWebContextMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Search size={13} className="text-neutral-500 shrink-0" />
                    <span className="truncate">
                      Search {searchEngine} for &ldquo;{webContextMenu.selectionText.slice(0, 22)}
                      {webContextMenu.selectionText.length > 22 ? '…' : ''}&rdquo;
                    </span>
                  </span>
                </button>
                <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
              </>
            )}

            <button
              type="button"
              disabled={!activeTab || activeTab.historyIndex <= 0}
              onClick={() => {
                handleBack();
                setWebContextMenu(null);
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer disabled:opacity-40 disabled:cursor-default"
            >
              <span className="flex items-center gap-2">
                <ArrowLeft size={13} className="text-neutral-500" />
                <span>Back</span>
              </span>
              <span className="text-[10px] text-neutral-400">Alt+Left</span>
            </button>
            <button
              type="button"
              disabled={!activeTab || activeTab.historyIndex >= activeTab.historyStack.length - 1}
              onClick={() => {
                handleForward();
                setWebContextMenu(null);
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer disabled:opacity-40 disabled:cursor-default"
            >
              <span className="flex items-center gap-2">
                <ArrowRight size={13} className="text-neutral-500" />
                <span>Forward</span>
              </span>
              <span className="text-[10px] text-neutral-400">Alt+Right</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleReload();
                setWebContextMenu(null);
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <RotateCw size={13} className="text-neutral-500" />
                <span>Reload</span>
              </span>
              <span className="text-[10px] text-neutral-400">Ctrl+R</span>
            </button>

            <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />

            <button
              type="button"
              onClick={() => {
                triggerSaveActivePage();
                setWebContextMenu(null);
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <MonitorDown size={13} className="text-neutral-500" />
                <span>Save as...</span>
              </span>
              <span className="text-[10px] text-neutral-400">Ctrl+S</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPrintModal(true);
                setWebContextMenu(null);
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Printer size={13} className="text-neutral-500" />
                <span>Print...</span>
              </span>
              <span className="text-[10px] text-neutral-400">Ctrl+P</span>
            </button>

            <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />

            <button
              type="button"
              onClick={() => {
                setViewModes((prev) => ({ ...prev, [webContextMenu.tabId]: 'source' }));
                setWebContextMenu(null);
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Code size={13} className="text-neutral-500" />
                <span>View page source</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDevTools(true);
                setWebContextMenu(null);
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Terminal size={13} className="text-neutral-500" />
                <span>Inspect</span>
              </span>
              <span className="text-[10px] text-neutral-400">F12</span>
            </button>
          </div>
        </div>
      )}

      {/* 12. Chrome Tab Group Inline Editor Popover */}
      {groupEditor && (
        <ChromeTabGroupEditorPopover
          x={groupEditor.x}
          y={groupEditor.y}
          isDark={isDarkTheme}
          groupId={groupEditor.groupId}
          title={groupEditor.title}
          color={groupEditor.color}
          isCollapsed={Boolean(collapsedGroupIds[groupEditor.groupId])}
          onUpdate={handleUpdateGroup}
          onToggleCollapse={handleToggleGroupCollapse}
          onNewTabInGroup={handleNewTabInGroup}
          onUngroup={handleUngroupAll}
          onCloseGroup={handleCloseGroup}
          onClose={() => setGroupEditor(null)}
        />
      )}

      {/* 13. Chrome Material 3 Tab Hover Preview Card */}
      {hoveredTabCard && !tabContextMenu && !groupEditor && (() => {
        const hoverTab = tabs.find((t) => t.id === hoveredTabCard.tabId);
        if (!hoverTab) return null;
        return (
          <ChromeTabHoverCard
            tab={hoverTab}
            left={hoveredTabCard.left}
            top={hoveredTabCard.top}
            isDark={isDarkTheme}
            isSleeping={hoverTab.type === 'web' && !liveWebTabIds.has(hoverTab.id)}
          />
        );
      })()}

      {/* 14. Floating Picture-in-Picture / Pop-out Mini-Window */}
      {pipTabId && (() => {
        const pipTab = tabs.find((t) => t.id === pipTabId);
        if (!pipTab || pipTab.type !== 'web') return null;
        return (
          <ChromePipMiniWindow
            tab={pipTab}
            proxySrc={resolveBackendUrl(encodeStealthProxyUrl(pipTab.url))}
            isDark={isDarkTheme}
            onReturnToTab={() => {
              setActiveTabId(pipTab.id);
              setInputUrl(pipTab.url);
              setPipTabId(null);
            }}
            onToggleMute={() => toggleMuteTab(pipTab.id)}
            onClose={() => setPipTabId(null)}
          />
        );
      })()}

      {/* 15. Chrome Live Performance & Power HUD Strip */}
      {showPerformanceHud && (
        <ChromePerformanceHudBar
          isDark={isDarkTheme}
          engineLabel={
            activeViewMode === 'proxy'
              ? 'Stealth Proxy v5'
              : activeViewMode === 'mobile'
              ? 'Mobile Engine'
              : activeViewMode === 'reader'
              ? 'Reader Mode'
              : activeViewMode === 'archive'
              ? 'Web Archive'
              : activeViewMode === 'source'
              ? 'View Source'
              : 'Direct Frame'
          }
          blockedAdsCount={blockedAdsCount}
          adBlockerEnabled={adBlockerEnabled}
          tabCount={tabs.length}
          playbackRate={mediaPlaybackRate}
          zoomLevel={zoomLevel}
          onZoomChange={(next) => {
            const originKey = extractOriginKey(activeTab.url);
            setZoomByOrigin((prev) => ({ ...prev, [originKey]: next }));
          }}
          onToggleDevTools={() => setShowDevTools((v) => !v)}
          onOpenCommandPalette={() => setShowCommandPalette(true)}
          onCaptureSnapshot={handleCapturePageSnapshot}
          onOpenZeroBackendHub={() => navigateTo('chrome://apps', 'Zero-Backend Web Apps')}
          onClose={() => setShowPerformanceHud(false)}
        />
      )}

      {/* 16. Chrome Command Palette (Ctrl+K) */}
      <ChromeCommandPalette
        isOpen={showCommandPalette}
        isDark={isDarkTheme}
        items={[
          {
            id: 'act-serverless-apps',
            label: 'Zero-Backend Web Apps, Image Converter & Offline Tools',
            category: 'Action',
            subtitle: 'Embeddable apps, Image Studio, JSON/Crypto toolkit, Markdown & YouTube embedder',
          },
          {
            id: 'act-playground',
            label: 'Open Live HTML / CSS / JS Playground',
            category: 'Action',
            subtitle: 'Code & preview web pages offline inside Chrome (chrome://playground)',
          },
          {
            id: 'act-vertical-tabs',
            label: verticalTabsMode ? 'Switch to Horizontal Tabs' : 'Enable Vertical Tabs & Workspaces',
            category: 'Action',
            subtitle: 'Sidebar tab strip with unlimited saved tab sessions',
          },
          {
            id: 'act-devtools',
            label: showDevTools ? 'Close Chrome DevTools' : 'Open Chrome DevTools',
            category: 'Action',
            subtitle: 'Elements, Console, Network & Cookies inspector',
            shortcut: 'F12',
          },
          {
            id: 'act-notes',
            label: 'Open Page Notes & Web Clipper',
            category: 'Action',
            subtitle: 'Save notes attached to the current webpage',
          },
          {
            id: 'act-speed',
            label: 'Open Video Speed & Cinema Controller',
            category: 'Action',
            subtitle: 'Adjust real YouTube & HTML5 video speed (0.5x – 3x)',
          },
          {
            id: 'act-capture',
            label: 'Capture Page Snapshot to Downloads',
            category: 'Action',
            subtitle: 'Export an HTML snapshot of the active tab',
          },
          {
            id: 'act-dark-reader',
            label: forceDarkReader ? 'Disable Force Dark Reader' : 'Enable Force Dark Reader',
            category: 'Action',
            subtitle: 'Force dark theme across bright websites',
          },
          {
            id: 'act-hud',
            label: showPerformanceHud ? 'Hide Performance Status HUD' : 'Show Performance Status HUD',
            category: 'Action',
            subtitle: 'Bottom bar with Shield, Zoom, Speed & DevTools',
          },
          ...tabs.map<ChromeCommandItem>((t) => ({
            id: `tab:${t.id}`,
            label: t.title,
            category: 'Tab',
            subtitle: t.url,
          })),
          ...workspaces.map<ChromeCommandItem>((ws) => ({
            id: `ws:${ws.id}`,
            label: `Restore Workspace: ${ws.name}`,
            category: 'Workspace',
            subtitle: `${ws.tabs.length} saved tabs`,
          })),
          ...bookmarks.slice(0, 8).map<ChromeCommandItem>((bm) => ({
            id: `bm:${bm.id}`,
            label: bm.name,
            category: 'Bookmark',
            subtitle: bm.url,
          })),
        ]}
        onSelect={(item) => {
          if (item.id === 'act-serverless-apps') {
            navigateTo('chrome://apps', 'Zero-Backend Web Apps');
          } else if (item.id === 'act-playground') {
            navigateTo('chrome://playground', 'Live Web Playground');
          } else if (item.id === 'act-vertical-tabs') {
            setVerticalTabsMode((v) => !v);
          } else if (item.id === 'act-devtools') {
            setShowDevTools((v) => !v);
          } else if (item.id === 'act-notes') {
            setSidePanelTab('notes');
            setShowSidePanel(true);
          } else if (item.id === 'act-speed') {
            setShowMediaSpeedPopover(true);
          } else if (item.id === 'act-capture') {
            handleCapturePageSnapshot();
          } else if (item.id === 'act-dark-reader') {
            setForceDarkReader((v) => !v);
          } else if (item.id === 'act-hud') {
            setShowPerformanceHud((v) => !v);
          } else if (item.id.startsWith('tab:')) {
            const tid = item.id.slice(4);
            const target = tabs.find((t) => t.id === tid);
            if (target) {
              setActiveTabId(target.id);
              setInputUrl(target.type === 'home' ? '' : target.url);
            }
          } else if (item.id.startsWith('ws:')) {
            const ws = workspaces.find((w) => w.id === item.id.slice(3));
            if (ws) handleLoadWorkspace(ws);
          } else if (item.id.startsWith('bm:')) {
            const bm = bookmarks.find((b) => b.id === item.id.slice(3));
            if (bm) navigateTo(bm.url, bm.name);
          }
        }}
        onClose={() => setShowCommandPalette(false)}
      />
    </div>
  );
};

type DownloadItemAlias = ChromeDownloadEntry;
