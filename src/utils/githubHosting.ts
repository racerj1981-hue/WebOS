/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { mapApiPathToStealthPath } from './stealthTransport';

const BACKEND_STORAGE_KEY = 'win11_backend_url_v1';
export type BackendConnectionState = 'ready' | 'waking' | 'unavailable';

let runtimeBackendUnavailable = false;
let backendConnectionState: BackendConnectionState = 'ready';
const backendAvailabilityListeners = new Set<() => void>();

function notifyBackendAvailabilityChange(): void {
  backendAvailabilityListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeBackendAvailability(listener: () => void): () => void {
  backendAvailabilityListeners.add(listener);
  return () => {
    backendAvailabilityListeners.delete(listener);
  };
}

export function getBackendConnectionState(): BackendConnectionState {
  return backendConnectionState;
}

export function setBackendConnectionState(next: BackendConnectionState): void {
  const nextUnavailable = next === 'unavailable';
  if (backendConnectionState === next && runtimeBackendUnavailable === nextUnavailable) return;
  backendConnectionState = next;
  runtimeBackendUnavailable = nextUnavailable;
  notifyBackendAvailabilityChange();
}

export function markRuntimeBackendUnavailable(): void {
  if (runtimeBackendUnavailable && backendConnectionState === 'unavailable') return;
  runtimeBackendUnavailable = true;
  backendConnectionState = 'unavailable';
  notifyBackendAvailabilityChange();
}

export function resetRuntimeBackendUnavailable(): void {
  if (!runtimeBackendUnavailable && backendConnectionState === 'ready') return;
  runtimeBackendUnavailable = false;
  backendConnectionState = 'ready';
  notifyBackendAvailabilityChange();
}

const STATIC_HOST_SUFFIXES = [
  '.github.io',
  '.pages.dev',
  '.netlify.app',
  '.surge.sh',
  '.gitlab.io',
];

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Resolves a public asset path (e.g. '/assets/bloom_light.jpg') against Vite's
 * configured BASE_URL so assets load cleanly both at root ('/') and on GitHub Pages
 * project subpaths ('https://<user>.github.io/<repo>/').
 */
export function resolvePublicAssetUrl(
  assetPath: string,
  baseUrlOverride?: string
): string {
  const raw = String(assetPath || '').trim();
  if (!raw) return raw;
  if (/^(?:https?:|data:|blob:)/i.test(raw)) return raw;

  let base = baseUrlOverride;
  if (base === undefined) {
    try {
      const viteBase = (import.meta as any)?.env?.BASE_URL;
      base = typeof viteBase === 'string' && viteBase ? viteBase : './';
    } catch {
      base = './';
    }
  }

  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const strippedPath = raw.replace(/^\.\/+/, '').replace(/^\/+/, '');
  return `${normalizedBase}${strippedPath}`;
}

/**
 * Strictly validates and normalizes an optional companion backend origin URL
 * (only http:// and https:// origins are accepted; rejects javascript:, data:, etc.).
 */
export function normalizeBackendBaseUrl(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return '';
  }
}

export const DEFAULT_STATIC_HOST_BACKEND_URL = 'https://webos-v4ud.onrender.com';

