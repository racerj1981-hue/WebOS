/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  Grid,
  Plus,
  X,
  Pencil,
  Globe,
  Gamepad2,
  Code,
  History,
  Download,
  Bookmark,
  Settings,
  Puzzle,
  FlaskConical,
  MoreVertical,
  Mic,
  Camera,
} from 'lucide-react';
import { isStaticHostingWithoutBackend, resolveStealthBackendUrl } from '../../../utils/githubHosting';
import { fetchServerlessSuggestions } from '../../../utils/serverlessWeb';
import {
  buildYouTubeSearchUrl,
  buildFaviconProxyUrl,
  type SearchEngineId,
} from '../../../utils/browserNavigation';

interface ShortcutItem {
  id: string;
  name: string;
  icon: string;
  url: string;
  custom?: boolean;
}

interface GoogleHomeProps {
  onSearch: (query: string) => void;
  onNavigate: (url: string, title?: string) => void;
  searchEngineName?: SearchEngineId;
  onChangeSearchEngine?: (engine: SearchEngineId) => void;
  isDark?: boolean;
  isIncognito?: boolean;
  showBookmarksBar?: boolean;
  onToggleBookmarksBar?: (next: boolean) => void;
  blockThirdPartyCookies?: boolean;
  onToggleBlockThirdPartyCookies?: (next: boolean) => void;
  profileName?: string;
  profileAvatarLetter?: string;
  profileAccentHex?: string;
}

const DEFAULT_SHORTCUTS: ShortcutItem[] = [
  { id: 'sc-yt', name: 'YouTube', icon: 'youtube', url: 'https://www.youtube.com' },
  { id: 'sc-poki', name: 'Poki', icon: 'game', url: 'https://poki.com' },
  { id: 'sc-cg', name: 'CrazyGames', icon: 'game', url: 'https://www.crazygames.com' },
  { id: 'sc-wiki', name: 'Wikipedia', icon: 'wikipedia', url: 'https://en.wikipedia.org' },
  { id: 'sc-gh', name: 'GitHub', icon: 'github', url: 'https://github.com' },
  { id: 'sc-hn', name: 'Hacker News', icon: 'hn', url: 'https://news.ycombinator.com' },
  { id: 'sc-bing', name: 'Bing', icon: 'search', url: 'https://www.bing.com' },
  { id: 'sc-ddg', name: 'DuckDuckGo', icon: 'search', url: 'https://duckduckgo.com' },
];

const CUSTOM_THEME_SWATCHES = [
  { id: 'default', label: 'Classic White', swatch: '#ffffff', light: 'bg-white', dark: 'bg-[#202124]' },
  { id: 'slate', label: 'Chrome Blue', swatch: '#d3e3fd', light: 'bg-[#edf2fa]', dark: 'bg-[#1c2331]' },
  { id: 'sage', label: 'Mint Sage', swatch: '#c4eed0', light: 'bg-[#edf5f0]', dark: 'bg-[#182620]' },
  { id: 'rose', label: 'Warm Rose', swatch: '#ffd8e4', light: 'bg-[#fbf1f3]', dark: 'bg-[#2b1e23]' },
];

