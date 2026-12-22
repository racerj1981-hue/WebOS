/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Reversible URL-safe stealth codec for Linewize-safe browser transport.
 *
 * Encodes target HTTP(S) URLs under a neutral `/c/<token>` path so school/network
 * URL filters never see cleartext `/proxy/` segments or blocked destination hostnames
 * in request paths or query strings, while preserving strict http/https validation.
 */

export const STEALTH_PROXY_PREFIX = '/c/';

export const STEALTH_XOR_KEY = [0x5a, 0x33, 0x71, 0x1f, 0x6c, 0x2d, 0x4b, 0x77];

/**
 * Neutral same-origin API route aliases that map 1:1 to backend `/api/*` handlers
 * without exposing filter-triggering keywords (`proxy`, `linwize`, `yt-`, etc.).
 */
export const STEALTH_API_ROUTE_MAP: Record<string, string> = {
  '/s/cfg': '/api/linwize-config',
  '/s/q': '/api/search',
  '/s/ac': '/api/suggest',
  '/s/img': '/api/images',
  '/s/news': '/api/news',
  '/s/vs': '/api/yt-search',
  '/s/vinfo': '/api/yt-stream',
  '/s/vplay': '/api/yt-video',
  '/s/vmeta': '/api/yt-video-info',
  '/s/yts': '/api/yt-shorts-feed',
  '/s/icon': '/api/favicon',
  '/s/read': '/api/reader',
  '/s/ck': '/api/proxy-cookies',
  '/s/dl': '/api/linwize-download',
  '/s/df': '/api/download-fetch',
  '/s/fc': '/api/frame-check',
  '/s/ws': '/api/wiki-summary',
  '/s/arc': '/api/site-archive',
  '/s/src': '/api/raw-source',
  '/s/health': '/api/health',
  '/s/tr': '/api/translate',
};

const REVERSE_STEALTH_API_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(STEALTH_API_ROUTE_MAP).map(([stealth, api]) => [api, stealth])
);

/**
 * Returns true ONLY for exact internal Linewize stealth API endpoints (`/s/vinfo`,
 * `/s/vplay`, `/s/cfg`, etc.) and NEVER for upstream site paths like YouTube's
 * `/s/player/...` or `/s/desktop/...`.
 */
export function isStealthApiPath(rawUrlOrPath: string): boolean {
  if (!rawUrlOrPath || typeof rawUrlOrPath !== 'string') return false;
  const trimmed = rawUrlOrPath.trim();
  if (!trimmed) return false;
  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return false;
    }
  } else {
    const qIdx = trimmed.indexOf('?');
    const hIdx = trimmed.indexOf('#');
    const endIdx =
      qIdx !== -1 && hIdx !== -1
        ? Math.min(qIdx, hIdx)
        : qIdx !== -1
          ? qIdx
          : hIdx !== -1
            ? hIdx
            : trimmed.length;
    pathname = trimmed.slice(0, endIdx);
  }
  return Object.prototype.hasOwnProperty.call(STEALTH_API_ROUTE_MAP, pathname);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(token: string): Uint8Array | null {
  const clean = String(token || '').trim();
  if (!clean || !/^[A-Za-z0-9_-]+$/.test(clean)) return null;
  const padded = clean.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (clean.length % 4)) % 4);
  try {
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(padded, 'base64'));
    }
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function xorBytes(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ STEALTH_XOR_KEY[i % STEALTH_XOR_KEY.length];
  }
  return out;
}

export function encodeStealthToken(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const utf8 = new TextEncoder().encode(parsed.toString());
    return bytesToBase64Url(xorBytes(utf8));
  } catch {
    return null;
  }
}

export function encodeStealthProxyUrl(rawUrl: string, options?: { mobile?: boolean }): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return `${STEALTH_PROXY_PREFIX}${encodeStealthToken('https://example.com/') || ''}`;
  if (trimmed.startsWith(STEALTH_PROXY_PREFIX)) return trimmed;
  const token = encodeStealthToken(trimmed);
  if (!token) {
    return `${STEALTH_PROXY_PREFIX}${encodeStealthToken('https://example.com/') || ''}`;
  }
  return options?.mobile ? `${STEALTH_PROXY_PREFIX}${token}?m=1` : `${STEALTH_PROXY_PREFIX}${token}`;
}