function isAllowedForCurrentPageProtocol(normalizedUrl: string): boolean {
  if (!normalizedUrl) return false;
  try {
    const parsed = new URL(normalizedUrl);
    if (
      typeof window !== 'undefined' &&
      window.location?.protocol === 'https:' &&
      parsed.protocol === 'http:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function readViteBackendEnvUrl(): string {
  try {
    const raw = (import.meta as any)?.env?.VITE_BACKEND_URL;
    if (typeof raw === 'string' && raw.trim()) {
      const normalized = normalizeBackendBaseUrl(raw);
      if (normalized && isAllowedForCurrentPageProtocol(normalized)) {
        return normalized;
      }
    }
  } catch {
    // ignore env access errors
  }
  return '';
}

let queryBackendApplied = false;

function syncQueryBackendOverrideOnce(): string {
  if (typeof window === 'undefined') return '';
  try {
    const sp = new URLSearchParams(window.location.search || '');
    const rawParam = sp.get('backend');
    if (rawParam !== null) {
      const normalized = normalizeBackendBaseUrl(rawParam);
      if (normalized && isAllowedForCurrentPageProtocol(normalized)) {
        if (!queryBackendApplied) {
          queryBackendApplied = true;
          try {
            window.localStorage?.setItem(BACKEND_STORAGE_KEY, normalized);
          } catch {
            // ignore blocked storage
          }
        }
        return normalized;
      }
    }
  } catch {
    // ignore URL errors
  }
  return '';
}

/**
 * Returns the active proxy backend base URL.
 * - On live Node hosts (Render, localhost, Cloud Run): returns `''` (same-origin) unless
 *   explicitly overridden via `?backend=` or saved in localStorage.
 * - On static-only hosts (GitHub Pages `*.github.io`, etc.): automatically routes proxy
 *   and API calls to the configured companion Node server (URL param -> localStorage ->
 *   `VITE_BACKEND_URL` -> `https://webos-v4ud.onrender.com`) so real YouTube, GitHub,
 *   and every website load inside Chrome with zero setup.
 */
export function getConfiguredBackendBaseUrl(hostname?: string): string {
  if (hostname === undefined) {
    try {
      if (
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search || '').get('staticMode') === '1'
      ) {
        return '';
      }
    } catch {
      // ignore URL errors
    }
    const queryOverride = syncQueryBackendOverrideOnce();
    if (queryOverride) return queryOverride;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = normalizeBackendBaseUrl(window.localStorage.getItem(BACKEND_STORAGE_KEY));
        if (saved && isAllowedForCurrentPageProtocol(saved)) return saved;
      }
    } catch {
      // ignore blocked third-party/Chromebook storage errors
    }
  }
  if (isStaticHostingHostname(hostname)) {
    const envUrl = readViteBackendEnvUrl();
    if (envUrl) return envUrl;
    return DEFAULT_STATIC_HOST_BACKEND_URL;
  }
  return '';
}

/**
 * Returns the exact postMessage targetOrigin for proxied iframes.
 * Uses the active companion backend origin on GitHub Pages (`https://webos-v4ud.onrender.com`)
 * and `window.location.origin` when running same-origin, avoiding cross-origin postMessage errors.
 */
export function getProxyFrameTargetOrigin(hostname?: string): string {
  const backend = getConfiguredBackendBaseUrl(hostname);
  if (backend) {
    try {
      return new URL(backend).origin;
    } catch {
      // fall through
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '*';
}

/**
 * Returns true if the page was explicitly launched with `?staticMode=1`.
 */
export function isExplicitStaticModeQuery(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search || '').get('staticMode') === '1'
    );
  } catch {
    return false;
  }
}

let warmupTriggeredForBase = '';

/**
 * Fires a lightweight non-blocking ping to the companion proxy server on static hosting
 * (e.g. GitHub Pages -> Render) right at app boot so cold-starting free-tier servers begin
 * waking up before the user even opens Chrome.
 */
export function warmupCompanionBackend(): void {
  if (typeof window === 'undefined' || isExplicitStaticModeQuery()) return;
  const backend = getConfiguredBackendBaseUrl();
  if (!backend || warmupTriggeredForBase === backend) return;
  warmupTriggeredForBase = backend;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35000);
    fetch(`${backend}/s/cfg`, {
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => {
        if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
          resetRuntimeBackendUnavailable();
        }
      })
      .catch(() => {
        // Chrome's own probe handles waking/fallback state transitions
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
  } catch {
    // ignore
  }
}

/**
 * Returns the set of trusted origins for iframe postMessage handshakes (same-origin
 * plus any active proxy backend origin when hosted on static GitHub Pages).
 */
export function isTrustedProxyMessageOrigin(origin: string, hostname?: string): boolean {
  if (!origin) return false;
  if (typeof window !== 'undefined' && origin === window.location.origin) {
    return true;
  }
  const backend = getConfiguredBackendBaseUrl(hostname);
  if (!backend) return false;
  try {
    return new URL(backend).origin === origin;
  } catch {
    return false;
  }
}