const renderFallbackFavicon = (url: string, fallbackIcon?: string, size = 20): React.ReactNode => {
  const lower = url.toLowerCase();
  if (lower.startsWith('chrome://history')) {
    return <History size={Math.round(size * 0.85)} className="text-[#1a73e8] shrink-0" />;
  }
  if (lower.startsWith('chrome://downloads')) {
    return <Download size={Math.round(size * 0.85)} className="text-[#1a73e8] shrink-0" />;
  }
  if (lower.startsWith('chrome://bookmarks')) {
    return <Bookmark size={Math.round(size * 0.85)} className="text-[#1a73e8] shrink-0" />;
  }
  if (lower.startsWith('chrome://settings')) {
    return <Settings size={Math.round(size * 0.85)} className="text-neutral-500 shrink-0" />;
  }
  if (lower.startsWith('chrome://extensions')) {
    return <Puzzle size={Math.round(size * 0.85)} className="text-emerald-500 shrink-0" />;
  }
  if (lower.startsWith('chrome://flags')) {
    return <FlaskConical size={Math.round(size * 0.85)} className="text-amber-500 shrink-0" />;
  }
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
          fill="#FF0033"
        />
        <path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#FFFFFF" />
      </svg>
    );
  }
  if (lower.includes('roblox.com') || lower.includes('rbx.com')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <path
          d="M5.1 2.2L21.8 6.7L17.3 23.4L0.6 18.9L5.1 2.2ZM9.9 10.6L8.8 14.7L12.9 15.8L14 11.7L9.9 10.6Z"
          fill="currentColor"
          className="text-neutral-900 dark:text-white"
        />
      </svg>
    );
  }
  if (lower.includes('google.com')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <path fill="#4285F4" d="M21.6 12.23c0-.7-.06-1.37-.18-2.02H12v3.82h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.23c1.89-1.74 2.99-4.3 2.99-7.33z" />
        <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.44l-3.23-2.51c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.58-4.12H3.08v2.59A9.99 9.99 0 0 0 12 22z" />
        <path fill="#FBBC05" d="M6.42 13.89A6 6 0 0 1 6.1 12c0-.66.11-1.3.32-1.89V7.52H3.08A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.08 4.48l3.34-2.59z" />
        <path fill="#EA4335" d="M12 5.99c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2A9.99 9.99 0 0 0 3.08 7.52l3.34 2.59C7.2 7.75 9.4 5.99 12 5.99z" />
      </svg>
    );
  }
  if (lower.includes('wikipedia.org')) {
    return (
      <span
        style={{ width: size, height: size, fontSize: Math.round(size * 0.58) }}
        className="rounded-full bg-[#f8f9fa] text-neutral-900 border border-black/15 font-serif font-bold flex items-center justify-center shrink-0"
      >
        W
      </span>
    );
  }
  if (lower.includes('github.com')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="text-neutral-800 dark:text-neutral-100 shrink-0" aria-hidden="true">
        <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-1.05-.01-1.91-2.51.47-3.16-.63-3.36-1.2-.11-.29-.6-1.2-1.02-1.44-.35-.19-.85-.66-.01-.67.79-.01 1.35.74 1.54 1.05.9 1.55 2.34 1.11 2.92.85.09-.67.35-1.11.64-1.37-2.22-.26-4.55-1.14-4.55-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05a9.33 9.33 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.56 5.05.36.32.67.93.67 1.88 0 1.36-.01 2.45-.01 2.79 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2z" />
      </svg>
    );
  }
  if (lower.includes('ycombinator.com')) {
    return (
      <span
        style={{ width: size, height: size, fontSize: Math.round(size * 0.58) }}
        className="rounded-[4px] bg-[#ff6600] text-white font-bold flex items-center justify-center shrink-0"
      >
        Y
      </span>
    );
  }
  if (lower.includes('chrome://games')) {
    return <Gamepad2 size={Math.round(size * 0.85)} className="text-amber-500 shrink-0" />;
  }
  if (lower.includes('chrome://code')) {
    return <Code size={Math.round(size * 0.85)} className="text-[#1a73e8] shrink-0" />;
  }
  if (fallbackIcon && fallbackIcon.length <= 2) {
    return <span style={{ fontSize: Math.round(size * 0.78) }}>{fallbackIcon}</span>;
  }
  return <Globe size={Math.round(size * 0.85)} className="text-[#1a73e8] shrink-0" />;
};

const SiteFavicon: React.FC<{
  url: string;
  fallbackIcon?: string;
  size: number;
  explicitIconUrl?: string;
}> = ({ url, fallbackIcon, size, explicitIconUrl }) => {
  const rawFaviconSrc = buildFaviconProxyUrl(url, explicitIconUrl);
  const faviconSrc =
    rawFaviconSrc && rawFaviconSrc.includes('/api/favicon?')
      ? `${rawFaviconSrc}&fv=2`
      : rawFaviconSrc;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [faviconSrc]);

  const isYouTube = /youtube\.com|youtu\.be/i.test(url);

  if (!faviconSrc || failed) {
    return <>{renderFallbackFavicon(url, fallbackIcon, size)}</>;
  }

  return (
    <img
      src={faviconSrc}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`object-contain shrink-0 select-none ${isYouTube ? '' : 'rounded-[2px]'}`}
      onError={() => setFailed(true)}
    />
  );
};

export const renderSiteFavicon = (
  url: string,
  fallbackIcon?: string,
  size = 20,
  explicitIconUrl?: string
): React.ReactNode => (
  <SiteFavicon url={url} fallbackIcon={fallbackIcon} size={size} explicitIconUrl={explicitIconUrl} />
);

const GoogleMicSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M12 15c1.66 0 2.99-1.34 2.99-3L15 6c0-1.66-1.34-3-3-3S9 4.34 9 6v6c0 1.66 1.34 3 3 3z" />
    <path fill="#34A853" d="M11 18.92h2V22h-2z" />
    <path fill="#FBBC05" d="M7.05 16.87C5.8 15.62 5 13.9 5 12h2c0 1.38.56 2.63 1.46 3.54l-1.41 1.33z" />
    <path fill="#EA4335" d="M12 17c2.76 0 5-2.24 5-5h2c0 3.53-2.61 6.43-6 6.92v-.01l-1-.01V17z" />
  </svg>
);

const GoogleLensSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M14.4 5l1.6 1.8H19c1.1 0 2 .9 2 2v3h-2V8.8h-3.9L13.5 7h-3L8.9 8.8H5V19h6v2H5c-1.1 0-2-.9-2-2V8.8c0-1.1.9-2 2-2h3l1.6-1.8h4.8z" />
    <circle fill="#EA4335" cx="12" cy="13.5" r="2.8" />
    <circle fill="#34A853" cx="18.5" cy="18.5" r="2" />
    <path fill="#FBBC05" d="M18.5 13.2a3 3 0 0 1 2.5 1.3l-1.5 1A1.3 1.3 0 0 0 18.5 15V13.2z" />
  </svg>
);

