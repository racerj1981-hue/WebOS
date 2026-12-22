/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { isStaticHostingWithoutBackend, resolveBackendUrl } from './githubHosting';
import { decodeStealthProxyUrl, encodeStealthProxyUrl } from './stealthTransport';
import { sanitizeHtmlFragment } from './securityGuards';

export type BrowserTabType = 'home' | 'search' | 'wiki' | 'game' | 'code' | 'web' | 'internal';

export type TabGroupColor = 'blue' | 'red' | 'yellow' | 'green' | 'pink' | 'purple' | 'cyan' | 'grey';

export interface BrowserTabGroup {
  id: string;
  title: string;
  color: TabGroupColor;
}

export const TAB_GROUP_COLORS: Record<
  TabGroupColor,
  { label: string; hex: string; pillBgLight: string; pillBgDark: string }
> = {
  blue: { label: 'Blue', hex: '#1a73e8', pillBgLight: '#1a73e8', pillBgDark: '#8ab4f8' },
  red: { label: 'Red', hex: '#d93025', pillBgLight: '#d93025', pillBgDark: '#f28b82' },
  yellow: { label: 'Yellow', hex: '#f9ab00', pillBgLight: '#e37400', pillBgDark: '#fdd663' },
  green: { label: 'Green', hex: '#188038', pillBgLight: '#188038', pillBgDark: '#81c995' },
  pink: { label: 'Pink', hex: '#d01884', pillBgLight: '#d01884', pillBgDark: '#ff8bcb' },
  purple: { label: 'Purple', hex: '#9334e6', pillBgLight: '#9334e6', pillBgDark: '#c58af9' },
  cyan: { label: 'Cyan', hex: '#007b83', pillBgLight: '#007b83', pillBgDark: '#78d9ec' },
  grey: { label: 'Grey', hex: '#5f6368', pillBgLight: '#5f6368', pillBgDark: '#bdc1c6' },
};

export interface BrowserTabState {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  type: BrowserTabType;
  searchQuery?: string;
  historyStack: string[];
  historyIndex: number;
  navVersion?: number;
  isPinned?: boolean;
  isMuted?: boolean;
  isAudible?: boolean;
  group?: BrowserTabGroup;
}

export interface ResolvedDestination {
  url: string;
  title: string;
  type: BrowserTabType;
  searchQuery?: string;
}

export type SearchEngineId = 'Google' | 'DuckDuckGo' | 'Bing' | 'Brave' | 'Yahoo';

export interface TabCloakPreset {
  id: 'off' | 'drive' | 'docs' | 'khan' | 'classroom';
  label: string;
  pageTitle: string;
}

export const TAB_CLOAK_PRESETS: TabCloakPreset[] = [
  { id: 'off', label: 'Off (Windows 11 Desktop)', pageTitle: 'Windows 11 Desktop' },
  { id: 'drive', label: 'Google Drive', pageTitle: 'My Drive - Google Drive' },
  { id: 'docs', label: 'Google Docs', pageTitle: 'Untitled document - Google Docs' },
  { id: 'khan', label: 'Khan Academy', pageTitle: 'Dashboard | Khan Academy' },
  { id: 'classroom', label: 'Google Classroom', pageTitle: 'Home - Classroom' },
];

export function normalizeYouTubeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (id) {
        return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
      }
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      return `https://www.youtube.com${u.pathname}${u.search}${u.hash}`;
    }
  } catch {}
  return rawUrl;
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const normalized = normalizeYouTubeUrl(rawUrl);
    const u = new URL(normalized);
    const host = u.hostname.toLowerCase();
    if (!host.includes('youtube.com')) return null;
    if (u.pathname === '/watch') {
      const v = u.searchParams.get('v');
      return v && /^[a-zA-Z0-9_-]{6,20}$/.test(v) ? v : null;
    }
    const shortsMatch = u.pathname.match(/^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{6,20})/);
    return shortsMatch ? shortsMatch[1] : null;
  } catch {
    return null;
  }
}

export function isYouTubeUrl(rawUrl: string): boolean {
  try {
    const u = new URL(normalizeYouTubeUrl(rawUrl));
    const host = u.hostname.toLowerCase();
    return (
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host.endsWith('.youtu.be')
    );
  } catch {
    return false;
  }
}

export interface ParsedYouTubeRoute {
  mode: 'home' | 'search' | 'watch' | 'shorts' | 'channel';
  videoId?: string;
  query?: string;
  path?: string;
}

