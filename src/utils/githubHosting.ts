/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { buildStealthApiUrl, mapApiPathToStealthPath } from './stealthTransport';

const BACKEND_STORAGE_KEY = 'win11_backend_url_v1';
const DIRECT_MODE_STORAGE_KEY = 'win11_browser_direct_mode_v1';
export type BackendConnectionState = 'ready' | 'waking' | 'unavailable';

function isCurrentHostStatic(): boolean {
  if (typeof window === 'undefined') return false;
  const host = String(window.location?.hostname || '').trim().toLowerCase();
  if (!host) return false;
  return ['.github.io', '.pages.dev', '.netlify.app', '.surge.sh', '.gitlab.io'].some((s) =>
    host.endsWith(s)
  );
}

function readDirectModePreference(): boolean {
  if (typeof window === 'undefined') return false;
  const staticHost = isCurrentHostStatic();
  if (!staticHost) {
    // On same-origin Node hosts (Cloud Run / Render / localhost), clear any stale localStorage
    // Direct Mode lock from older sessions so Proxy Mode works cleanly on reload.
    try {
      window.localStorage?.removeItem(DIRECT_MODE_STORAGE_KEY);
    } catch {
      // ignore restricted storage
    }
  } else {
    try {
      if (window.localStorage?.getItem(DIRECT_MODE_STORAGE_KEY) === '1') return true;
    } catch {
      // ignore restricted storage
    }
  }
  try {
    if (window.sessionStorage?.getItem(DIRECT_MODE_STORAGE_KEY) === '1') return true;
  } catch {
    // ignore restricted storage
  }
  return false;
}

function writeDirectModePreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  const staticHost = isCurrentHostStatic();
  try {
    if (enabled && staticHost) {
      window.localStorage?.setItem(DIRECT_MODE_STORAGE_KEY, '1');
    } else {
      window.localStorage?.removeItem(DIRECT_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore restricted storage
  }
  try {
    if (enabled) {
      window.sessionStorage?.setItem(DIRECT_MODE_STORAGE_KEY, '1');
    } else {
      window.sessionStorage?.removeItem(DIRECT_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore restricted storage
  }
}

let manualDirectMode = readDirectModePreference();
let runtimeBackendUnavailable = manualDirectMode;
let backendConnectionState: BackendConnectionState = manualDirectMode ? 'unavailable' : 'ready';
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

export function isManualDirectMode(): boolean {
  return manualDirectMode;
}

export function markManualDirectMode(): void {
  const alreadyActive =
    manualDirectMode && runtimeBackendUnavailable && backendConnectionState === 'unavailable';
  manualDirectMode = true;
  writeDirectModePreference(true);
  runtimeBackendUnavailable = true;
  backendConnectionState = 'unavailable';
  if (!alreadyActive) {
    notifyBackendAvailabilityChange();
  }
}

export function clearManualDirectMode(): void {
  const alreadyClear =
    !manualDirectMode && !runtimeBackendUnavailable && backendConnectionState === 'ready';
  manualDirectMode = false;
  writeDirectModePreference(false);
  runtimeBackendUnavailable = false;
  backendConnectionState = 'ready';
  if (!alreadyClear) {
    notifyBackendAvailabilityChange();
  }
}

export function getBackendConnectionState(): BackendConnectionState {
  return backendConnectionState;
}

export function setBackendConnectionState(next: BackendConnectionState): void {
  if (manualDirectMode && next !== 'unavailable') return;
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
  if (manualDirectMode) return;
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
  if (!trimmed || /\s/.test(trimmed)) return '';

  let candidate = trimmed;
  if (/^https?:\/\//i.test(candidate)) {
    // Explicit http/https URL
  } else if (/^(?:localhost|127\.0\.0\.1)(?::\d+)?(?:[/?#].*)?$/i.test(candidate)) {
    candidate = `http://${candidate}`;
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    // Reject non-http(s) schemes such as javascript:, data:, ftp:, file:
    return '';
  } else if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:[/?#].*)?$/i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else {
    return '';
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname) return '';
    return parsed.origin;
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
    // Only honor saved remote companion backends on static hosts (GitHub Pages/Netlify);
    // on same-origin Node deployments (Cloud Run/Render/localhost), always stay same-origin
    // so stale localStorage entries never bounce school traffic to a blocked third-party host.
    if (isStaticHostingHostname(hostname)) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const saved = normalizeBackendBaseUrl(window.localStorage.getItem(BACKEND_STORAGE_KEY));
          if (saved && isAllowedForCurrentPageProtocol(saved)) return saved;
        }
      } catch {
        // ignore blocked third-party/Chromebook storage errors
      }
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
 * Returns true if the current deployment has a proxy backend available to connect to
 * (either a same-origin Node server like Cloud Run/Render/localhost or a configured
 * companion backend on static hosting), unless `?staticMode=1` explicitly disabled it.
 */
export function canUseProxyBackend(hostname?: string): boolean {
  if (isExplicitStaticModeQuery()) return false;
  if (!isStaticHostingHostname(hostname)) return true;
  return Boolean(getConfiguredBackendBaseUrl(hostname));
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

export interface BackendProbeOutcome {
  ok: boolean;
  blockedOrOffline: boolean;
  coldStartLikely: boolean;
}

export interface BackendProbeTransitionInput {
  hasRemoteBackend: boolean;
  probe: BackendProbeOutcome;
  attemptIndex: number;
  maxWakeAttempts: number;
  consecutiveBlockedCount: number;
}

export interface BackendProbeTransitionResult {
  nextState: BackendConnectionState;
  shouldContinueWaking: boolean;
  nextConsecutiveBlockedCount: number;
}

/**
 * Pure state-transition decision for probing the proxy backend.
 * On static hosts with a remote companion server (GitHub Pages -> Render), cold starts
 * take 20–45s; this keeps Chrome in `'waking'` (real proxy mode active, NOT fake serverless
 * fallback) throughout the cold-start window, only falling back to `'unavailable'` after
 * confirmed consecutive hard blocks (e.g. school Chromebook filter) or full wake exhaustion.
 */
export function decideBackendProbeTransition(
  input: BackendProbeTransitionInput
): BackendProbeTransitionResult {
  const { hasRemoteBackend, probe, attemptIndex, maxWakeAttempts, consecutiveBlockedCount } = input;
  if (probe.ok) {
    return {
      nextState: 'ready',
      shouldContinueWaking: false,
      nextConsecutiveBlockedCount: 0,
    };
  }

  const hasMoreAttempts = attemptIndex + 1 < Math.max(1, maxWakeAttempts);

  if (!hasRemoteBackend) {
    // On a same-origin Node host, transient timeouts/slow Wi-Fi must NEVER kick the user out of
    // real Proxy Mode; only confirmed consecutive hard 403/404 blocks indicate a static-only host.
    if (!probe.blockedOrOffline) {
      if (hasMoreAttempts) {
        return {
          nextState: 'waking',
          shouldContinueWaking: true,
          nextConsecutiveBlockedCount: 0,
        };
      }
      return {
        nextState: 'ready',
        shouldContinueWaking: false,
        nextConsecutiveBlockedCount: 0,
      };
    }
    const nextBlocked = consecutiveBlockedCount + 1;
    if (hasMoreAttempts && nextBlocked < 2) {
      return {
        nextState: 'waking',
        shouldContinueWaking: true,
        nextConsecutiveBlockedCount: nextBlocked,
      };
    }
    return {
      nextState: 'unavailable',
      shouldContinueWaking: false,
      nextConsecutiveBlockedCount: nextBlocked,
    };
  }

  if (probe.blockedOrOffline) {
    const nextBlocked = consecutiveBlockedCount + 1;
    // Require 2 consecutive fast hard blocks (or wake exhaustion) before dropping real proxy mode
    if (nextBlocked >= 2 || !hasMoreAttempts) {
      return {
        nextState: 'unavailable',
        shouldContinueWaking: false,
        nextConsecutiveBlockedCount: nextBlocked,
      };
    }
    return {
      nextState: 'waking',
      shouldContinueWaking: true,
      nextConsecutiveBlockedCount: nextBlocked,
    };
  }

  if (hasMoreAttempts) {
    return {
      nextState: 'waking',
      shouldContinueWaking: true,
      nextConsecutiveBlockedCount: 0,
    };
  }

  return {
    nextState: 'unavailable',
    shouldContinueWaking: false,
    nextConsecutiveBlockedCount: 0,
  };
}

export interface AutoReloadWakeInput {
  prevState: BackendConnectionState;
  nextState: BackendConnectionState;
  staticNoBackend: boolean;
  isProxyFrame: boolean;
  bridgeReadyReceived: boolean;
  hasProxyError: boolean;
}

/**
 * Determines whether a proxied tab iframe should automatically reload when a remote
 * companion proxy server (e.g. Render free tier) finishes waking up.
 * If the iframe's onLoad fired on a cold-start 502/503 page, LINWIZE_PROXY_READY never
 * arrived (`bridgeReadyReceived === false`), so reloading seamlessly restores the real site.
 */
export function shouldAutoReloadOnBackendWake(input: AutoReloadWakeInput): boolean {
  if (input.staticNoBackend || !input.isProxyFrame) return false;
  if (input.nextState !== 'ready' || input.prevState === 'ready') return false;
  return input.hasProxyError || !input.bridgeReadyReceived;
}

export interface ProxyHandshakeFallbackInput {
  staticNoBackend: boolean;
  isProxyFrame: boolean;
  iframeLoaded: boolean;
  bridgeReadyReceived: boolean;
  backendConnState: BackendConnectionState;
}

/**
 * Returns true when a proxied iframe finished firing `onLoad` (which Chromium fires
 * even for network error pages or administrator/school block interstitials) without
 * ever completing the trusted page-ready handshake — while NOT interfering while the
 * proxy backend is still waking up from a cold start.
 */
export function shouldTriggerProxyHandshakeFallback(
  input: ProxyHandshakeFallbackInput
): boolean {
  if (input.staticNoBackend || !input.isProxyFrame) return false;
  if (input.backendConnState === 'waking') return false;
  if (!input.iframeLoaded || input.bridgeReadyReceived) return false;
  return true;
}

export interface ProxyRecoveryOverlayInput {
  staticNoBackend: boolean;
  isProxyFrame: boolean;
  proxyError: boolean;
  bridgeReadyReceived: boolean;
}

/**
 * Returns true when a proxied iframe hit an error or failed the page-ready handshake,
 * so the browser renders a full-height Recovery Panel instead of a blank white iframe.
 */
export function shouldShowProxyRecoveryOverlay(input: ProxyRecoveryOverlayInput): boolean {
  if (input.staticNoBackend || !input.isProxyFrame) return false;
  if (!input.proxyError || input.bridgeReadyReceived) return false;
  return true;
}

let warmupTriggeredForBase = '';
let keepAliveIntervalId: number | null = null;
const RENDER_KEEP_ALIVE_INTERVAL_MS = 9 * 60 * 1000;

function pingCompanionBackendOnce(backend: string, timeoutMs: number): Promise<boolean> {
  if (isManualDirectMode()) return Promise.resolve(false);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  return fetch(`${backend}/s/cfg`, {
    mode: 'cors',
    cache: 'no-store',
    signal: controller.signal,
  })
    .then((res) => {
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        if (!isManualDirectMode()) {
          resetRuntimeBackendUnavailable();
        }
        return true;
      }
      return false;
    })
    .catch(() => false)
    .finally(() => {
      window.clearTimeout(timer);
    });
}

/**
 * Fires a lightweight non-blocking ping to the companion proxy server on static hosting
 * (e.g. GitHub Pages -> Render) right at app boot so cold-starting free-tier servers begin
 * waking up before the user even opens Chrome, and keeps it warm while the tab stays visible.
 */
export function warmupCompanionBackend(): void {
  if (typeof window === 'undefined' || isExplicitStaticModeQuery() || isManualDirectMode()) return;
  const backend = getConfiguredBackendBaseUrl();
  if (!backend || warmupTriggeredForBase === backend) return;
  warmupTriggeredForBase = backend;
  try {
    void pingCompanionBackendOnce(backend, 45000).then((ok) => {
      if (
        !ok &&
        !isManualDirectMode() &&
        getConfiguredBackendBaseUrl() === backend &&
        getBackendConnectionState() !== 'ready'
      ) {
        window.setTimeout(() => {
          if (
            !isManualDirectMode() &&
            getConfiguredBackendBaseUrl() === backend &&
            getBackendConnectionState() !== 'ready'
          ) {
            void pingCompanionBackendOnce(backend, 30000);
          }
        }, 3000);
      }
    });
    if (keepAliveIntervalId !== null) {
      window.clearInterval(keepAliveIntervalId);
    }
    keepAliveIntervalId = window.setInterval(() => {
      if (isExplicitStaticModeQuery() || isManualDirectMode()) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const activeBackend = getConfiguredBackendBaseUrl();
      if (!activeBackend) return;
      void pingCompanionBackendOnce(activeBackend, 15000);
    }, RENDER_KEEP_ALIVE_INTERVAL_MS);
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
    manualDirectMode = false;
    writeDirectModePreference(false);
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
    if (manualDirectMode || runtimeBackendUnavailable) return true;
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
  return resolveBackendUrl(buildStealthApiUrl(path), backendBaseOverride);
}

/**
 * Converts a same-origin or companion-backend `/api/favicon?...` URL into a
 * Linewize-safe `/s/icon?t=<opaque_token>` URL while leaving external S2 or
 * data URLs unchanged.
 */
export function toStealthFaviconUrl(rawSrc: string): string {
  if (!rawSrc) return rawSrc;
  const idx = rawSrc.indexOf('/api/favicon?');
  if (idx === -1) return rawSrc;
  const basePrefix = rawSrc.slice(0, idx);
  const apiPathAndQuery = rawSrc.slice(idx);
  const withVersion = apiPathAndQuery.includes('fv=')
    ? apiPathAndQuery
    : `${apiPathAndQuery}&fv=2`;
  const stealthPath = buildStealthApiUrl(withVersion);
  return basePrefix ? `${basePrefix}${stealthPath}` : stealthPath;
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
  | 'search-results'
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
    if (SERVERLESS_SEARCH_ENGINE_HOSTS.has(host)) {
      const q = (parsed.searchParams.get('q') || parsed.searchParams.get('p') || '').trim();
      return q ? 'search-results' : 'search-home';
    }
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