export const GoogleHome: React.FC<GoogleHomeProps> = ({
  onSearch,
  onNavigate,
  searchEngineName = 'Google',
  onChangeSearchEngine,
  isDark = false,
  isIncognito = false,
  showBookmarksBar = true,
  onToggleBookmarksBar,
  blockThirdPartyCookies = false,
  onToggleBlockThirdPartyCookies,
  profileName = 'Personal',
  profileAvatarLetter = 'U',
  profileAccentHex = '#1a73e8',
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeSugIdx, setActiveSugIdx] = useState(-1);
  const [showAppsMenu, setShowAppsMenu] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [shortcutModal, setShortcutModal] = useState<{ mode: 'add' | 'edit'; editId?: string } | null>(null);
  const [shortcutMenuId, setShortcutMenuId] = useState<string | null>(null);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [voiceInput, setVoiceInput] = useState('');
  const [showLensModal, setShowLensModal] = useState(false);
  const [lensQuery, setLensQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [showShortcutsGrid, setShowShortcutsGrid] = useState<boolean>(true);
  const [bgThemeId, setBgThemeId] = useState<string>(() => {
    try {
      return localStorage.getItem('chrome_ntp_theme_v1') || 'default';
    } catch {
      return 'default';
    }
  });

  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>(() => {
    const migrateShortcut = (sc: ShortcutItem): ShortcutItem => {
      const lower = String(sc?.url || '').toLowerCase();
      if (lower === 'chrome://code/editor') {
        return { ...sc, name: 'VS Code', icon: 'code', url: 'https://vscode.dev' };
      }
      if (lower === 'chrome://games/2048' || lower === 'chrome://2048') {
        return { ...sc, name: 'Poki', icon: 'game', url: 'https://poki.com' };
      }
      return sc;
    };
    try {
      const saved = localStorage.getItem('chrome_ntp_shortcuts_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.map(migrateShortcut);
      }
      const legacy = localStorage.getItem('chrome_ntp_shortcuts_v1');
      if (legacy) {
        const parsedLegacy = JSON.parse(legacy);
        if (Array.isArray(parsedLegacy)) {
          return [...DEFAULT_SHORTCUTS, ...parsedLegacy.map(migrateShortcut)].slice(0, 9);
        }
      }
    } catch {}
    return DEFAULT_SHORTCUTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('chrome_ntp_shortcuts_v3', JSON.stringify(shortcuts));
    } catch {}
  }, [shortcuts]);

  useEffect(() => {
    try {
      localStorage.setItem('chrome_ntp_theme_v1', bgThemeId);
    } catch {}
  }, [bgThemeId]);

  useEffect(() => {
    setActiveSugIdx(-1);
    const q = searchInput.trim();
    if (!isSearchFocused || q.length < 2) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      if (isStaticHostingWithoutBackend()) {
        fetchServerlessSuggestions(q)
          .then((list) => {
            if (active) setSuggestions(list);
          })
          .catch(() => {});
        return;
      }
      fetch(resolveStealthBackendUrl(`/api/suggest?q=${encodeURIComponent(q)}`))
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((data) => {
          if (active && Array.isArray(data?.suggestions)) {
            setSuggestions(data.suggestions.slice(0, 6).map(String));
          }
        })
        .catch(() => {});
    }, 160);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchInput, isSearchFocused]);

  // Authentic Real Google Chrome Incognito Start Page
  if (isIncognito) {
    return (
      <div
        data-testid="chrome-incognito-ntp"
        className="min-h-full w-full bg-[#202124] text-[#e8eaed] flex flex-col items-center justify-center px-6 py-10 select-text font-sans"
      >
        <div className="w-full max-w-[640px] flex flex-col items-center">
          {/* Official Chrome Incognito Hat + Glasses SVG */}
          <div className="mb-5 text-[#9aa0a6]">
            <svg width="72" height="72" viewBox="0 0 72 72" fill="none" aria-hidden="true">
              <circle cx="36" cy="36" r="35" fill="#292a2d" />
              <path d="M18 33h36l-4.2-15.4a2.8 2.8 0 0 0-3.4-2L36 18.6l-10.4-3a2.8 2.8 0 0 0-3.4 2L18 33Z" fill="#e8eaed" />
              <rect x="12" y="34.5" width="48" height="3.2" rx="1.6" fill="#e8eaed" />
              <circle cx="26.5" cy="48" r="7.5" stroke="#e8eaed" strokeWidth="2.8" fill="#202124" />
              <circle cx="45.5" cy="48" r="7.5" stroke="#e8eaed" strokeWidth="2.8" fill="#202124" />
              <path d="M33.8 47.2c1.4-.9 3-.9 4.4 0" stroke="#e8eaed" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </div>

          <h1 className="text-[24px] font-normal tracking-tight mb-3 text-center">
            You&apos;ve gone Incognito
          </h1>
          <p className="text-[13px] text-[#bdc1c6] text-center leading-relaxed max-w-[560px] mb-8">
            Others who use this device won&apos;t see your activity, so you can browse more privately. This won&apos;t change how data is collected by websites you visit and the services they use, including Google. Downloads, bookmarks, and reading list items will be saved.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 w-full text-[13px] text-[#bdc1c6] mb-8">
            <div>
              <div className="text-[#e8eaed] font-medium mb-2">Chrome won&apos;t save:</div>
              <ul className="list-disc pl-5 space-y-1.5 text-[12.5px]">
                <li>Your browsing history</li>
                <li>Cookies and site data</li>
                <li>Information entered in forms</li>
              </ul>
            </div>
            <div>
              <div className="text-[#e8eaed] font-medium mb-2">Your activity might still be visible to:</div>
              <ul className="list-disc pl-5 space-y-1.5 text-[12.5px]">
                <li>Websites you visit</li>
                <li>Your employer or school</li>
                <li>Your internet service provider</li>
              </ul>
            </div>
          </div>

          <div className="w-full p-4 rounded-xl bg-[#292a2d] border border-white/[0.08] flex items-center justify-between gap-4">
            <div>
              <div className="text-[13px] font-medium text-[#e8eaed]">Third-party cookies</div>
              <div className="text-[11.5px] text-[#9aa0a6] mt-0.5">
                When on, sites can&apos;t use cookies that track you across the web.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={blockThirdPartyCookies}
              aria-label="Block third-party cookies"
              onClick={() => onToggleBlockThirdPartyCookies?.(!blockThirdPartyCookies)}
              className={`w-10 h-5 rounded-full p-0.5 transition cursor-pointer shrink-0 ${
                blockThirdPartyCookies ? 'bg-[#8ab4f8]' : 'bg-[#5f6368]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                  blockThirdPartyCookies ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeSwatch = CUSTOM_THEME_SWATCHES.find((s) => s.id === bgThemeId) || CUSTOM_THEME_SWATCHES[0];
  const bgClass = isDark ? activeSwatch.dark : activeSwatch.light;

  const visibleShortcuts = shortcuts.slice(0, 9);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    setIsSearchFocused(false);
    if (
      /^(?:https?:|chrome:)\/\//i.test(trimmed) ||
      (!/\s/.test(trimmed) && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i.test(trimmed))
    ) {
      onNavigate(trimmed);
      return;
    }
    onSearch(trimmed);
  };

  const handleSaveShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = newUrl.trim();
    if (!cleanUrl || !shortcutModal) return;
    const normalizedUrl =
      cleanUrl.startsWith('http://') ||
      cleanUrl.startsWith('https://') ||
      cleanUrl.startsWith('chrome://')
        ? cleanUrl
        : `https://${cleanUrl}`;
    const label = (newName.trim() || normalizedUrl.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]).slice(0, 18);

    if (shortcutModal.mode === 'edit' && shortcutModal.editId) {
      setShortcuts((prev) =>
        prev.map((sc) =>
          sc.id === shortcutModal.editId ? { ...sc, name: label, url: normalizedUrl } : sc
        )
      );
    } else {
      setShortcuts((prev) => [
        ...prev,
        {
          id: `sc-${Date.now()}`,
          name: label,
          icon: label[0]?.toUpperCase() || 'W',
          url: normalizedUrl,
          custom: true,
        },
      ]);
    }
    setNewName('');
    setNewUrl('');
    setShortcutModal(null);
  };

  const removeShortcut = (id: string) => {
    setShortcuts((prev) => prev.filter((item) => item.id !== id));
    setShortcutMenuId(null);
  };

  const googleApps = [
    { name: 'Google', url: 'https://www.google.com/', action: () => onNavigate('https://www.google.com/', 'Google') },
    { name: 'YouTube', url: 'https://www.youtube.com', action: () => onNavigate('https://www.youtube.com', 'YouTube') },
    { name: 'Poki', url: 'https://poki.com', action: () => onNavigate('https://poki.com', 'Poki') },
    { name: 'CrazyGames', url: 'https://www.crazygames.com', action: () => onNavigate('https://www.crazygames.com', 'CrazyGames') },
    { name: 'Wikipedia', url: 'https://en.wikipedia.org', action: () => onNavigate('https://en.wikipedia.org', 'Wikipedia') },
    { name: 'GitHub', url: 'https://github.com', action: () => onNavigate('https://github.com', 'GitHub') },
    { name: 'DuckDuckGo', url: 'https://duckduckgo.com', action: () => onNavigate('https://duckduckgo.com', 'DuckDuckGo') },
    { name: 'Bing', url: 'https://www.bing.com', action: () => onNavigate('https://www.bing.com', 'Bing') },
    { name: 'Settings', url: 'chrome://settings', action: () => onNavigate('chrome://settings', 'Settings') },
  ];

  return (
    <div
      onClick={() => {
        setShowAppsMenu(false);
        setShortcutMenuId(null);
      }}
      className={`relative flex flex-col justify-between min-h-full w-full select-none font-sans transition-colors duration-150 ${bgClass} ${
        isDark ? 'text-neutral-200' : 'text-neutral-800'
      }`}
    >
      {/* Clean Chrome New Tab Header */}
      <div className="flex items-center justify-end px-5 py-3 text-[13px]">
        <div className="flex items-center gap-3 relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onNavigate('https://mail.google.com', 'Gmail')}
            className="hover:underline text-neutral-700 dark:text-neutral-300 cursor-pointer"
          >
            Gmail
          </button>
          <button
            type="button"
            onClick={() => onNavigate('https://www.google.com/imghp', 'Google Images')}
            className="hover:underline text-neutral-700 dark:text-neutral-300 cursor-pointer"
          >
            Images
          </button>

          {/* 9-dot Google Apps */}
          <button
            type="button"
            onClick={() => setShowAppsMenu((v) => !v)}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition text-neutral-600 dark:text-neutral-300 cursor-pointer"
            title="Google apps"
            aria-label="Google apps"
          >
            <Grid size={18} />
          </button>

          {/* Profile Avatar */}
          <button
            type="button"
            onClick={() => onNavigate('chrome://settings', 'Settings')}
            title={`Chrome Profile: ${profileName}`}
            className="w-8 h-8 rounded-full text-white font-medium flex items-center justify-center text-xs shadow-sm hover:brightness-110 cursor-pointer"
            style={{ backgroundColor: profileAccentHex }}
          >
            {profileAvatarLetter}
          </button>

          {showAppsMenu && (
            <div
              className={`absolute top-12 right-0 w-72 p-3 rounded-2xl border shadow-2xl z-50 grid grid-cols-3 gap-2 win11-menu-pop ${
                isDark ? 'bg-[#303134] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-800'
              }`}
            >
              {googleApps.map((app, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    app.action();
                    setShowAppsMenu(false);
                  }}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition text-center cursor-pointer"
                >
                  <span className="h-7 flex items-center justify-center">
                    {renderSiteFavicon(app.url, undefined, 22)}
                  </span>
                  <span className="text-[11px] font-medium leading-none">{app.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Center: Dynamic Search Engine Wordmark, Pill Search Box & Speed Dial */}
      <div className="flex flex-col items-center max-w-[584px] mx-auto w-full px-4 -mt-6">
        <div className="mb-6 select-none" aria-label={searchEngineName}>
          {searchEngineName === 'DuckDuckGo' ? (
            <div className="h-[74px] sm:h-[88px] flex items-center justify-center text-[46px] sm:text-[54px] font-bold tracking-tight text-[#de5833]">
              DuckDuckGo
            </div>
          ) : searchEngineName === 'Bing' ? (
            <div className="h-[74px] sm:h-[88px] flex items-center justify-center text-[46px] sm:text-[54px] font-semibold tracking-tight text-[#008373] dark:text-[#4cc2ff]">
              Microsoft Bing
            </div>
          ) : searchEngineName === 'Brave' ? (
            <div className="h-[74px] sm:h-[88px] flex items-center justify-center gap-2 text-[46px] sm:text-[54px] font-bold tracking-tight">
              <span className="text-[#fb542b]">Brave</span>
              <span className={isDark ? 'text-white font-normal' : 'text-[#202124] font-normal'}>Search</span>
            </div>
          ) : searchEngineName === 'Yahoo' ? (
            <div className="h-[74px] sm:h-[88px] flex items-center justify-center text-[50px] sm:text-[58px] font-extrabold tracking-tight text-[#6001d2] dark:text-[#b47cff]">
              Yahoo!
            </div>
          ) : (
            <svg viewBox="0 0 272 92" className="h-[74px] sm:h-[88px] w-auto" role="img" aria-label="Google">
              <path
                fill="#EA4335"
                d="M115.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18C71.25 34.32 81.24 25 93.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44S80.99 39.2 80.99 47.18c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"
              />
              <path
                fill="#FBBC05"
                d="M163.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18c0-12.85 9.99-22.18 22.25-22.18s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"
              />
              <path
                fill="#4285F4"
                d="M209.75 26.34v39.82c0 16.38-9.66 23.07-21.08 23.07-10.75 0-17.22-7.19-19.66-13.07l8.48-3.53c1.51 3.61 5.21 7.87 11.17 7.87 7.31 0 11.84-4.51 11.84-13v-3.19h-.34c-2.18 2.69-6.38 5.04-11.68 5.04-11.09 0-21.25-9.66-21.25-22.09 0-12.52 10.16-22.26 21.25-22.26 5.29 0 9.49 2.35 11.68 4.96h.34v-3.61h9.25zm-8.56 20.92c0-7.81-5.21-13.52-11.84-13.52-6.72 0-12.35 5.71-12.35 13.52 0 7.73 5.63 13.36 12.35 13.36 6.63 0 11.84-5.63 11.84-13.36z"
              />
              <path fill="#34A853" d="M225 3v65h-9.5V3h9.5z" />
              <path
                fill="#EA4335"
                d="M262.02 54.48l7.56 5.04c-2.44 3.61-8.32 9.83-18.48 9.83-12.6 0-22.01-9.74-22.01-22.18 0-13.19 9.49-22.18 20.92-22.18 11.51 0 17.14 9.16 18.98 14.11l1.01 2.52-29.65 12.28c2.27 4.45 5.8 6.72 10.75 6.72 4.96 0 8.4-2.44 10.92-6.14zm-23.27-7.98l19.82-8.23c-1.09-2.77-4.37-4.7-8.23-4.7-4.95 0-11.84 4.37-11.59 12.93z"
              />
              <path
                fill="#4285F4"
                d="M35.29 41.41V32H67c.31 1.64.47 3.58.47 5.68 0 7.06-1.93 15.79-8.15 22.01-6.05 6.3-13.78 9.66-24.02 9.66C16.32 69.35.36 53.89.36 34.91.36 15.93 16.32.47 35.3.47c10.5 0 17.98 4.12 23.6 9.49l-6.64 6.64c-4.03-3.78-9.49-6.72-16.97-6.72-13.86 0-24.7 11.17-24.7 25.03 0 13.86 10.84 25.03 24.7 25.03 8.99 0 14.11-3.61 17.39-6.89 2.66-2.66 4.41-6.46 5.1-11.65l-22.49.01z"
              />
            </svg>
          )}
        </div>

        {onChangeSearchEngine && (
          <div
            data-testid="ntp-search-engine-bar"
            className="mb-3.5 flex flex-wrap items-center justify-center gap-1"
            role="tablist"
            aria-label="Choose search engine"
          >
            {(['Google', 'DuckDuckGo', 'Bing', 'Brave', 'Yahoo'] as SearchEngineId[]).map((eng) => {
              const active = searchEngineName === eng;
              return (
                <button
                  key={eng}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`ntp-engine-${eng.toLowerCase()}`}
                  onClick={() => onChangeSearchEngine(eng)}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition cursor-pointer ${
                    active
                      ? isDark
                        ? 'bg-[#3c4043] text-white'
                        : 'bg-[#e8f0fe] text-[#1a73e8]'
                      : isDark
                      ? 'text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-200'
                      : 'text-neutral-600 hover:bg-black/[0.05] hover:text-neutral-900'
                  }`}
                >
                  {eng}
                </button>
              );
            })}
          </div>
        )}

        {/* Authentic Chrome NTP Search Box with Live Suggestions + Google Mic & Lens */}
        <div className="relative w-full">
          {isSearchFocused && suggestions.length > 0 && (
            <div
              className="fixed inset-0 z-10"
              onClick={() => {
                setIsSearchFocused(false);
                setActiveSugIdx(-1);
              }}
            />
          )}
          <form
            onSubmit={handleSubmit}
            className={`relative z-20 w-full h-[46px] flex items-center gap-3 px-4 shadow-[0_1px_6px_rgba(32,33,36,0.18)] hover:shadow-[0_2px_10px_rgba(32,33,36,0.22)] focus-within:shadow-[0_2px_10px_rgba(32,33,36,0.25)] border transition-shadow ${
              isSearchFocused && (suggestions.length > 0 || searchInput.trim().length >= 2)
                ? 'rounded-t-[23px] rounded-b-none'
                : 'rounded-full'
            } ${
              isDark
                ? 'bg-[#303134] border-transparent'
                : 'bg-white border-black/[0.06]'
            }`}
          >
            <Search size={17} className="text-neutral-500 dark:text-neutral-400 shrink-0" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => setIsSearchFocused(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setIsSearchFocused(true);
              }}
              onKeyDown={(e) => {
                const totalItems = suggestions.length + (searchInput.trim() ? 1 : 0);
                if (!isSearchFocused || totalItems === 0) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveSugIdx((prev) => (prev + 1) % totalItems);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveSugIdx((prev) => (prev <= 0 ? totalItems - 1 : prev - 1));
                } else if (e.key === 'Escape') {
                  setIsSearchFocused(false);
                  setActiveSugIdx(-1);
                } else if (e.key === 'Enter' && activeSugIdx >= 0) {
                  e.preventDefault();
                  if (activeSugIdx < suggestions.length) {
                    const chosen = suggestions[activeSugIdx];
                    setIsSearchFocused(false);
                    onSearch(chosen);
                  } else if (searchInput.trim()) {
                    setIsSearchFocused(false);
                    onNavigate(buildYouTubeSearchUrl(searchInput.trim()));
                  }
                }
              }}
              placeholder={`Search ${searchEngineName} or type a URL`}
              className="flex-1 bg-transparent text-[14px] outline-none text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
              autoFocus
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setVoiceInput('');
                  setShowVoiceModal(true);
                }}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                title="Search by voice"
                aria-label="Search by voice"
              >
                <GoogleMicSvg size={18} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setLensQuery('');
                  setShowLensModal(true);
                }}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                title="Search by image"
                aria-label="Search by image"
              >
                <GoogleLensSvg size={18} />
              </button>
            </div>
          </form>

          {isSearchFocused && (suggestions.length > 0 || searchInput.trim().length >= 2) && (
            <div
              className={`absolute left-0 right-0 top-full z-30 rounded-b-[23px] border-t border-x border-b shadow-[0_8px_18px_rgba(32,33,36,0.22)] py-2 flex flex-col overflow-hidden ${
                isDark
                  ? 'bg-[#303134] border-white/[0.08] text-neutral-200'
                  : 'bg-white border-black/[0.08] text-neutral-800'
              }`}
            >
              {suggestions.map((sug, idx) => (
                <button
                  key={`${sug}-${idx}`}
                  type="button"
                  onMouseEnter={() => setActiveSugIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setIsSearchFocused(false);
                    onSearch(sug);
                  }}
                  className={`flex items-center gap-3 px-4 py-2 text-left text-[13px] transition cursor-pointer ${
                    idx === activeSugIdx
                      ? 'bg-blue-500/15 dark:bg-blue-500/25'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Search size={14} className="text-neutral-400 shrink-0" />
                  <span className="truncate">{sug}</span>
                </button>
              ))}
              {searchInput.trim() && (
                <button
                  type="button"
                  onMouseEnter={() => setActiveSugIdx(suggestions.length)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setIsSearchFocused(false);
                    onNavigate(buildYouTubeSearchUrl(searchInput.trim()));
                  }}
                  className={`flex items-center justify-between gap-3 px-4 py-2 text-left text-[12px] border-t border-black/[0.06] dark:border-white/[0.06] mt-1 pt-2 transition cursor-pointer ${
                    activeSugIdx === suggestions.length
                      ? 'bg-red-500/15 dark:bg-red-500/25'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-red-600 dark:text-red-400 font-medium truncate">
                    {renderSiteFavicon('https://www.youtube.com', undefined, 14)}
                    <span className="truncate">Search YouTube for "{searchInput.trim()}"</span>
                  </span>
                  <span className="text-[10px] text-neutral-400 shrink-0">YouTube</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Speed Dial Shortcuts Grid (Chrome Style + ⋮ Edit/Remove + Add Shortcut) */}
        {showShortcutsGrid && (
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 mt-7 w-full max-w-[540px]">
            {visibleShortcuts.map((sc) => (
              <div
                key={sc.id}
                className="relative group"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onNavigate(sc.url, sc.name)}
                  className="w-full flex flex-col items-center gap-2 p-2.5 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-[#f1f3f4] dark:bg-[#303134] flex items-center justify-center shadow-xs border border-black/[0.05] dark:border-white/[0.06]">
                    {renderSiteFavicon(sc.url, sc.icon, 24)}
                  </div>
                  <span className="text-[12px] truncate max-w-[82px] text-neutral-800 dark:text-neutral-200 font-normal">
                    {sc.name}
                  </span>
                </button>

                {/* Hover Three-Dot Shortcut Actions (Edit / Remove) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShortcutMenuId((prev) => (prev === sc.id ? null : sc.id));
                  }}
                  title="More actions"
                  aria-label={`More actions for ${sc.name}`}
                  className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded-full hover:bg-black/15 dark:hover:bg-white/15 flex items-center justify-center transition cursor-pointer"
                >
                  <MoreVertical size={12} />
                </button>

                {shortcutMenuId === sc.id && (
                  <div
                    className={`absolute top-8 right-1 w-32 p-1 rounded-xl border shadow-xl z-40 flex flex-col gap-0.5 text-xs win11-menu-pop ${
                      isDark ? 'bg-[#303134] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setNewName(sc.name);
                        setNewUrl(sc.url);
                        setShortcutModal({ mode: 'edit', editId: sc.id });
                        setShortcutMenuId(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
                    >
                      Edit shortcut
                    </button>
                    <button
                      type="button"
                      onClick={() => removeShortcut(sc.id)}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left text-red-500 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            ))}

            {/* Add Shortcut Button */}
            <button
              type="button"
              onClick={() => {
                setNewName('');
                setNewUrl('');
                setShortcutModal({ mode: 'add' });
              }}
              className="flex flex-col items-center gap-2 p-2.5 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-[#d3e3fd]/80 dark:bg-[#3c4043] flex items-center justify-center text-neutral-800 dark:text-neutral-100 shadow-xs">
                <Plus size={20} />
              </div>
              <span className="text-[12px] text-neutral-700 dark:text-neutral-300 font-normal">
                Add shortcut
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Right Customize Chrome Pill + Drawer */}
      <div className="flex items-center justify-end px-5 py-3 text-xs">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowCustomize((v) => !v);
          }}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full shadow-sm border text-[11px] font-medium transition cursor-pointer ${
            isDark
              ? 'bg-[#303134] hover:bg-[#3c4043] border-white/10 text-[#a8c7fa]'
              : 'bg-[#d3e3fd]/75 hover:bg-[#d3e3fd] border-[#0b57d0]/10 text-[#0b57d0]'
          }`}
        >
          <Pencil size={12} />
          <span>Customize Chrome</span>
        </button>
      </div>

      {/* Customize Chrome Side Drawer */}
      {showCustomize && (
        <aside
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-2 bottom-2 right-2 w-72 p-4 rounded-2xl border shadow-2xl z-40 flex flex-col gap-4 win11-menu-pop ${
            isDark ? 'bg-[#292a2d] border-neutral-700 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-800'
          }`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-inherit">
            <span className="text-sm font-semibold">Customize Chrome</span>
            <button
              type="button"
              onClick={() => setShowCustomize(false)}
              className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Close customize panel"
            >
              <X size={14} />
            </button>
          </div>

          <div>
            <div className="text-xs font-semibold mb-2">Appearance &amp; color theme</div>
            <div className="grid grid-cols-2 gap-2">
              {CUSTOM_THEME_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => setBgThemeId(sw.id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs text-left transition cursor-pointer ${
                    bgThemeId === sw.id
                      ? 'border-[#1a73e8] bg-[#1a73e8]/10 font-semibold'
                      : 'border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: sw.swatch }}
                  />
                  <span className="truncate text-[11px]">{sw.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 border-t border-inherit text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Show shortcuts</span>
              <input
                type="checkbox"
                checked={showShortcutsGrid}
                onChange={(e) => setShowShortcutsGrid(e.target.checked)}
                className="accent-[#1a73e8]"
              />
            </label>
            {onToggleBookmarksBar && (
              <label className="flex items-center justify-between cursor-pointer">
                <span>Show bookmarks bar</span>
                <input
                  type="checkbox"
                  checked={showBookmarksBar}
                  onChange={(e) => onToggleBookmarksBar(e.target.checked)}
                  className="accent-[#1a73e8]"
                />
              </label>
            )}
          </div>
        </aside>
      )}

      {/* Add / Edit Shortcut Modal */}
      {shortcutModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
          onClick={() => setShortcutModal(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveShortcut}
            className={`w-full max-w-sm p-5 rounded-2xl border shadow-2xl flex flex-col gap-3 ${
              isDark ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-800'
            }`}
          >
            <h3 className="text-sm font-semibold">
              {shortcutModal.mode === 'edit' ? 'Edit shortcut' : 'Add shortcut'}
            </h3>
            <label className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Name
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Khan Academy"
                className="mt-1 w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-transparent text-xs outline-none focus:border-blue-500"
              />
            </label>
            <label className="text-[11px] text-neutral-500 dark:text-neutral-400">
              URL
              <input
                type="text"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://example.com"
                autoFocus
                required
                className="mt-1 w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-600 bg-transparent text-xs outline-none focus:border-blue-500"
              />
            </label>
            <div className="flex justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setShortcutModal(null)}
                className="px-4 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-600 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Voice Search Modal */}
      {showVoiceModal && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
          onClick={() => setShowVoiceModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!voiceInput.trim()) return;
              setShowVoiceModal(false);
              onSearch(voiceInput.trim());
            }}
            className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col items-center gap-4 text-center ${
              isDark ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-800'
            }`}
          >
            <div className="w-16 h-16 rounded-full bg-[#EA4335] text-white flex items-center justify-center shadow-lg animate-pulse">
              <Mic size={28} />
            </div>
            <div>
              <h3 className="text-base font-medium">Speak now</h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Microphone unavailable in sandbox — type your voice query below:
              </p>
            </div>
            <input
              type="text"
              autoFocus
              value={voiceInput}
              onChange={(e) => setVoiceInput(e.target.value)}
              placeholder="e.g. weather forecast today"
              className="w-full px-4 py-2 rounded-full border border-neutral-300 dark:border-neutral-600 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowVoiceModal(false)}
                className="px-4 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-600 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium cursor-pointer"
              >
                Search
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Google Lens Modal */}
      {showLensModal && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
          onClick={() => setShowLensModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!lensQuery.trim()) return;
              setShowLensModal(false);
              onSearch(lensQuery.trim());
            }}
            className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 ${
              isDark ? 'bg-[#292a2d] border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera size={18} className="text-[#1a73e8]" />
                <h3 className="text-sm font-semibold">Search any image with Google Lens</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLensModal(false)}
                className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={lensQuery}
              onChange={(e) => setLensQuery(e.target.value)}
              placeholder="Paste image link or describe visual search"
              className="w-full px-4 py-2 rounded-full border border-neutral-300 dark:border-neutral-600 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLensModal(false)}
                className="px-4 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-600 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-[#1a73e8] text-white text-xs font-medium cursor-pointer"
              >
                Search
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