export function parseYouTubeRoute(rawUrl: string): ParsedYouTubeRoute {
  try {
    const normalized = normalizeYouTubeUrl(rawUrl);
    const u = new URL(normalized);
    if (u.pathname.startsWith('/shorts/')) {
      const id = u.pathname.replace(/^\/shorts\//, '').split('/')[0];
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { mode: 'shorts', videoId: id };
      }
    }
    const videoId = extractYouTubeVideoId(normalized);
    if (videoId) {
      return { mode: 'watch', videoId };
    }
    if (u.pathname === '/results') {
      const q = (u.searchParams.get('search_query') || '').trim();
      return q ? { mode: 'search', query: q } : { mode: 'home' };
    }
    if (u.pathname.startsWith('/@') || u.pathname.startsWith('/channel/') || u.pathname.startsWith('/c/')) {
      return { mode: 'channel', path: u.pathname };
    }
  } catch {}
  return { mode: 'home' };
}

export function buildYouTubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;
}

export function buildYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId.trim())}`;
}

export function buildYouTubeEmbedUrl(
  videoId: string,
  options?: { nocookie?: boolean; autoplay?: boolean; mute?: boolean }
): string {
  const host = options?.nocookie === false ? 'www.youtube.com' : 'www.youtube-nocookie.com';
  const params = new URLSearchParams({
    autoplay: options?.autoplay === false ? '0' : '1',
    rel: '0',
    playsinline: '1',
    modestbranding: '1',
  });
  if (options?.mute) {
    params.set('mute', '1');
  }
  return `https://${host}/embed/${encodeURIComponent(videoId.trim())}?${params.toString()}`;
}

export function buildDownloadFilename(titleOrUrl: string, ext = 'html'): string {
  const base = titleOrUrl
    .replace(/^https?:\/\//i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'downloaded_page';
  const cleanExt = ext.replace(/^\.+/, '');
  return base.toLowerCase().endsWith(`.${cleanExt.toLowerCase()}`) ? base : `${base}.${cleanExt}`;
}

export function buildSearchDestinationUrl(query: string, searchEngine: SearchEngineId = 'Google'): {
  url: string;
  title: string;
} {
  const encoded = encodeURIComponent(query);
  switch (searchEngine) {
    case 'Google':
      return { url: `https://www.google.com/search?q=${encoded}`, title: `${query} - Google Search` };
    case 'Bing':
      return { url: `https://www.bing.com/search?q=${encoded}`, title: `${query} - Bing` };
    case 'Brave':
      return { url: `https://search.brave.com/search?q=${encoded}`, title: `${query} - Brave Search` };
    case 'Yahoo':
      return { url: `https://search.yahoo.com/search?p=${encoded}`, title: `${query} - Yahoo Search` };
    case 'DuckDuckGo':
    default:
      return { url: `https://duckduckgo.com/?q=${encoded}`, title: `${query} - DuckDuckGo` };
  }
}

export type SupportedSearchEngineName = SearchEngineId;

export interface DetectedSearchEngineQuery {
  engine: SupportedSearchEngineName;
  query: string;
  page: number;
}

/**
 * Extracts engine name, query, and 1-based page number from Google, DuckDuckGo, Bing,
 * Brave Search, and Yahoo Search URLs (including Google /sorry/ redirect chains).
 */
export function detectSearchEngineQuery(rawUrl: string): DetectedSearchEngineQuery | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.toLowerCase();

    // Google Search or Google /sorry/ interstitial wrapping a /search?q= URL
    if (/^(?:[a-z0-9-]+\.)?google\.[a-z.]+$/i.test(host)) {
      if (path.includes('/sorry/')) {
        const cont = parsed.searchParams.get('continue') || '';
        if (cont) {
          const inner = new URL(cont);
          const q = (inner.searchParams.get('q') || '').trim();
          const st = parseInt(inner.searchParams.get('start') || '0', 10);
          if (q) {
            return {
              engine: 'Google',
              query: q,
              page: Number.isFinite(st) && st > 0 ? Math.floor(st / 10) + 1 : 1,
            };
          }
        }
        return null;
      }
      if (path === '/search' || path === '/webhp') {
        const q = (parsed.searchParams.get('q') || '').trim();
        if (!q) return null;
        const st = parseInt(parsed.searchParams.get('start') || '0', 10);
        return {
          engine: 'Google',
          query: q,
          page: Number.isFinite(st) && st > 0 ? Math.floor(st / 10) + 1 : 1,
        };
      }
      return null;
    }

    // Bing Search (exclude Images/Videos/Maps sub-verticals so those load normally)
    if (host === 'bing.com' || host.endsWith('.bing.com')) {
      if (path === '/search') {
        const q = (parsed.searchParams.get('q') || '').trim();
        if (!q) return null;
        const first = parseInt(parsed.searchParams.get('first') || '1', 10);
        return {
          engine: 'Bing',
          query: q,
          page: Number.isFinite(first) && first > 1 ? Math.floor((first - 1) / 10) + 1 : 1,
        };
      }
      return null;
    }

    // DuckDuckGo (main, html, lite)
    if (host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) {
      const q = (parsed.searchParams.get('q') || '').trim();
      if (!q) return null;
      const offset = parseInt(parsed.searchParams.get('s') || '0', 10);
      return {
        engine: 'DuckDuckGo',
        query: q,
        page: Number.isFinite(offset) && offset > 0 ? Math.floor(offset / 10) + 1 : 1,
      };
    }

    // Brave Search
    if (host === 'search.brave.com') {
      if (path === '/search' || path === '/') {
        const q = (parsed.searchParams.get('q') || '').trim();
        if (!q) return null;
        const offset = parseInt(parsed.searchParams.get('offset') || '0', 10);
        return {
          engine: 'Brave',
          query: q,
          page: Number.isFinite(offset) && offset > 0 ? offset + 1 : 1,
        };
      }
      return null;
    }

    // Yahoo Search
    if (host === 'search.yahoo.com' || host.endsWith('.search.yahoo.com')) {
      const q = (parsed.searchParams.get('p') || parsed.searchParams.get('q') || '').trim();
      if (!q) return null;
      const b = parseInt(parsed.searchParams.get('b') || '1', 10);
      return {
        engine: 'Yahoo',
        query: q,
        page: Number.isFinite(b) && b > 1 ? Math.floor((b - 1) / 10) + 1 : 1,
      };
    }
  } catch {}
  return null;
}

