/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { toLinwizeProxyPath } from './browserNavigation';

export type BrowserRenderEngine =
  | 'proxy'
  | 'direct'
  | 'mobile'
  | 'archive'
  | 'reader'
  | 'source';

export interface RenderEngineOption {
  id: BrowserRenderEngine;
  label: string;
  shortLabel: string;
  description: string;
}

export const BROWSER_RENDER_ENGINES: RenderEngineOption[] = [
  {
    id: 'proxy',
    label: 'Linwize Proxy (Full)',
    shortLabel: 'Proxy',
    description: 'Full desktop web proxy with ad shield, cookies, and frame-unlock',
  },
  {
    id: 'direct',
    label: 'Direct Frame',
    shortLabel: 'Direct',
    description: 'Loads directly without proxy (frame-blocked sites auto-use Proxy)',
  },
  {
    id: 'mobile',
    label: 'Mobile Engine',
    shortLabel: 'Mobile',
    description: 'Requests mobile site layout to bypass strict desktop WAFs',
  },
  {
    id: 'archive',
    label: 'Web Archive Snapshot',
    shortLabel: 'Archive',
    description: 'Loads the latest live Wayback Machine snapshot for blocked sites',
  },
  {
    id: 'reader',
    label: 'Reader View',
    shortLabel: 'Reader',
    description: 'Clean distraction-free article extraction',
  },
  {
    id: 'source',
    label: 'Page Source',
    shortLabel: 'Source',
    description: 'Inspect raw HTML response',
  },
];

const DIRECT_FRAME_BLOCKED_ROOTS = [
  'poki.com',
  'poki-gdn.com',
  'poki.io',
  'crazygames.com',
  'coolmathgames.com',
  'itch.io',
  'youtube.com',
  'youtu.be',
  'google.com',
  'tiktok.com',
  'roblox.com',
  'discord.com',
  'reddit.com',
  'github.com',
  'twitch.tv',
  'instagram.com',
  'facebook.com',
  'x.com',
  'twitter.com',
  'chess.com',
  'netflix.com',
  'spotify.com',
  'amazon.com',
  'nytimes.com',
  'stackoverflow.com',
  'linkedin.com',
  'epicgames.com',
  'steampowered.com',
];

/**
 * Returns true if the URL belongs to a site known to send X-Frame-Options: DENY/SAMEORIGIN
 * or restrictive CSP frame-ancestors, which causes Chrome to display "<host> refused to connect."
 * if loaded in a raw unproxied Direct Frame.
 */
export function isDirectFrameBlockedHost(rawUrl: string): boolean {
  try {
    const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    const host = new URL(normalized).hostname.toLowerCase().replace(/\.$/, '');
    return DIRECT_FRAME_BLOCKED_ROOTS.some((root) => host === root || host.endsWith(`.${root}`));
  } catch {
    return false;
  }
}

/**
 * Resolves the effective render engine, automatically protecting frame-blocking websites
 * (such as poki.com and crazygames.com) from ever loading into a raw Direct Frame.
 */
export function resolveSafeRenderEngine(
  cleanUrl: string,
  requestedEngine: BrowserRenderEngine
): { effectiveEngine: BrowserRenderEngine; blockedDirect: boolean } {
  if (requestedEngine === 'direct' && isDirectFrameBlockedHost(cleanUrl)) {
    return { effectiveEngine: 'proxy', blockedDirect: true };
  }
  return { effectiveEngine: requestedEngine, blockedDirect: false };
}

/**
 * Builds the iframe src URL for a given website and render engine mode.
 */
export function buildRenderEngineUrl(
  cleanUrl: string,
  engine: BrowserRenderEngine
): string {
  const normalized = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
  const { effectiveEngine } = resolveSafeRenderEngine(normalized, engine);
  if (effectiveEngine === 'direct') {
    return normalized;
  }
  if (effectiveEngine === 'mobile') {
    const proxied = toLinwizeProxyPath(normalized);
    return proxied.includes('?') ? `${proxied}&__lw_mobile=1` : `${proxied}?__lw_mobile=1`;
  }
  if (effectiveEngine === 'archive') {
    return `/api/site-archive?url=${encodeURIComponent(normalized)}`;
  }
  return toLinwizeProxyPath(normalized);
}

/**
 * Rewrites `<meta http-equiv="refresh" content="0;url=...">` tags so meta-redirects
 * stay inside the Linwize proxy instead of navigating the iframe to a blocked origin.
 */