export function saveConfiguredBackendBaseUrl(raw: string): string {
  const normalized = normalizeBackendBaseUrl(raw);
  if (normalized) {
    runtimeBackendUnavailable = false;
    backendConnectionState = 'ready';
    warmupTriggeredForBase = '';
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (normalized) {
        window.localStorage.setItem(BACKEND_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(BACKEND_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
  notifyBackendAvailabilityChange();
  return normalized;
}

/**
 * Returns true when running on a static-only host (such as GitHub Pages *.github.io)
 * where no same-origin Node.js Express server is attached.
 */
export function isStaticHostingHostname(hostname?: string): boolean {
  const host = String(
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined'
      ? window.location.hostname
      : ''
  )
    .trim()
    .toLowerCase();

  if (!host) return false;
  return STATIC_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isStaticHostingWithoutBackend(
  hostname?: string,
  backendOverride?: string
): boolean {
  if (hostname === undefined && backendOverride === undefined) {
    if (runtimeBackendUnavailable) return true;
    try {
      if (
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search || '').get('staticMode') === '1'
      ) {
        return true;
      }
    } catch {
      // ignore URL errors
    }
  }
  const backend =
    backendOverride !== undefined
      ? normalizeBackendBaseUrl(backendOverride)
      : getConfiguredBackendBaseUrl(hostname);
  if (backend) return false;
  return isStaticHostingHostname(hostname);
}

/**
 * Joins an API/proxy route (e.g. '/api/search?q=...') with the optional companion
 * backend base URL when configured, or returns the same-origin path otherwise.
 */
export function resolveBackendUrl(path: string, backendBaseOverride?: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base =
    backendBaseOverride !== undefined
      ? normalizeBackendBaseUrl(backendBaseOverride)
      : getConfiguredBackendBaseUrl();
  return base ? `${base}${cleanPath}` : cleanPath;
}

/**
 * Resolves a backend API path using its neutral `/s/*` Linewize-safe alias so school
 * URL filters never see keywords like `proxy`, `linwize`, or `yt-` on network calls.
 */
export function resolveStealthBackendUrl(path: string, backendBaseOverride?: string): string {
  return resolveBackendUrl(mapApiPathToStealthPath(path), backendBaseOverride);
}

/**
 * Extracts a valid 11-character YouTube video ID from watch, shorts, embed, or youtu.be URLs.
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;

    if (host === 'youtu.be') {
      const seg = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
      return VIDEO_ID_RE.test(seg) ? seg : null;
    }

    const vParam = parsed.searchParams.get('v') || '';
    if (VIDEO_ID_RE.test(vParam)) return vParam;

    const match = parsed.pathname.match(/^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})(?:[/?#]|$)/i);
    if (match && VIDEO_ID_RE.test(match[1])) return match[1];
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves the best client-side URL when browsing on static GitHub Pages without a proxy server.
 * YouTube videos/Shorts play natively via youtube.com/embed without any backend.
 */
export function resolveStaticBrowserTarget(rawUrl: string): {
  kind: 'youtube-embed' | 'direct';
  url: string;
} {
  const ytId = extractYouTubeVideoId(rawUrl);
  if (ytId) {
    return {
      kind: 'youtube-embed',
      url: `https://www.youtube.com/embed/${ytId}?autoplay=1&controls=1&rel=0&playsinline=1&fs=1&modestbranding=1`,
    };
  }
  return { kind: 'direct', url: rawUrl };
}

export type StaticHostFrameStrategy = 'youtube-embed' | 'frame-blocked' | 'direct-iframe';

const VERIFIED_DIRECT_IFRAME_HOSTS = [
  'example.com',
  'example.org',
  'archive.org',
  'web.archive.org',
  'openstreetmap.org',
  'scratch.mit.edu',
  'lichess.org',
  'codepen.io',
  'play2048.co',
  'desmos.com',
  'geogebra.org',
  'phet.colorado.edu',
  'jsbin.com',
  'jsfiddle.net',
];

/**
 * Determines how a website URL should be presented when running on static hosting
 * (such as GitHub Pages) without a connected server backend.
 * Only verified iframe-friendly hosts use raw direct iframes; all other sites use
 * ServerlessWebView so users never hit "<host> refused to connect." errors.
 */
export function resolveStaticHostFrameStrategy(
  rawUrl: string,
  hostBlocksFraming: boolean
): StaticHostFrameStrategy {
  if (extractYouTubeVideoId(rawUrl)) {
    return 'youtube-embed';
  }
  if (hostBlocksFraming) {
    return 'frame-blocked';
  }
  try {
    const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    const host = new URL(normalized).hostname.toLowerCase().replace(/^www\./, '');
    if (
      VERIFIED_DIRECT_IFRAME_HOSTS.some(
        (allowed) => host === allowed || host.endsWith(`.${allowed}`)
      )
    ) {
      return 'direct-iframe';
    }
  } catch {
    return 'frame-blocked';
  }
  return 'frame-blocked';
}

export type StaticSiteAppMode =
  | 'github-app'
  | 'youtube-app'
  | 'hackernews-app'
  | 'wikipedia-app'
  | 'search-home'
  | 'games-hub'
  | null;

const GITHUB_RESERVED_ROOTS = new Set([
  'search',
  'explore',
  'trending',
  'topics',
  'collections',
  'events',
  'sponsors',
  'marketplace',
  'login',
  'signup',
  'join',
  'settings',
  'notifications',
  'issues',
  'pulls',
  'features',
  'pricing',
  'about',
  'orgs',
  'enterprise',
  'security',
  'team',
  'customer-stories',
]);

const SERVERLESS_GAME_PORTAL_HOSTS = [
  'poki.com',
  'crazygames.com',
  'coolmathgames.com',
];

const SERVERLESS_SEARCH_ENGINE_HOSTS = new Set([
  'google.com',
  'www.google.com',
  'bing.com',
  'www.bing.com',
  'duckduckgo.com',
  'www.duckduckgo.com',
  'search.brave.com',
  'search.yahoo.com',
]);

export function isYouTubeHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isGitHubHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'github.com' || host === 'www.github.com';
  } catch {
    return false;
  }
}

export function parseGitHubRepoPath(rawUrl: string): { owner: string; repo: string } | null {
  if (!isGitHubHost(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const [owner, repo] = parts;
    if (!owner || !repo) return null;
    if (GITHUB_RESERVED_ROOTS.has(owner.toLowerCase())) return null;
    return { owner, repo: repo.replace(/\.git$/i, '') };
  } catch {
    return null;
  }
}

/**
 * Returns a built-in zero-backend live web app renderer when the proxy server is
 * offline, waking up, or blocked on static hosting (such as GitHub Pages).
 * When the proxy server IS online, `isStaticHostingWithoutBackend()` is false and
 * Chrome loads the real proxied website directly.
 */
export function resolveStaticSiteAppMode(rawUrl: string): StaticSiteAppMode {
  if (isGitHubHost(rawUrl)) return 'github-app';
  if (isYouTubeHost(rawUrl)) return 'youtube-app';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'news.ycombinator.com') return 'hackernews-app';
    if (host === 'wikipedia.org' || host.endsWith('.wikipedia.org')) return 'wikipedia-app';
    if (SERVERLESS_SEARCH_ENGINE_HOSTS.has(host)) return 'search-home';
    if (
      SERVERLESS_GAME_PORTAL_HOSTS.some(
        (root) => host === root || host.endsWith(`.${root}`)
      )
    ) {
      return 'games-hub';
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Resolves a site favicon URL. On static GitHub Pages without a backend, uses
 * Google's public S2 favicon service instead of a missing same-origin `/api/favicon`.
 */
export function resolveFaviconUrl(
  domain: string,
  hostname?: string,
  backendBaseOverride?: string
): string {
  const cleanDomain = String(domain || '').trim();
  if (!cleanDomain) return '';
  if (isStaticHostingWithoutBackend(hostname, backendBaseOverride)) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=32`;
  }
  return resolveBackendUrl(
    `/api/favicon?domain=${encodeURIComponent(cleanDomain)}`,
    backendBaseOverride
  );
}