export function isSearchEngineHomeUrl(rawUrl: string): SearchEngineId | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.replace(/\/+$/, '');
    const hasQuery = Boolean(parsed.searchParams.get('q') || parsed.searchParams.get('p'));
    if (hasQuery || (path !== '' && path !== '/webhp')) return null;
    if (host === 'google.com') return 'Google';
    if (host === 'bing.com') return 'Bing';
    if (host === 'duckduckgo.com') return 'DuckDuckGo';
    if (host === 'search.brave.com') return 'Brave';
    if (host === 'search.yahoo.com') return 'Yahoo';
  } catch {}
  return null;
}

export function unwrapLinwizeProxyUrl(rawUrl: string): string {
  let current = String(rawUrl || '').trim();
  if (!current) return '';

  for (let pass = 0; pass < 3; pass++) {
    let next = current;

    // 0. Relative or full-origin stealth cloaked /c/<token>
    const decodedStealth = decodeStealthProxyUrl(next);
    if (decodedStealth) {
      next = decodedStealth;
    } else {
      // 1. Relative or full-origin /proxy/<proto>/<host>...
      const proxyPathMatch = next.match(
        /^(?:https?:\/\/[^/?#]+)?\/proxy\/(https?)\/(.+)$/i
      );
      if (proxyPathMatch) {
        const proto = proxyPathMatch[1].toLowerCase();
        const remainder = proxyPathMatch[2].replace(/^\/+/, '');
        if (remainder) {
          next = `${proto}://${remainder}`;
        }
      } else {
        // 2. Relative or full-origin /api/proxy?url=...
        const apiProxyMatch = next.match(
          /^(?:https?:\/\/[^/?#]+)?\/api\/proxy\?(.+)$/i
        );
        if (apiProxyMatch) {
          try {
            const params = new URLSearchParams(apiProxyMatch[1]);
            const inner = params.get('url');
            if (inner && /^https?:\/\//i.test(inner.trim())) {
              next = inner.trim();
            }
          } catch {}
        }
      }
    }

    if (next === current) break;
    current = next;
  }

  // Strip internal linwize_feed=1 flag on YouTube URLs so users never see internal proxy params
  if (/linwize_feed=1/i.test(current) && /^https?:\/\//i.test(current)) {
    try {
      const parsed = new URL(current);
      if (/(^|\.)youtube\.com$/i.test(parsed.hostname)) {
        parsed.searchParams.delete('linwize_feed');
        current = parsed.toString();
      }
    } catch {}
  }

  return current;
}

export function getCanonicalOmniboxUrl(
  rawUrl: string,
  tabType?: BrowserTabType
): string {
  if (tabType === 'home') return '';
  const unwrapped = unwrapLinwizeProxyUrl(rawUrl);
  const lower = unwrapped.toLowerCase();
  if (!unwrapped || lower === 'chrome://newtab' || lower === 'chrome://newtab/' || lower === 'about:blank') {
    return '';
  }
  return unwrapped;
}

export function toLinwizeProxyPath(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '/proxy/https/example.com/';
  if (trimmed.startsWith('/proxy/') || trimmed.startsWith('/api/proxy') || trimmed.startsWith('/api/yt-')) {
    return trimmed;
  }
  const embeddedProxyMatch = trimmed.match(/^https?:\/\/[^/?#]+(\/proxy\/https?\/.+)$/i);
  if (embeddedProxyMatch) {
    return embeddedProxyMatch[1];
  }
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `/api/proxy?url=${encodeURIComponent(normalized)}`;
    }
    const proto = parsed.protocol.replace(':', '').toLowerCase();
    return `/proxy/${proto}/${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return `/api/proxy?url=${encodeURIComponent(normalized)}`;
  }
}

export function buildFaviconProxyUrl(rawUrl: string, explicitIconUrl?: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.startsWith('chrome://') || trimmed.startsWith('about:')) {
    return null;
  }
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host) return null;
    const cleanExplicit =
      explicitIconUrl && /^https?:\/\//i.test(explicitIconUrl.trim())
        ? explicitIconUrl.trim()
        : '';
    if (isStaticHostingWithoutBackend()) {
      return (
        cleanExplicit ||
        `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`
      );
    }
    const params = new URLSearchParams({ domain: host });
    if (cleanExplicit) {
      params.set('icon', cleanExplicit);
    }
    return resolveBackendUrl(`/api/favicon?${params.toString()}`);
  } catch {
    return null;
  }
}

export function splitSrcsetCandidates(rawSrcset: string): string[] {
  const input = String(rawSrcset || '').trim();
  if (!input) return [];
  const candidates: string[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    while (i < len && /[\s,]/.test(input[i])) i++;
    if (i >= len) break;

    const urlStart = i;
    while (i < len && !/\s/.test(input[i])) {
      if (
        input[i] === ',' &&
        i > urlStart &&
        !/^data:/i.test(input.slice(urlStart, Math.min(len, urlStart + 5)))
      ) {
        const rest = input.slice(i + 1);
        if (/^(?:https?:)?\/\/|^\/proxy\/|^\/api\/proxy/i.test(rest)) {
          break;
        }
      }
      i++;
    }

    let urlPart = input.slice(urlStart, i);
    if (urlPart.endsWith(',')) {
      candidates.push(urlPart.slice(0, -1));
      continue;
    }

    while (i < len && /\s/.test(input[i])) i++;
    const descStart = i;
    while (i < len && input[i] !== ',') i++;
    const descPart = input.slice(descStart, i).trim();
    if (i < len && input[i] === ',') i++;

    const combined = descPart ? `${urlPart} ${descPart}` : urlPart;
    if (combined.trim()) candidates.push(combined.trim());
  }

  return candidates;
}

function rewriteSrcsetThroughProxy(rawSrcset: string, useProxy = true): string {
  return splitSrcsetCandidates(rawSrcset)
    .map((candidate) => {
      const trimmed = candidate.trim();
      if (!trimmed) return '';
      const spaceIdx = trimmed.search(/\s/);
      const urlPart = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
      const descriptor = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx);
      const normalized = urlPart.startsWith('//') ? `https:${urlPart}` : urlPart;
      if (
        normalized.startsWith('/c/') ||
        normalized.startsWith('/proxy/') ||
        normalized.startsWith('/api/proxy') ||
        normalized.startsWith('data:')
      ) {
        return `${normalized}${descriptor}`;
      }
      if (/^https?:\/\//i.test(normalized)) {
        return `${useProxy ? encodeStealthProxyUrl(normalized) : normalized}${descriptor}`;
      }
      if (normalized.startsWith('/')) {
        const abs = `https://en.wikipedia.org${normalized}`;
        return `${useProxy ? encodeStealthProxyUrl(abs) : abs}${descriptor}`;
      }
      return trimmed;
    })
    .filter(Boolean)
    .join(', ');
}

export function sanitizeWikipediaHtml(
  rawHtml: string,
  useProxy: boolean = !isStaticHostingWithoutBackend()
): string {
  return sanitizeHtmlFragment(rawHtml)
    .replace(/href="\/wiki\//g, 'data-wikilink="')
    .replace(/\b(src|poster)\s*=\s*"([^"]*)"/gi, (_m, attr: string, rawVal: string) => {
      const val = rawVal.trim();
      if (
        !val ||
        val.startsWith('data:') ||
        val.startsWith('/c/') ||
        val.startsWith('/proxy/') ||
        val.startsWith('/api/proxy')
      ) {
        return `${attr}="${val}"`;
      }
      if (val.startsWith('//')) {
        const abs = `https:${val}`;
        return `${attr}="${useProxy ? encodeStealthProxyUrl(abs) : abs}"`;
      }
      if (/^https?:\/\//i.test(val)) {
        return `${attr}="${useProxy ? encodeStealthProxyUrl(val) : val}"`;
      }
      if (val.startsWith('/')) {
        const abs = `https://en.wikipedia.org${val}`;
        return `${attr}="${useProxy ? encodeStealthProxyUrl(abs) : abs}"`;
      }
      return `${attr}="${val}"`;
    })
    .replace(/\bsrcset\s*=\s*"([^"]*)"/gi, (_m, rawVal: string) => {
      return `srcset="${rewriteSrcsetThroughProxy(rawVal, useProxy)}"`;
    });
}