export function rewriteMetaRefreshTags(
  htmlChunk: string,
  baseUrl: string,
  toProxyPathFn: (raw: string, base: string) => string
): string {
  return htmlChunk.replace(
    /<meta\b([^>]*\bhttp-equiv\s*=\s*["']?refresh["']?[^>]*)>/gi,
    (fullTag, attrs) => {
      const contentMatch = attrs.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (!contentMatch) return fullTag;
      const contentVal = contentMatch[1] ?? contentMatch[2] ?? '';
      const urlMatch = contentVal.match(/(\burl\s*=\s*)(['"]?)([^'";\s]+)\2/i);
      if (!urlMatch) return fullTag;
      const rawTarget = urlMatch[3];
      const rewrittenTarget = toProxyPathFn(rawTarget, baseUrl);
      const nextContent = contentVal.replace(
        /(\burl\s*=\s*)(['"]?)([^'";\s]+)\2/i,
        `$1${rewrittenTarget}`
      );
      return fullTag.replace(contentMatch[0], `content="${nextContent}"`);
    }
  );
}

/**
 * Removes `crossorigin` attributes on proxied resource tags so same-origin proxied
 * scripts, stylesheets, and images never fail anonymous CORS checks, while preserving
 * `crossorigin` on `<link ... as="font">` preloads (which browsers require for @font-face matching).
 */
export function stripCrossoriginAttribute(tag: string): string {
  if (/^<link\b/i.test(tag) && /\bas\s*=\s*(?:"font"|'font'|font\b)/i.test(tag)) {
    return tag;
  }
  return tag.replace(/\s+crossorigin(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/gi, '');
}

/**
 * Extracts a usable HTTPS Wayback Machine snapshot URL from archive.org availability JSON.
 */
export function extractWaybackSnapshotUrl(payload: any): string | null {
  const closest = payload?.archived_snapshots?.closest;
  if (!closest || !closest.available || typeof closest.url !== 'string') {
    return null;
  }
  const raw = closest.url.trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  return raw.replace(/^http:\/\//i, 'https://');
}

export const PLAYABLE_IFRAME_ALLOW_POLICY =
  'accelerometer *; autoplay *; camera; clipboard-read; clipboard-write; display-capture; encrypted-media *; fullscreen *; gamepad *; geolocation; gyroscope *; hid; microphone; midi; picture-in-picture *; screen-wake-lock; storage-access; usb; xr-spatial-tracking';

export const PLAYABLE_IFRAME_SANDBOX_POLICY =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-presentation allow-downloads allow-pointer-lock allow-orientation-lock allow-storage-access-by-user-activation';

/**
 * Identifies paths that are binary, font, media, script, stylesheet, or game-engine
 * assets (Unity/Godot/Emscripten/WASM/WebGL/Audio/3D) so the proxy never treats them
 * as HTML document navigations or anti-bot HTML shells.
 */
export function isLikelyBinaryOrGameAssetPath(pathname: string): boolean {
  const clean = String(pathname || '').split(/[?#]/)[0].toLowerCase();
  if (!clean) return false;
  if (/\/l\/font$/i.test(clean)) return true;
  return /\.(?:woff2?|ttf|otf|eot|png|jpe?g|webp|avif|gif|svg|ico|bmp|mp4|webm|m4v|m4a|m4b|m4r|mp3|ogg|oga|opus|wav|flac|aac|weba|mid|midi|caf|m3u8|ts|mpd|js|mjs|cjs|css|json|map|wasm|unityweb|data|pck|mem|pak|bin|glb|gltf|obj|fbx|dae|ktx2?|dds|basis|swf|br|gz|txt|xml|vtt|srt)(?:\.(?:br|gz))?$/i.test(
    clean
  );
}

/**
 * Normalizes proxied asset Content-Type headers so strict browser APIs like
 * `WebAssembly.instantiateStreaming`, ES modules, AudioContext, and WebGL textures
 * never fail when an upstream CDN serves generic `application/octet-stream` or `text/plain`.
 */
export function isRawPrecompressedResponse(
  pathname: string,
  upstreamContentEncoding: string | null | undefined
): boolean {
  const cleanPath = String(pathname || '').split(/[?#]/)[0].toLowerCase();
  if (!/\.(?:br|gz|unityweb)$/i.test(cleanPath)) return false;
  const enc = String(upstreamContentEncoding || '').trim().toLowerCase();
  // When upstream did NOT set Content-Encoding (br/gzip/deflate), Node's fetch did NOT decompress the stream;
  // the bytes are still raw compressed binary and MUST NOT be decoded as UTF-8 JS or rewritten.
  return !enc || enc === 'identity';
}

export function looksLikeBinaryPayload(bytes: Uint8Array | Buffer): boolean {
  if (!bytes || bytes.length === 0) return false;
  // Gzip magic (1f 8b)
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) return true;
  // WebAssembly magic (\0asm)
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d) return true;
  // PNG / JPEG / GIF / RIFF magic
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // Check for NUL bytes or excessive non-UTF8 control bytes in the first 256 bytes
  const sampleLen = Math.min(bytes.length, 256);
  let nonTextCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0x00) return true;
    if (b < 0x09 || (b > 0x0d && b < 0x20 && b !== 0x1b)) {
      nonTextCount++;
    }
  }
  return sampleLen >= 16 && nonTextCount / sampleLen > 0.12;
}

export function normalizeProxiedContentType(
  pathname: string,
  upstreamContentType: string,
  upstreamContentEncoding?: string | null,
  reqSecFetchDest?: string | null
): string {
  const cleanPath = String(pathname || '').split(/[?#]/)[0].toLowerCase();
  const rawCt = String(upstreamContentType || '').trim();
  const baseCt = rawCt.split(';')[0].trim().toLowerCase();
  const dest = String(reqSecFetchDest || '').trim().toLowerCase();

  // If the file is a pre-compressed .br/.gz/.unityweb asset served WITHOUT Content-Encoding,
  // it is raw compressed binary for Unity/Godot's JS decompressor — preserve binary MIME.
  if (upstreamContentEncoding !== undefined && isRawPrecompressedResponse(cleanPath, upstreamContentEncoding)) {
    return rawCt && baseCt !== 'text/html' ? rawCt : 'application/octet-stream';
  }

  // Strip trailing pre-compression extension (.br / .gz) since Node fetch decompressed transparently
  const effectivePath = cleanPath.replace(/\.(?:br|gz)$/i, '');

  if (effectivePath.endsWith('.wasm')) {
    return 'application/wasm';
  }
  if (/\/l\/font$/i.test(cleanPath) && (!baseCt || baseCt === 'text/html' || baseCt === 'application/octet-stream')) {
    return 'font/woff2';
  }

  const isGenericCt =
    !baseCt ||
    baseCt === 'application/octet-stream' ||
    baseCt === 'binary/octet-stream' ||
    baseCt === 'text/plain';

  if (effectivePath.endsWith('.mjs') || effectivePath.endsWith('.js') || effectivePath.endsWith('.cjs')) {
    if (
      isGenericCt ||
      baseCt === 'application/x-javascript' ||
      baseCt === 'application/json' ||
      (dest === 'script' && baseCt !== 'text/javascript' && baseCt !== 'application/javascript')
    ) {
      return 'application/javascript; charset=utf-8';
    }
  }
  if (effectivePath.endsWith('.css') && isGenericCt) {
    return 'text/css; charset=utf-8';
  }
  if (effectivePath.endsWith('.json') && isGenericCt) {
    return 'application/json; charset=utf-8';
  }
  if (effectivePath.endsWith('.svg') && (isGenericCt || baseCt === 'text/xml')) {
    return 'image/svg+xml; charset=utf-8';
  }
  if (isGenericCt) {
    if (effectivePath.endsWith('.mp3')) return 'audio/mpeg';
    if (effectivePath.endsWith('.ogg') || effectivePath.endsWith('.oga')) return 'audio/ogg';
    if (effectivePath.endsWith('.wav')) return 'audio/wav';
    if (effectivePath.endsWith('.m4a') || effectivePath.endsWith('.m4b') || effectivePath.endsWith('.m4r')) return 'audio/mp4';
    if (effectivePath.endsWith('.aac')) return 'audio/aac';
    if (effectivePath.endsWith('.opus')) return 'audio/opus';
    if (effectivePath.endsWith('.flac')) return 'audio/flac';
    if (effectivePath.endsWith('.weba')) return 'audio/webm';
    if (effectivePath.endsWith('.mid') || effectivePath.endsWith('.midi')) return 'audio/midi';
    if (effectivePath.endsWith('.caf')) return 'audio/x-caf';
    if (effectivePath.endsWith('.mp4') || effectivePath.endsWith('.m4v')) return 'video/mp4';
    if (effectivePath.endsWith('.webm')) return 'video/webm';
    if (effectivePath.endsWith('.glb')) return 'model/gltf-binary';
    if (effectivePath.endsWith('.gltf')) return 'model/gltf+json';
    if (effectivePath.endsWith('.woff2')) return 'font/woff2';
    if (effectivePath.endsWith('.woff')) return 'font/woff';
    if (effectivePath.endsWith('.ttf')) return 'font/ttf';
    if (effectivePath.endsWith('.otf')) return 'font/otf';
    if (effectivePath.endsWith('.webp')) return 'image/webp';
    if (effectivePath.endsWith('.avif')) return 'image/avif';
    if (effectivePath.endsWith('.png')) return 'image/png';
    if (effectivePath.endsWith('.jpg') || effectivePath.endsWith('.jpeg')) return 'image/jpeg';
    if (effectivePath.endsWith('.gif')) return 'image/gif';
    if (effectivePath.endsWith('.vtt')) return 'text/vtt; charset=utf-8';
  }

  return rawCt || 'application/octet-stream';
}

/**
 * Unlocks nested `<iframe ...>` tags inside proxied pages (e.g. HTML5 game portals such as
 * Poki, CrazyGames, itch.io, Coolmath, Scratch) by removing restrictive `sandbox`/`csp`/
 * `credentialless` blockers and ensuring full interactive game permissions (`allow` + `allowfullscreen`).
 */
export function sanitizeNestedIframeTag(
  tag: string,
  finalUrl: string,
  rewriteSrcdocHtml?: (html: string, baseUrl: string) => string
): string {
  if (!/^<iframe\b/i.test(tag) || tag.includes('data-linwize-embed')) {
    return tag;
  }

  let next = tag
    .replace(/\s+sandbox(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/gi, '')
    .replace(/\s+csp\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '')
    .replace(/\s+credentialless(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/gi, '')
    .replace(/\s+referrerpolicy\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '');

  if (rewriteSrcdocHtml && /\bsrcdoc\s*=/i.test(next)) {
    next = next.replace(/\bsrcdoc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_m, dVal, sVal) => {
      const quote = sVal !== undefined ? "'" : '"';
      const raw = (dVal ?? sVal ?? '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;|&#x27;/gi, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
      const rewritten = rewriteSrcdocHtml(raw, finalUrl);
      const escaped =
        quote === '"'
          ? rewritten.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
          : rewritten.replace(/&/g, '&amp;').replace(/'/g, '&#39;');
      return `srcdoc=${quote}${escaped}${quote}`;
    });
  }

  if (/\ballow\s*=/i.test(next)) {
    next = next.replace(
      /\ballow\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi,
      `allow="${PLAYABLE_IFRAME_ALLOW_POLICY}"`
    );
  } else {
    next = next.replace(/(\s*\/?>)$/, ` allow="${PLAYABLE_IFRAME_ALLOW_POLICY}"$1`);
  }

  // Strip redundant legacy allowfullscreen when allow="...fullscreen..." is already set
  next = next.replace(/\s+allowfullscreen(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/gi, '');

  return next;
}

/**
 * Generates a lightweight Web Worker bootstrap prepended to proxied Worker scripts
 * (`?__lw_worker=1`) so `fetch`, `Request`, `XMLHttpRequest`, `WebSocket`, `EventSource`,
 * `WebAssembly.instantiateStreaming`, and classic `importScripts` route cleanly through Linwize.
 */
export function buildWorkerProxyBootstrap(
  upstreamWorkerUrl: string,
  isModuleWorker: boolean
): string {
  const safeBase = JSON.stringify(upstreamWorkerUrl);
  const classicImportScriptsPatch = isModuleWorker
    ? ''
    : `
  if (typeof self.importScripts === 'function') {
    var _origImportScripts = self.importScripts.bind(self);
    self.importScripts = function() {
      var mapped = [];
      for (var i = 0; i < arguments.length; i++) {
        mapped.push(_toProxy(arguments[i]));
      }
      return _origImportScripts.apply(self, mapped);
    };
  }`;

  return `(function(){
  if (self.__APP_WORKER_PATCHED__) return;
  self.__APP_WORKER_PATCHED__ = true;
  var _lwBase = ${safeBase};
  var _xorKey = [0x5a, 0x33, 0x71, 0x1f, 0x6c, 0x2d, 0x4b, 0x77];
  function _b64UrlXor(str) {
    try {
      var bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str) : null;
      if (!bytes) {
        var enc = unescape(encodeURIComponent(str));
        bytes = new Uint8Array(enc.length);
        for (var j = 0; j < enc.length; j++) bytes[j] = enc.charCodeAt(j);
      }
      var bin = '';
      for (var i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i] ^ _xorKey[i % _xorKey.length]);
      }
      return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    } catch (e) {
      return '';
    }
  }
  function _decodeStealthToken(tok) {
    try {
      var b64 = String(tok || '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) ^ _xorKey[i % _xorKey.length];
      return typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(out) : '';
    } catch (e) {
      return '';
    }
  }
  function _extractUrl(v) {
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object') {
      if (typeof v.href === 'string') return v.href;
      if (typeof v.url === 'string') return v.url;
    }
    return '';
  }
  function _resolveUp(raw) {
    var s = String(raw || '').trim();
    if (!s) return s;
    try {
      var loc = self.location;
      var cMatch = s.match(/(?:^|\\/c\\/)([A-Za-z0-9_-]{8,})(?:[/?#].*)?$/);
      if (s.indexOf('/c/') !== -1 && cMatch && cMatch[1]) {
        var dec = _decodeStealthToken(cMatch[1]);
        if (dec && /^https?:\\/\\//i.test(dec)) return dec;
      }
      var parsed = new URL(s, _lwBase);
      if (loc && loc.host && parsed.host === loc.host) {
        if (parsed.pathname.indexOf('/c/') === 0) {
          var seg = parsed.pathname.slice(3).split('/')[0];
          var dec2 = _decodeStealthToken(seg);
          if (dec2 && /^https?:\\/\\//i.test(dec2)) return dec2;
        }
        return new URL(parsed.pathname + parsed.search + parsed.hash, _lwBase).toString();
      }
      return parsed.toString();
    } catch (e) {
      return s;
    }
  }
  function _toProxy(v) {
    var s = _extractUrl(v);
    if (!s) return v;
    var t = s.trim();
    if (
      !t ||
      t.indexOf('/c/') === 0 ||
      t.indexOf('/s/') === 0 ||
      t.indexOf('/w/') === 0 ||
      t.indexOf('/api/') === 0 ||
      /^(?:data|blob|about):/i.test(t)
    ) {
      return v;
    }
    try {
      var loc = self.location;
      if (
        loc &&
        loc.origin &&
        (t.indexOf(loc.origin + '/c/') === 0 ||
          t.indexOf(loc.origin + '/s/') === 0 ||
          t.indexOf(loc.origin + '/api/') === 0)
      ) {
        return v;
      }
      var abs = _resolveUp(t);
      var u = new URL(abs);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return v;
      var hash = u.hash || '';
      var withoutHash = u.toString().slice(0, u.toString().length - hash.length);
      var tok = _b64UrlXor(withoutHash);
      if (!tok) return v;
      return (loc && loc.origin ? loc.origin : '') + '/c/' + tok + hash;
    } catch (e) {
      return v;
    }
  }
  function _toWsProxy(v) {
    var s = _extractUrl(v);
    if (!s || /\\/w\\/[A-Za-z0-9_-]{8,}/.test(s)) return v;
    try {
      var loc = self.location;
      var localProto = loc && loc.protocol === 'https:' ? 'wss:' : 'ws:';
      var localOrigin = localProto + '//' + (loc ? loc.host : '');
      var u;
      if (/^wss?:\\/\\//i.test(s)) u = new URL(s);
      else if (/^https?:\\/\\//i.test(s)) { u = new URL(s); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; }
      else {
        var b = new URL(_lwBase);
        b.protocol = b.protocol === 'https:' ? 'wss:' : 'ws:';
        u = new URL(s, b);
      }
      if (loc && u.host === loc.host) return v;
      var sc = u.protocol === 'ws:' ? 'ws' : 'wss';
      var targetWs = sc + '://' + u.host + u.pathname + u.search;
      var wsTok = _b64UrlXor(targetWs);
      return wsTok ? localOrigin + '/w/' + wsTok : v;
    } catch (e) {
      return v;
    }
  }
  if (typeof self.fetch === 'function') {
    var _origFetch = self.fetch.bind(self);
    self.fetch = function(input, init) {
      try {
        if (typeof input === 'string' || (input && typeof input === 'object' && typeof input.href === 'string')) {
          return _origFetch(_toProxy(input), init);
        }
        if (input && typeof input.url === 'string' && input.url.indexOf('/c/') === -1 && input.url.indexOf('/s/') === -1) {
          var mapped = _toProxy(input.url);
          if (mapped !== input.url && typeof self.Request === 'function') {
            return _origFetch(new self.Request(mapped, input), init);
          }
        }
      } catch (e) {}
      return _origFetch(input, init);
    };
  }
  if (typeof self.XMLHttpRequest === 'function') {
    var _origOpen = self.XMLHttpRequest.prototype.open;
    self.XMLHttpRequest.prototype.open = function(method, url) {
      var args = Array.prototype.slice.call(arguments);
      var uStr = _extractUrl(url);
      if (uStr) args[1] = _toProxy(uStr);
      return _origOpen.apply(this, args);
    };
  }
  if (typeof self.WebSocket === 'function') {
    var _OrigWS = self.WebSocket;
    var _ProxiedWS = function(url, protocols) {
      var mapped = _toWsProxy(url);
      return protocols !== undefined ? new _OrigWS(mapped, protocols) : new _OrigWS(mapped);
    };
    _ProxiedWS.prototype = _OrigWS.prototype;
    _ProxiedWS.CONNECTING = _OrigWS.CONNECTING;
    _ProxiedWS.OPEN = _OrigWS.OPEN;
    _ProxiedWS.CLOSING = _OrigWS.CLOSING;
    _ProxiedWS.CLOSED = _OrigWS.CLOSED;
    self.WebSocket = _ProxiedWS;
  }
  if (typeof self.WebAssembly === 'object' && self.WebAssembly) {
    if (typeof self.WebAssembly.instantiateStreaming === 'function') {
      var _origInstStream = self.WebAssembly.instantiateStreaming.bind(self.WebAssembly);
      self.WebAssembly.instantiateStreaming = function(source, importObject) {
        return Promise.resolve(source).then(function(resp) {
          var clone = resp && typeof resp.clone === 'function' ? resp.clone() : null;
          return _origInstStream(Promise.resolve(resp), importObject).catch(function(err) {
            var fallbackResp = clone || resp;
            if (fallbackResp && typeof fallbackResp.arrayBuffer === 'function') {
              return fallbackResp.arrayBuffer().then(function(buf) {
                return self.WebAssembly.instantiate(buf, importObject);
              });
            }
            throw err;
          });
        });
      };
    }
    if (typeof self.WebAssembly.compileStreaming === 'function') {
      var _origCompStream = self.WebAssembly.compileStreaming.bind(self.WebAssembly);
      self.WebAssembly.compileStreaming = function(source) {
        return Promise.resolve(source).then(function(resp) {
          var clone = resp && typeof resp.clone === 'function' ? resp.clone() : null;
          return _origCompStream(Promise.resolve(resp)).catch(function(err) {
            var fallbackResp = clone || resp;
            if (fallbackResp && typeof fallbackResp.arrayBuffer === 'function') {
              return fallbackResp.arrayBuffer().then(function(buf) {
                return self.WebAssembly.compile(buf);
              });
            }
            throw err;
          });
        });
      };
    }
  }${classicImportScriptsPatch}
})();\n`;
}

/**
 * Parses DuckDuckGo Lite HTML search results as a fast fallback when DDG HTML/Bing rate-limit.
 */
export function parseDuckDuckGoLiteResults(
  html: string,
  limit = 12
): Array<{ title: string; url: string; displayUrl: string; snippet: string; source: string }> {
  const out: Array<{ title: string; url: string; displayUrl: string; snippet: string; source: string }> = [];
  if (!html) return out;

  const linkRegex = /<a\b([^>]*\bclass=['"][^'"]*result-link[^'"]*['"][^>]*)>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<td[^>]+class=['"][^'"]*result-snippet[^'"]*['"][^>]*>([\s\S]*?)<\/td>/gi;

  const snippets: string[] = [];
  let sm: RegExpExecArray | null;
  while ((sm = snippetRegex.exec(html)) !== null) {
    snippets.push(
      sm[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;|&#x27;/gi, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim()
    );
  }

  let idx = 0;
  let lm: RegExpExecArray | null;
  while ((lm = linkRegex.exec(html)) !== null && out.length < limit) {
    const attrs = lm[1] || '';
    const hrefMatch = attrs.match(/\bhref=['"]([^'"]+)['"]/i);
    if (!hrefMatch?.[1]) {
      idx++;
      continue;
    }
    let href = hrefMatch[1]
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .trim();
    if (href.includes('uddg=')) {
      const extracted = href.split('uddg=')[1]?.split('&')[0];
      if (extracted) {
        try {
          href = decodeURIComponent(extracted);
        } catch {}
      }
    } else if (href.startsWith('//')) {
      href = 'https:' + href;
    }
    const title = lm[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;|&#x27;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
    const snippet = snippets[idx] || '';
    idx++;

    if (!/^https?:\/\//i.test(href) || !title) continue;
    let displayUrl = href;
    try {
      const u = new URL(href);
      displayUrl = `${u.hostname.replace(/^www\./, '')}${u.pathname !== '/' ? u.pathname.slice(0, 44) : ''}`;
    } catch {}
    out.push({ title, url: href, displayUrl, snippet, source: 'DuckDuckGo' });
  }

  return out;
}

const FALLBACK_FAVICON_PALETTE = [
  '#1a73e8',
  '#0f9d58',
  '#d93025',
  '#9334e6',
  '#007b83',
  '#e37400',
  '#3c4043',
  '#185abc',
];

/**
 * Generates a crisp, XSS-safe fallback SVG favicon for domains that have no upstream icon
 * so `/api/favicon` never returns noisy HTTP 404 console errors.
 */
export function buildFallbackFaviconSvg(rawDomain: string): string {
  const cleanHost = String(rawDomain || '')
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
  let hash = 0;
  for (let i = 0; i < cleanHost.length; i++) {
    hash = ((hash << 5) - hash + cleanHost.charCodeAt(i)) | 0;
  }
  const color = FALLBACK_FAVICON_PALETTE[Math.abs(hash) % FALLBACK_FAVICON_PALETTE.length];
  const initialMatch = cleanHost.match(/[a-z0-9]/i);
  const letter = initialMatch ? initialMatch[0].toUpperCase() : 'W';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${color}"/><text x="16" y="21.5" text-anchor="middle" fill="#ffffff" font-family="Segoe UI,system-ui,-apple-system,sans-serif" font-size="16" font-weight="700">${letter}</text></svg>`;
}

const ORIGIN_LEAK_QUERY_KEYS = new Set([
  'pageurl',
  'page_url',
  'url',
  'ref',
  'referer',
  'referrer',
  'origin',
  'location',
  'href',
  'site',
  'domain',
  'parent',
  'host',
]);

/**
 * Replaces accidental local proxy origin leaks (e.g. `?pageUrl=http://localhost:3000/...`)
 * in outbound API/script URLs with the real upstream page URL/origin so third-party endpoints
 * never reject requests with HTTP 400.
 */
export function sanitizeProxyQueryOriginLeak(
  rawUrl: string,
  localOrigin: string,
  upstreamPageUrl: string
): string {
  if (!rawUrl || !localOrigin || !upstreamPageUrl) return rawUrl;
  if (!rawUrl.includes('?')) return rawUrl;
  try {
    const localParsed = new URL(localOrigin);
    const upstreamParsed = new URL(upstreamPageUrl);
    const parsed = new URL(rawUrl, upstreamParsed.toString());
    let mutated = false;
    parsed.searchParams.forEach((val, key) => {
      if (!ORIGIN_LEAK_QUERY_KEYS.has(key.toLowerCase())) return;
      if (val === localParsed.origin || val === `${localParsed.origin}/`) {
        parsed.searchParams.set(key, key.toLowerCase() === 'origin' ? upstreamParsed.origin : upstreamParsed.toString());
        mutated = true;
      } else if (val.startsWith(`${localParsed.origin}/proxy/`)) {
        const match = val.slice(localParsed.origin.length).match(/^\/proxy\/(https?)\/(.+)$/i);
        if (match) {
          parsed.searchParams.set(key, `${match[1].toLowerCase()}://${match[2]}`);
          mutated = true;
        }
      } else if (val.startsWith(`${localParsed.origin}/`)) {
        const tail = val.slice(localParsed.origin.length);
        parsed.searchParams.set(key, `${upstreamParsed.origin}${tail}`);
        mutated = true;
      } else if (val === localParsed.host || val === localParsed.hostname) {
        parsed.searchParams.set(key, upstreamParsed.hostname);
        mutated = true;
      }
    });
    return mutated ? parsed.toString() : rawUrl;
  } catch {
    return rawUrl;
  }
}

function isAlreadyProxiedOrInternalSpecifier(spec: string): boolean {
  if (!spec || spec === '/' || spec === './' || spec === '../') return true;
  if (spec.startsWith('/c/') || spec.startsWith('/proxy/') || spec.startsWith('/api/')) return true;
  return false;
}

/**
 * Safely rewrites unambiguous absolute (`https://...`, `//...`), relative (`./...`, `../...`),
 * and root-relative (`/...`) ES module specifiers (`import ... from "..."`, `export ... from "..."`,
 * bare `import "..."`, and dynamic `import("...")`) through the Linwize proxy in strictly O(N)
 * linear time (zero regex backtracking on multi-MB minified bundles).
 */
export function rewriteJsModuleImports(
  code: string,
  scriptUrl: string,
  toProxyPathFn: (raw: string, base: string) => string
): string {
  if (!code || (!code.includes('import') && !code.includes('export'))) {
    return code;
  }
  if (!code.includes('"') && !code.includes("'")) {
    return code;
  }

  // 1. Anchor directly on `from "..."` / `from '...'` and validate preceding import/export clause (O(N), zero backtracking)
  let out = code.replace(
    /\bfrom\s*(["'])((?:https?:\/\/|\/\/|\.\.?\/|\/)[^"'\s]+)\1/g,
    (match, quote: string, spec: string, offset: number, full: string) => {
      if (isAlreadyProxiedOrInternalSpecifier(spec)) return match;
      const lookbackStart = Math.max(0, offset - 260);
      const snippet = full.slice(lookbackStart, offset);
      // Locate the closest statement-starting `import` or `export` keyword in the lookback window
      const stmtRegex = /(?:^|[;}\n\r])\s*(?:import|export)\b/g;
      let lastStmtIdx = -1;
      let m: RegExpExecArray | null;
      while ((m = stmtRegex.exec(snippet)) !== null) {
        lastStmtIdx = m.index;
      }
      if (lastStmtIdx === -1) {
        return match;
      }
      const clause = snippet.slice(lastStmtIdx);
      // Valid import/export-from clauses never contain assignments, calls, colons, or quotes
      if (/[=()[\]:"'`]/.test(clause)) {
        return match;
      }
      const rewritten = toProxyPathFn(spec, scriptUrl);
      return rewritten === spec ? match : `from ${quote}${rewritten}${quote}`;
    }
  );

  // 2. Bare side-effect imports: `import "./chunk.js"` / `import"./chunk.js"` and dynamic `import("./chunk.js")`
  out = out.replace(
    /\bimport(\s*\(\s*|\s*)(["'])((?:https?:\/\/|\/\/|\.\.?\/|\/)[^"'\s]+)\2/g,
    (match, sep: string, quote: string, spec: string, offset: number, full: string) => {
      if (isAlreadyProxiedOrInternalSpecifier(spec)) return match;
      // Avoid matching property access like `foo.import(...)` or text inside string literals
      if (offset > 0) {
        const prevCh = full.charAt(offset - 1);
        if (prevCh === '.' || prevCh === '"' || prevCh === "'" || prevCh === '`' || prevCh === '\\') {
          return match;
        }
      }
      const rewritten = toProxyPathFn(spec, scriptUrl);
      return rewritten === spec ? match : `import${sep}${quote}${rewritten}${quote}`;
    }
  );

  // 3. Vite / Rollup / Webpack `new URL("./chunk.js", import.meta.url)` relative asset/worker constructors
  if (out.includes('import.meta.url')) {
    out = out.replace(
      /\bnew\s+URL\(\s*(["'])((?:\.\.?\/|\/)[^"'\s]+)\1\s*,\s*import\.meta\.url\s*\)/g,
      (match, quote: string, spec: string) => {
        if (isAlreadyProxiedOrInternalSpecifier(spec)) return match;
        const rewritten = toProxyPathFn(spec, scriptUrl);
        return rewritten === spec ? match : `new URL(${quote}${rewritten}${quote}, location.origin)`;
      }
    );
  }

  return out;
}

/**
 * Builds a deterministic namespace prefix for isolating a proxied website's
 * `localStorage` or `sessionStorage` from the host OS and from other websites.
 */
export function buildIsolatedStoragePrefix(
  upstreamUrl: string,
  kind: 'local' | 'session' = 'local'
): string {
  try {
    const origin = new URL(upstreamUrl).origin.toLowerCase();
    return `__lw_${kind === 'session' ? 'ss' : 'ls'}__${origin}__`;
  } catch {
    return `__lw_${kind === 'session' ? 'ss' : 'ls'}__default__`;
  }
}

const HOP_BY_HOP_AND_HOST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'cookie',
  'accept-encoding',
  'origin',
  'referer',
  'forwarded',
  'via',
  'x-real-ip',
  'x-cloud-trace-context',
  'traceparent',
  'tracestate',
  'cdn-loop',
  'true-client-ip',
  'user-agent',
  'accept',
  'accept-language',
  'range',
  'if-range',
  'content-type',
  'priority',
  'dnt',
  'upgrade-insecure-requests',
]);

/**
 * Resolves the appropriate `Origin` header for an upstream API/CORS request.
 * When a page on `www.twitch.tv` calls `gql.twitch.tv` (same registrable site),
 * real browsers send `Origin: https://www.twitch.tv` rather than `https://gql.twitch.tv`.
 */
export function resolveUpstreamOriginHeader(
  targetUrl: string,
  pageContextUrl?: string
): string {
  try {
    const target = new URL(targetUrl);
    const targetHost = target.hostname.toLowerCase();
    if (
      targetHost === 'jnn-pa.googleapis.com' ||
      targetHost === 'googlevideo.com' ||
      targetHost.endsWith('.googlevideo.com')
    ) {
      if (pageContextUrl) {
        try {
          const page = new URL(pageContextUrl);
          if (/(?:^|\.)(?:youtube\.com|youtube-nocookie\.com)$/i.test(page.hostname)) {
            return page.origin;
          }
        } catch {}
      }
      return 'https://www.youtube.com';
    }
    if (pageContextUrl) {
      const page = new URL(pageContextUrl);
      const isLocalPreview =
        page.hostname === 'localhost' ||
        page.hostname === '127.0.0.1' ||
        page.hostname.endsWith('.run.app');
      if (!isLocalPreview && (page.protocol === 'http:' || page.protocol === 'https:')) {
        const targetParts = targetHost.split('.');
        const pageParts = page.hostname.toLowerCase().split('.');
        const targetRoot = targetParts.slice(-2).join('.');
        const pageRoot = pageParts.slice(-2).join('.');
        if (targetRoot && targetRoot === pageRoot) {
          return page.origin;
        }
      }
    }
    return target.origin;
  } catch {
    return '';
  }
}

/**
 * Filters incoming client request headers for forwarding to an upstream website using
 * a strict hop-by-hop + host-identity denylist so custom API headers (e.g. Twitch `Client-Id`,
 * `Client-Version`, `Client-Integrity`, `X-Device-Id`, `Authorization`, `X-CSRF-Token`,
 * `Apollo-*`) pass through while never leaking host cookies or reverse-proxy headers.
 */
export function filterForwardableProxyHeaders(
  reqHeaders: Record<string, string | string[] | undefined>,
  targetUrl: string,
  pageContextUrl?: string
): Record<string, string> {
  const forwarded: Record<string, string> = {};
  const resolvedOrigin = resolveUpstreamOriginHeader(targetUrl, pageContextUrl);

  for (const [rawKey, rawVal] of Object.entries(reqHeaders)) {
    if (typeof rawVal !== 'string' || !rawVal) continue;
    const lower = rawKey.toLowerCase();
    if (
      HOP_BY_HOP_AND_HOST_HEADERS.has(lower) ||
      lower.startsWith('sec-fetch-') ||
      lower.startsWith('sec-ch-') ||
      lower.startsWith('x-forwarded-') ||
      lower.startsWith('cf-') ||
      lower.startsWith('x-linwize-') ||
      lower.startsWith('x-app-doc-')
    ) {
      continue;
    }
    if (lower === 'x-origin') {
      forwarded['x-origin'] = rawVal.includes('youtube') ? rawVal : resolvedOrigin || rawVal;
      continue;
    }
    forwarded[rawKey] = rawVal;
  }

  if (typeof reqHeaders['origin'] === 'string' && resolvedOrigin) {
    forwarded['Origin'] = resolvedOrigin;
  }

  return forwarded;
}

/**
 * Returns true if a 200 OK proxied static asset (JS/CSS/font/image/WASM) is safe to cache
 * in memory across requests without ever caching private, authenticated, or HTML payloads.
 */
export function isCacheableStaticAsset(
  urlStr: string,
  contentType: string,
  cacheControl = '',
  hasSetCookie = false
): boolean {
  if (hasSetCookie) return false;
  const cc = String(cacheControl || '').toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) return false;
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (ct.includes('html') || ct.includes('json') || ct.includes('event-stream')) return false;

  try {
    const u = new URL(urlStr);
    const p = u.pathname.toLowerCase();
    if (
      /\.(?:css|js|mjs|woff2?|ttf|otf|svg|png|jpe?g|webp|avif|gif|ico|wasm)(?:\.(?:br|gz))?$/.test(p)
    ) {
      return true;
    }
    if (
      ct.startsWith('font/') ||
      ct.startsWith('image/') ||
      ct === 'text/css' ||
      ct === 'application/wasm'
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Builds the `Set-Cookie` header for `__linwize_origin` so third-party preview iframes
 * over HTTPS (e.g. Cloud Run inside AI Studio) retain the origin cookie via
 * `SameSite=None; Secure; Partitioned; HttpOnly`, while plain local HTTP keeps `SameSite=Lax; HttpOnly`.
 */
export function buildOriginCookieHeader(originValue: string, isHttps: boolean): string {
  const encoded = encodeURIComponent(originValue);
  if (isHttps) {
    return `__app_ctx=${encoded}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  return `__app_ctx=${encoded}; Path=/; HttpOnly; SameSite=Lax`;
}

/**
 * Returns true if a path points to a common web audio asset so the proxy can preserve
 * streaming range headers and accurate audio MIME types.
 */
export function isAudioMediaPath(pathname: string): boolean {
  const clean = String(pathname || '').split(/[?#]/)[0].toLowerCase().replace(/\.(?:br|gz)$/i, '');
  return /\.(?:mp3|ogg|oga|opus|wav|flac|aac|m4a|m4b|m4r|weba|mid|midi|caf)$/.test(clean);
}

/**
 * Computes effective HTMLMediaElement / Web Audio gain by combining a website's own intended
 * volume (0..1) and muted state with the Windows 11 master volume (0..100) and Chrome tab mute toggle,
 * without ever clobbering a website's intentional background muted video or lower SFX volume.
 */
export function computeEffectiveMediaVolume(
  siteVolume: number,
  systemVolumePercent: number,
  isTabMuted: boolean,
  siteMuted = false
): { volume: number; muted: boolean } {
  const safeSiteVol =
    typeof siteVolume === 'number' && Number.isFinite(siteVolume)
      ? Math.max(0, Math.min(1, siteVolume))
      : 1;
  const safeSysPercent =
    typeof systemVolumePercent === 'number' && Number.isFinite(systemVolumePercent)
      ? Math.max(0, Math.min(100, systemVolumePercent))
      : 100;
  const muted = Boolean(isTabMuted || siteMuted || safeSysPercent <= 0);
  const scaled = Math.max(0, Math.min(1, safeSiteVol * (safeSysPercent / 100)));
  return {
    volume: muted ? 0 : Math.round(scaled * 1000) / 1000,
    muted,
  };
}

/**
 * Parses upstream HTTP response headers to determine whether the site forbids cross-origin
 * direct iframe embedding (via X-Frame-Options or CSP frame-ancestors).
 */
export function isResponseFrameBlocked(headers: {
  xFrameOptions?: string | null;
  contentSecurityPolicy?: string | null;
}): boolean {
  const xfo = String(headers.xFrameOptions || '').trim().toUpperCase();
  if (xfo && (xfo.includes('DENY') || xfo.includes('SAMEORIGIN') || xfo.includes('ALLOW-FROM'))) {
    return true;
  }
  const csp = String(headers.contentSecurityPolicy || '');
  if (csp) {
    const directives = csp.split(';');
    for (const rawDir of directives) {
      const dir = rawDir.trim();
      if (!/^frame-ancestors\b/i.test(dir)) continue;
      const tokens = dir
        .replace(/^frame-ancestors\b/i, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      if (tokens.length === 0) return true;
      const allowsAny = tokens.some((tok) => tok === '*' || tok.toLowerCase() === 'https:' || tok.toLowerCase() === 'http:');
      if (!allowsAny) return true;
    }
  }
  return false;
}

/**
 * Decides whether a Chromium Navigation API `navigate` event inside a proxied frame must be
 * intercepted and rerouted through the Linwize proxy. Critically, cross-origin navigations
 * (such as game sitelock `location.replace('https://poki.com/...')` or `location.href = 'https://www.crazygames.com/...'`)
 * have `ev.canIntercept === false` but `ev.cancelable === true` — they MUST be intercepted so
 * the iframe never escapes `/proxy/` and triggers "<host> refused to connect.".
 */
export function shouldInterceptProxyNavigation(params: {
  destUrl: string;
  localOrigin: string;
  currentProxyUrl: string;
  navigationType: string;
  isInsideHistoryHook: boolean;
  cancelable: boolean;
  hashChange: boolean;
  downloadRequest: boolean;
}): { intercept: boolean; isCrossOriginEscape: boolean } {
  const {
    destUrl,
    localOrigin,
    navigationType,
    isInsideHistoryHook,
    cancelable,
    hashChange,
    downloadRequest,
  } = params;

  if (isInsideHistoryHook || !cancelable || hashChange || downloadRequest || !destUrl) {
    return { intercept: false, isCrossOriginEscape: false };
  }

  let parsedDest: URL;
  try {
    parsedDest = new URL(destUrl, localOrigin || 'http://localhost');
  } catch {
    return { intercept: false, isCrossOriginEscape: false };
  }

  if (parsedDest.protocol !== 'http:' && parsedDest.protocol !== 'https:') {
    return { intercept: false, isCrossOriginEscape: false };
  }

  const normalizedLocalOrigin = String(localOrigin || '').toLowerCase();
  const isCrossOrigin =
    Boolean(normalizedLocalOrigin) && parsedDest.origin.toLowerCase() !== normalizedLocalOrigin;

  if (isCrossOrigin) {
    return { intercept: true, isCrossOriginEscape: true };
  }

  // Same-origin navigation: already routed through /c/, /s/, /proxy/, or /api/
  if (
    parsedDest.pathname.startsWith('/c/') ||
    parsedDest.pathname.startsWith('/s/') ||
    parsedDest.pathname.startsWith('/proxy/') ||
    parsedDest.pathname.startsWith('/api/')
  ) {
    return { intercept: false, isCrossOriginEscape: false };
  }

  if (navigationType === 'reload') {
    return { intercept: false, isCrossOriginEscape: false };
  }

  return { intercept: true, isCrossOriginEscape: false };
}

interface SearchCandidateLike {
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
}

const OFFICIAL_SEARCH_DOMAIN_RULES: Array<{ pattern: RegExp; preferredRoot: string; officialUrl: string }> = [
  { pattern: /\bpoki(?:\.com|\s+games?)?\b/i, preferredRoot: 'poki.com', officialUrl: 'https://poki.com' },
  { pattern: /\bcrazy\s*games?(?:\.com)?\b/i, preferredRoot: 'crazygames.com', officialUrl: 'https://www.crazygames.com' },
  { pattern: /\bcool\s*math(?:\s*games?)?(?:\.com)?\b/i, preferredRoot: 'coolmathgames.com', officialUrl: 'https://www.coolmathgames.com' },
  { pattern: /\bitch(?:\.io)?\b/i, preferredRoot: 'itch.io', officialUrl: 'https://itch.io/games/html5' },
  { pattern: /\bscratch(?:\.mit\.edu)?\b/i, preferredRoot: 'scratch.mit.edu', officialUrl: 'https://scratch.mit.edu/explore/projects/games' },
  { pattern: /\blichess(?:\.org)?\b/i, preferredRoot: 'lichess.org', officialUrl: 'https://lichess.org' },
];

function normalizeSearchResultUrlKey(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const pathname = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    return `${host}${pathname}${parsed.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function urlMatchesPreferredRoot(rawUrl: string, preferredRoot: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
    return host === preferredRoot || host.endsWith(`.${preferredRoot}`);
  } catch {
    return false;
  }
}

/**
 * Merges live search results and curated topic results while promoting verified official
 * portal domains (e.g., poki.com for "poki", crazygames.com for "crazy games") to #1 ahead
 * of third-party mirror domains like poki.to or crazygames.game.
 */
export function prioritizeOfficialSearchResults<T extends SearchCandidateLike>(
  query: string,
  liveResults: T[],
  topicResults: T[],
  maxCount = 12
): { results: T[]; officialUrl: string } {
  const q = String(query || '').trim();
  const matchedRule = OFFICIAL_SEARCH_DOMAIN_RULES.find((rule) => rule.pattern.test(q));

  const promoted: T[] = [];
  const rest: T[] = [];

  if (matchedRule) {
    // Prefer curated official card first (guaranteed exact official domain), then live results on the same official root
    for (const item of topicResults) {
      if (urlMatchesPreferredRoot(item.url, matchedRule.preferredRoot)) {
        promoted.push(item);
      }
    }
    for (const item of liveResults) {
      if (urlMatchesPreferredRoot(item.url, matchedRule.preferredRoot)) {
        promoted.push(item);
      } else {
        rest.push(item);
      }
    }
    for (const item of topicResults) {
      if (!urlMatchesPreferredRoot(item.url, matchedRule.preferredRoot)) {
        rest.push(item);
      }
    }
  } else {
    rest.push(...liveResults, ...topicResults);
  }

  const merged: T[] = [];
  const seen = new Set<string>();
  for (const candidate of [...promoted, ...rest]) {
    const key = normalizeSearchResultUrlKey(candidate.url);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(candidate);
    if (merged.length >= maxCount) break;
  }

  const officialUrl =
    matchedRule?.officialUrl ||
    merged.find((r) => !r.url.includes('wikipedia.org'))?.url ||
    '';

  return { results: merged, officialUrl };
}

function isPublicOriginString(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (a === 127 || a === 10 || a === 0) return false;
      if (a === 169 && b === 254) return false;
      if (a === 192 && b === 168) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
    }
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Extracts and resolves the first active `<base href="...">` URL in an HTML document
 * (ignoring comments, `<script>`, and `<style>` blocks) before `<base>` tags are stripped
 * by the proxy rewriter. Prevents 404 asset cascades on Coolmath Games and other HTML5 games
 * that load engine assets relative to a CDN base path.
 */
export function extractHtmlBaseUrl(html: string, documentUrl: string): string {
  if (!html || !documentUrl) return documentUrl;
  const stripped = html.replace(
    /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi,
    ''
  );
  const baseTagRegex = /<base\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = baseTagRegex.exec(stripped)) !== null) {
    const attrs = match[1] || '';
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    if (!hrefMatch) continue;
    const rawHref = (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .trim();
    if (!rawHref) continue;
    try {
      const resolved = new URL(rawHref, documentUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        return resolved.toString();
      }
    } catch {
      // Ignore malformed base href and fall back
    }
  }
  return documentUrl;
}

/**
 * Returns true for Google IMA HTML5 SDK loader URLs (`imasdk.googleapis.com/js/sdkloader/ima3.js`),
 * which throw a domain-verification error when proxied and otherwise freeze ad-gated HTML5 games.
 */
export function isGoogleImaSdkUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.hostname.toLowerCase() === 'imasdk.googleapis.com' &&
      /^\/js\/sdkloader\/ima3(?:_debug)?\.js$/i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

/**
 * Returns a standards-compatible Google IMA SDK shim (`window.google.ima`) that cleanly
 * signals VAST empty / no-ad availability on `adsLoader.requestAds()`, allowing ad-gated
 * HTML5 games (Coolmath, Poki, GameDistribution, Y8, GameMonetize, etc.) to boot straight
 * into gameplay without hanging on broken cross-domain ad scripts.
 */
export function buildGoogleImaCompatShim(): string {
  return `(function(global){
  global.google = global.google || {};
  var noop = function(){};
  function EventTargetLike(){ this._listeners = {}; }
  EventTargetLike.prototype.addEventListener = function(type, cb){
    if (!type || typeof cb !== 'function') return;
    if (!this._listeners[type]) this._listeners[type] = [];
    if (this._listeners[type].indexOf(cb) === -1) this._listeners[type].push(cb);
  };
  EventTargetLike.prototype.removeEventListener = function(type, cb){
    var list = this._listeners[type];
    if (!list) return;
    var idx = list.indexOf(cb);
    if (idx !== -1) list.splice(idx, 1);
  };
  EventTargetLike.prototype._dispatch = function(type, evt){
    var list = (this._listeners[type] || []).slice();
    for (var i = 0; i < list.length; i++){
      try { list[i](evt); } catch (e) {}
    }
  };

  function AdError(msg, code, type){
    this._msg = msg || 'No ads available';
    this._code = typeof code === 'number' ? code : 1009;
    this._type = type || 'adLoadError';
  }
  AdError.ErrorCode = {
    VAST_EMPTY_RESPONSE: 1009,
    VAST_LOAD_TIMEOUT: 301,
    UNKNOWN_ERROR: 900
  };
  AdError.Type = { AD_LOAD: 'adLoadError', AD_PLAY: 'adPlayError' };
  AdError.prototype.getErrorCode = function(){ return this._code; };
  AdError.prototype.getVastErrorCode = function(){ return this._code; };
  AdError.prototype.getMessage = function(){ return this._msg; };
  AdError.prototype.getType = function(){ return this._type; };
  AdError.prototype.getInnerError = function(){ return null; };
  AdError.prototype.toString = function(){ return 'AdError ' + this._code + ': ' + this._msg; };

  function AdErrorEvent(err, ctx){
    this.type = AdErrorEvent.Type.AD_ERROR;
    this._err = err || new AdError();
    this._ctx = ctx || null;
  }
  AdErrorEvent.Type = { AD_ERROR: 'adError' };
  AdErrorEvent.prototype.getError = function(){ return this._err; };
  AdErrorEvent.prototype.getUserRequestContext = function(){ return this._ctx; };

  function AdEvent(type){
    this.type = type;
  }
  AdEvent.Type = {
    AD_BREAK_READY: 'adBreakReady',
    AD_BUFFERING: 'adBuffering',
    AD_METADATA: 'adMetadata',
    AD_PROGRESS: 'adProgress',
    ALL_ADS_COMPLETED: 'allAdsCompleted',
    CLICK: 'click',
    COMPLETE: 'complete',
    CONTENT_PAUSE_REQUESTED: 'contentPauseRequested',
    CONTENT_RESUME_REQUESTED: 'contentResumeRequested',
    DURATION_CHANGE: 'durationChange',
    FIRST_QUARTILE: 'firstQuartile',
    IMPRESSION: 'impression',
    INTERACTION: 'interaction',
    LINEAR_CHANGED: 'linearChanged',
    LOADED: 'loaded',
    LOG: 'log',
    MIDPOINT: 'midpoint',
    PAUSED: 'paused',
    RESUMED: 'resumed',
    SKIPPABLE_STATE_CHANGED: 'skippableStateChanged',
    SKIPPED: 'skipped',
    STARTED: 'start',
    THIRD_QUARTILE: 'thirdQuartile',
    USER_CLOSE: 'userClose',
    VIDEO_CLICKED: 'videoClicked',
    VIDEO_ICON_CLICKED: 'videoIconClicked',
    VIEWABLE_IMPRESSION: 'viewable_impression',
    VOLUME_CHANGED: 'volumeChanged',
    VOLUME_MUTED: 'volumeMuted'
  };
  AdEvent.prototype.getAd = function(){ return null; };
  AdEvent.prototype.getAdData = function(){ return {}; };

  function AdsManager(){
    EventTargetLike.call(this);
    this._volume = 1;
  }
  AdsManager.prototype = Object.create(EventTargetLike.prototype);
  AdsManager.prototype.constructor = AdsManager;
  AdsManager.prototype.init = noop;
  AdsManager.prototype.start = function(){
    var self = this;
    setTimeout(function(){
      self._dispatch(AdEvent.Type.CONTENT_RESUME_REQUESTED, new AdEvent(AdEvent.Type.CONTENT_RESUME_REQUESTED));
      self._dispatch(AdEvent.Type.ALL_ADS_COMPLETED, new AdEvent(AdEvent.Type.ALL_ADS_COMPLETED));
    }, 10);
  };
  AdsManager.prototype.pause = noop;
  AdsManager.prototype.resume = noop;
  AdsManager.prototype.skip = noop;
  AdsManager.prototype.stop = noop;
  AdsManager.prototype.destroy = noop;
  AdsManager.prototype.resize = noop;
  AdsManager.prototype.collapse = noop;
  AdsManager.prototype.discardAdBreak = noop;
  AdsManager.prototype.setVolume = function(v){ this._volume = Number(v) || 0; };
  AdsManager.prototype.getVolume = function(){ return this._volume; };
  AdsManager.prototype.getRemainingTime = function(){ return 0; };
  AdsManager.prototype.getCuePoints = function(){ return []; };
  AdsManager.prototype.isCustomClickTrackingUsed = function(){ return false; };
  AdsManager.prototype.isCustomPlaybackUsed = function(){ return false; };

  function AdsManagerLoadedEvent(ctx){
    this.type = AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED;
    this._ctx = ctx || null;
  }
  AdsManagerLoadedEvent.Type = { ADS_MANAGER_LOADED: 'adsManagerLoaded' };
  AdsManagerLoadedEvent.prototype.getAdsManager = function(){ return new AdsManager(); };
  AdsManagerLoadedEvent.prototype.getUserRequestContext = function(){ return this._ctx; };

  function AdsRenderingSettings(){
    this.restoreCustomPlaybackStateOnAdBreakComplete = true;
    this.enablePreloading = false;
    this.uiElements = [];
    this.loadVideoTimeout = -1;
    this.bitrate = -1;
    this.mimeTypes = null;
    this.useStyledLinearAds = false;
    this.useStyledNonLinearAds = false;
  }

  function ImaSdkSettings(){
    this._locale = 'en';
    this._vpaidMode = 1;
    this._autoPlayAdBreaks = true;
  }
  ImaSdkSettings.VpaidMode = { DISABLED: 0, ENABLED: 1, INSECURE: 2 };
  ImaSdkSettings.CompanionBackfillMode = { ALWAYS: 'always', ON_MASTER_AD: 'on_master_ad' };
  ImaSdkSettings.prototype.getLocale = function(){ return this._locale; };
  ImaSdkSettings.prototype.setLocale = function(l){ this._locale = String(l || 'en'); };
  ImaSdkSettings.prototype.setPlayerType = noop;
  ImaSdkSettings.prototype.setPlayerVersion = noop;
  ImaSdkSettings.prototype.setVpaidMode = function(m){ this._vpaidMode = m; };
  ImaSdkSettings.prototype.getVpaidMode = function(){ return this._vpaidMode; };
  ImaSdkSettings.prototype.setAutoPlayAdBreaks = function(v){ this._autoPlayAdBreaks = Boolean(v); };
  ImaSdkSettings.prototype.setDisableCustomPlaybackForIOS10Plus = noop;
  ImaSdkSettings.prototype.setSessionId = noop;
  ImaSdkSettings.prototype.setNumRedirects = noop;
  ImaSdkSettings.prototype.setCookiesEnabled = noop;
  ImaSdkSettings.prototype.setCompanionBackfill = noop;
  ImaSdkSettings.prototype.setFeatureFlags = noop;

  var sharedSettings = new ImaSdkSettings();

  function AdDisplayContainer(container, videoEl){
    this._container = container || null;
    this._videoEl = videoEl || null;
  }
  AdDisplayContainer.prototype.initialize = noop;
  AdDisplayContainer.prototype.destroy = noop;

  function AdsRequest(){
    this.adTagUrl = '';
    this.adsResponse = '';
    this.linearAdSlotWidth = 640;
    this.linearAdSlotHeight = 360;
    this.nonLinearAdSlotWidth = 640;
    this.nonLinearAdSlotHeight = 150;
    this.forceNonLinearFullSlot = false;
  }
  AdsRequest.prototype.setAdWillAutoPlay = noop;
  AdsRequest.prototype.setAdWillPlayMuted = noop;
  AdsRequest.prototype.setContinuousPlayback = noop;

  function AdsLoader(adDisplayContainer){
    EventTargetLike.call(this);
    this._container = adDisplayContainer || null;
  }
  AdsLoader.prototype = Object.create(EventTargetLike.prototype);
  AdsLoader.prototype.constructor = AdsLoader;
  AdsLoader.prototype.getSettings = function(){ return sharedSettings; };
  AdsLoader.prototype.contentComplete = noop;
  AdsLoader.prototype.destroy = noop;
  AdsLoader.prototype.requestAds = function(_req, userRequestContext){
    var self = this;
    setTimeout(function(){
      var err = new AdError('VAST empty response', AdError.ErrorCode.VAST_EMPTY_RESPONSE, AdError.Type.AD_LOAD);
      self._dispatch(AdErrorEvent.Type.AD_ERROR, new AdErrorEvent(err, userRequestContext));
    }, 15);
  };

  global.google.ima = {
    VERSION: '3.650.0',
    ViewMode: { NORMAL: 'normal', FULLSCREEN: 'fullscreen' },
    UiElements: { AD_ATTRIBUTION: 'adAttribution', COUNTDOWN: 'countdown' },
    OmidAccessMode: { FULL: 'full', DOMAIN: 'domain', LIMITED: 'limited' },
    ImaSdkSettings: ImaSdkSettings,
    settings: sharedSettings,
    AdDisplayContainer: AdDisplayContainer,
    AdsLoader: AdsLoader,
    AdsRequest: AdsRequest,
    AdsManager: AdsManager,
    AdsRenderingSettings: AdsRenderingSettings,
    AdError: AdError,
    AdErrorEvent: AdErrorEvent,
    AdsManagerLoadedEvent: AdsManagerLoadedEvent,
    AdEvent: AdEvent
  };
})(typeof window !== 'undefined' ? window : globalThis);`;
}

/**
 * Identifies Poki portal and game CDN hostnames so the Linwize bridge can enable
 * Poki's native `window.__poki_no_ads = true` fast-boot flag and prevent games from
 * hanging indefinitely on blocked monetization handshakes.
 */
export function isPokiGameHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return (
      host === 'poki.com' ||
      host.endsWith('.poki.com') ||
      host === 'poki-gdn.com' ||
      host.endsWith('.poki-gdn.com') ||
      host === 'poki.io' ||
      host.endsWith('.poki.io') ||
      host === 'poki.net' ||
      host.endsWith('.poki.net')
    );
  } catch {
    return false;
  }
}

/**
 * Applies targeted, non-invasive compatibility patches to third-party web game SDK scripts
 * served through the proxy. Specifically prevents CrazyGames SDK from misclassifying
 * proxied localhost previews as local developer mode (which draws fake "A banner would be
 * displayed here" placeholders over live games).
 */
/**
 * Neutralizes classic JavaScript frame-busters (e.g. Stack Overflow's `top !== self ... throw top.location.replace(...)`)
 * so proxied websites initialize normally inside the browser tab instead of wiping their own body or attempting to
 * hijack the top-level desktop window.
 */
export function neutralizeFrameBusterJavaScript(code: string): string {
  if (!code || (!code.includes('top') && !code.includes('framing is not allowed'))) {
    return code;
  }
  if (
    !/(?:window\.)?top\.location\b/i.test(code) &&
    !/framing is not allowed/i.test(code)
  ) {
    return code;
  }

  // 1. Neutralize `top !== self` / `self !== top` / `window.top !== window` guards immediately preceding a frame-buster action
  let out = code.replace(
    /\b(?:(?:window\.)?top\s*!==?\s*(?:window\.)?(?:self|window)|(?:window\.)?(?:self|window)\s*!==?\s*(?:window\.)?top)\b/g,
    (match, offset: number, full: string) => {
      const lookahead = full.slice(offset, offset + 320);
      if (/(?:window\.)?top\.location\b|framing is not allowed/i.test(lookahead)) {
        return 'false';
      }
      return match;
    }
  );

  // 2. Neutralize direct `top.location.replace(...)` / `top.location.assign(...)` calls as a second layer of defense
  out = out.replace(
    /\b(?:window\.)?top\.location\.(?:replace|assign)\s*\([^()]*\)/g,
    '(void 0)'
  );

  return out;
}

export function patchGameSdkJavaScript(jsCode: string, upstreamUrl: string): string {
  if (!jsCode || !upstreamUrl) return jsCode;
  try {
    const parsed = new URL(upstreamUrl);
    const host = parsed.hostname.toLowerCase();
    if (host === 'sdk.crazygames.com' && /crazygames-sdk-v\d/i.test(parsed.pathname)) {
      return jsCode.replace(
        /\[\s*["']localhost["']\s*,\s*["']127\.0\.0\.1["']\s*,\s*["']preview\.construct\.net["']\s*\]/g,
        '["__linwize_never_local__"]'
      );
    }
    if (
      (host === 'crazygames.com' || host.endsWith('.crazygames.com')) &&
      jsCode.includes('[domainData] missing host config')
    ) {
      return jsCode.replace(
        /(["']localhost["']\s*===\s*([a-zA-Z_$][\w$]*)|([a-zA-Z_$][\w$]*)\s*===\s*["']localhost["'])/g,
        (_m, _full: string, rhsVar?: string, lhsVar?: string) => {
          const v = rhsVar || lhsVar || 'e';
          return `("localhost"===${v}||!/crazygames/i.test(String(${v}||"")))`;
        }
      );
    }
  } catch {
    return jsCode;
  }
  return jsCode;
}

/**
 * Extracts and strips the internal `__lw_origin` query parameter from a `/ws-proxy/`
 * upstream path tail and validates it as a public HTTP(S) origin. Ensures multiplayer
 * `.io` games send the real game portal's `Origin` header rather than the socket host.
 */
export function parseWsProxyOriginParam(
  rawTail: string,
  fallbackOrigin: string,
  isAllowedOrigin?: (url: string) => boolean
): { upstreamTail: string; origin: string } {
  const safeTail = rawTail || '/';
  const qIndex = safeTail.indexOf('?');
  if (qIndex === -1) {
    return { upstreamTail: safeTail, origin: fallbackOrigin };
  }

  const pathname = safeTail.slice(0, qIndex) || '/';
  const rawQuery = safeTail.slice(qIndex + 1);
  const segments = rawQuery.split('&');
  const kept: string[] = [];
  let candidateOrigin = '';

  for (const seg of segments) {
    if (!seg) continue;
    const eqIdx = seg.indexOf('=');
    const key = eqIdx === -1 ? seg : seg.slice(0, eqIdx);
    const val = eqIdx === -1 ? '' : seg.slice(eqIdx + 1);
    if (key === '__lw_origin') {
      try {
        candidateOrigin = decodeURIComponent(val);
      } catch {
        candidateOrigin = '';
      }
      continue;
    }
    kept.push(seg);
  }

  const upstreamTail = kept.length > 0 ? `${pathname}?${kept.join('&')}` : pathname;
  if (candidateOrigin && isPublicOriginString(candidateOrigin)) {
    try {
      const parsed = new URL(candidateOrigin);
      const normalizedOrigin = parsed.origin;
      if (!isAllowedOrigin || isAllowedOrigin(normalizedOrigin)) {
        return { upstreamTail, origin: normalizedOrigin };
      }
    } catch {
      // Fall back below
    }
  }

  return { upstreamTail, origin: fallbackOrigin };
}

export type ProxiedClickAction =
  | 'ignore'
  | 'download'
  | 'protocol'
  | 'open-tab-background'
  | 'open-tab-foreground'
  | 'navigate';

export interface ProxiedClickDecisionInput {
  href: string;
  target?: string;
  hasDownloadAttr?: boolean;
  isLikelyDownload?: boolean;
  isCustomProtocol?: boolean;
  button?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  defaultPrevented?: boolean;
}

/**
 * Pure decision function for link clicks and middle-clicks inside proxied pages.
 * Respects SPA routers (`defaultPrevented`) on normal clicks while supporting real
 * browser tab behaviors (`Ctrl/Cmd+Click` & middle-click -> background tab,
 * `target="_blank"` & `Shift+Click` -> foreground tab).
 */
export function resolveProxiedClickAction(input: ProxiedClickDecisionInput): ProxiedClickAction {
  const raw = String(input.href || '').trim();
  if (!raw || raw.startsWith('#') || /^(?:javascript|mailto|tel|sms):/i.test(raw)) {
    return 'ignore';
  }
  if (input.isCustomProtocol) {
    return 'protocol';
  }
  if (input.hasDownloadAttr || input.isLikelyDownload || /^(?:blob|data):/i.test(raw)) {
    return 'download';
  }
  const btn = typeof input.button === 'number' ? input.button : 0;
  if (btn === 1 || Boolean(input.ctrlKey) || Boolean(input.metaKey)) {
    return 'open-tab-background';
  }
  const tgt = String(input.target || '').trim().toLowerCase();
  if (tgt === '_blank' || Boolean(input.shiftKey)) {
    return 'open-tab-foreground';
  }
  if (input.defaultPrevented) {
    return 'ignore';
  }
  return 'navigate';
}

/**
 * Resolves a GET form action URL against the current proxied page URL and serializes
 * form entries (including the clicked submit button's name/value) cleanly.
 */
export function mergeFormQueryParams(
  rawAction: string,
  currentUrl: string,
  entries: Array<[string, string]>
): string {
  const target = new URL(rawAction || currentUrl, currentUrl);
  const params = new URLSearchParams();
  for (const [key, val] of entries) {
    params.append(key, val);
  }
  target.search = params.toString();
  return target.toString();
}

export interface SanitizedWebContextMenu {
  x: number;
  y: number;
  linkUrl: string;
  imageUrl: string;
  selectionText: string;
  pageUrl: string;
}

function sanitizePublicHttpOrEmpty(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Validates and clamps a right-click context menu payload posted from a proxied iframe
 * into Chrome's host viewport bounds, ensuring only safe http(s) URLs are exposed.
 */
export function sanitizeContextMenuPayload(
  raw: Record<string, unknown>,
  iframeOffset: { left: number; top: number },
  viewport: { width: number; height: number },
  menuSize: { width: number; height: number } = { width: 236, height: 320 }
): SanitizedWebContextMenu {
  const relX = typeof raw.clientX === 'number' && Number.isFinite(raw.clientX) ? raw.clientX : 0;
  const relY = typeof raw.clientY === 'number' && Number.isFinite(raw.clientY) ? raw.clientY : 0;
  const maxX = Math.max(8, viewport.width - menuSize.width - 8);
  const maxY = Math.max(8, viewport.height - menuSize.height - 8);
  const x = Math.max(8, Math.min(maxX, Math.round(iframeOffset.left + relX)));
  const y = Math.max(8, Math.min(maxY, Math.round(iframeOffset.top + relY)));

  const selectionText =
    typeof raw.selectionText === 'string'
      ? raw.selectionText.trim().replace(/\s+/g, ' ').slice(0, 140)
      : '';

  return {
    x,
    y,
    linkUrl: sanitizePublicHttpOrEmpty(raw.linkUrl),
    imageUrl: sanitizePublicHttpOrEmpty(raw.imageUrl),
    selectionText,
    pageUrl: sanitizePublicHttpOrEmpty(raw.pageUrl),
  };
}

/**
 * Minimal 43-byte 1x1 transparent GIF so ad-blocked image tags decode cleanly (naturalWidth=1)
 * instead of rendering giant broken-image placeholder boxes on sites like Poki or CrazyGames.
 */
export const TRANSPARENT_1X1_GIF_BASE64 =
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * Determines whether a proxied request is loading an image asset based on URL path/extension,
 * `Accept` header, or `Sec-Fetch-Dest`.
 */
export function isLikelyImageRequest(
  rawUrl: string,
  acceptHeader?: string,
  secFetchDest?: string
): boolean {
  const dest = String(secFetchDest || '').trim().toLowerCase();
  if (dest === 'image') return true;
  const accept = String(acceptHeader || '').trim().toLowerCase();
  if (accept.startsWith('image/') && !accept.includes('text/html')) return true;
  try {
    const u = new URL(rawUrl);
    const p = u.pathname.toLowerCase();
    if (/\.(?:png|jpe?g|webp|avif|gif|svg|ico|bmp|jfif|pjpeg|pjp|apng)$/i.test(p)) {
      return true;
    }
    if (
      p.includes('/cdn-cgi/image/') ||
      p.startsWith('/_next/image') ||
      p.includes('/imgproxy/') ||
      u.hostname.startsWith('images.') ||
      u.hostname.startsWith('img.') ||
      u.hostname.endsWith('.wikimedia.org')
    ) {
      return !/\.(?:js|mjs|css|html?|json|wasm|mp4|webm|mp3|ogg)$/i.test(p);
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Recovers the true upstream page URL for `Referer` / `Origin` headers even after
 * the SPA bridge runs `history.replaceState` to virtualize `/proxy/https/site/path` -> `/path`.
 */
export function recoverUpstreamReferer(
  rawReferer: string,
  fallbackOrigin: string,
  unwrapProxyFn: (raw: string) => string
): string | undefined {
  const ref = String(rawReferer || '').trim();
  if (ref) {
    const unwrapped = unwrapProxyFn(ref);
    if (unwrapped && unwrapped !== ref && /^https?:\/\//i.test(unwrapped)) {
      return unwrapped;
    }
    try {
      const parsedRef = new URL(ref);
      const isLocal =
        parsedRef.hostname === 'localhost' ||
        parsedRef.hostname === '127.0.0.1' ||
        parsedRef.hostname.endsWith('.run.app');
      if (isLocal && fallbackOrigin && /^https?:\/\//i.test(fallbackOrigin)) {
        const baseOrigin = new URL(fallbackOrigin).origin;
        const pathTail = parsedRef.pathname.startsWith('/proxy/') ? '/' : `${parsedRef.pathname}${parsedRef.search}`;
        return `${baseOrigin}${pathTail || '/'}`;
      }
      if (!isLocal && (parsedRef.protocol === 'http:' || parsedRef.protocol === 'https:')) {
        return parsedRef.toString();
      }
    } catch {
      // Fall through to fallbackOrigin
    }
  }
  if (fallbackOrigin && /^https?:\/\//i.test(fallbackOrigin)) {
    try {
      return `${new URL(fallbackOrigin).origin}/`;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Chooses an appropriate upstream request timeout so large Unity/Godot/WebGL game bundles,
 * `.wasm`/`.data`/`.br`/`.unityweb` payloads, and media files never abort mid-download.
 */
export function getProxyRequestTimeoutMs(rawUrl: string): number {
  try {
    const u = new URL(rawUrl);
    const p = u.pathname.toLowerCase();
    const h = u.hostname.toLowerCase();
    if (
      /\.(?:wasm|data|unityweb|pck|pak|bin|bundle|assets|mem|glb|gltf|mp4|webm|m4v|ogg|mp3|wav|flac|zip|br|gz)$/i.test(p) ||
      h.includes('game-files.') ||
      h.endsWith('.b-cdn.net') ||
      h.endsWith('.poki-gdn.com') ||
      h.endsWith('.itch.zone') ||
      h.endsWith('.hwcdn.net') ||
      h.endsWith('.crazygames.com')
    ) {
      return 90_000;
    }
  } catch {
    return 30_000;
  }
  return 30_000;
}

/**
 * When Google's datacenter IP bot-wall redirects a `/search?q=...` or Google Images (`udm=2`/`tbm=isch`)
 * request to `google.com/sorry/index?continue=...` (or serves an unresolvable JS-challenge shell),
 * resolves the real search query to real Bing Images or DuckDuckGo Web Search so searches never dead-end
 * on a blank page or CAPTCHA wall.
 */
export function resolveGoogleSorrySearchFallback(
  resolvedUrl: string,
  html?: string
): string | null {
  try {
    const u = new URL(resolvedUrl);
    if (!/(^|\.)google\.[a-z.]+$/i.test(u.hostname)) return null;

    let queryUrl: URL | null = null;
    if (u.pathname.startsWith('/sorry/')) {
      const cont = u.searchParams.get('continue');
      if (cont) {
        queryUrl = new URL(cont);
      }
    } else if (u.pathname === '/search' && typeof html === 'string') {
      const lower = html.toLowerCase();
      if (
        lower.includes('/httpservice/retry/enablejs') ||
        lower.includes('sg_ss=') ||
        lower.includes('/sorry/index') ||
        lower.includes('unusual traffic from your computer network')
      ) {
        queryUrl = u;
      }
    }

    if (!queryUrl) return null;
    const q = (queryUrl.searchParams.get('q') || '').trim();
    if (!q) return null;
    const isImages =
      queryUrl.searchParams.get('udm') === '2' ||
      queryUrl.searchParams.get('tbm') === 'isch';
    if (isImages) {
      return `https://www.bing.com/images/search?q=${encodeURIComponent(q)}`;
    }
    return `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
  } catch {
    return null;
  }
}

/**
 * Recovers a local `/proxy/http(s)/...` path when a client library (such as hls.js)
 * resolves a rewritten `/proxy/...` URL against an unwrapped foreign origin
 * (e.g. `https://manifest.googlevideo.com/proxy/https/manifest.googlevideo.com/...`).
 */
export function normalizeEmbeddedProxyPath(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  const match = /^https?:\/\/[^/?#]+(\/proxy\/https?\/.+)$/i.exec(trimmed);
  if (!match || !match[1]) return null;
  return match[1];
}

/**
 * Determines whether Response.prototype.url / XMLHttpRequest.prototype.responseURL
 * must keep the local `/proxy/...` URL instead of unwrapping to the foreign origin
 * so relative/root-relative HLS playlist & segment resolution stays same-origin.
 */
export function shouldPreserveProxyResponseUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const lower = rawUrl.toLowerCase();
  return (
    lower.includes('__lw_hls=1') ||
    lower.includes('manifest.googlevideo.com') ||
    /\.m3u8(?:[?#]|$)/i.test(rawUrl)
  );
}

const GITHUB_STATIC_ASSET_FILENAME_RE =
  /^[a-zA-Z0-9._-]+\.(?:js|mjs|css|wasm|map|woff2?|ttf|otf|png|jpg|jpeg|webp|avif|gif|svg|ico|glb|gltf|mp4|webm)$/i;

const GITHUB_HASHED_ASSET_BASENAME_RE =
  /^[a-zA-Z0-9._-]+[.-][0-9a-f]{8,20}(?:\.module)?\.(?:js|mjs|css|wasm|map|woff2?|ttf|otf|png|jpg|jpeg|webp|avif|gif|svg|glb|gltf|mp4|webm)$/i;

const GITHUB_ROOT_RESERVED_FILES = new Set([
  'favicon.ico',
  'robots.txt',
  'manifest.json',
  'sitemap.xml',
  'humans.txt',
  'opensearch.xml',
  'security.txt',
]);

/**
 * Rewrites Webpack/ESM-generated GitHub asset URLs (`https://github.com/<asset>.css|js|webp|glb`
 * or `https://github.com/<owner>/<hashed-chunk>.module.css`) to their authoritative CDN location
 * (`https://github.githubassets.com/assets/<asset>`) while leaving real GitHub pages, repositories,
 * blob/raw file views, and standard root files untouched.
 */
export function normalizeGitHubAssetUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') return rawUrl;
    const cleanPath = parsed.pathname.replace(/^\/+/, '');
    if (!cleanPath || GITHUB_ROOT_RESERVED_FILES.has(cleanPath.toLowerCase())) {
      return rawUrl;
    }
    if (!cleanPath.includes('/') && GITHUB_STATIC_ASSET_FILENAME_RE.test(cleanPath)) {
      return `https://github.githubassets.com/assets/${cleanPath}${parsed.search}${parsed.hash}`;
    }
    if (cleanPath.startsWith('assets/') && GITHUB_STATIC_ASSET_FILENAME_RE.test(cleanPath.slice(7))) {
      return `https://github.githubassets.com/${cleanPath}${parsed.search}${parsed.hash}`;
    }
    // Relative Webpack chunk resolved on a repo page (e.g. github.com/react/38963.fbb08df8fa516c61.module.css)
    const segments = cleanPath.split('/');
    if (segments.length === 2 && GITHUB_HASHED_ASSET_BASENAME_RE.test(segments[1])) {
      return `https://github.githubassets.com/assets/${segments[1]}${parsed.search}${parsed.hash}`;
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

/**
 * Resolves a relative asset path requested under `/c/<pathPart>` (when `<pathPart>` is not
 * an encoded stealth URL token) against the upstream `refererBase`.
 *
 * Specifically handles GitHub's Webpack/ESM dynamic chunks: when GitHub loads a bundle from
 * `https://github.githubassets.com/assets/...` via `/c/<token>`, Webpack auto-detects `publicPath`
 * as `/c/` and requests sibling chunks like `/c/wp-runtime-d3fffc1c0e1303a7.js` with `Referer`
 * set to the `https://github.com/...` page URL instead of `github.githubassets.com/assets/`.
 */
export function resolveCloakedRelativeAssetUrl(
  pathPart: string,
  extraQuery: string,
  refererBase: string
): string | null {
  const cleanPath = String(pathPart || '').replace(/^\/+/, '');
  if (!cleanPath || !refererBase) return null;
  try {
    const refUrl = new URL(refererBase);
    const refHost = refUrl.hostname.toLowerCase();
    if (
      (refHost === 'github.com' || refHost === 'www.github.com') &&
      !GITHUB_ROOT_RESERVED_FILES.has(cleanPath.toLowerCase())
    ) {
      if (!cleanPath.includes('/') && GITHUB_STATIC_ASSET_FILENAME_RE.test(cleanPath)) {
        return `https://github.githubassets.com/assets/${cleanPath}${extraQuery || ''}`;
      }
      if (cleanPath.startsWith('assets/') && GITHUB_STATIC_ASSET_FILENAME_RE.test(cleanPath.slice(7))) {
        return `https://github.githubassets.com/${cleanPath}${extraQuery || ''}`;
      }
    }
    const resolved = new URL(`${cleanPath}${extraQuery || ''}`, refUrl.toString()).toString();
    return normalizeGitHubAssetUrl(resolved);
  } catch {
    return null;
  }
}

/**
 * Chooses the best upstream base URL when a proxied ES module or bundler requests a bare
 * relative asset under `/c/<filename>` (e.g. `/c/init.6086ecc1.chunk.js`).
 * Browsers send `Referer` as the page URL (such as `https://www.chess.com/`), NOT the JS
 * directory (`https://www.chess.com/r2/assets-chess/vite/`). For bare bundled chunk filenames
 * without subdirectories, prefer `recentAssetBase` whenever it shares the same site/origin
 * or when `refererBase` is missing/root-only.
 */
export function selectCloakedAssetBaseUrl(options: {
  pathPart: string;
  refererBase?: string;
  recentAssetBase?: string;
  recentOrigin?: string;
}): string {
  const cleanPath = String(options.pathPart || '').replace(/^\/+/, '');
  const refererBase = String(options.refererBase || '').trim();
  const recentAssetBase = String(options.recentAssetBase || '').trim();
  const recentOrigin = String(options.recentOrigin || '').trim();

  const isBareBundledChunk =
    !cleanPath.includes('/') && /\.(?:m?js|css|map|wasm)(?:[?#]|$)/i.test(cleanPath);

  if (isBareBundledChunk && recentAssetBase) {
    try {
      const assetUrl = new URL(recentAssetBase);
      const assetHasSubdir = assetUrl.pathname.split('/').filter(Boolean).length > 0;
      if (!refererBase) {
        return recentAssetBase;
      }
      const refUrl = new URL(refererBase);
      const refHost = refUrl.hostname.toLowerCase();
      const assetHost = assetUrl.hostname.toLowerCase();
      // Preserve GitHub's dedicated githubassets mapping when referer is github.com
      if (refHost === 'github.com' || refHost === 'www.github.com') {
        return refererBase;
      }
      const refRoot = refHost.split('.').slice(-2).join('.');
      const assetRoot = assetHost.split('.').slice(-2).join('.');
      const sameSite = refHost === assetHost || (Boolean(refRoot) && refRoot === assetRoot);
      const refIsPageRoot = refUrl.pathname === '/' || !refUrl.pathname.includes('/assets');
      if (assetHasSubdir && (sameSite || refIsPageRoot)) {
        return recentAssetBase;
      }
    } catch {}
  }

  if (refererBase) return refererBase;
  if (recentAssetBase && /\.(?:m?js|css|map|wasm)(?:[?#]|$)/i.test(cleanPath)) {
    return recentAssetBase;
  }
  if (recentOrigin) {
    return recentOrigin.endsWith('/') ? recentOrigin : `${recentOrigin}/`;
  }
  return '';
}

/**
 * Maps unambiguous upstream root-relative asset/API paths (such as YouTube's `/s/player/...`,
 * `/s/desktop/...`, `/s/search/...`, `/youtubei/...`, `/yts/...`, `/generate_204`) directly
 * to their authoritative upstream origin so they NEVER get misrouted to a previously visited
 * site (e.g. GitHub) or fall through to `dist/index.html` in production (`NODE_ENV=production`).
 */
export function resolveKnownUpstreamAssetOrigin(reqPath: string): string | null {
  if (!reqPath || typeof reqPath !== 'string') return null;
  if (
    reqPath.startsWith('/s/player/') ||
    reqPath.startsWith('/s/desktop/') ||
    reqPath.startsWith('/s/search/') ||
    reqPath.startsWith('/youtubei/') ||
    reqPath.startsWith('/yts/') ||
    reqPath === '/generate_204' ||
    reqPath.startsWith('/api/stats/')
  ) {
    return 'https://www.youtube.com';
  }
  return null;
}

/**
 * Rewrites URL values inside `<script type="importmap">` JSON payloads through the proxy
 * so modern ES-module websites (CodePen, Three.js, JSPM, web apps) load dependencies cleanly.
 */
export function rewriteImportMapJson(
  rawJson: string,
  baseUrl: string,
  toProxy: (absUrl: string) => string
): string {
  if (!rawJson || !rawJson.trim()) return rawJson;
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return rawJson;

    const rewriteUrlValue = (val: string): string => {
      const trimmed = val.trim();
      if (!trimmed || /^(?:data:|blob:|javascript:)/i.test(trimmed)) return val;
      if (trimmed.startsWith('/c/') || trimmed.startsWith('/proxy/')) return val;
      if (!/^(?:https?:)?\/\/|^(?:\/|\.\/|\.\.\/)/i.test(trimmed)) return val;
      try {
        const abs = new URL(trimmed, baseUrl).toString();
        if (!/^https?:\/\//i.test(abs)) return val;
        return toProxy(abs);
      } catch {
        return val;
      }
    };

    let mutated = false;
    const rewriteMapObject = (obj: Record<string, unknown>) => {
      for (const key of Object.keys(obj)) {
        const v = obj[key];
        if (typeof v === 'string') {
          const next = rewriteUrlValue(v);
          if (next !== v) {
            obj[key] = next;
            mutated = true;
          }
        }
      }
    };

    if (parsed.imports && typeof parsed.imports === 'object' && !Array.isArray(parsed.imports)) {
      rewriteMapObject(parsed.imports as Record<string, unknown>);
    }
    if (parsed.scopes && typeof parsed.scopes === 'object' && !Array.isArray(parsed.scopes)) {
      const nextScopes: Record<string, unknown> = {};
      for (const [scopeKey, scopeVal] of Object.entries(parsed.scopes as Record<string, unknown>)) {
        const nextScopeKey = rewriteUrlValue(scopeKey);
        if (nextScopeKey !== scopeKey) mutated = true;
        if (scopeVal && typeof scopeVal === 'object' && !Array.isArray(scopeVal)) {
          rewriteMapObject(scopeVal as Record<string, unknown>);
        }
        nextScopes[nextScopeKey] = scopeVal;
      }
      parsed.scopes = nextScopes;
    }

    return mutated ? JSON.stringify(parsed) : rawJson;
  } catch {
    return rawJson;
  }
}

/**
 * Unwraps click-tracking search result redirects from real Google (`/url?q=...`) and
 * real Bing (`/ck/a?...&u=a1<base64url>`) so clicking search results opens the real
 * destination website cleanly and immediately.
 */
export function unwrapSearchRedirectUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (
      /(?:^|\.)google\.[a-z.]+$/i.test(host) &&
      (parsed.pathname === '/url' || parsed.pathname === '/aclk')
    ) {
      const dest =
        parsed.searchParams.get('q') ||
        parsed.searchParams.get('url') ||
        parsed.searchParams.get('adurl') ||
        '';
      if (/^https?:\/\//i.test(dest)) return dest;
    }
    if (/(?:^|\.)bing\.com$/i.test(host) && parsed.pathname === '/ck/a') {
      const uParam = parsed.searchParams.get('u') || '';
      if (uParam.startsWith('a1') && uParam.length > 6) {
        const b64 = uParam
          .slice(2)
          .replace(/-/g, '+')
          .replace(/_/g, '/');
        const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
        const decoded =
          typeof Buffer !== 'undefined'
            ? Buffer.from(padded, 'base64').toString('utf8')
            : atob(padded);
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
  } catch {
    // keep original URL
  }
  return rawUrl;
}

/**
 * Detects whether an upstream search engine HTML response was actually blocked by a
 * CAPTCHA, rate-limit, or JS-required gate (as opposed to returning the real search page).
 */
export function isRealSearchPageBlocked(
  resolvedUrl: string,
  status: number,
  html: string
): boolean {
  if (status === 403 || status === 429 || status === 503 || status >= 500) return true;
  if (/google\.[^/]+\/sorry\//i.test(resolvedUrl)) return true;
  const fullHtml = String(html || '');
  const sample = fullHtml.slice(0, 24000);
  if (sample.length < 300) return true;
  if (
    /\/httpservice\/retry\/enablejs/i.test(sample) ||
    /Please click <a[^>]*>here<\/a> if you are not redirected within a few seconds/i.test(sample) ||
    /Our systems have detected unusual traffic/i.test(sample) ||
    /g-recaptcha|cf-browser-verification|captcha-form/i.test(sample) ||
    /anomaly-modal|Unfortunately,\s*bots use DuckDuckGo/i.test(sample)
  ) {
    return true;
  }
  // Bing frequently returns a blank JS-redirect shell (?rdr=1&rdrig=...) with no search results
  if (/(?:^|\.)bing\.com\//i.test(resolvedUrl)) {
    const hasBingResults = /id=["']?b_results["']?|class=["'][^"']*b_algo/i.test(fullHtml);
    const hasRdrRedirect =
      /[?&]rdr=1\b/i.test(resolvedUrl) ||
      /rdr=1&(?:amp;)?rdrig=/i.test(sample) ||
      (/location\.(?:replace|assign|href)\s*[=(]/i.test(sample) && !hasBingResults);
    if (!hasBingResults && (hasRdrRedirect || fullHtml.length < 6000)) {
      return true;
    }
  }
  return false;
}

/**
 * Neutralizes Bing SERP inline client-side auto-reload and visibility-hiding scripts
 * (`dmreloadlight` `_w.location.replace("?"+n)`, `ajaxserp` `location.replace(n+"&ajf=100")`,
 * and HV `t.style.visibility="hidden"`) so Bing renders immediately on the first response
 * without triggering a 5-second frame detach / reload loop inside the proxy.
 */
export function neutralizeBingClientReloadScript(scriptBody: string): string {
  if (!scriptBody || typeof scriptBody !== 'string') return scriptBody;
  let out = scriptBody;
  if (out.includes('b_content')) {
    out = out.replace(
      /\(\s*([a-zA-Z_$][\w$]*)\.style\.visibility\s*=\s*["']hidden["']\s*\)/g,
      '($1.style.visibility="visible")'
    );
  }
  if (out.includes('dmreloadlight') || out.includes('location.replace("?"')) {
    out = out.replace(
      /\b(?:_w|window)\.location\.replace\(\s*["']\?["']\s*\+\s*[a-zA-Z_$][\w$]*\s*\)/g,
      'void 0'
    );
  }
  if (out.includes('rdrig=') || out.includes('rdr=1')) {
    out = out.replace(
      /\b(?:(?:_w|window)\.)?location\.(?:replace|assign)\([^)]*\)/g,
      'void 0'
    );
    out = out.replace(
      /\b(?:(?:_w|window)\.)?location\.href\s*=\s*[^;,\n}]+/g,
      'void 0'
    );
  }
  if (out.includes('ajaxserp') && out.includes('ajf=100')) {
    out = out.replace(
      /\b(?:(?:_w|window)\.)?location\.replace\(\s*[a-zA-Z_$][\w$]*\s*\+\s*["']&ajf=100["']\s*\)/g,
      'void 0'
    );
  }
  return out;
}

/**
 * Returns true when a same-origin `reload` navigation targets a spoofed virtual SPA path
 * (e.g. `/` or `/search?q=...` set via `history.replaceState`) rather than a real proxy
 * route (`/c/...`, `/proxy/...`, `/api/...`). Intercepting these prevents `location.reload()`
 * on a proxied website from accidentally reloading the host OS desktop inside the iframe.
 */
export function shouldInterceptVirtualPathReload(pathname: string): boolean {
  const path = String(pathname || '/');
  if (path.startsWith('/c/') || path.startsWith('/proxy/') || path.startsWith('/api/')) {
    return false;
  }
  return true;
}

/**
 * Identifies Bing background widget / async telemetry sub-frame URLs (`/rewardsapp/`,
 * `/images/sbi`, `/fd/ls/`, `/geolocation/`) that should never overwrite the browser tab's visible address bar.
 */
export function isBingBackgroundWidgetUrl(url: string): boolean {
  return /bing\.com\/(?:rewardsapp\/|images\/sbi\b|fd\/ls\/|geolocation\/)/i.test(String(url || ''));
}

/**
 * Decodes HTML named, decimal (`&#61;`), and hexadecimal (`&#x3D;`) character references inside
 * URL-bearing HTML attributes before parsing with `new URL(...)` so query strings like
 * `?sdkName&#x3D;js-sdk-client` are never split on `#`.
 */
export function decodeHtmlAttrEntities(val: string): string {
  if (!val || typeof val !== 'string' || !val.includes('&')) return val;
  return val.replace(/&(?:#x([0-9a-fA-F]{1,6})|#([0-9]{1,7})|(amp|quot|apos|lt|gt));/gi, (match, hex, dec, named) => {
    if (named) {
      switch (named.toLowerCase()) {
        case 'amp':
          return '&';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        default:
          return match;
      }
    }
    const codePoint = hex ? parseInt(hex, 16) : parseInt(dec, 10);
    if (!Number.isFinite(codePoint) || codePoint < 0x20 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      return match;
    }
    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return match;
    }
  });
}

export interface DocumentNavigationFetchMetadata {
  isDocumentNavigation: boolean;
  headers: Record<string, string>;
  omitDefaultReferer: boolean;
}

/**
 * Builds authentic top-level browser Fetch Metadata headers (`Sec-Fetch-Dest: document`,
 * `Sec-Fetch-Mode: navigate`, `Sec-Fetch-Site`, `Sec-Fetch-User: ?1`, `Upgrade-Insecure-Requests: 1`)
 * for proxied HTML document loads (including loads originating from our browser's `<iframe>` where the
 * browser sends `Sec-Fetch-Dest: iframe`). Sites such as Instagram/Meta reject missing or `iframe`
 * Fetch Metadata with server-side error shells (`PolarisErrorRoot`).
 */
export function buildDocumentNavigationFetchMetadata(
  method: string,
  targetUrl: string,
  pageContextUrl?: string,
  reqSecFetchDest?: string | null,
  acceptHeader?: string | null
): DocumentNavigationFetchMetadata {
  const upperMethod = String(method || 'GET').toUpperCase();
  const dest = String(reqSecFetchDest || '').trim().toLowerCase();
  const accept = String(acceptHeader || '').toLowerCase();

  let targetOrigin = '';
  let targetPathname = '';
  try {
    const u = new URL(targetUrl);
    targetOrigin = u.origin.toLowerCase();
    targetPathname = u.pathname.toLowerCase();
  } catch {
    return { isDocumentNavigation: false, headers: {}, omitDefaultReferer: false };
  }

  const looksLikeNonHtmlAsset = /\.(?:m?js|cjs|css|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|wasm|mp4|webm|mp3|ogg|wav|json|xml|map)$/i.test(
    targetPathname
  );

  const isDocumentNavigation =
    (upperMethod === 'GET' || upperMethod === 'HEAD') &&
    !looksLikeNonHtmlAsset &&
    (dest === 'document' ||
      dest === 'iframe' ||
      (dest === '' && accept.includes('text/html')));

  if (!isDocumentNavigation) {
    return { isDocumentNavigation: false, headers: {}, omitDefaultReferer: false };
  }

  let fetchSite: 'none' | 'same-origin' | 'cross-site' = 'none';
  let hasExternalContext = false;
  if (pageContextUrl) {
    try {
      const refUrl = new URL(pageContextUrl);
      const refHost = refUrl.hostname.toLowerCase();
      const isLocalPreview =
        refHost === 'localhost' || refHost === '127.0.0.1' || refHost.endsWith('.run.app');
      if (!isLocalPreview && (refUrl.protocol === 'http:' || refUrl.protocol === 'https:')) {
        hasExternalContext = true;
        fetchSite = refUrl.origin.toLowerCase() === targetOrigin ? 'same-origin' : 'cross-site';
      }
    } catch {}
  }

  const headers: Record<string, string> = {
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': fetchSite,
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
  };

  return {
    isDocumentNavigation: true,
    headers,
    omitDefaultReferer: !hasExternalContext,
  };
}

/**
 * Builds an ordered, deduplicated list of public raster favicon candidate URLs for a domain,
 * combining explicit page-discovered icon links, Google faviconV2/S2, DuckDuckGo ip3, and
 * direct site `/apple-touch-icon.png` + `/favicon.ico` endpoints.
 */
export function buildFaviconCandidateUrls(rawDomain: string, explicitIconUrl?: string): string[] {
  const domain = String(rawDomain || '').trim().toLowerCase().replace(/^\.+|\.+$/g, '');
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    return [];
  }

  const candidates: string[] = [];
  const pushUnique = (u: string) => {
    const trimmed = String(u || '').trim();
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) return;
    if (!candidates.includes(trimmed)) {
      candidates.push(trimmed);
    }
  };

  if (explicitIconUrl && /^https?:\/\//i.test(explicitIconUrl.trim())) {
    pushUnique(explicitIconUrl.trim());
  }

  const isYouTubeHost =
    domain === 'youtube.com' || domain.endsWith('.youtube.com') || domain === 'youtu.be';
  if (isYouTubeHost) {
    pushUnique('https://www.youtube.com/s/desktop/bf021a32/img/favicon_144x144.png');
    pushUnique('https://www.youtube.com/s/desktop/bf021a32/img/favicon_96x96.png');
    pushUnique('https://www.youtube.com/s/desktop/bf021a32/img/favicon_48x48.png');
    pushUnique('https://www.youtube.com/favicon.ico');
  }

  if (domain === 'vscode.dev' || domain.endsWith('.vscode.dev')) {
    pushUnique('https://code.visualstudio.com/favicon.ico');
    pushUnique('https://vscode.dev/static/stable/favicon.ico');
  }

  const apexDomain = domain.startsWith('www.') ? domain.slice(4) : domain;
  const wwwDomain = domain.startsWith('www.') ? domain : `www.${domain}`;

  // Google faviconV2 + S2 (high-res real website icons for virtually every public domain)
  pushUnique(
    `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(`https://${domain}`)}&size=128`
  );
  pushUnique(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`);
  if (apexDomain !== domain) {
    pushUnique(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(apexDomain)}&sz=128`);
  }

  // DuckDuckGo icon mirror (reliable secondary cache)
  pushUnique(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`);
  if (apexDomain !== domain) {
    pushUnique(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(apexDomain)}.ico`);
  }

  // Direct site icon paths
  pushUnique(`https://${domain}/apple-touch-icon.png`);
  pushUnique(`https://${domain}/favicon.ico`);
  if (wwwDomain !== domain && domain.split('.').length === 2) {
    pushUnique(`https://${wwwDomain}/favicon.ico`);
  }

  return candidates;
}

/**
 * Extracts and ranks public raster favicon URLs from HTML `<link rel="...icon...">` tags.
 * Skips inline `data:` URLs and `.svg` files so `/api/favicon` never proxies untrusted external SVG bytes.
 */
export function extractHtmlFaviconUrls(html: string, baseUrl: string): string[] {
  if (!html || typeof html !== 'string') return [];
  const headSlice = html.slice(0, 48_000);
  const scored: Array<{ url: string; score: number }> = [];
  const seen = new Set<string>();

  const linkRegex = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRegex.exec(headSlice)) !== null) {
    const tag = m[0];
    const relMatch = tag.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const rel = (relMatch?.[1] ?? relMatch?.[2] ?? relMatch?.[3] ?? '').toLowerCase();
    if (!rel || !/\bicon\b|apple-touch-icon/i.test(rel)) continue;

    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const rawHref = decodeHtmlAttrEntities((hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '').trim());
    if (!rawHref || /^(?:data|javascript|blob):/i.test(rawHref)) continue;

    const typeMatch = tag.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const typeVal = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '').toLowerCase();
    if (typeVal.includes('svg')) continue;

    let resolved = '';
    try {
      const parsed = new URL(rawHref, baseUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      if (/\.svg(?:[?#]|$)/i.test(parsed.pathname)) continue;
      resolved = parsed.toString();
    } catch {
      continue;
    }

    if (seen.has(resolved)) continue;
    seen.add(resolved);

    const sizesMatch = tag.match(/\bsizes\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    const sizesStr = (sizesMatch?.[1] ?? sizesMatch?.[2] ?? sizesMatch?.[3] ?? '').toLowerCase();
    const sizeNum = parseInt(sizesStr, 10) || 0;

    let score = rel.includes('apple-touch-icon') ? 60 : rel === 'icon' ? 50 : 35;
    if (sizeNum > 0) score += Math.min(sizeNum, 192);
    if (/\.png(?:[?#]|$)/i.test(resolved)) score += 15;
    scored.push({ url: resolved, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map((item) => item.url);
}