export function decodeStealthProxyUrl(rawInput: string): string | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  let token = trimmed;
  const pathMatch = trimmed.match(/^(?:https?:\/\/[^/?#]+)?\/c\/([A-Za-z0-9_-]+)(?:[/?#].*)?$/);
  if (pathMatch) {
    token = pathMatch[1];
  } else if (trimmed.includes('/') || trimmed.includes(':')) {
    return null;
  }

  const rawBytes = base64UrlToBytes(token);
  if (!rawBytes || rawBytes.length === 0 || rawBytes.length > 8192) return null;

  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(xorBytes(rawBytes));
    const parsed = new URL(decoded);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isStealthProxyUrl(rawInput: string): boolean {
  return /^(?:https?:\/\/[^/?#]+)?\/c\/[A-Za-z0-9_-]+(?:[/?#].*)?$/.test(String(rawInput || '').trim());
}

/**
 * Rewrites a backend `/api/...` path (preserving query parameters) to its neutral
 * `/s/...` stealth alias so browser network calls never contain filter keywords.
 */
export function mapApiPathToStealthPath(apiPath: string): string {
  const clean = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const qIdx = clean.indexOf('?');
  const pathname = qIdx === -1 ? clean : clean.slice(0, qIdx);
  const query = qIdx === -1 ? '' : clean.slice(qIdx);
  const mapped = REVERSE_STEALTH_API_MAP[pathname];
  return mapped ? `${mapped}${query}` : clean;
}

export const STEALTH_WS_PREFIX = '/w/';

/**
 * Encodes a WebSocket URL (ws:// or wss://) into a neutral `/w/<token>` path so
 * Linewize never sees `/ws-proxy/` or blocked game/chat hostnames in WebSocket upgrades.
 */
export function encodeStealthWsUrl(rawWsUrl: string): string | null {
  const trimmed = String(rawWsUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return null;
    const utf8 = new TextEncoder().encode(parsed.toString());
    return `${STEALTH_WS_PREFIX}${bytesToBase64Url(xorBytes(utf8))}`;
  } catch {
    return null;
  }
}

export function decodeStealthWsUrl(rawInput: string): string | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;
  let token = trimmed;
  const pathMatch = trimmed.match(/^(?:wss?:\/\/[^/?#]+)?\/w\/([A-Za-z0-9_-]+)(?:[/?#].*)?$/);
  if (pathMatch) {
    token = pathMatch[1];
  } else if (trimmed.includes('/') || trimmed.includes(':')) {
    return null;
  }
  const rawBytes = base64UrlToBytes(token);
  if (!rawBytes || rawBytes.length === 0 || rawBytes.length > 8192) return null;
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(xorBytes(rawBytes));
    const parsed = new URL(decoded);
    if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Encodes arbitrary API query key/value pairs (such as `domain`, `url`, `q`, `v`)
 * into a single opaque XOR+base64url token so URL filters never see blocked domains
 * or search keywords in query strings.
 */
export function encodeStealthQueryParams(
  params: Record<string, string | number | boolean | null | undefined>
): string {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const str = String(v);
    if (str.length > 0) clean[k] = str;
  }
  const utf8 = new TextEncoder().encode(JSON.stringify(clean));
  return bytesToBase64Url(xorBytes(utf8));
}

export function decodeStealthQueryToken(token: string): Record<string, string> | null {
  const rawBytes = base64UrlToBytes(token);
  if (!rawBytes || rawBytes.length === 0 || rawBytes.length > 16384) return null;
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(xorBytes(rawBytes));
    const parsed = JSON.parse(decoded);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        out[k] = String(v);
      }
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Builds a Linewize-safe `/s/*` API URL where all query parameters are packed into
 * a single opaque `?t=<token>` so zero domains, URLs, or search keywords leak on the wire.
 */
export function buildStealthApiUrl(
  apiPath: string,
  params?: Record<string, string | number | boolean | null | undefined>
): string {
  const clean = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const qIdx = clean.indexOf('?');
  const pathname = qIdx === -1 ? clean : clean.slice(0, qIdx);
  const stealthPath = REVERSE_STEALTH_API_MAP[pathname] || pathname;

  const merged: Record<string, string> = {};
  if (qIdx !== -1) {
    try {
      const sp = new URLSearchParams(clean.slice(qIdx + 1));
      sp.forEach((v, k) => {
        if (v) merged[k] = v;
      });
    } catch {}
  }
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      const str = String(v);
      if (str.length > 0) merged[k] = str;
    }
  }
  if (Object.keys(merged).length === 0) return stealthPath;
  return `${stealthPath}?t=${encodeStealthQueryParams(merged)}`;
}

const YT_MEDIA_CDN_HOSTS =
  '(?:i\\d*\\.ytimg\\.com|img\\.youtube\\.com|s\\.ytimg\\.com|yt\\d*\\.(?:ggpht|googleusercontent)\\.com|lh\\d*\\.googleusercontent\\.com)';

// Match raw URL characters plus safe JS/JSON escape sequences inside URLs
// (\u0026, \u003d, \u003f, \u002f, \u0025, \u002b, \x26, \/) while stopping
// before quotes (including \" and \u0022), brackets, or whitespace.
const JS_URL_CHAR_SEQ = '(?:[^\\s"\'<>\\\\)]|\\\\(?:u00(?:26|3d|3f|2f|25|2b)|x(?:26|3d|3f|2f)|\\/))+';

function decodeJsEscapedUrl(raw: string): string {
  return raw
    .replace(/\\\//g, '/')
    .replace(/\\u00(26|3d|3f|2f|25|2b)/gi, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\x(26|3d|3f|2f)/gi, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Rewrites YouTube media CDN URLs inside HTML inline <script> blocks and JSON
 * payloads to stealth `/c/<token>` paths without truncating JSON-escaped query
 * delimiters such as `\u0026` (`&`) in signed thumbnail URLs (`?sqp=...\u0026rs=...`).
 */
export function rewriteYouTubeMediaCdnUrls(text: string): string {
  return text
    .replace(new RegExp(`https?:\\/\\/(${YT_MEDIA_CDN_HOSTS}\\/${JS_URL_CHAR_SEQ})`, 'gi'), (m) =>
      encodeStealthProxyUrl(decodeJsEscapedUrl(m))
    )
    .replace(new RegExp(`https?:\\\\\\/\\\\\\/(${YT_MEDIA_CDN_HOSTS}\\\\\\/${JS_URL_CHAR_SEQ})`, 'gi'), (m) =>
      encodeStealthProxyUrl(decodeJsEscapedUrl(m)).replace(/\//g, '\\/')
    )
    .replace(
      new RegExp(`(["'(=,\\s])\\/\\/(${YT_MEDIA_CDN_HOSTS}\\/${JS_URL_CHAR_SEQ})`, 'gi'),
      (_m, lead: string, rest: string) => `${lead}${encodeStealthProxyUrl(`https://${decodeJsEscapedUrl(rest)}`)}`
    )
    .replace(
      new RegExp(`(["'])\\\\\\/\\\\\\/(${YT_MEDIA_CDN_HOSTS}\\\\\\/${JS_URL_CHAR_SEQ})`, 'gi'),
      (_m, lead: string, rest: string) =>
        `${lead}${encodeStealthProxyUrl(`https://${decodeJsEscapedUrl(rest)}`).replace(/\//g, '\\/')}`
    );
}

/**
 * Merges extra query parameters appended to a cloaked `/c/<token>?...` request
 * (e.g., from `<form method="GET">` submissions or dynamic API pagination) onto the
 * decoded upstream URL while translating internal Linwize proxy flags (`m=1`,
 * `__lw_worker=1`, `__lw_worker_mod=1`, `__lw_hls=1`).
 */
export function mergeStealthExtraQuery(decodedUrl: string, extraQuery: string): string {
  const cleanExtra = String(extraQuery || '').replace(/^\?/, '');
  if (!cleanExtra) return decodedUrl;
  try {
    const qp = new URLSearchParams(cleanExtra);
    const parsedT = new URL(decodedUrl);
    const seenKeys = new Set<string>();
    qp.forEach((value, key) => {
      if (key === 'm' && value === '1') {
        parsedT.searchParams.set('__lw_mobile', '1');
        return;
      }
      if (key === '__lw_worker' || key === '__lw_worker_mod' || key === '__lw_hls') {
        if (value === '1') parsedT.searchParams.set(key, '1');
        return;
      }
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        parsedT.searchParams.set(key, value);
      } else {
        parsedT.searchParams.append(key, value);
      }
    });
    return parsedT.toString();
  } catch {
    return decodedUrl;
  }
}