export function resolveBrowserDestination(
  destination: string,
  customTitle?: string,
  searchEngine: SearchEngineId = 'Google'
): ResolvedDestination | null {
  let clean = unwrapLinwizeProxyUrl(destination.trim());
  if (!clean) return null;

  let targetType: BrowserTabType = 'web';
  let targetTitle = customTitle || clean;
  let queryTerm = '';

  const lower = clean.toLowerCase();

  if (lower === 'chrome://newtab' || lower === 'chrome://newtab/' || lower === 'about:blank') {
    targetType = 'home';
    targetTitle = 'New Tab';
    clean = 'chrome://newtab';
  } else if (
    lower === 'https://www.google.com' ||
    lower === 'https://www.google.com/' ||
    lower === 'http://www.google.com' ||
    lower === 'https://google.com' ||
    lower === 'google.com' ||
    lower === 'www.google.com'
  ) {
    if (isStaticHostingWithoutBackend()) {
      targetType = 'home';
      targetTitle = customTitle || 'Google';
      clean = 'chrome://newtab';
    } else {
      targetType = 'web';
      targetTitle = customTitle || 'Google';
      clean = 'https://www.google.com/';
    }
  } else if (isStaticHostingWithoutBackend() && isSearchEngineHomeUrl(clean)) {
    const engineHome = isSearchEngineHomeUrl(clean)!;
    targetType = 'home';
    targetTitle = customTitle || engineHome;
    clean = 'chrome://newtab';
  } else if (
    isStaticHostingWithoutBackend() &&
    (lower === 'wikipedia.org' ||
      lower === 'www.wikipedia.org' ||
      lower === 'en.wikipedia.org' ||
      lower === 'https://wikipedia.org' ||
      lower === 'https://wikipedia.org/' ||
      lower === 'https://www.wikipedia.org' ||
      lower === 'https://www.wikipedia.org/' ||
      lower === 'https://en.wikipedia.org' ||
      lower === 'https://en.wikipedia.org/')
  ) {
    targetType = 'wiki';
    targetTitle = customTitle || 'Wikipedia';
    clean = 'https://en.wikipedia.org/wiki/Wikipedia';
  } else if (lower.startsWith('chrome://settings')) {
    targetType = 'internal';
    targetTitle = 'Settings';
    clean =
      lower.includes('/help') || lower.includes('/about')
        ? 'chrome://settings/help'
        : lower.includes('/proxy') || lower.includes('/tunnel')
        ? 'chrome://settings/proxy'
        : lower.includes('/search')
        ? 'chrome://settings/search'
        : lower.includes('/appearance')
        ? 'chrome://settings/appearance'
        : 'chrome://settings';
  } else if (lower.startsWith('chrome://history')) {
    targetType = 'internal';
    targetTitle = 'History';
    clean = 'chrome://history';
  } else if (lower.startsWith('chrome://downloads')) {
    targetType = 'internal';
    targetTitle = 'Downloads';
    clean = 'chrome://downloads';
  } else if (lower.startsWith('chrome://bookmarks')) {
    targetType = 'internal';
    targetTitle = 'Bookmarks';
    clean = 'chrome://bookmarks';
  } else if (lower.startsWith('chrome://extensions')) {
    targetType = 'internal';
    targetTitle = 'Extensions';
    clean = 'chrome://extensions';
  } else if (lower.startsWith('chrome://flags')) {
    targetType = 'internal';
    targetTitle = 'Experiments';
    clean = 'chrome://flags';
  } else if (lower.startsWith('chrome://passwords') || lower.startsWith('chrome://password-manager')) {
    targetType = 'internal';
    targetTitle = 'Password Manager';
    clean = 'chrome://passwords';
  } else if (lower.startsWith('chrome://version')) {
    targetType = 'internal';
    targetTitle = 'About Version';
    clean = 'chrome://version';
  } else if (lower.startsWith('chrome://urls') || lower.startsWith('chrome://chrome-urls')) {
    targetType = 'internal';
    targetTitle = 'Chrome URLs';
    clean = 'chrome://urls';
  } else if (lower.startsWith('chrome://apps') || lower.startsWith('chrome://offline')) {
    targetType = 'internal';
    targetTitle = 'Zero-Backend Web Apps';
    clean = 'chrome://apps';
  } else if (lower.startsWith('chrome://playground') || lower.startsWith('chrome://sandbox')) {
    targetType = 'internal';
    targetTitle = 'Live Web Playground';
    clean = 'chrome://playground';
  } else if (lower.startsWith('chrome://about')) {
    targetType = 'internal';
    targetTitle = 'About Chrome';
    clean = 'chrome://settings/help';
  } else if (lower.startsWith('chrome://net-internals') || lower.startsWith('chrome://inspect')) {
    targetType = 'internal';
    targetTitle = lower.startsWith('chrome://net-internals') ? 'Network Internals' : 'Inspect';
    clean = lower.startsWith('chrome://net-internals') ? 'chrome://version' : 'chrome://extensions';
  } else if (lower.startsWith('view-source:')) {
    const innerRaw = clean.slice('view-source:'.length).trim();
    const innerUrl = /^https?:\/\//i.test(innerRaw) ? innerRaw : `https://${innerRaw}`;
    targetType = 'web';
    targetTitle = customTitle || `view-source:${innerUrl}`;
    clean = `view-source:${innerUrl}`;
  } else if (lower === 'chrome://games/2048' || lower === 'chrome://2048') {
    targetType = 'game';
    targetTitle = '2048 Unblocked';
    clean = 'chrome://games/2048';
  } else if (lower === 'chrome://games/dino' || lower === 'chrome://dino') {
    targetType = 'game';
    targetTitle = 'T-Rex Dino Runner';
    clean = 'chrome://games/dino';
  } else if (lower === 'chrome://code/editor') {
    targetType = 'code';
    targetTitle = 'Web Code Sandbox';
    clean = 'chrome://code/editor';
  } else if (
    lower === 'chrome://youtube' ||
    lower === 'youtube' ||
    lower === 'youtube.com' ||
    lower === 'www.youtube.com'
  ) {
    targetType = 'web';
    targetTitle = customTitle || 'YouTube';
    clean = 'https://www.youtube.com';
  } else if (clean.includes('wikipedia.org/wiki/')) {
    targetType = isStaticHostingWithoutBackend() ? 'wiki' : 'web';
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://' + clean;
    }
    const slug = clean.split('/wiki/')[1]?.split('#')[0]?.split('?')[0] || '';
    targetTitle = customTitle || (slug ? decodeURIComponent(slug.replace(/_/g, ' ')) + ' - Wikipedia' : 'Wikipedia');
  } else if (clean.startsWith('google://search?q=')) {
    const rawQ = clean.split('q=')[1]?.split('&')[0] || '';
    const q = decodeURIComponent(rawQ.replace(/\+/g, ' '));
    queryTerm = q;
    const built = buildSearchDestinationUrl(q, searchEngine);
    clean = built.url;
    targetTitle = built.title;
    targetType = isStaticHostingWithoutBackend() ? 'search' : 'web';
  } else if (clean.includes('google.com/search')) {
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://' + clean;
    }
    const rawQ = clean.split('q=')[1]?.split('&')[0] || '';
    const q = rawQ ? decodeURIComponent(rawQ.replace(/\+/g, ' ')) : '';
    queryTerm = q;
    targetTitle = customTitle || (q ? `${q} - Google Search` : 'Google Search');
    targetType = isStaticHostingWithoutBackend() ? 'search' : 'web';
  } else if (detectSearchEngineQuery(clean)) {
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://' + clean;
    }
    const detected = detectSearchEngineQuery(clean)!;
    queryTerm = detected.query;
    const suffix =
      detected.engine === 'Google'
        ? 'Google Search'
        : detected.engine === 'Brave'
        ? 'Brave Search'
        : detected.engine;
    targetTitle = customTitle || `${detected.query} - ${suffix}`;
    targetType = isStaticHostingWithoutBackend() ? 'search' : 'web';
  } else if (
    (!clean.includes('.') && !clean.startsWith('http://') && !clean.startsWith('https://')) ||
    clean.includes(' ') ||
    clean.startsWith('?')
  ) {
    const q = clean.replace(/^\?/, '').trim();
    queryTerm = q;
    const built = buildSearchDestinationUrl(q, searchEngine);
    clean = built.url;
    targetTitle = built.title;
    targetType = isStaticHostingWithoutBackend() ? 'search' : 'web';
  } else {
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://' + clean;
    }
    clean = normalizeYouTubeUrl(clean);
    if (!customTitle) {
      try {
        const host = new URL(clean).hostname.replace(/^www\./, '');
        targetTitle = host === 'youtube.com' ? 'YouTube' : host;
      } catch {
        targetTitle = clean.replace(/^https?:\/\//, '').split('/')[0];
      }
    }
  }

  return {
    url: clean,
    title: targetTitle,
    type: targetType,
    searchQuery: queryTerm || undefined,
  };
}

function extractUrlHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Upgrades any open tabs that were routed to client-only `'search'` or `'wiki'` fallback
 * views during an offline/unavailable period back to real proxied `'web'` pages once the
 * live proxy server comes back online.
 */
export function upgradeFallbackTabsForLiveProxy(tabs: BrowserTabState[]): {
  tabs: BrowserTabState[];
  changed: boolean;
} {
  let changed = false;
  const nextTabs = tabs.map((tab) => {
    if ((tab.type === 'search' || tab.type === 'wiki') && /^https?:\/\//i.test(tab.url)) {
      changed = true;
      return {
        ...tab,
        type: 'web' as BrowserTabType,
        navVersion: (tab.navVersion ?? 0) + 1,
      };
    }
    return tab;
  });
  return { tabs: changed ? nextTabs : tabs, changed };
}

/**
 * Converts open `'web'` search-engine query tabs and Wikipedia article tabs into their
 * built-in client-side `'search'` and `'wiki'` views whenever the proxy backend becomes
 * unavailable (e.g. on restricted school networks or static hosts without a reachable server).
 */
export function downgradeWebTabsForClientFallback(tabs: BrowserTabState[]): {
  tabs: BrowserTabState[];
  changed: boolean;
} {
  let changed = false;
  const nextTabs = tabs.map((tab) => {
    if (tab.type !== 'web' || !/^https?:\/\//i.test(tab.url)) return tab;

    const searchInfo = detectSearchEngineQuery(tab.url);
    if (searchInfo?.query) {
      changed = true;
      return {
        ...tab,
        type: 'search' as BrowserTabType,
        searchQuery: searchInfo.query,
        navVersion: (tab.navVersion ?? 0) + 1,
      };
    }

    if (/wikipedia\.org\/wiki\//i.test(tab.url)) {
      changed = true;
      return {
        ...tab,
        type: 'wiki' as BrowserTabType,
        navVersion: (tab.navVersion ?? 0) + 1,
      };
    }

    return tab;
  });
  return { tabs: changed ? nextTabs : tabs, changed };
}

export function pushTabNavigation(
  tab: BrowserTabState,
  resolved: ResolvedDestination,
  options?: { softSync?: boolean; replace?: boolean }
): BrowserTabState {
  const nextNavVersion = options?.softSync ? (tab.navVersion ?? 0) : (tab.navVersion ?? 0) + 1;
  const currentUrl = tab.historyStack[tab.historyIndex];
  const hostChanged = extractUrlHost(tab.url) !== extractUrlHost(resolved.url);
  const nextFavicon = hostChanged ? undefined : tab.favicon;

  if (currentUrl === resolved.url) {
    return {
      ...tab,
      title: resolved.title,
      url: resolved.url,
      favicon: nextFavicon,
      type: resolved.type,
      searchQuery: resolved.searchQuery ?? tab.searchQuery,
      navVersion: nextNavVersion,
    };
  }

  const curYtId = currentUrl ? extractYouTubeVideoId(currentUrl) : null;
  const nextYtId = extractYouTubeVideoId(resolved.url);
  const isSameYouTubeWatch = Boolean(curYtId && nextYtId && curYtId === nextYtId);

  if ((options?.replace || isSameYouTubeWatch) && tab.historyStack.length > 0) {
    const replacedStack = [...tab.historyStack];
    replacedStack[tab.historyIndex] = resolved.url;
    return {
      ...tab,
      title: resolved.title,
      url: resolved.url,
      favicon: nextFavicon,
      type: resolved.type,
      searchQuery: resolved.searchQuery ?? (resolved.type === 'search' ? resolved.searchQuery : undefined),
      historyStack: replacedStack,
      navVersion: nextNavVersion,
    };
  }

  const newStack = [...tab.historyStack.slice(0, tab.historyIndex + 1), resolved.url];
  return {
    ...tab,
    title: resolved.title,
    url: resolved.url,
    favicon: nextFavicon,
    type: resolved.type,
    searchQuery: resolved.searchQuery ?? (resolved.type === 'search' ? resolved.searchQuery : undefined),
    historyStack: newStack,
    historyIndex: newStack.length - 1,
    navVersion: nextNavVersion,
  };
}

export function stepTabHistory(
  tab: BrowserTabState,
  delta: -1 | 1
): BrowserTabState {
  const nextIndex = tab.historyIndex + delta;
  if (nextIndex < 0 || nextIndex >= tab.historyStack.length) {
    return tab;
  }

  const targetUrl = tab.historyStack[nextIndex];
  const resolved = resolveBrowserDestination(targetUrl);
  if (!resolved) {
    return tab;
  }

  const hostChanged = extractUrlHost(tab.url) !== extractUrlHost(resolved.url);
  return {
    ...tab,
    title: resolved.title,
    url: resolved.url,
    favicon: hostChanged ? undefined : tab.favicon,
    type: resolved.type,
    searchQuery: resolved.searchQuery,
    historyIndex: nextIndex,
    navVersion: (tab.navVersion ?? 0) + 1,
  };
}

export interface OmniboxDisplayParts {
  scheme: string;
  host: string;
  rest: string;
  isSecure: boolean;
  isInternal: boolean;
}

export function formatOmniboxDisplayParts(rawUrl: string): OmniboxDisplayParts {
  const clean = unwrapLinwizeProxyUrl(String(rawUrl || '').trim());
  if (!clean) {
    return { scheme: '', host: '', rest: '', isSecure: false, isInternal: false };
  }
  if (clean.startsWith('chrome://')) {
    const body = clean.slice('chrome://'.length);
    const slashIdx = body.indexOf('/');
    const host = slashIdx === -1 ? body : body.slice(0, slashIdx);
    const rest = slashIdx === -1 ? '' : body.slice(slashIdx);
    return {
      scheme: 'chrome://',
      host,
      rest,
      isSecure: true,
      isInternal: true,
    };
  }
  try {
    const normalized = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    const u = new URL(normalized);
    const isSecure = u.protocol === 'https:';
    const host = u.hostname.replace(/^www\./i, '');
    const rest =
      (u.pathname === '/' && !u.search && !u.hash ? '' : u.pathname) +
      u.search +
      u.hash;
    return {
      scheme: isSecure ? '' : `${u.protocol}//`,
      host: host || clean,
      rest,
      isSecure,
      isInternal: false,
    };
  } catch {
    return { scheme: '', host: clean, rest: '', isSecure: false, isInternal: false };
  }
}

/**
 * Character-exact omnibox display parts where `scheme + host + rest === canonicalUrl`
 * so the unfocused domain-highlighted overlay aligns 1:1 with the `<input>` underneath
 * and dragging to highlight never jumps, shifts, or selects different characters.
 */
export function formatOmniboxFullDisplayParts(rawUrl: string): OmniboxDisplayParts {
  const clean = unwrapLinwizeProxyUrl(String(rawUrl || '').trim());
  if (!clean) {
    return { scheme: '', host: '', rest: '', isSecure: false, isInternal: false };
  }
  if (clean.startsWith('chrome://')) {
    const body = clean.slice('chrome://'.length);
    const slashIdx = body.indexOf('/');
    const host = slashIdx === -1 ? body : body.slice(0, slashIdx);
    const rest = slashIdx === -1 ? '' : body.slice(slashIdx);
    return {
      scheme: 'chrome://',
      host,
      rest,
      isSecure: true,
      isInternal: true,
    };
  }
  const urlMatch = clean.match(/^(https?:\/\/)(www\.)?([^/?#]+)(.*)$/i);
  if (urlMatch) {
    const proto = urlMatch[1];
    const wwwPrefix = urlMatch[2] || '';
    const host = urlMatch[3];
    const rest = urlMatch[4] || '';
    return {
      scheme: `${proto}${wwwPrefix}`,
      host,
      rest,
      isSecure: proto.toLowerCase() === 'https://',
      isInternal: false,
    };
  }
  return { scheme: '', host: clean, rest: '', isSecure: false, isInternal: false };
}
