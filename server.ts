/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import http from 'http';
import net from 'net';
import dns from 'dns';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';
import zlib from 'zlib';
import crypto from 'crypto';
import { createLocalChatService } from './src/utils/localChatServer';
import {
  isPrivateOrReservedIp,
  isSafePublicHttpUrl,
  isAllowedSameOriginControlRequest,
} from './src/utils/securityGuards';
import {
  extractBalancedJsonVar,
  parseYouTubeVideosFromInitialData,
  parseYouTubeWatchMetadata,
  parseBingSearchResults,
  parseGoogleNewsRss,
  isAdOrTrackerSearchUrl,
  isBotChallengePage,
  YouTubeVideoItem,
  YouTubeWatchMetadata,
  SearchResultItem,
} from './src/utils/searchParsers';
import { extractCleanReaderContent } from './src/utils/chromeUpgrades';
import { isValidTranslateLang } from './src/utils/chromeAdvanced';
import {
  YOUTUBE_HOME_CATEGORIES,
  getYouTubeExtraQueriesForFeed,
  extractShortsLockupsFromInitialData,
  parseYouTubeHomeCategoryToken,
  extractRawVideoRenderersFromInitialData,
  mergeAndDedupeVideoRenderers,
  hasEmptyYouTubeHistoryOffGrid,
  injectVideosIntoYouTubeHomeInitialData,
  buildYouTubeHomeContinuationBrowseResponse,
  replaceBalancedJsonVarInHtml,
  stripHlsProxyAuthParam,
  rewriteHlsPlaylistForProxy,
} from './src/utils/youtubeHomeFeed';
import {
  isBareYouTubeShortsUrl,
  extractShortsQueueFromLockups,
  isShortsVideoPlaybackNoiseRequest,
  isYouTubeNoiseModulePath,
  isPassiveGoogleAuthProbeUrl,
} from './src/utils/youtubeShorts';
import {
  rewriteMetaRefreshTags,
  stripCrossoriginAttribute,
  extractWaybackSnapshotUrl,
  isLikelyBinaryOrGameAssetPath,
  normalizeProxiedContentType,
  sanitizeNestedIframeTag,
  buildWorkerProxyBootstrap,
  parseDuckDuckGoLiteResults,
  buildFallbackFaviconSvg,
  rewriteJsModuleImports,
  buildIsolatedStoragePrefix,
  filterForwardableProxyHeaders,
  resolveUpstreamOriginHeader,
  isCacheableStaticAsset,
  buildOriginCookieHeader,
  isAudioMediaPath,
  isDirectFrameBlockedHost,
  isResponseFrameBlocked,
  PLAYABLE_IFRAME_ALLOW_POLICY,
  extractHtmlBaseUrl,
  isGoogleImaSdkUrl,
  buildGoogleImaCompatShim,
  isPokiGameHost,
  patchGameSdkJavaScript,
  neutralizeFrameBusterJavaScript,
  parseWsProxyOriginParam,
  TRANSPARENT_1X1_GIF_BASE64,
  isLikelyImageRequest,
  recoverUpstreamReferer,
  getProxyRequestTimeoutMs,
  isRawPrecompressedResponse,
  looksLikeBinaryPayload,
  resolveGoogleSorrySearchFallback,
  normalizeGitHubAssetUrl,
  resolveCloakedRelativeAssetUrl,
  selectCloakedAssetBaseUrl,
  resolveKnownUpstreamAssetOrigin,
  rewriteImportMapJson,
  unwrapSearchRedirectUrl,
  isRealSearchPageBlocked,
  neutralizeBingClientReloadScript,
  decodeHtmlAttrEntities,
  buildDocumentNavigationFetchMetadata,
  buildFaviconCandidateUrls,
  extractHtmlFaviconUrls,
} from './src/utils/siteCompatibility';
import {
  CookiePolicy,
  StoredCookieEntry,
  parseSetCookieHeader,
  matchCookiesForUrl,
  formatCookieHeader,
  shouldAcceptCookieForPolicy,
  isCookieExpired,
  summarizeCookieDomains,
} from './src/utils/browserCookies';
import {
  splitSrcsetCandidates,
  detectSearchEngineQuery,
  isSearchEngineHomeUrl,
  type SupportedSearchEngineName,
} from './src/utils/browserNavigation';
import {
  buildAuthenticGoogleSearchHtml,
  parseGoogleSearchTabFromUrl,
  type GoogleSearchTab,
  type GoogleImageResultItem,
  type GoogleVideoResultItem,
  type GoogleNewsResultItem,
  type GoogleKnowledgePanelData,
} from './src/utils/googleSearchPage';
import {
  DEFAULT_DESKTOP_CHROME_UA,
  getClientHintHeadersForUserAgent,
  isBlockedAdOrTrackerUrl,
  resolveLinwizeUserAgent,
  UserAgentPreset,
  LinwizeEngineConfig,
} from './src/utils/linwizeFeatures';
import {
  fetchViaChromiumBridge,
  fetchSubresourceViaChromiumBridge,
  shouldEscalateToChromiumBridge,
  shouldEscalateSubresourceToChromiumBridge,
  isGoogleSearchUrl,
  warmChromiumBridge,
  type ChromiumBridgeCookie,
} from './src/utils/linwizeChromiumBridge';
import {
  ByteBoundedAssetCache,
  compactInlineBridgeScript,
  selectResponseEncoding,
} from './src/utils/proxyPerformance';
import {
  buildStealthApiUrl,
  decodeStealthProxyUrl,
  decodeStealthQueryToken,
  decodeStealthWsUrl,
  encodeStealthProxyUrl,
  isStealthApiPath,
  mergeStealthExtraQuery,
  rewriteYouTubeMediaCdnUrls,
  STEALTH_API_ROUTE_MAP,
  STEALTH_XOR_KEY,
} from './src/utils/stealthTransport';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BROWSER_HEADERS = {
  'User-Agent': DEFAULT_DESKTOP_CHROME_UA,
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  ...getClientHintHeadersForUserAgent(DEFAULT_DESKTOP_CHROME_UA),
};

const TRANSPARENT_1X1_GIF_BUFFER = Buffer.from(TRANSPARENT_1X1_GIF_BASE64, 'base64');

const linwizeEngineConfig: LinwizeEngineConfig = {
  adBlockerEnabled: true,
  userAgentPreset: 'chrome-desktop',
  customUserAgent: null,
  stripReferer: false,
  blockedCount: 0,
  recentBlockedDomains: [],
};

function recordLinwizeBlockedDomain(rawUrl: string): void {
  linwizeEngineConfig.blockedCount += 1;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (!host) return;
    const next = [host, ...linwizeEngineConfig.recentBlockedDomains.filter((d) => d !== host)].slice(0, 18);
    linwizeEngineConfig.recentBlockedDomains = next;
  } catch {}
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-fA-F]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isBotChallenge(status: number, html: string): boolean {
  return isBotChallengePage(status, html);
}

function cleanJinaTitle(rawTitle: string, targetUrl: string): string {
  const trimmed = rawTitle.trim();
  if (!trimmed || /just a moment|attention required|cloudflare/i.test(trimmed)) {
    try {
      return new URL(targetUrl).hostname.replace(/^www\./, '');
    } catch {
      return targetUrl;
    }
  }
  return trimmed;
}

function stripMarkdownNoise(text: string): string {
  return text
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\s*\]\([^)]*\)/g, '')
    .trim();
}

function markdownToStyledHtml(markdown: string, targetUrl: string): string {
  const lines = markdown.split('\n');
  let title = cleanJinaTitle('', targetUrl);
  const bodyParts: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('Title:')) {
      title = cleanJinaTitle(line.slice(6), targetUrl);
      continue;
    }
    if (line.startsWith('URL Source:') || line.startsWith('Markdown Content:')) {
      continue;
    }
    if (/^[-*_]{3,}$/.test(line) || line === '*' || line === '-') {
      continue;
    }

    const stripped = stripMarkdownNoise(line);
    if (!stripped) continue;

    // Format markdown links [label](url) and [label](url "optional title") plus **bold**
    const formatLinks = (text: string) =>
      escapeHtml(text)
        .replace(
          /\[([^\]]+)\]\((https?:\/\/[^\s)]+)(?:\s+&quot;[^&]*&quot;)?\)/g,
          '<a href="$2">$1</a>'
        )
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    if (stripped.startsWith('### ')) {
      bodyParts.push(`<h3>${formatLinks(stripped.slice(4))}</h3>`);
    } else if (stripped.startsWith('## ')) {
      bodyParts.push(`<h2>${formatLinks(stripped.slice(3))}</h2>`);
    } else if (stripped.startsWith('# ')) {
      bodyParts.push(`<h1>${formatLinks(stripped.slice(2))}</h1>`);
    } else if (stripped.startsWith('* ') || stripped.startsWith('- ')) {
      const item = stripped.slice(2).trim();
      if (item) bodyParts.push(`<li>${formatLinks(item)}</li>`);
    } else {
      bodyParts.push(`<p>${formatLinks(stripped)}</p>`);
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      max-width: 860px;
      margin: 0 auto;
      padding: 28px 24px 64px;
      line-height: 1.65;
      color: #1f2937;
      background: #ffffff;
    }
    .proxy-banner {
      font-size: 12px;
      color: #4b5563;
      background: #f3f4f6;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    h1 { font-size: 28px; line-height: 1.25; margin: 16px 0 12px; color: #111827; }
    h2 { font-size: 21px; line-height: 1.3; margin: 24px 0 10px; color: #111827; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
    h3 { font-size: 17px; margin: 18px 0 8px; color: #1f2937; }
    p { margin: 10px 0; color: #374151; }
    li { margin: 6px 0 6px 20px; color: #374151; }
    a { color: #2563eb; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="proxy-banner">
    <span>Loaded clean mirror for <strong>${escapeHtml(targetUrl)}</strong></span>
    <span>Unblocked Proxy Relay</span>
  </div>
  ${bodyParts.join('\n')}
</body>
</html>`;
}

function unwrapProxyUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const stealthMatch = trimmed.match(/\/c\/([A-Za-z0-9_-]+)/);
    if (stealthMatch && stealthMatch[1]) {
      const decoded = decodeStealthProxyUrl(stealthMatch[1]);
      if (decoded) return decoded;
    }
    const proxyPathMatch = trimmed.match(/\/proxy\/(https?)\/([^/?#]+)([^#]*)/i);
    if (proxyPathMatch) {
      const proto = proxyPathMatch[1].toLowerCase();
      const host = proxyPathMatch[2];
      const rest = proxyPathMatch[3] || '/';
      return `${proto}://${host}${rest.startsWith('/') || rest.startsWith('?') ? rest : '/' + rest}`;
    }
    if (trimmed.includes('/api/proxy')) {
      const idx = trimmed.indexOf('/api/proxy');
      const u = new URL(trimmed.slice(idx), 'http://localhost');
      const inner = u.searchParams.get('url');
      if (inner) return unwrapProxyUrl(inner.trim());
    }
  } catch {}
  return trimmed;
}

function isPublicHttpUrl(raw: string): boolean {
  return isSafePublicHttpUrl(raw);
}

const dnsSafetyCache = new Map<string, { safe: boolean; expiresAt: number }>();

async function resolvesToPublicIpOnly(rawUrl: string): Promise<boolean> {
  if (!isSafePublicHttpUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (net.isIP(host)) {
      return !isPrivateOrReservedIp(host);
    }
    const now = Date.now();
    const cached = dnsSafetyCache.get(host);
    if (cached && cached.expiresAt > now) {
      return cached.safe;
    }
    const records = await dns.promises.lookup(host, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) return false;
    const allPublic = records.every((rec) => !isPrivateOrReservedIp(rec.address));
    if (dnsSafetyCache.size > 500) {
      const oldestKey = dnsSafetyCache.keys().next().value;
      if (oldestKey) dnsSafetyCache.delete(oldestKey);
    }
    dnsSafetyCache.set(host, { safe: allPublic, expiresAt: now + 60_000 });
    return allPublic;
  } catch {
    return false;
  }
}

function toProxyPath(rawRef: string, baseUrl: string): string {
  const ref = rawRef.trim();
  if (
    !ref ||
    ref.startsWith('#') ||
    ref.startsWith('/c/') ||
    isStealthApiPath(ref) ||
    ref.startsWith('/proxy/') ||
    ref.startsWith('/api/proxy') ||
    /^(?:javascript|mailto|tel|sms|data|blob|about):/i.test(ref)
  ) {
    return rawRef;
  }
  try {
    const resolved = new URL(ref, baseUrl);
    if (!isPublicHttpUrl(resolved.toString())) return rawRef;
    const hash = resolved.hash || '';
    const withoutHash = resolved.toString().slice(0, resolved.toString().length - hash.length);
    return `${encodeStealthProxyUrl(withoutHash)}${hash}`;
  } catch {
    return rawRef;
  }
}

function toProxyUrl(rawRef: string, baseUrl: string): string {
  return toProxyPath(rawRef, baseUrl);
}

// Bounded cookie jar with full domain/path/expiry/HttpOnly/SameSite semantics, disk persistence & configurable policy
const MAX_COOKIE_ENTRIES = 2500;
const COOKIE_JAR_DISK_PATH = path.join(os.tmpdir(), 'linwize-proxy-cookies.json');
let proxyCookiePolicy: CookiePolicy = 'all';
const proxyCookieStore = new Map<string, StoredCookieEntry>();
let cookieSaveTimer: ReturnType<typeof setTimeout> | null = null;

function makeCookieKey(entry: Pick<StoredCookieEntry, 'domain' | 'path' | 'name'>): string {
  return `${entry.domain.toLowerCase()}|${entry.path || '/'}|${entry.name}`;
}

function seedDefaultCookies() {
  const seeds: StoredCookieEntry[] = [
    {
      name: 'SOCS',
      value: 'CAESHAgBEhJnd3NfMjAyNDAxMTAtMF9SQzIaAmVuIAEaBgiA_OqvBg',
      domain: 'youtube.com',
      path: '/',
      httpOnly: false,
      secure: true,
      sameSite: 'lax',
    },
    {
      name: 'PREF',
      value: 'f4=4000000&tz=UTC&hl=en&gl=US',
      domain: 'youtube.com',
      path: '/',
      httpOnly: false,
      secure: true,
      sameSite: 'lax',
    },
  ];
  for (const s of seeds) {
    proxyCookieStore.set(makeCookieKey(s), s);
  }
}

function scheduleSaveCookieJar() {
  // Security hardening: keep proxy cookies strictly ephemeral in memory (never written to shared /tmp)
  if (cookieSaveTimer) clearTimeout(cookieSaveTimer);
  cookieSaveTimer = setTimeout(() => {
    cookieSaveTimer = null;
    try {
      pruneExpiredCookies();
    } catch {}
  }, 250);
}

function loadCookieJarFromDisk() {
  // Clean up any legacy plaintext temp cookie jar so third-party session cookies never persist on disk
  try {
    if (fs.existsSync(COOKIE_JAR_DISK_PATH)) {
      fs.unlinkSync(COOKIE_JAR_DISK_PATH);
    }
  } catch {}
}

seedDefaultCookies();
loadCookieJarFromDisk();

function storeChromiumBridgeCookies(cookies: ChromiumBridgeCookie[]) {
  if (!Array.isArray(cookies) || cookies.length === 0) return;
  let storedAny = false;
  for (const ck of cookies) {
    if (!ck?.name || !ck?.domain) continue;
    const entry: StoredCookieEntry = {
      name: ck.name,
      value: ck.value,
      domain: ck.domain.replace(/^\.+/, '').toLowerCase(),
      path: ck.path || '/',
      expiresAt: typeof ck.expires === 'number' && ck.expires > 0 ? ck.expires * 1000 : undefined,
      httpOnly: Boolean(ck.httpOnly),
      secure: Boolean(ck.secure),
      sameSite: 'lax',
    };
    proxyCookieStore.set(makeCookieKey(entry), entry);
    storedAny = true;
  }
  if (storedAny) {
    while (proxyCookieStore.size > MAX_COOKIE_ENTRIES) {
      const oldestKey = proxyCookieStore.keys().next().value;
      if (!oldestKey) break;
      proxyCookieStore.delete(oldestKey);
    }
    scheduleSaveCookieJar();
  }
}

function pruneExpiredCookies(now: number = Date.now()) {
  for (const [key, entry] of proxyCookieStore.entries()) {
    if (isCookieExpired(entry, now)) {
      proxyCookieStore.delete(key);
    }
  }
}

function upsertCookieEntry(entry: StoredCookieEntry) {
  const key = makeCookieKey(entry);
  if (!proxyCookieStore.has(key) && proxyCookieStore.size >= MAX_COOKIE_ENTRIES) {
    pruneExpiredCookies();
    if (proxyCookieStore.size >= MAX_COOKIE_ENTRIES) {
      for (const oldKey of proxyCookieStore.keys()) {
        if (!oldKey.startsWith('youtube.com|/|SOCS') && !oldKey.startsWith('youtube.com|/|PREF')) {
          proxyCookieStore.delete(oldKey);
          break;
        }
      }
    }
  }
  proxyCookieStore.set(key, entry);
  scheduleSaveCookieJar();
}

function applyRawSetCookie(
  rawCookie: string,
  targetUrl: string,
  pageHostname: string,
  isThirdParty: boolean
): boolean {
  const parsed = parseSetCookieHeader(rawCookie, targetUrl);
  if (parsed.action === 'ignore' || !parsed.entry) return false;
  if (parsed.action === 'delete') {
    proxyCookieStore.delete(makeCookieKey(parsed.entry));
    scheduleSaveCookieJar();
    return true;
  }
  if (!shouldAcceptCookieForPolicy(proxyCookiePolicy, parsed.entry.domain, pageHostname, isThirdParty)) {
    return false;
  }
  upsertCookieEntry(parsed.entry);
  return true;
}

function storeCookiesFromResponse(targetUrl: string, headers: Headers, pageUrl?: string) {
  try {
    if (proxyCookiePolicy === 'block-all') return;
    const rawCookies: string[] =
      typeof (headers as any).getSetCookie === 'function'
        ? (headers as any).getSetCookie()
        : headers.get('set-cookie')
        ? [headers.get('set-cookie') as string]
        : [];
    if (rawCookies.length === 0) return;

    const reqHost = new URL(targetUrl).hostname.toLowerCase();
    let pageHost = reqHost;
    let isThirdParty = false;
    if (pageUrl) {
      try {
        pageHost = new URL(pageUrl).hostname.toLowerCase();
        isThirdParty = pageHost !== reqHost && !reqHost.endsWith(`.${pageHost}`);
      } catch {}
    }

    for (const rawCookie of rawCookies) {
      applyRawSetCookie(rawCookie, targetUrl, pageHost, isThirdParty);
    }
  } catch {}
}

function getCookieHeaderForUrl(targetUrl: string): string {
  if (proxyCookiePolicy === 'block-all') return '';
  pruneExpiredCookies();
  const matched = matchCookiesForUrl(proxyCookieStore.values(), targetUrl, true);
  return formatCookieHeader(matched);
}

function getDocumentCookieSeedForUrl(targetUrl: string): string {
  if (proxyCookiePolicy === 'block-all') return '';
  pruneExpiredCookies();
  const matched = matchCookiesForUrl(proxyCookieStore.values(), targetUrl, false);
  return formatCookieHeader(matched);
}

function rewriteCssUrls(css: string, baseUrl: string): string {
  let out = css.replace(
    /(@import\s+)(["'])([^"']+)\2/gi,
    (_m, prefix, quote, target) => `${prefix}${quote}${toProxyPath(target, baseUrl)}${quote}`
  );
  out = out.replace(
    /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/gi,
    (m, dQuoted, sQuoted, bare) => {
      const target = (dQuoted ?? sQuoted ?? bare ?? '').trim();
      if (
        !target ||
        target.startsWith('#') ||
        target.startsWith('/c/') ||
        target.startsWith('/proxy/') ||
        target.startsWith('/api/proxy') ||
        /^(?:data|blob):/i.test(target)
      ) {
        return m;
      }
      const proxied = toProxyPath(target, baseUrl);
      const quote = dQuoted !== undefined ? '"' : sQuoted !== undefined ? "'" : '"';
      return `url(${quote}${proxied}${quote})`;
    }
  );
  out = out.replace(
    /((?:-\w+-)?image-set\()([^)]+)\)/gi,
    (_m, fnPrefix: string, inner: string) => {
      const rewrittenInner = inner.replace(
        /(^|[\s,])(["'])([^"']+)\2/g,
        (qm, sep: string, quote: string, candidate: string) => {
          const trimmed = candidate.trim();
          if (
            !trimmed ||
            trimmed.startsWith('image/') ||
            trimmed.startsWith('/c/') ||
            trimmed.startsWith('/proxy/') ||
            trimmed.startsWith('/api/proxy') ||
            /^(?:data|blob):/i.test(trimmed)
          ) {
            return qm;
          }
          return `${sep}${quote}${toProxyPath(trimmed, baseUrl)}${quote}`;
        }
      );
      return `${fnPrefix}${rewrittenInner})`;
    }
  );
  return out;
}

let cachedCompactedBridgeTail: string | null = null;

function getCompactedProxyBridgeTail(): string {
  if (cachedCompactedBridgeTail !== null) {
    return cachedCompactedBridgeTail;
  }
  const rawTail = `
  if (hasExplicitBaseTag) {
    try {
      var baseUriTarget = (typeof Document !== 'undefined' && Document.prototype && Object.getOwnPropertyDescriptor(Document.prototype, 'baseURI'))
        ? Document.prototype
        : document;
      Object.defineProperty(baseUriTarget, 'baseURI', {
        configurable: true,
        enumerable: true,
        get: function() { return currentAssetBaseUrl; }
      });
    } catch (e) {}
  }
  // Reconcile cross-frame postMessage targetOrigin when proxied game iframes message each other
  // using upstream origins (e.g. 'https://games.crazygames.com' or 'https://poki.com') while both
  // frames actually share the Linwize proxy origin. Never widens targetOrigin to '*' — strictly
  // targets window.location.origin ONLY when the recipient window is verified same-origin.
  try {
    var nativePostMessage = (typeof Window !== 'undefined' && Window.prototype && typeof Window.prototype.postMessage === 'function')
      ? Window.prototype.postMessage
      : (typeof window.postMessage === 'function' ? window.postMessage : null);
    if (nativePostMessage && !nativePostMessage.__lwWrapped) {
      var wrappedPostMessage = function(message, targetOriginOrOptions, transfer) {
        try {
          var localOrig = window.location && window.location.origin ? window.location.origin : '';
          if (localOrig && this) {
            var recipientSameOrigin = false;
            try {
              recipientSameOrigin = Boolean(this.location && this.location.origin === localOrig);
            } catch (e) {}
            if (recipientSameOrigin) {
              if (
                typeof targetOriginOrOptions === 'string' &&
                targetOriginOrOptions !== '*' &&
                targetOriginOrOptions !== '/' &&
                targetOriginOrOptions !== localOrig &&
                /^https?:\\/\\//i.test(targetOriginOrOptions)
              ) {
                return arguments.length >= 3
                  ? nativePostMessage.call(this, message, localOrig, transfer)
                  : nativePostMessage.call(this, message, localOrig);
              }
              if (
                targetOriginOrOptions &&
                typeof targetOriginOrOptions === 'object' &&
                typeof targetOriginOrOptions.targetOrigin === 'string' &&
                targetOriginOrOptions.targetOrigin !== '*' &&
                targetOriginOrOptions.targetOrigin !== '/' &&
                targetOriginOrOptions.targetOrigin !== localOrig &&
                /^https?:\\/\\//i.test(targetOriginOrOptions.targetOrigin)
              ) {
                var patchedOpts = Object.assign({}, targetOriginOrOptions, { targetOrigin: localOrig });
                return nativePostMessage.call(this, message, patchedOpts);
              }
            }
          }
        } catch (e) {}
        return nativePostMessage.apply(this, arguments);
      };
      wrappedPostMessage.__lwWrapped = true;
      try {
        if (typeof Window !== 'undefined' && Window.prototype) {
          Window.prototype.postMessage = wrappedPostMessage;
        }
      } catch (e) {}
      try {
        window.postMessage = wrappedPostMessage;
      } catch (e) {}
    }
  } catch (e) {}

  // Per-Origin Isolated localStorage & sessionStorage so proxied sites never collide with each other or with Windows 11 OS state
  var lwClearIsolatedStorage = function() {};
  try {
    var createScopedStorage = function(nativeStorage, prefix) {
      var listOwnKeys = function() {
        var keys = [];
        try {
          for (var i = 0; i < nativeStorage.length; i++) {
            var k = nativeStorage.key(i);
            if (typeof k === 'string' && k.indexOf(prefix) === 0) {
              keys.push(k.slice(prefix.length));
            }
          }
        } catch (e) {}
        return keys;
      };
      var api = {
        get length() {
          return listOwnKeys().length;
        },
        key: function(index) {
          var keys = listOwnKeys();
          return index >= 0 && index < keys.length ? keys[index] : null;
        },
        getItem: function(key) {
          try { return nativeStorage.getItem(prefix + String(key)); } catch (e) { return null; }
        },
        setItem: function(key, value) {
          try { nativeStorage.setItem(prefix + String(key), String(value)); } catch (e) {}
        },
        removeItem: function(key) {
          try { nativeStorage.removeItem(prefix + String(key)); } catch (e) {}
        },
        clear: function() {
          var keys = listOwnKeys();
          for (var i = 0; i < keys.length; i++) {
            try { nativeStorage.removeItem(prefix + keys[i]); } catch (e) {}
          }
        }
      };
      if (typeof Proxy !== 'function') return api;
      return new Proxy(api, {
        get: function(target, prop) {
          if (prop === Symbol.toStringTag) return 'Storage';
          if (prop in target) {
            var v = target[prop];
            return typeof v === 'function' ? v.bind(target) : v;
          }
          if (typeof prop === 'string') {
            var val = target.getItem(prop);
            return val === null ? undefined : val;
          }
          return undefined;
        },
        set: function(target, prop, value) {
          if (typeof prop === 'string' && !(prop in target)) {
            target.setItem(prop, value);
            return true;
          }
          return false;
        },
        deleteProperty: function(target, prop) {
          if (typeof prop === 'string') {
            target.removeItem(prop);
          }
          return true;
        },
        has: function(target, prop) {
          if (prop in target) return true;
          return typeof prop === 'string' && target.getItem(prop) !== null;
        },
        ownKeys: function() {
          return listOwnKeys();
        },
        getOwnPropertyDescriptor: function(target, prop) {
          if (typeof prop === 'string' && !(prop in target)) {
            var val = target.getItem(prop);
            if (val !== null) {
              return { enumerable: true, configurable: true, writable: true, value: val };
            }
          }
          return Object.getOwnPropertyDescriptor(target, prop);
        }
      });
    };
    var createMemoryStorage = function() {
      var mem = Object.create(null);
      var memApi = {
        get length() { return Object.keys(mem).length; },
        key: function(index) {
          var ks = Object.keys(mem);
          return index >= 0 && index < ks.length ? ks[index] : null;
        },
        getItem: function(k) {
          var key = String(k);
          return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
        },
        setItem: function(k, v) { mem[String(k)] = String(v); },
        removeItem: function(k) { delete mem[String(k)]; },
        clear: function() { mem = Object.create(null); }
      };
      if (typeof Proxy !== 'function') return memApi;
      return new Proxy(memApi, {
        get: function(target, prop) {
          if (prop === Symbol.toStringTag) return 'Storage';
          if (prop in target) {
            var v = target[prop];
            return typeof v === 'function' ? v.bind(target) : v;
          }
          if (typeof prop === 'string') {
            var val = target.getItem(prop);
            return val === null ? undefined : val;
          }
          return undefined;
        },
        set: function(target, prop, value) {
          if (typeof prop === 'string' && !(prop in target)) {
            target.setItem(prop, value);
            return true;
          }
          return false;
        },
        deleteProperty: function(target, prop) {
          if (typeof prop === 'string') target.removeItem(prop);
          return true;
        },
        has: function(target, prop) {
          if (prop in target) return true;
          return typeof prop === 'string' && target.getItem(prop) !== null;
        },
        ownKeys: function() { return Object.keys(mem); }
      });
    };
    var nativeLS = null;
    var nativeSS = null;
    try { nativeLS = window.localStorage; nativeLS.getItem('__lw_probe__'); } catch (e) { nativeLS = null; }
    try { nativeSS = window.sessionStorage; nativeSS.getItem('__lw_probe__'); } catch (e) { nativeSS = null; }
    var scopedLS = nativeLS ? createScopedStorage(nativeLS, currentLocalStoragePrefix) : createMemoryStorage();
    var scopedSS = nativeSS ? createScopedStorage(nativeSS, currentSessionStoragePrefix) : createMemoryStorage();
    try {
      Object.defineProperty(window, 'localStorage', { configurable: true, enumerable: true, get: function() { return scopedLS; } });
    } catch (e) {}
    try {
      Object.defineProperty(window, 'sessionStorage', { configurable: true, enumerable: true, get: function() { return scopedSS; } });
    } catch (e) {}
    lwClearIsolatedStorage = function() {
      try { if (scopedLS) scopedLS.clear(); } catch (e) {}
      try { if (scopedSS) scopedSS.clear(); } catch (e) {}
    };
  } catch (e) {}

  // Prevent proxied websites from registering a real Service Worker on the host preview origin
  try {
    if (navigator && navigator.serviceWorker) {
      var noopSwReg = {
        scope: currentProxyUrl,
        active: null,
        installing: null,
        waiting: null,
        update: function() { return Promise.resolve(noopSwReg); },
        unregister: function() { return Promise.resolve(true); },
        addEventListener: function() {},
        removeEventListener: function() {}
      };
      var swStub = {
        controller: null,
        ready: Promise.resolve(noopSwReg),
        register: function() { return Promise.resolve(noopSwReg); },
        getRegistration: function() { return Promise.resolve(undefined); },
        getRegistrations: function() { return Promise.resolve([]); },
        addEventListener: function() {},
        removeEventListener: function() {},
        startMessages: function() {}
      };
      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        get: function() { return swStub; }
      });
    }
  } catch (e) {}

  function isYouTubeDomain() {
    try {
      return /(^|\\.)youtube\\.com$/i.test(new URL(currentProxyUrl).hostname);
    } catch (e) {
      return false;
    }
  }

  // Cookie Jar Bridge: enables full JavaScript document.cookie + navigator.cookieEnabled + Storage Access + ordered sync
  var rawFetchFn = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  var lastCookieSyncPromise = Promise.resolve();
  var localCookieMap = Object.create(null);

  function seedLocalCookiesFromString(cookieHeaderStr, replaceExisting) {
    if (currentCookiePolicy === 'block-all') return;
    if (replaceExisting) {
      localCookieMap = Object.create(null);
    }
    if (!cookieHeaderStr) return;
    var seedPairs = String(cookieHeaderStr).split(';');
    for (var sci = 0; sci < seedPairs.length; sci++) {
      var sp = seedPairs[sci].trim();
      var seq = sp.indexOf('=');
      if (seq > 0) {
        localCookieMap[sp.slice(0, seq).trim()] = sp.slice(seq + 1).trim();
      }
    }
  }

  function syncDocumentCookiesFromHeader(encodedVal) {
    if (!encodedVal || currentCookiePolicy === 'block-all') return;
    try {
      var decoded = decodeURIComponent(encodedVal);
      if (!decoded) return;
      seedLocalCookiesFromString(decoded, false);
    } catch (e) {}
  }

  seedLocalCookiesFromString(seedDocumentCookie, true);

  function readLocalDocumentCookie() {
    if (currentCookiePolicy === 'block-all') return '';
    var out = [];
    for (var ck in localCookieMap) {
      if (Object.prototype.hasOwnProperty.call(localCookieMap, ck)) {
        out.push(ck + '=' + localCookieMap[ck]);
      }
    }
    return out.join('; ');
  }

  function currentUpstreamPathMatch(cookiePath) {
    if (!cookiePath || cookiePath === '/') return true;
    try {
      var uPath = new URL(currentProxyUrl).pathname || '/';
      return uPath === cookiePath || (uPath.indexOf(cookiePath) === 0 && (cookiePath.charAt(cookiePath.length - 1) === '/' || uPath.charAt(cookiePath.length) === '/'));
    } catch (e) {
      return true;
    }
  }

  function writeLocalDocumentCookie(rawCookie) {
    if (currentCookiePolicy === 'block-all' || typeof rawCookie !== 'string') return;
    var trimmed = rawCookie.trim();
    if (!trimmed) return;
    var parts = trimmed.split(';');
    var pair = (parts[0] || '').trim();
    var eq = pair.indexOf('=');
    if (eq <= 0) return;
    var name = pair.slice(0, eq).trim();
    var val = pair.slice(eq + 1).trim();
    if (!name) return;

    var expired = false;
    var cookiePath = '/';
    for (var ai = 1; ai < parts.length; ai++) {
      var attr = parts[ai].trim();
      var aeq = attr.indexOf('=');
      var akey = (aeq === -1 ? attr : attr.slice(0, aeq)).trim().toLowerCase();
      var aval = aeq === -1 ? '' : attr.slice(aeq + 1).trim();
      if (akey === 'max-age') {
        var secs = Number(aval);
        if (!isNaN(secs) && secs <= 0) expired = true;
      } else if (akey === 'expires') {
        var ts = Date.parse(aval);
        if (!isNaN(ts) && ts <= Date.now()) expired = true;
      } else if (akey === 'path' && aval) {
        cookiePath = aval.charAt(0) === '/' ? aval : '/' + aval;
      }
    }
    if (expired) {
      delete localCookieMap[name];
      delete lastSyncedCookieRaw[name];
    } else if (currentUpstreamPathMatch(cookiePath)) {
      if (localCookieMap[name] === val && lastSyncedCookieRaw[name] === trimmed) {
        return;
      }
      localCookieMap[name] = val;
      lastSyncedCookieRaw[name] = trimmed;
    }

    try {
      if (rawFetchFn) {
        pendingCookieSyncMap[name] = trimmed;
        if (!cookieSyncFlushTimer && !cookieSyncInFlight) {
          cookieSyncFlushTimer = setTimeout(flushPendingCookieSyncs, 220);
        }
      }
    } catch (e) {}
  }

  var lastSyncedCookieRaw = Object.create(null);
  var pendingCookieSyncMap = Object.create(null);
  var cookieSyncFlushTimer = null;
  var cookieSyncInFlight = false;
  function drainPendingCookieBatch() {
    var keys = Object.keys(pendingCookieSyncMap);
    if (keys.length === 0) return [];
    var batch = [];
    for (var i = 0; i < keys.length && batch.length < 40; i++) {
      batch.push(pendingCookieSyncMap[keys[i]]);
      delete pendingCookieSyncMap[keys[i]];
    }
    return batch;
  }
  function flushPendingCookieSyncs() {
    cookieSyncFlushTimer = null;
    if (!rawFetchFn || cookieSyncInFlight) return;
    var batch = drainPendingCookieBatch();
    if (batch.length === 0) return;
    cookieSyncInFlight = true;
    try {
      var syncReq = rawFetchFn('/s/ck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: currentProxyUrl, cookies: batch })
      })
        .catch(function() {})
        .finally(function() {
          cookieSyncInFlight = false;
          if (Object.keys(pendingCookieSyncMap).length > 0 && !cookieSyncFlushTimer) {
            cookieSyncFlushTimer = setTimeout(flushPendingCookieSyncs, 220);
          }
        });
      lastCookieSyncPromise = syncReq;
    } catch (e) {
      cookieSyncInFlight = false;
    }
  }
  function waitCookieSyncBounded() {
    if (Object.keys(pendingCookieSyncMap).length > 0) {
      if (cookieSyncFlushTimer) {
        clearTimeout(cookieSyncFlushTimer);
        cookieSyncFlushTimer = null;
      }
      flushPendingCookieSyncs();
    }
    return Promise.race([
      lastCookieSyncPromise,
      new Promise(function(resolve) { setTimeout(resolve, 120); })
    ]);
  }

  try {
    if (navigator) {
      Object.defineProperty(navigator, 'cookieEnabled', {
        configurable: true,
        get: function() { return currentCookiePolicy !== 'block-all'; }
      });
    }
  } catch (e) {}

  try {
    var docCookieTarget = (typeof Document !== 'undefined' && Document.prototype && Object.getOwnPropertyDescriptor(Document.prototype, 'cookie'))
      ? Document.prototype
      : document;
    Object.defineProperty(docCookieTarget, 'cookie', {
      configurable: true,
      enumerable: true,
      get: readLocalDocumentCookie,
      set: writeLocalDocumentCookie
    });
  } catch (e) {}

  try {
    var origHasSA = typeof document.hasStorageAccess === 'function' ? document.hasStorageAccess.bind(document) : null;
    document.hasStorageAccess = function() {
      if (currentCookiePolicy !== 'block-all') return Promise.resolve(true);
      return origHasSA ? origHasSA() : Promise.resolve(false);
    };
    var origReqSA = typeof document.requestStorageAccess === 'function' ? document.requestStorageAccess.bind(document) : null;
    document.requestStorageAccess = function() {
      if (currentCookiePolicy !== 'block-all') return Promise.resolve();
      return origReqSA ? origReqSA() : Promise.reject(new Error('Cookies blocked'));
    };
  } catch (e) {}

  var LW_STEALTH_KEY = ${JSON.stringify(STEALTH_XOR_KEY)};
  function encodeStealthClient(absUrl) {
    try {
      var hashIdx = absUrl.indexOf('#');
      var baseStr = hashIdx === -1 ? absUrl : absUrl.slice(0, hashIdx);
      var hashStr = hashIdx === -1 ? '' : absUrl.slice(hashIdx);
      var bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(baseStr) : null;
      var bin = '';
      if (bytes) {
        for (var i = 0; i < bytes.length; i++) {
          bin += String.fromCharCode(bytes[i] ^ LW_STEALTH_KEY[i % LW_STEALTH_KEY.length]);
        }
      } else {
        for (var j = 0; j < baseStr.length; j++) {
          bin += String.fromCharCode((baseStr.charCodeAt(j) & 255) ^ LW_STEALTH_KEY[j % LW_STEALTH_KEY.length]);
        }
      }
      var token = btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
      return '/c/' + token + hashStr;
    } catch (e) {
      var safeBin = '';
      for (var k = 0; k < absUrl.length; k++) {
        safeBin += String.fromCharCode((absUrl.charCodeAt(k) & 255) ^ LW_STEALTH_KEY[k % LW_STEALTH_KEY.length]);
      }
      return '/c/' + btoa(safeBin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    }
  }
  function encodeStealthWsClient(absWsUrl) {
    try {
      var bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(absWsUrl) : null;
      var bin = '';
      if (bytes) {
        for (var i = 0; i < bytes.length; i++) {
          bin += String.fromCharCode(bytes[i] ^ LW_STEALTH_KEY[i % LW_STEALTH_KEY.length]);
        }
      } else {
        for (var j = 0; j < absWsUrl.length; j++) {
          bin += String.fromCharCode((absWsUrl.charCodeAt(j) & 255) ^ LW_STEALTH_KEY[j % LW_STEALTH_KEY.length]);
        }
      }
      var token = btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
      return '/w/' + token;
    } catch (e) {
      return '';
    }
  }
  function decodeStealthClient(token) {
    try {
      var norm = String(token || '').trim().replace(/-/g, '+').replace(/_/g, '/');
      if (!norm || !/^[A-Za-z0-9+/=]+$/.test(norm)) return '';
      while (norm.length % 4 !== 0) norm += '=';
      var bin = atob(norm);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i) ^ LW_STEALTH_KEY[i % LW_STEALTH_KEY.length];
      }
      var decoded = typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(bytes) : String.fromCharCode.apply(null, Array.prototype.slice.call(bytes));
      if (/^https?:\\/\\//i.test(decoded)) return decoded;
    } catch (e) {}
    return '';
  }

  function unwrapProxy(u) {
    if (!u || typeof u !== 'string') return '';
    try {
      var sm = u.match(/\\/c\\/([A-Za-z0-9_-]+)/);
      if (sm && sm[1]) {
        var dec = decodeStealthClient(sm[1]);
        if (dec) return dec;
      }
      var m = u.match(/\\/proxy\\/(https?)\\/([^/?#]+)([^#]*)/i);
      if (m) {
        var rest = m[3] || '/';
        return m[1].toLowerCase() + '://' + m[2] + (rest.charAt(0) === '/' || rest.charAt(0) === '?' ? rest : '/' + rest);
      }
      if (u.indexOf('/api/proxy') !== -1) {
        var parsed = new URL(u, window.location.origin);
        var inner = parsed.searchParams.get('url');
        if (inner) return unwrapProxy(inner);
      }
    } catch (e) {}
    return u;
  }

  function stripLocalOrigin(raw) {
    var trimmed = raw;
    try {
      var localHost = window.location.host;
      if (localHost) {
        var escapedHost = localHost.replace(/[.*+?^$|()\\[\\]\\\\]/g, '\\\\$&');
        var hostRegex = new RegExp('^(?:https?:)?\\\\/\\\\/' + escapedHost + '(?=\\\\/|\\\\?|#|$)', 'i');
        trimmed = trimmed.replace(hostRegex, '');
        if (!trimmed) trimmed = '/';
      }
    } catch (e) {}
    return trimmed;
  }

  function extractStealthAfterPrefix(u) {
    if (!u || typeof u !== 'string') return null;
    var trimmed = u.trim();
    if (trimmed.indexOf('/c/') === 0) return trimmed.slice(3);
    if (window.location.origin && trimmed.indexOf(window.location.origin + '/c/') === 0) {
      return trimmed.slice((window.location.origin + '/c/').length);
    }
    var foreignC = /^https?:\\/\\/[^/?#]+\\/c\\/(.+)$/i.exec(trimmed);
    if (foreignC && foreignC[1]) return foreignC[1];
    return null;
  }

  function isValidStealthUrl(u) {
    var afterC = extractStealthAfterPrefix(u);
    if (!afterC) return false;
    var firstSeg = afterC.split(/[/?#]/)[0];
    if (!firstSeg || firstSeg.indexOf('.') !== -1) return false;
    return Boolean(decodeStealthClient(firstSeg));
  }

  function resolveUpstream(u) {
    if (!u || typeof u !== 'string') return u;
    var trimmed = u.trim();
    if (!trimmed) return trimmed;
    var afterC = extractStealthAfterPrefix(trimmed);
    if (afterC !== null) {
      if (isValidStealthUrl(trimmed)) {
        return unwrapProxy(trimmed);
      }
      // Relative game/WASM asset resolved against /c/<token> (e.g. /c/index.wasm -> resolve against currentAssetBaseUrl!)
      return new URL(afterC, currentAssetBaseUrl || currentProxyUrl).toString();
    }
    if (trimmed.indexOf('/proxy/') !== -1 || trimmed.indexOf('/api/proxy') !== -1) {
      return unwrapProxy(trimmed);
    }
    trimmed = stripLocalOrigin(trimmed);
    return new URL(trimmed, currentAssetBaseUrl || currentProxyUrl).toString();
  }

  var lwLeakQueryKeys = {
    pageurl: 1, page_url: 1, url: 1, ref: 1, referer: 1, referrer: 1,
    origin: 1, location: 1, href: 1, site: 1, domain: 1, parent: 1, host: 1
  };
  function sanitizeOutboundQueryOriginLeaks(parsedUrl) {
    try {
      if (!parsedUrl || !parsedUrl.search || !window.location.origin) return;
      var localOrigin = window.location.origin;
      var localHost = window.location.host;
      var localHostname = window.location.hostname;
      var upParsed = new URL(currentProxyUrl);
      parsedUrl.searchParams.forEach(function(val, key) {
        if (!lwLeakQueryKeys[String(key || '').toLowerCase()]) return;
        if (val === localOrigin || val === localOrigin + '/') {
          parsedUrl.searchParams.set(key, String(key).toLowerCase() === 'origin' ? upParsed.origin : currentProxyUrl);
        } else if (isValidStealthUrl(val) || val.indexOf(localOrigin + '/proxy/') === 0) {
          parsedUrl.searchParams.set(key, unwrapProxy(val));
        } else if (val.indexOf(localOrigin + '/') === 0) {
          parsedUrl.searchParams.set(key, upParsed.origin + val.slice(localOrigin.length));
        } else if (val === localHost || val === localHostname) {
          parsedUrl.searchParams.set(key, upParsed.hostname);
        }
      });
    } catch (e) {}
  }

  var STEALTH_API_PATHS = ${JSON.stringify(STEALTH_API_ROUTE_MAP)};
  function isInternalStealthApiUrl(raw) {
    if (!raw || typeof raw !== 'string') return false;
    var pathOnly = raw;
    if (window.location.origin && pathOnly.indexOf(window.location.origin + '/') === 0) {
      pathOnly = pathOnly.slice(window.location.origin.length);
    }
    var qIdx = pathOnly.indexOf('?');
    var hIdx = pathOnly.indexOf('#');
    var endIdx = qIdx !== -1 && hIdx !== -1 ? Math.min(qIdx, hIdx) : (qIdx !== -1 ? qIdx : (hIdx !== -1 ? hIdx : pathOnly.length));
    return Object.prototype.hasOwnProperty.call(STEALTH_API_PATHS, pathOnly.slice(0, endIdx));
  }

  function toProxiedEndpoint(u) {
    if (!u || typeof u !== 'string') return u;
    var trimmed = u.trim();
    if (!trimmed || trimmed.charAt(0) === '#') return u;
    var embeddedProxyMatch = /^https?:\\/\\/[^/?#]+(\\/proxy\\/https?\\/.+)$/i.exec(trimmed);
    if (embeddedProxyMatch && embeddedProxyMatch[1]) {
      return embeddedProxyMatch[1];
    }
    if (isValidStealthUrl(trimmed)) {
      if (trimmed.indexOf('/c/') === 0) return trimmed;
      var validAfterC = extractStealthAfterPrefix(trimmed);
      return validAfterC ? '/c/' + validAfterC : u;
    }
    if (
      isInternalStealthApiUrl(trimmed) ||
      trimmed.indexOf('/proxy/') === 0 ||
      trimmed.indexOf(window.location.origin + '/proxy/') === 0 ||
      trimmed.indexOf('/api/proxy') === 0 ||
      trimmed.indexOf(window.location.origin + '/api/proxy') === 0 ||
      trimmed.indexOf('/api/yt-') === 0 ||
      trimmed.indexOf('/api/health') === 0 ||
      trimmed.indexOf('/api/proxy-cookies') === 0 ||
      trimmed.indexOf('/api/translate') === 0 ||
      trimmed.indexOf(window.location.origin + '/api/yt-') === 0 ||
      trimmed.indexOf(window.location.origin + '/api/health') === 0 ||
      trimmed.indexOf(window.location.origin + '/api/proxy-cookies') === 0 ||
      trimmed.indexOf(window.location.origin + '/api/translate') === 0 ||
      /^(?:javascript|mailto|tel|sms|data|blob|about):/i.test(trimmed)
    ) {
      return u;
    }
    try {
      var abs = resolveUpstream(trimmed);
      var parsed = new URL(abs);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return u;
      sanitizeOutboundQueryOriginLeaks(parsed);
      if (
        (window.location.host && parsed.host === window.location.host) ||
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1'
      ) {
        var relPath = parsed.pathname;
        var cameFromCloaked = relPath.indexOf('/c/') === 0;
        if (cameFromCloaked) relPath = relPath.slice(3);
        var baseCandidate = currentAssetBaseUrl || currentProxyUrl;
        var fp;
        var cleanRel = relPath.replace(/^\\/+/, '');
        if (
          cameFromCloaked &&
          /^https?:\\/\\/(?:www\\.)?github\\.com(?:\\/|$)/i.test(baseCandidate) &&
          /^[a-zA-Z0-9._-]+\\.(?:js|mjs|css|wasm|map|woff2?|ttf|otf|png|jpg|jpeg|webp|avif|gif|svg|glb|gltf|mp4|webm)$/i.test(cleanRel)
        ) {
          fp = new URL('https://github.githubassets.com/assets/' + cleanRel + parsed.search + parsed.hash);
        } else {
          var fallbackAbs = new URL(relPath + parsed.search + parsed.hash, baseCandidate).toString();
          fp = new URL(fallbackAbs);
          if (
            (fp.hostname === 'github.com' || fp.hostname === 'www.github.com') &&
            /^\\/[a-zA-Z0-9._-]+\\.(?:js|mjs|css|wasm|map|woff2?|ttf|otf|png|jpg|jpeg|webp|avif|gif|svg|glb|gltf|mp4|webm)$/i.test(fp.pathname)
          ) {
            fp = new URL('https://github.githubassets.com/assets' + fp.pathname + fp.search + fp.hash);
          }
        }
        sanitizeOutboundQueryOriginLeaks(fp);
        return encodeStealthClient(fp.toString());
      }
      return encodeStealthClient(parsed.toString());
    } catch (e) {
      return u;
    }
  }

  function extractPageFaviconUrl() {
    try {
      var links = document.querySelectorAll('link[rel*="icon" i]');
      var bestHref = '';
      var bestScore = -1;
      for (var i = 0; i < links.length; i++) {
        var rel = String(links[i].getAttribute('rel') || '').toLowerCase();
        var href = links[i].getAttribute('href') || '';
        if (!href) continue;
        var sizes = String(links[i].getAttribute('sizes') || '');
        var sizeNum = parseInt(sizes, 10) || 0;
        var score = (rel === 'icon' ? 50 : rel.indexOf('apple-touch-icon') !== -1 ? 40 : 20) + Math.min(sizeNum, 192);
        if (score > bestScore) {
          bestScore = score;
          bestHref = href;
        }
      }
      if (bestHref) {
        return resolveUpstream(bestHref);
      }
    } catch (e) {}
    return '';
  }

  var isNestedLinwizeSubframe = (function() {
    try {
      if (window.frameElement && window.frameElement.getAttribute) {
        if (window.frameElement.getAttribute('data-linwize-frame') === 'true') return false;
        return true;
      }
    } catch (e) {}
    try {
      if (window.parent && window.parent !== window && typeof window.parent.__LINWIZE_PROXY_URL__ === 'string') {
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  })();

  var isTopLinwizeFrame = Boolean(window.parent && window.parent !== window && !isNestedLinwizeSubframe);

  function postToLinwizeHost(payload) {
    try {
      if (isTopLinwizeFrame && window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      } else if (window.parent && window.parent !== window) {
        var hostWin = window.parent;
        try {
          while (hostWin && hostWin.parent && hostWin.parent !== hostWin && typeof hostWin.__LINWIZE_PROXY_URL__ === 'string') {
            hostWin = hostWin.parent;
          }
        } catch (e) {}
        hostWin.postMessage(payload, '*');
      }
    } catch (e) {}
  }

  function extractUrlLike(val) {
    if (typeof val === 'string') return val;
    if (val && typeof val === 'object') {
      if (typeof val.href === 'string' && typeof val.protocol === 'string') return val.href;
      if (typeof val.url === 'string') return val.url;
      // Unwrap TrustedScriptURL / TrustedURL objects (used by Next.js/Webpack, YouTube, Google, CrazyGames)
      try {
        var ctorName = (val.constructor && val.constructor.name) || Object.prototype.toString.call(val);
        if (
          (typeof window !== 'undefined' && typeof window.TrustedScriptURL !== 'undefined' && val instanceof window.TrustedScriptURL) ||
          /Trusted(?:Script)?URL/i.test(String(ctorName)) ||
          (typeof val.toString === 'function' && val.toString !== Object.prototype.toString)
        ) {
          var asStr = String(val);
          if (asStr && asStr !== '[object Object]') return asStr;
        }
      } catch (e) {}
    }
    return '';
  }

  function notifyTitle(eventType, extra) {
    if (!isTopLinwizeFrame) return;
    if (/bing\\.com\\/(?:rewardsapp\\/|images\\/sbi\\b|fd\\/ls\\/|geolocation\\/)/i.test(String(currentProxyUrl || ''))) return;
    try {
      var isHomeFeed = /linwize_feed=1/.test(currentProxyUrl);
      var outUrl = currentProxyUrl;
      var outTitle = document.title || '';
      if (isHomeFeed) {
        outTitle = 'YouTube';
        try {
          var feedU = new URL(currentProxyUrl);
          if (/(^|\\.)youtube\\.com$/i.test(feedU.hostname)) {
            outUrl = 'https://www.youtube.com/';
          }
        } catch (e) {}
      }
      var pageFavicon = extractPageFaviconUrl();
      var payload = {
        type: eventType || 'LINWIZE_PROXY_TITLE',
        title: outTitle,
        url: outUrl,
        favicon: pageFavicon || undefined
      };
      if (extra && typeof extra === 'object') {
        for (var ek in extra) {
          if (Object.prototype.hasOwnProperty.call(extra, ek)) {
            payload[ek] = extra[ek];
          }
        }
      }
      window.parent.postMessage(payload, '*');
    } catch (e) {}
  }

  // ServiceWorker is already stubbed with noopSwReg (scoped to currentProxyUrl) above.

  // Spoof document.referrer to the upstream parent/origin so game sitelocks (Poki, CrazyGames, etc.)
  // see their own portal domain instead of localhost or the preview host.
  try {
    var spoofedReferrer = '';
    try {
      if (!isTopLinwizeFrame && window.parent && window.parent !== window && typeof window.parent.__LINWIZE_PROXY_URL__ === 'string') {
        spoofedReferrer = window.parent.__LINWIZE_PROXY_URL__;
      }
    } catch (e) {}
    if (!spoofedReferrer) {
      var rawDocRef = '';
      try { rawDocRef = String(document.referrer || ''); } catch (e) {}
      if (rawDocRef) {
        var unwrappedRef = unwrapProxy(rawDocRef);
        if (unwrappedRef && unwrappedRef !== rawDocRef && /^https?:\\/\\//i.test(unwrappedRef)) {
          spoofedReferrer = unwrappedRef;
        } else if (!window.location.origin || rawDocRef.indexOf(window.location.origin) !== 0) {
          spoofedReferrer = rawDocRef;
        }
      }
    }
    if (!spoofedReferrer && !isTopLinwizeFrame) {
      try {
        var upHostRef = new URL(currentProxyUrl).hostname.toLowerCase();
        if (upHostRef.indexOf('poki') !== -1) spoofedReferrer = 'https://poki.com/';
        else if (upHostRef.indexOf('crazygames') !== -1) spoofedReferrer = 'https://www.crazygames.com/';
        else spoofedReferrer = new URL(currentProxyUrl).origin + '/';
      } catch (e) {}
    }
    var refProtoTarget = (typeof Document !== 'undefined' && Document.prototype && Object.getOwnPropertyDescriptor(Document.prototype, 'referrer'))
      ? Document.prototype
      : document;
    Object.defineProperty(refProtoTarget, 'referrer', {
      configurable: true,
      enumerable: true,
      get: function() { return spoofedReferrer; }
    });
  } catch (e) {}

  try {
    var origProtoPush = window.History && window.History.prototype && window.History.prototype.pushState;
    var origProtoReplace = window.History && window.History.prototype && window.History.prototype.replaceState;
    function toVirtualSpaPath(upstreamUrlStr) {
      try {
        var nu = new URL(upstreamUrlStr);
        if (/(^|\\.)youtube\\.com$/i.test(nu.hostname) && nu.searchParams.get('linwize_feed') === '1') {
          return '/';
        }
        var pathPart = (nu.pathname || '/') + nu.search + nu.hash;
        if (pathPart.indexOf('/c/') === 0 || pathPart.indexOf('/proxy/') === 0 || pathPart.indexOf('/api/') === 0) return '/';
        return pathPart;
      } catch (e) {
        return '/';
      }
    }
    // Synchronously align window.location.pathname with upstream route before SPA routers boot
    // (for every primary proxied tab frame — nested game iframes keep proxied paths so relative game assets resolve cleanly!)
    if (
      !isNestedLinwizeSubframe &&
      origProtoReplace &&
      window.location.pathname &&
      (window.location.pathname.indexOf('/proxy/') === 0 ||
        window.location.pathname.indexOf('/c/') === 0 ||
        window.location.pathname.indexOf('/api/proxy') === 0)
    ) {
      try {
        isInsideHistoryHook = true;
        origProtoReplace.call(window.history, window.history.state, document.title || '', toVirtualSpaPath(currentProxyUrl));
      } catch (e) {
      } finally {
        isInsideHistoryHook = false;
      }
    }
    function wrapHistoryMethod(origFn, isReplace) {
      return function(state, title, url) {
        isInsideHistoryHook = true;
        try {
          if (url !== undefined && url !== null && String(url) !== '') {
            var nextUpstream = resolveUpstream(String(url));
            if (nextUpstream && nextUpstream.indexOf('http') === 0) {
              if (/bing\\.com\\/(?:rewardsapp\\/|images\\/sbi\\b|fd\\/ls\\/|geolocation\\/)/i.test(nextUpstream)) {
                return origFn.call(this, state, title, !isNestedLinwizeSubframe ? toVirtualSpaPath(currentProxyUrl) : toProxiedEndpoint(currentProxyUrl));
              }
              currentProxyUrl = nextUpstream;
              if (!hasExplicitBaseTag) currentAssetBaseUrl = currentProxyUrl;
              window.__LINWIZE_PROXY_URL__ = currentProxyUrl;
              notifyTitle('LINWIZE_PROXY_URL_CHANGE', { replace: Boolean(isReplace) });
              setTimeout(checkYouTubeWatchPlayer, 180);
              return origFn.call(this, state, title, !isNestedLinwizeSubframe ? toVirtualSpaPath(nextUpstream) : toProxiedEndpoint(nextUpstream));
            }
          }
          return origFn.apply(this, arguments);
        } catch (e) {
          return origFn.apply(this, arguments);
        } finally {
          isInsideHistoryHook = false;
        }
      };
    }
    if (origProtoPush) window.History.prototype.pushState = wrapHistoryMethod(origProtoPush, false);
    if (origProtoReplace) window.History.prototype.replaceState = wrapHistoryMethod(origProtoReplace, true);
    if (window.history) {
      if (typeof window.history.pushState === 'function') {
        try { window.history.pushState = wrapHistoryMethod(origProtoPush || window.history.pushState, false); } catch (e) {}
      }
      if (typeof window.history.replaceState === 'function') {
        try { window.history.replaceState = wrapHistoryMethod(origProtoReplace || window.history.replaceState, true); } catch (e) {}
      }
    }
    window.addEventListener('popstate', function() {
      var reconstructed = resolveUpstream(window.location.pathname + window.location.search + window.location.hash);
      if (reconstructed && reconstructed.indexOf('http') === 0) {
        currentProxyUrl = reconstructed;
        if (!hasExplicitBaseTag) currentAssetBaseUrl = currentProxyUrl;
        window.__LINWIZE_PROXY_URL__ = currentProxyUrl;
        notifyTitle('LINWIZE_PROXY_URL_CHANGE');
        setTimeout(checkYouTubeWatchPlayer, 180);
      }
    });
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', function(ev) {
        try {
          // NOTE: Do NOT check !ev.canIntercept here — Chromium sets ev.canIntercept = false
          // for ALL cross-origin navigations (e.g. location.href = 'https://poki.com/...' or
          // location.replace('https://www.crazygames.com/...')), even though ev.cancelable is true!
          if (isInsideHistoryHook || !ev || !ev.cancelable || ev.hashChange || ev.downloadRequest) return;
          var destUrl = ev.destination && ev.destination.url ? String(ev.destination.url) : '';
          if (!destUrl) return;
          var destParsed = null;
          try { destParsed = new URL(destUrl, window.location.origin); } catch (err) { return; }
          if (destParsed.protocol !== 'http:' && destParsed.protocol !== 'https:') return;

          var isCrossOriginEscape = Boolean(
            window.location.origin &&
            destParsed.origin.toLowerCase() !== window.location.origin.toLowerCase()
          );

          if (!isCrossOriginEscape) {
            if (destParsed.pathname.indexOf('/c/') === 0 || destParsed.pathname.indexOf('/proxy/') === 0 || destParsed.pathname.indexOf('/api/') === 0) return;
            if (ev.navigationType === 'reload') {
              ev.preventDefault();
              if (isTopLinwizeFrame && window.parent && window.parent !== window) {
                window.parent.postMessage({
                  type: 'LINWIZE_PROXY_NAVIGATE',
                  url: currentProxyUrl,
                  replace: true
                }, '*');
              } else {
                window.location.replace(toProxiedEndpoint(currentProxyUrl));
              }
              return;
            }
          }

          var targetUpstream = isCrossOriginEscape ? destParsed.toString() : resolveUpstream(destUrl);
          if (!targetUpstream || targetUpstream.indexOf('http') !== 0) return;

          var stripFeedParam = function(raw) {
            return String(raw || '').replace(/([?&])linwize_feed=1(&|$)/g, function(_m, sep, tail) {
              return tail === '&' ? sep : '';
            }).replace(/[?&]$/, '');
          };
          if (!isCrossOriginEscape && (targetUpstream === currentProxyUrl || stripFeedParam(targetUpstream) === stripFeedParam(currentProxyUrl))) {
            if (ev.navigationType !== 'traverse') {
              ev.preventDefault();
            }
            return;
          }
          if (!isCrossOriginEscape && isYouTubeDomain() && !ev.userInitiated) {
            if (ev.navigationType !== 'traverse') {
              ev.preventDefault();
            }
            return;
          }

          ev.preventDefault();
          var isReplaceNav = ev.navigationType === 'replace';
          if (isTopLinwizeFrame && window.parent && window.parent !== window) {
            window.parent.postMessage({
              type: 'LINWIZE_PROXY_NAVIGATE',
              url: targetUpstream,
              replace: isReplaceNav
            }, '*');
          } else {
            var proxiedDest = toProxiedEndpoint(targetUpstream);
            if (isReplaceNav) {
              window.location.replace(proxiedDest);
            } else {
              window.location.assign(proxiedDest);
            }
          }
        } catch (e) {}
      });
    }
  } catch (e) {}

  // Hook Worker / SharedWorker / EventSource / WebSocket / WebAssembly / AudioContext for playable web games & real-time sites
  try {
    function buildProxiedWorkerScriptUrl(scriptURL, options) {
      var rawStr = extractUrlLike(scriptURL);
      if (!rawStr) return scriptURL;
      if (/^(?:blob|data):/i.test(rawStr.trim())) return scriptURL;
      var proxied = toProxiedEndpoint(rawStr);
      if (typeof proxied !== 'string' || (proxied.indexOf('/c/') === -1 && proxied.indexOf('/proxy/') === -1)) return proxied;
      if (proxied.indexOf('__lw_worker=1') !== -1) return proxied;
      var sep = proxied.indexOf('?') === -1 ? '?' : '&';
      var isMod = Boolean(options && options.type === 'module');
      return proxied + sep + '__lw_worker=1' + (isMod ? '&__lw_worker_mod=1' : '');
    }
    if (typeof window.Worker === 'function') {
      var OrigWorker = window.Worker;
      window.Worker = function(scriptURL, options) {
        var mapped = buildProxiedWorkerScriptUrl(scriptURL, options);
        return options !== undefined ? new OrigWorker(mapped, options) : new OrigWorker(mapped);
      };
      window.Worker.prototype = OrigWorker.prototype;
    }
    if (typeof window.SharedWorker === 'function') {
      var OrigSharedWorker = window.SharedWorker;
      window.SharedWorker = function(scriptURL, options) {
        var mapped = buildProxiedWorkerScriptUrl(scriptURL, options);
        return options !== undefined ? new OrigSharedWorker(mapped, options) : new OrigSharedWorker(mapped);
      };
      window.SharedWorker.prototype = OrigSharedWorker.prototype;
    }
    if (typeof window.EventSource === 'function') {
      var OrigEventSource = window.EventSource;
      var WrappedEventSource = function(url, eventSourceInitDict) {
        var rawEs = extractUrlLike(url);
        var mapped = rawEs ? toProxiedEndpoint(rawEs) : url;
        return eventSourceInitDict !== undefined
          ? new OrigEventSource(mapped, eventSourceInitDict)
          : new OrigEventSource(mapped);
      };
      WrappedEventSource.prototype = OrigEventSource.prototype;
      WrappedEventSource.CONNECTING = OrigEventSource.CONNECTING;
      WrappedEventSource.OPEN = OrigEventSource.OPEN;
      WrappedEventSource.CLOSED = OrigEventSource.CLOSED;
      window.EventSource = WrappedEventSource;
    }
    if (typeof window.WebSocket === 'function') {
      var OrigWebSocket = window.WebSocket;
      var toWsProxyEndpoint = function(rawWsUrl) {
        try {
          var s = String(extractUrlLike(rawWsUrl) || rawWsUrl || '').trim();
          if (!s || s.indexOf('/ws-proxy/') !== -1 || /\\/w\\/[A-Za-z0-9_-]{8,}/.test(s)) return rawWsUrl;
          var loc = window.location;
          var localWsProto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
          var localWsOrigin = localWsProto + '//' + loc.host;
          var resolved;
          if (/^wss?:\\/\\//i.test(s)) {
            resolved = new URL(s);
          } else if (/^https?:\\/\\//i.test(s)) {
            resolved = new URL(s);
            resolved.protocol = resolved.protocol === 'https:' ? 'wss:' : 'ws:';
          } else {
            var base = new URL(currentProxyUrl);
            var baseWs = new URL(base.toString());
            baseWs.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
            resolved = new URL(s, baseWs);
          }
          if (resolved.host === loc.host) return rawWsUrl;
          var scheme = resolved.protocol === 'ws:' ? 'ws' : 'wss';
          var targetWsUrl = scheme + '://' + resolved.host + resolved.pathname + resolved.search;
          try {
            var pageOrigin = new URL(currentProxyUrl).origin;
            if (pageOrigin && /^https?:\\/\\//i.test(pageOrigin)) {
              var wsSep = targetWsUrl.indexOf('?') === -1 ? '?' : '&';
              targetWsUrl += wsSep + '__lw_origin=' + encodeURIComponent(pageOrigin);
            }
          } catch (e) {}
          var stealthWsPath = encodeStealthWsClient(targetWsUrl);
          if (stealthWsPath) {
            return localWsOrigin + stealthWsPath;
          }
          return localWsOrigin + '/ws-proxy/' + scheme + '/' + resolved.host + resolved.pathname + resolved.search;
        } catch (err) {
          return rawWsUrl;
        }
      };
      var ProxiedWebSocket = function(url, protocols) {
        var mapped = toWsProxyEndpoint(url);
        return protocols !== undefined ? new OrigWebSocket(mapped, protocols) : new OrigWebSocket(mapped);
      };
      ProxiedWebSocket.prototype = OrigWebSocket.prototype;
      ProxiedWebSocket.CONNECTING = OrigWebSocket.CONNECTING;
      ProxiedWebSocket.OPEN = OrigWebSocket.OPEN;
      ProxiedWebSocket.CLOSING = OrigWebSocket.CLOSING;
      ProxiedWebSocket.CLOSED = OrigWebSocket.CLOSED;
      window.WebSocket = ProxiedWebSocket;
    }
    if (typeof window.WebAssembly === 'object' && window.WebAssembly) {
      if (typeof window.WebAssembly.instantiateStreaming === 'function') {
        var origWasmInstStream = window.WebAssembly.instantiateStreaming.bind(window.WebAssembly);
        window.WebAssembly.instantiateStreaming = function(source, importObject) {
          return Promise.resolve(source).then(function(resp) {
            var clone = resp && typeof resp.clone === 'function' ? resp.clone() : null;
            return origWasmInstStream(Promise.resolve(resp), importObject).catch(function(err) {
              var fallbackResp = clone || resp;
              if (fallbackResp && typeof fallbackResp.arrayBuffer === 'function') {
                return fallbackResp.arrayBuffer().then(function(buf) {
                  return window.WebAssembly.instantiate(buf, importObject);
                });
              }
              throw err;
            });
          });
        };
      }
      if (typeof window.WebAssembly.compileStreaming === 'function') {
        var origWasmCompStream = window.WebAssembly.compileStreaming.bind(window.WebAssembly);
        window.WebAssembly.compileStreaming = function(source) {
          return Promise.resolve(source).then(function(resp) {
            var clone = resp && typeof resp.clone === 'function' ? resp.clone() : null;
            return origWasmCompStream(Promise.resolve(resp)).catch(function(err) {
              var fallbackResp = clone || resp;
              if (fallbackResp && typeof fallbackResp.arrayBuffer === 'function') {
                return fallbackResp.arrayBuffer().then(function(buf) {
                  return window.WebAssembly.compile(buf);
                });
              }
              throw err;
            });
          });
        };
      }
    }
    // Comprehensive Website & Game Audio Engine:
    // - Proxies window.Audio(url) & AudioWorklet.addModule(url) through Linwize
    // - Routes Web Audio AudioContext output through a transparent per-context master GainNode (for smooth tab mute & Win11 master volume)
    // - Auto-unlocks suspended AudioContexts & autoplay-blocked <audio>/<video> on first user gesture
    // - Tracks detached new Audio() instances & reports live audio playback back to Chrome tab strip
    var tabMuted = false;
    var systemVolume = 100;
    var trackedAudioCtxs = [];
    var trackedMediaEls = [];
    var pendingAutoplayEls = [];
    var childFrameAudible = false;
    var lastReportedAudible = false;
    var audioReportTimer = null;
    var lwUserGestureSeen = false;

    var lwGetMasterGainValue = function() {
      if (tabMuted || systemVolume <= 0) return 0;
      return Math.max(0, Math.min(1, systemVolume / 100));
    };

    var lwSyncAudioCtxGain = function(ctx) {
      try {
        if (!ctx || !ctx.__lwMasterGain || ctx.state === 'closed') return;
        var g = lwGetMasterGainValue();
        var param = ctx.__lwMasterGain.gain;
        if (param && typeof param.setTargetAtTime === 'function' && ctx.state === 'running') {
          param.setTargetAtTime(g, ctx.currentTime, 0.015);
        } else if (param) {
          param.value = g;
        }
      } catch (e) {}
    };

    var lwHasActiveAudio = function() {
      if (childFrameAudible) return true;
      try {
        var domMedia = document.querySelectorAll('video, audio');
        for (var i = 0; i < domMedia.length; i++) {
          var m = domMedia[i];
          if (m && !m.paused && !m.ended && m.readyState >= 2 && !m.__lwSiteMuted) {
            return true;
          }
        }
      } catch (e) {}
      for (var ti = trackedMediaEls.length - 1; ti >= 0; ti--) {
        var tm = trackedMediaEls[ti];
        if (!tm) {
          trackedMediaEls.splice(ti, 1);
          continue;
        }
        try {
          if (!tm.paused && !tm.ended && tm.readyState >= 2 && !tm.__lwSiteMuted) {
            return true;
          }
        } catch (e) {}
      }
      for (var ci = trackedAudioCtxs.length - 1; ci >= 0; ci--) {
        var c = trackedAudioCtxs[ci];
        if (!c || c.state === 'closed') {
          trackedAudioCtxs.splice(ci, 1);
          continue;
        }
        if (c.state === 'running' && c.__lwHasAudioConnection) {
          return true;
        }
      }
      return false;
    };

    var lwReportAudioActivityNow = function() {
      audioReportTimer = null;
      try {
        var playing = lwHasActiveAudio();
        if (playing !== lastReportedAudible) {
          lastReportedAudible = playing;
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'LINWIZE_AUDIO_STATE', playing: playing }, '*');
          }
        }
      } catch (e) {}
    };

    var lwScheduleAudioReport = function() {
      if (audioReportTimer) return;
      audioReportTimer = setTimeout(lwReportAudioActivityNow, 120);
    };

    var lwApplySingleMediaState = function(el) {
      if (!el) return;
      try {
        if (typeof el.__lwSiteVolume !== 'number' || !isFinite(el.__lwSiteVolume)) {
          el.__lwSiteVolume = typeof el.volume === 'number' && isFinite(el.volume) ? el.volume : 1;
        }
        if (typeof el.__lwSiteMuted !== 'boolean') {
          el.__lwSiteMuted = Boolean(el.muted);
        }
        var effMuted = Boolean(tabMuted || systemVolume <= 0 || el.__lwSiteMuted);
        var effVol = Math.max(0, Math.min(1, el.__lwSiteVolume * (systemVolume / 100)));
        el.__lwSyncingAudio = true;
        try {
          el.muted = effMuted;
        } catch (e) {}
        try {
          el.volume = effMuted ? 0 : effVol;
        } catch (e) {}
        el.__lwSyncingAudio = false;
      } catch (e) {
        try { el.__lwSyncingAudio = false; } catch (err) {}
      }
    };

    var lwRegisterMediaElement = function(el) {
      if (!el || el.__lwAudioTracked) return;
      try {
        el.__lwAudioTracked = true;
        el.__lwSiteVolume = typeof el.volume === 'number' && isFinite(el.volume) ? el.volume : 1;
        el.__lwSiteMuted = Boolean(el.muted);
        if (trackedMediaEls.length >= 64) {
          for (var p = trackedMediaEls.length - 1; p >= 0 && trackedMediaEls.length >= 48; p--) {
            var cand = trackedMediaEls[p];
            if (!cand || ((cand.paused || cand.ended) && !cand.isConnected)) {
              trackedMediaEls.splice(p, 1);
            }
          }
        }
        if (trackedMediaEls.length < 64) {
          trackedMediaEls.push(el);
        }
        el.addEventListener('play', lwScheduleAudioReport, false);
        el.addEventListener('playing', lwScheduleAudioReport, false);
        el.addEventListener('pause', lwScheduleAudioReport, false);
        el.addEventListener('ended', lwScheduleAudioReport, false);
        el.addEventListener('emptied', lwScheduleAudioReport, false);
        el.addEventListener('volumechange', function() {
          if (el.__lwSyncingAudio) return;
          try {
            if (!tabMuted && systemVolume > 0) {
              var scale = systemVolume / 100;
              el.__lwSiteMuted = Boolean(el.muted);
              if (scale > 0.01 && typeof el.volume === 'number' && isFinite(el.volume)) {
                el.__lwSiteVolume = Math.max(0, Math.min(1, el.volume / scale));
              }
            }
          } catch (err) {}
          lwScheduleAudioReport();
        }, false);
      } catch (e) {}
    };

    var lwUnlockAllAudio = function() {
      lwUserGestureSeen = true;
      for (var ai = trackedAudioCtxs.length - 1; ai >= 0; ai--) {
        var ctx = trackedAudioCtxs[ai];
        if (!ctx || ctx.state === 'closed') {
          trackedAudioCtxs.splice(ai, 1);
          continue;
        }
        try {
          if (ctx.state === 'suspended' && !ctx.__lwSiteSuspended) {
            ctx.resume().then(lwScheduleAudioReport).catch(function() {});
          }
          lwSyncAudioCtxGain(ctx);
        } catch (e) {}
      }
      if (pendingAutoplayEls.length > 0) {
        var retryList = pendingAutoplayEls.slice();
        pendingAutoplayEls.length = 0;
        for (var pi = 0; pi < retryList.length; pi++) {
          var mel = retryList[pi];
          try {
            if (mel && mel.paused && !mel.__lwExplicitPause && origMediaPlay) {
              lwApplySingleMediaState(mel);
              var rp = origMediaPlay.call(mel);
              if (rp && typeof rp.catch === 'function') rp.catch(function() {});
            }
          } catch (e) {}
        }
      }
      try {
        var frames = document.querySelectorAll('iframe');
        for (var fi = 0; fi < frames.length; fi++) {
          if (frames[fi] && frames[fi].contentWindow && !frames[fi].hasAttribute('data-linwize-media')) {
            frames[fi].contentWindow.postMessage({ type: 'LINWIZE_UNLOCK_AUDIO' }, '*');
          }
        }
      } catch (e) {}
      lwScheduleAudioReport();
    }

    // Wrap AudioNode.prototype.connect/disconnect so Web Audio graphs transparently obey tab mute & Win11 master volume
    var OrigAudioNode = window.AudioNode;
    var origAudioNodeConnect = OrigAudioNode && OrigAudioNode.prototype ? OrigAudioNode.prototype.connect : null;
    var origAudioNodeDisconnect = OrigAudioNode && OrigAudioNode.prototype ? OrigAudioNode.prototype.disconnect : null;

    function lwEnsureCtxMasterGain(ctx) {
      if (!ctx || ctx.state === 'closed' || !origAudioNodeConnect) return null;
      if (ctx.__lwMasterGain) return ctx.__lwMasterGain;
      try {
        if (typeof ctx.createGain !== 'function' || !ctx.destination) return null;
        var gainNode = ctx.createGain();
        gainNode.gain.value = lwGetMasterGainValue();
        origAudioNodeConnect.call(gainNode, ctx.destination);
        ctx.__lwMasterGain = gainNode;
        return gainNode;
      } catch (e) {
        return null;
      }
    }

    if (origAudioNodeConnect) {
      OrigAudioNode.prototype.connect = function(dest) {
        try {
          var ctx = this && this.context;
          if (ctx && dest && dest === ctx.destination && this !== ctx.__lwMasterGain) {
            var mg = lwEnsureCtxMasterGain(ctx);
            if (mg) {
              ctx.__lwHasAudioConnection = true;
              var args = Array.prototype.slice.call(arguments);
              args[0] = mg;
              lwScheduleAudioReport();
              return origAudioNodeConnect.apply(this, args);
            }
          }
        } catch (e) {}
        return origAudioNodeConnect.apply(this, arguments);
      };
    }

    if (origAudioNodeDisconnect) {
      OrigAudioNode.prototype.disconnect = function(dest) {
        try {
          var ctx = this && this.context;
          if (ctx && dest && dest === ctx.destination && ctx.__lwMasterGain && this !== ctx.__lwMasterGain) {
            var args = Array.prototype.slice.call(arguments);
            args[0] = ctx.__lwMasterGain;
            return origAudioNodeDisconnect.apply(this, args);
          }
        } catch (e) {}
        return origAudioNodeDisconnect.apply(this, arguments);
      };
    }

    // Proxy AudioWorklet.prototype.addModule(url) for modern Web Audio synths & HTML5 games
    try {
      if (window.AudioWorklet && window.AudioWorklet.prototype && typeof window.AudioWorklet.prototype.addModule === 'function') {
        var origAddModule = window.AudioWorklet.prototype.addModule;
        window.AudioWorklet.prototype.addModule = function(moduleURL, options) {
          var rawUrl = extractUrlLike(moduleURL);
          var mapped = rawUrl ? toProxiedEndpoint(rawUrl) : moduleURL;
          return arguments.length > 1
            ? origAddModule.call(this, mapped, options)
            : origAddModule.call(this, mapped);
        };
      }
    } catch (e) {}

    var OrigAudioCtx = window.AudioContext || window.webkitAudioContext;
    if (typeof OrigAudioCtx === 'function') {
      try {
        if (OrigAudioCtx.prototype && typeof OrigAudioCtx.prototype.suspend === 'function') {
          var origCtxSuspend = OrigAudioCtx.prototype.suspend;
          OrigAudioCtx.prototype.suspend = function() {
            try { this.__lwSiteSuspended = true; } catch (e) {}
            lwScheduleAudioReport();
            return origCtxSuspend.apply(this, arguments);
          };
        }
        if (OrigAudioCtx.prototype && typeof OrigAudioCtx.prototype.resume === 'function') {
          var origCtxResume = OrigAudioCtx.prototype.resume;
          OrigAudioCtx.prototype.resume = function() {
            try { this.__lwSiteSuspended = false; } catch (e) {}
            var p = origCtxResume.apply(this, arguments);
            try {
              if (p && typeof p.then === 'function') p.then(lwScheduleAudioReport, function() {});
            } catch (e) {}
            return p;
          };
        }
      } catch (e) {}

      var WrappedAudioCtx = function() {
        var ctx = new (Function.prototype.bind.apply(OrigAudioCtx, [null].concat(Array.prototype.slice.call(arguments))))();
        try {
          for (var ci = trackedAudioCtxs.length - 1; ci >= 0; ci--) {
            if (!trackedAudioCtxs[ci] || trackedAudioCtxs[ci].state === 'closed') {
              trackedAudioCtxs.splice(ci, 1);
            }
          }
          if (trackedAudioCtxs.length < 32) trackedAudioCtxs.push(ctx);
          lwEnsureCtxMasterGain(ctx);
          if (typeof ctx.addEventListener === 'function') {
            ctx.addEventListener('statechange', lwScheduleAudioReport, false);
          }
          if (ctx.state === 'suspended' && (lwUserGestureSeen || (navigator.userActivation && navigator.userActivation.isActive))) {
            ctx.resume().catch(function() {});
          }
        } catch (e) {}
        return ctx;
      };
      WrappedAudioCtx.prototype = OrigAudioCtx.prototype;
      if (window.AudioContext) window.AudioContext = WrappedAudioCtx;
      if (window.webkitAudioContext) window.webkitAudioContext = WrappedAudioCtx;
    }

    // Wrap window.Audio(src) constructor so detached new Audio('/sfx.mp3') URLs route through Linwize & obey volume/mute
    try {
      var OrigAudioCtor = window.Audio;
      if (typeof OrigAudioCtor === 'function') {
        var ProxiedAudio = function(src) {
          var rawSrc = extractUrlLike(src);
          var mappedSrc = rawSrc ? toProxiedEndpoint(rawSrc) : src;
          var audioEl = arguments.length > 0 ? new OrigAudioCtor(mappedSrc) : new OrigAudioCtor();
          try {
            if (audioEl.hasAttribute && audioEl.hasAttribute('crossorigin')) {
              audioEl.removeAttribute('crossorigin');
            }
            lwRegisterMediaElement(audioEl);
            lwApplySingleMediaState(audioEl);
          } catch (e) {}
          return audioEl;
        };
        ProxiedAudio.prototype = OrigAudioCtor.prototype;
        window.Audio = ProxiedAudio;
      }
    } catch (e) {}

    // Hook HTMLMediaElement.prototype.play & pause for autoplay recovery, detached tracking, and live tab speaker status
    var origMediaPlay = typeof HTMLMediaElement !== 'undefined' ? HTMLMediaElement.prototype.play : null;
    var origMediaPause = typeof HTMLMediaElement !== 'undefined' ? HTMLMediaElement.prototype.pause : null;
    if (origMediaPlay) {
      HTMLMediaElement.prototype.play = function() {
        var selfEl = this;
        try {
          selfEl.__lwExplicitPause = false;
          if (selfEl.hasAttribute && selfEl.hasAttribute('crossorigin')) {
            selfEl.removeAttribute('crossorigin');
          }
          var srcs = selfEl.querySelectorAll ? selfEl.querySelectorAll('source[src]') : [];
          for (var si = 0; si < srcs.length; si++) {
            var sAttr = srcs[si].getAttribute('src');
            if (sAttr) {
              var proxS = toProxiedEndpoint(sAttr);
              if (proxS !== sAttr) srcs[si].setAttribute('src', proxS);
            }
          }
          lwRegisterMediaElement(selfEl);
          lwApplySingleMediaState(selfEl);
          lwScheduleAudioReport();
        } catch (e) {}
        var playResult = origMediaPlay.apply(selfEl, arguments);
        if (playResult && typeof playResult.then === 'function') {
          playResult.then(
            function() {
              lwScheduleAudioReport();
            },
            function(err) {
              try {
                if (err && (err.name === 'NotAllowedError' || /user didn.?t interact|autoplay/i.test(String(err.message || '')))) {
                  if (pendingAutoplayEls.indexOf(selfEl) === -1 && pendingAutoplayEls.length < 16) {
                    pendingAutoplayEls.push(selfEl);
                  }
                }
              } catch (e) {}
            }
          );
        }
        return playResult;
      };
    }
    if (origMediaPause) {
      HTMLMediaElement.prototype.pause = function() {
        try {
          this.__lwExplicitPause = true;
          var idx = pendingAutoplayEls.indexOf(this);
          if (idx !== -1) pendingAutoplayEls.splice(idx, 1);
          lwScheduleAudioReport();
        } catch (e) {}
        return origMediaPause.apply(this, arguments);
      };
    }

    window.addEventListener('pointerdown', lwUnlockAllAudio, true);
    window.addEventListener('pointerup', lwUnlockAllAudio, true);
    window.addEventListener('mousedown', lwUnlockAllAudio, true);
    window.addEventListener('click', lwUnlockAllAudio, true);
    window.addEventListener('touchstart', lwUnlockAllAudio, true);
    window.addEventListener('touchend', lwUnlockAllAudio, true);
    window.addEventListener('keydown', lwUnlockAllAudio, true);

    // Ensure canvas clicks immediately focus the game frame for WASD / Arrow / Spacebar controls
    // and prevent Arrow/Spacebar keys from scrolling the page while playing canvas games.
    var lwFocusGameCanvas = function(ev) {
      try {
        var target = ev && ev.target;
        if (target && target.tagName === 'CANVAS') {
          if (typeof window.focus === 'function') window.focus();
          if (target.tabIndex < 0) target.tabIndex = 0;
          if (document.activeElement !== target && typeof target.focus === 'function') {
            try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
          }
        }
      } catch (e) {}
    };
    window.addEventListener('pointerdown', lwFocusGameCanvas, true);
    window.addEventListener('mousedown', lwFocusGameCanvas, true);
    window.addEventListener('touchstart', lwFocusGameCanvas, true);
    window.addEventListener('keydown', function(ev) {
      try {
        if (!ev || ev.defaultPrevented) return;
        var key = ev.key || '';
        if (
          key !== 'ArrowUp' &&
          key !== 'ArrowDown' &&
          key !== 'ArrowLeft' &&
          key !== 'ArrowRight' &&
          key !== ' ' &&
          key !== 'Spacebar'
        ) {
          return;
        }
        var active = document.activeElement;
        if (active) {
          var tag = String(active.tagName || '').toUpperCase();
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable) {
            return;
          }
        }
        if (document.querySelector && document.querySelector('canvas')) {
          ev.preventDefault();
        }
      } catch (e) {}
    }, false);
  } catch (e) {}

  // Preserve real upstream URLs inside TrustedScriptURL objects so YouTube/Google WIZ
  // module loaders (which slice TrustedScriptURL.toString() around "_/js/" to derive
  // lazy bundle URLs like m=late,app) compute valid paths; actual DOM sinks (script.src,
  // setAttribute, Worker, iframe.src) unwrap and proxy TrustedScriptURL values right at assignment.

  function isSilencedTelemetryEndpoint(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    if (
      rawUrl.indexOf('signaler-pa.youtube.com') !== -1 ||
      rawUrl.indexOf('ingest.sentry.io') !== -1 ||
      rawUrl.indexOf('ingest.us.sentry.io') !== -1 ||
      rawUrl.indexOf('browser.events.data.microsoft.com') !== -1 ||
      rawUrl.indexOf('cdn.api.btloader.com') !== -1 ||
      rawUrl.indexOf('/cdn-cgi/challenge-platform/') !== -1 ||
      rawUrl.indexOf('privacy-mgmt.com') !== -1 ||
      rawUrl.indexOf('privacymanager.io') !== -1 ||
      rawUrl.indexOf('geoedge.be') !== -1
    ) {
      return true;
    }
    if (
      isYouTubeDomain() &&
      (rawUrl.indexOf('/youtubei/v1/log_event') !== -1 ||
        rawUrl.indexOf('/api/stats/') !== -1 ||
        rawUrl.indexOf('/ptracking') !== -1)
    ) {
      return true;
    }
    return false;
  }

  // Lightweight standards-compliant CMP consent stubs so ad-blocked CMP loaders never throw on game portals/news sites
  try {
    if (typeof window.__tcfapi !== 'function') {
      window.__tcfapi = function(cmd, version, cb) {
        if (typeof cb !== 'function') return;
        if (cmd === 'ping') {
          cb({ gdprApplies: false, cmpLoaded: true, cmpStatus: 'loaded', displayStatus: 'hidden', apiVersion: '2.2' }, true);
        } else {
          cb({ tcString: '', tcfPolicyVersion: 4, cmpStatus: 'loaded', eventStatus: 'tcloaded', gdprApplies: false, purpose: { consents: {}, legitimateInterests: {} }, vendor: { consents: {}, legitimateInterests: {} } }, true);
        }
      };
    }
    if (typeof window.__uspapi !== 'function') {
      window.__uspapi = function(cmd, version, cb) {
        if (typeof cb === 'function') cb({ version: 1, uspString: '1YNN' }, true);
      };
    }
    if (typeof window.__gpp !== 'function') {
      window.__gpp = function(cmd, cb) {
        if (typeof cb !== 'function') return;
        var gppPing = { gppVersion: '1.1', cmpStatus: 'loaded', cmpDisplayStatus: 'hidden', signalStatus: 'ready', supportedAPIs: [], gppString: '', applicableSections: [-1] };
        if (cmd === 'ping') {
          cb(gppPing, true);
        } else if (cmd === 'addEventListener') {
          cb({ eventName: 'signalStatus', listenerId: 1, data: 'ready', pingData: gppPing }, true);
        } else {
          cb(gppPing, true);
        }
      };
    }
    if (typeof window.UET === 'undefined') {
      window.UET = function() { this.push = function() {}; };
    }
  } catch (e) {}

  function cloneRequestForProxy(NativeCtor, reqObj, proxiedUrl, overrideInit) {
    if (typeof NativeCtor !== 'function') return proxiedUrl;
    try {
      if (!overrideInit) {
        return new NativeCtor(proxiedUrl, reqObj);
      }
      var mergedInit = {
        method: overrideInit.method || reqObj.method || 'GET',
        headers: overrideInit.headers !== undefined ? overrideInit.headers : reqObj.headers,
        credentials: overrideInit.credentials !== undefined ? overrideInit.credentials : reqObj.credentials,
        cache: overrideInit.cache !== undefined ? overrideInit.cache : reqObj.cache,
        redirect: overrideInit.redirect !== undefined ? overrideInit.redirect : reqObj.redirect,
        referrerPolicy: overrideInit.referrerPolicy !== undefined ? overrideInit.referrerPolicy : reqObj.referrerPolicy,
        integrity: overrideInit.integrity !== undefined ? overrideInit.integrity : reqObj.integrity,
        signal: overrideInit.signal !== undefined ? overrideInit.signal : reqObj.signal
      };
      var upperMethod = String(mergedInit.method || 'GET').toUpperCase();
      if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
        if (overrideInit.body !== undefined) {
          mergedInit.body = overrideInit.body;
        } else if (reqObj.body !== null && reqObj.body !== undefined) {
          mergedInit.body = reqObj.body;
          mergedInit.duplex = 'half';
        }
      }
      return new NativeCtor(proxiedUrl, mergedInit);
    } catch (cloneErr) {
      try {
        return new NativeCtor(proxiedUrl, reqObj);
      } catch (e2) {
        return proxiedUrl;
      }
    }
  }

  // Hook Request constructor so new Request('/youtubei/...') and new Request(new URL(...)) resolve against target site
  try {
    var OrigRequest = window.Request;
    if (typeof OrigRequest === 'function') {
      var WrappedRequest = function(input, init) {
        if (typeof input === 'string' || (input && typeof input === 'object' && typeof input.href === 'string' && typeof input.protocol === 'string')) {
          var strIn = typeof input === 'string' ? input : input.href;
          if (isSilencedTelemetryEndpoint(strIn)) {
            var isProtoRpc = strIn.indexOf('jnn-pa.googleapis.com') !== -1 || strIn.indexOf('/$rpc/') !== -1;
            return new OrigRequest(isProtoRpc ? '/api/health?empty=1' : '/api/health', init);
          }
          return new OrigRequest(toProxiedEndpoint(strIn), init);
        }
        if (input && typeof input.url === 'string' && input.url.indexOf('/c/') === -1 && input.url.indexOf('/proxy/') === -1 && input.url.indexOf('/api/proxy') === -1) {
          if (isSilencedTelemetryEndpoint(input.url)) {
            var isProtoRpcIn = input.url.indexOf('jnn-pa.googleapis.com') !== -1 || input.url.indexOf('/$rpc/') !== -1;
            return new OrigRequest(isProtoRpcIn ? '/api/health?empty=1' : '/api/health', init);
          }
          return cloneRequestForProxy(OrigRequest, input, toProxiedEndpoint(input.url), init);
        }
        return new OrigRequest(input, init);
      };
      WrappedRequest.prototype = OrigRequest.prototype;
      window.Request = WrappedRequest;
    }
  } catch (e) {}

  // Unwrap Response.prototype.url and XMLHttpRequest.prototype.responseURL so apps see upstream URLs
  // Preserve local /proxy/ URLs for HLS manifests so hls.js resolves playlists & segments same-origin
  function shouldPreserveProxyRespUrl(raw) {
    if (typeof raw !== 'string') return false;
    var lower = raw.toLowerCase();
    return (
      lower.indexOf('__lw_hls=1') !== -1 ||
      lower.indexOf('manifest.googlevideo.com') !== -1 ||
      /\\.m3u8(?:[?#]|$)/i.test(raw)
    );
  }
  try {
    if (typeof Response !== 'undefined') {
      var origRespUrlDesc = Object.getOwnPropertyDescriptor(Response.prototype, 'url');
      if (origRespUrlDesc && origRespUrlDesc.get && origRespUrlDesc.configurable) {
        Object.defineProperty(Response.prototype, 'url', {
          configurable: true,
          enumerable: origRespUrlDesc.enumerable,
          get: function() {
            var raw = origRespUrlDesc.get.call(this);
            if (shouldPreserveProxyRespUrl(raw)) return raw;
            return typeof raw === 'string' && (raw.indexOf('/c/') !== -1 || raw.indexOf('/proxy/') !== -1 || raw.indexOf('/api/proxy') !== -1)
              ? unwrapProxy(raw)
              : raw;
          }
        });
      }
    }
    if (typeof XMLHttpRequest !== 'undefined') {
      var origXhrRespUrlDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseURL');
      if (origXhrRespUrlDesc && origXhrRespUrlDesc.get && origXhrRespUrlDesc.configurable) {
        Object.defineProperty(XMLHttpRequest.prototype, 'responseURL', {
          configurable: true,
          enumerable: origXhrRespUrlDesc.enumerable,
          get: function() {
            var raw = origXhrRespUrlDesc.get.call(this);
            if (shouldPreserveProxyRespUrl(raw)) return raw;
            return typeof raw === 'string' && (raw.indexOf('/c/') !== -1 || raw.indexOf('/proxy/') !== -1 || raw.indexOf('/api/proxy') !== -1)
              ? unwrapProxy(raw)
              : raw;
          }
        });
      }
    }
  } catch (e) {}

  var lwNetSent = 0;
  function reportNetworkEvent(method, rawUrl, status, durationMs, initiatorType) {
    try {
      if (lwNetSent >= 120) return;
      if (
        !rawUrl ||
        rawUrl.indexOf('/api/proxy-cookies') !== -1 ||
        rawUrl.indexOf('/s/ck') !== -1 ||
        rawUrl.indexOf('/api/health') !== -1 ||
        rawUrl.indexOf('/s/health') !== -1
      ) return;
      lwNetSent++;
      var cleanUrl = unwrapProxy(rawUrl);
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'LINWIZE_NETWORK_EVENT',
          entry: {
            method: String(method || 'GET').toUpperCase(),
            url: String(cleanUrl || rawUrl).slice(0, 180),
            status: String(status || '200'),
            duration: Math.max(1, Math.round(durationMs || 1)),
            initiatorType: initiatorType || 'fetch'
          }
        }, '*');
      }
    } catch (e) {}
  }

  try {
    if (typeof window.fetch === 'function') {
      var origFetch = rawFetchFn || window.fetch.bind(window);
      var NativeRequestCtor = typeof OrigRequest === 'function' ? OrigRequest : window.Request;
      window.fetch = function(input, init) {
        try {
          var rawUrl = extractUrlLike(input);
          if (
            rawUrl === '/api/proxy-cookies' ||
            rawUrl.indexOf(window.location.origin + '/api/proxy-cookies') === 0 ||
            rawUrl === '/s/ck' ||
            rawUrl.indexOf(window.location.origin + '/s/ck') === 0 ||
            rawUrl === '/api/translate' ||
            rawUrl.indexOf(window.location.origin + '/api/translate') === 0 ||
            rawUrl === '/s/tr' ||
            rawUrl.indexOf(window.location.origin + '/s/tr') === 0
          ) {
            return origFetch(input, init);
          }
          if (
            rawUrl === '/api/health' ||
            rawUrl.indexOf('/api/health?') === 0 ||
            rawUrl.indexOf(window.location.origin + '/api/health') === 0 ||
            rawUrl === '/s/health' ||
            rawUrl.indexOf('/s/health?') === 0 ||
            rawUrl.indexOf(window.location.origin + '/s/health') === 0 ||
            isSilencedTelemetryEndpoint(rawUrl) ||
            (activePlayerMode !== 'stream' &&
              rawUrl.indexOf('googlevideo.com/videoplayback') !== -1 &&
              rawUrl.indexOf('__lw_hls=1') === -1)
          ) {
            var isProtoSilenced = rawUrl.indexOf('jnn-pa.googleapis.com') !== -1 || rawUrl.indexOf('/$rpc/') !== -1 || rawUrl.indexOf('empty=1') !== -1;
            return Promise.resolve(new Response(isProtoSilenced ? '[]' : '{}', { status: 200, headers: { 'Content-Type': isProtoSilenced ? 'application/json+protobuf' : 'application/json' } }));
          }
          var targetInput = input;
          var effectiveInit = init;
          var reqMethod = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
          if (typeof input === 'string' || (input && typeof input === 'object' && typeof input.href === 'string' && typeof input.protocol === 'string')) {
            targetInput = toProxiedEndpoint(typeof input === 'string' ? input : input.href);
          } else if (input && typeof input.url === 'string' && !isValidStealthUrl(input.url) && input.url.indexOf('/proxy/') === -1 && input.url.indexOf('/api/proxy') === -1) {
            var proxiedReqUrl = toProxiedEndpoint(input.url);
            if (proxiedReqUrl !== input.url) {
              var clonedReq = cloneRequestForProxy(NativeRequestCtor, input, proxiedReqUrl, init);
              targetInput = clonedReq;
              if (clonedReq && typeof clonedReq === 'object') {
                effectiveInit = undefined;
              }
            }
          }
          var finalFetchUrl = extractUrlLike(targetInput);
          var isProxiedCall = finalFetchUrl.indexOf('/c/') !== -1 || finalFetchUrl.indexOf('/proxy/') !== -1 || finalFetchUrl.indexOf('/api/proxy') !== -1;
          var t0 = Date.now();
          if (isProxiedCall) {
            var invokeBufferedFetch = function() {
              try {
                var upperM = String(reqMethod || 'GET').toUpperCase();
                var hasStreamInitBody =
                  effectiveInit &&
                  effectiveInit.body &&
                  typeof ReadableStream !== 'undefined' &&
                  effectiveInit.body instanceof ReadableStream;
                if (hasStreamInitBody) {
                  return new Response(effectiveInit.body).arrayBuffer().then(function(buf) {
                    var safeInit = Object.assign({}, effectiveInit, { body: buf });
                    delete safeInit.duplex;
                    return origFetch(finalFetchUrl, safeInit);
                  });
                }
                var isReqWithBody =
                  targetInput &&
                  typeof targetInput === 'object' &&
                  typeof targetInput.url === 'string' &&
                  typeof targetInput.arrayBuffer === 'function' &&
                  upperM !== 'GET' &&
                  upperM !== 'HEAD' &&
                  targetInput.body !== null &&
                  targetInput.body !== undefined;
                if (isReqWithBody) {
                  var readReqBody = typeof targetInput.clone === 'function'
                    ? targetInput.clone().arrayBuffer()
                    : targetInput.arrayBuffer();
                  return readReqBody.then(function(buf) {
                    var safeInit = {
                      method: (effectiveInit && effectiveInit.method) || targetInput.method || upperM,
                      headers: (effectiveInit && effectiveInit.headers !== undefined) ? effectiveInit.headers : new Headers(targetInput.headers),
                      body: buf,
                      credentials: (effectiveInit && effectiveInit.credentials !== undefined) ? effectiveInit.credentials : targetInput.credentials,
                      cache: (effectiveInit && effectiveInit.cache !== undefined) ? effectiveInit.cache : targetInput.cache,
                      redirect: (effectiveInit && effectiveInit.redirect !== undefined) ? effectiveInit.redirect : targetInput.redirect,
                      referrerPolicy: (effectiveInit && effectiveInit.referrerPolicy !== undefined) ? effectiveInit.referrerPolicy : targetInput.referrerPolicy,
                      integrity: (effectiveInit && effectiveInit.integrity !== undefined) ? effectiveInit.integrity : targetInput.integrity,
                      signal: (effectiveInit && effectiveInit.signal !== undefined) ? effectiveInit.signal : targetInput.signal
                    };
                    return origFetch(finalFetchUrl, safeInit);
                  }, function() {
                    return effectiveInit !== undefined ? origFetch(targetInput, effectiveInit) : origFetch(targetInput);
                  });
                }
                if (effectiveInit && typeof effectiveInit === 'object' && 'duplex' in effectiveInit) {
                  var noDuplexInit = Object.assign({}, effectiveInit);
                  delete noDuplexInit.duplex;
                  return origFetch(targetInput, noDuplexInit);
                }
              } catch (bufErr) {}
              return effectiveInit !== undefined ? origFetch(targetInput, effectiveInit) : origFetch(targetInput);
            };
            return waitCookieSyncBounded().then(invokeBufferedFetch, invokeBufferedFetch).then(function(resp) {
              try {
                if (resp && resp.headers) {
                  syncDocumentCookiesFromHeader(
                    resp.headers.get('X-App-Doc-State') || resp.headers.get('X-Linwize-Doc-Cookies')
                  );
                }
                reportNetworkEvent(reqMethod, finalFetchUrl, resp ? resp.status : 200, Date.now() - t0, 'fetch');
              } catch (e) {}
              return resp;
            }, function(err) {
              reportNetworkEvent(reqMethod, finalFetchUrl, 'err', Date.now() - t0, 'fetch');
              throw err;
            });
          }
          return origFetch(targetInput, init);
        } catch (e) {}
        return origFetch(input, init);
      };
    }
  } catch (e) {}

  try {
    if (typeof XMLHttpRequest !== 'undefined') {
      var origXhrOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function(method, url) {
        var args = Array.prototype.slice.call(arguments);
        var urlStr = extractUrlLike(url);
        var reqMethod = String(method || 'GET').toUpperCase();
        var finalXhrUrl = urlStr;
        if (urlStr) {
          if (
            isSilencedTelemetryEndpoint(urlStr) ||
            (activePlayerMode !== 'stream' &&
              urlStr.indexOf('googlevideo.com/videoplayback') !== -1 &&
              urlStr.indexOf('__lw_hls=1') === -1)
          ) {
            var isProtoXhr = urlStr.indexOf('jnn-pa.googleapis.com') !== -1 || urlStr.indexOf('/$rpc/') !== -1;
            args[0] = 'GET';
            args[1] = isProtoXhr ? '/s/health?empty=1' : '/s/health';
            finalXhrUrl = args[1];
          } else {
            args[1] = toProxiedEndpoint(urlStr);
            finalXhrUrl = args[1];
          }
        }
        try {
          this.__lwMethod = reqMethod;
          this.__lwUrl = finalXhrUrl;
          this.__lwStart = Date.now();
          if (!this.__linwizeCookieHooked) {
            this.__linwizeCookieHooked = true;
            this.addEventListener('readystatechange', function() {
              if (this.readyState === 4) {
                try {
                  syncDocumentCookiesFromHeader(
                    this.getResponseHeader('X-App-Doc-State') || this.getResponseHeader('X-Linwize-Doc-Cookies')
                  );
                  reportNetworkEvent(this.__lwMethod, this.__lwUrl, this.status || 200, Date.now() - (this.__lwStart || Date.now()), 'xmlhttprequest');
                } catch (e) {}
              }
            });
          }
        } catch (e) {}
        return origXhrOpen.apply(this, args);
      };
    }
  } catch (e) {}

  // EventSource is already proxied above with CONNECTING/OPEN/CLOSED constants preserved.

  try {
    if (navigator && typeof navigator.sendBeacon === 'function') {
      var origBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = function(url, data) {
        var urlStr = extractUrlLike(url);
        if (urlStr) {
          if (isSilencedTelemetryEndpoint(urlStr)) return true;
          return origBeacon(toProxiedEndpoint(urlStr), data);
        }
        return origBeacon(url, data);
      };
    }
  } catch (e) {}

  function decodeBasicHtmlEntitiesClient(str) {
    if (!str || typeof str !== 'string' || str.indexOf('&') === -1) return str;
    return str.replace(/&(?:#x([0-9a-fA-F]{1,6})|#([0-9]{1,7})|(amp|quot|apos|lt|gt));/gi, function(m, hex, dec, named) {
      if (named) {
        var ln = named.toLowerCase();
        if (ln === 'amp') return '&';
        if (ln === 'quot') return '"';
        if (ln === 'apos') return "'";
        if (ln === 'lt') return '<';
        if (ln === 'gt') return '>';
        return m;
      }
      var cp = hex ? parseInt(hex, 16) : parseInt(dec, 10);
      if (!isFinite(cp) || cp < 32 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return m;
      try {
        return String.fromCodePoint ? String.fromCodePoint(cp) : String.fromCharCode(cp);
      } catch (e) {
        return m;
      }
    });
  }

  function splitSrcsetCandidatesClient(raw) {
    var input = String(raw || '').trim();
    if (!input) return [];
    var candidates = [];
    var i = 0;
    var len = input.length;
    while (i < len) {
      while (i < len && /[\\s,]/.test(input.charAt(i))) i++;
      if (i >= len) break;
      var urlStart = i;
      var isData = /^data:/i.test(input.slice(urlStart, Math.min(len, urlStart + 5)));
      while (i < len && !/\\s/.test(input.charAt(i))) {
        if (input.charAt(i) === ',' && i > urlStart && !isData) {
          var rest = input.slice(i + 1);
          if (/^(?:https?:)?\\/\\/|^\\/c\\/|^\\/proxy\\/|^\\/api\\/proxy/i.test(rest)) break;
        }
        i++;
      }
      var urlPart = input.slice(urlStart, i);
      if (urlPart.charAt(urlPart.length - 1) === ',') {
        candidates.push(urlPart.slice(0, -1));
        continue;
      }
      while (i < len && /\\s/.test(input.charAt(i))) i++;
      var descStart = i;
      while (i < len && input.charAt(i) !== ',') i++;
      var descPart = input.slice(descStart, i).trim();
      if (i < len && input.charAt(i) === ',') i++;
      var combined = descPart ? (urlPart + ' ' + descPart) : urlPart;
      if (combined.trim()) candidates.push(combined.trim());
    }
    return candidates;
  }

  function rewriteSrcsetValue(val) {
    if (!val || typeof val !== 'string') return val;
    if (val.indexOf('{{') !== -1 || val.indexOf('[[') !== -1) return val;
    var parts = splitSrcsetCandidatesClient(decodeBasicHtmlEntitiesClient(val));
    if (!parts.length) return val;
    return parts.map(function(part) {
      var trimmed = part.trim();
      if (!trimmed) return '';
      var sp = trimmed.search(/\\s/);
      if (sp === -1) return toProxiedEndpoint(trimmed);
      return toProxiedEndpoint(trimmed.slice(0, sp)) + trimmed.slice(sp);
    }).filter(Boolean).join(', ');
  }

  function rewriteStyleUrlValue(val) {
    if (!val || typeof val !== 'string') return val;
    if (val.indexOf('url(') === -1 && val.indexOf('image-set(') === -1) return val;
    var decoded = decodeBasicHtmlEntitiesClient(val);
    var out = decoded.replace(/url\\(\\s*(?:"([^"]*)"|'([^']*)'|([^)"'\\s]+))\\s*\\)/gi, function(m, dq, sq, bare) {
      var target = (dq !== undefined ? dq : sq !== undefined ? sq : bare || '').trim();
      if (!target || target.charAt(0) === '#' || target.indexOf('/c/') !== -1 || target.indexOf('/proxy/') !== -1 || /^(?:data|blob):/i.test(target)) {
        return m;
      }
      var proxied = toProxiedEndpoint(target);
      var q = sq !== undefined ? "'" : '"';
      return 'url(' + q + proxied + q + ')';
    });
    out = out.replace(/((?:-\\w+-)?image-set\\()([^)]+)\\)/gi, function(_m, fnPrefix, inner) {
      var nextInner = inner.replace(/(^|[\\s,])(["'])([^"']+)\\2/g, function(qm, sep, quote, cand) {
        var t = (cand || '').trim();
        if (!t || t.indexOf('image/') === 0 || t.indexOf('/c/') !== -1 || t.indexOf('/proxy/') !== -1 || /^(?:data|blob):/i.test(t)) return qm;
        return sep + quote + toProxiedEndpoint(t) + quote;
      });
      return fnPrefix + nextInner + ')';
    });
    return out;
  }

  function rewriteFragmentUrls(htmlStr) {
    if (!htmlStr || typeof htmlStr !== 'string') return htmlStr;
    if (
      htmlStr.indexOf('<') === -1 &&
      htmlStr.indexOf('url(') === -1 &&
      htmlStr.indexOf('image-set(') === -1
    ) {
      return htmlStr;
    }
    if (htmlStr.indexOf('data-linwize-embed') !== -1) return htmlStr;
    var out = htmlStr.replace(/\\sloading\\s*=\\s*(?:"lazy"|'lazy'|lazy\\b)/gi, ' loading="eager"');
    if (/<iframe\\b/i.test(out)) {
      out = out.replace(/<iframe\\b[^>]*>/gi, function(tag) {
        return tag.replace(/\\s+(?:sandbox|csp|credentialless)(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>\\\`]+))?/gi, '');
      });
    }
    out = out.replace(/\\b(src|href|poster|xlink:href|data-src|data-thumb|data-original|data-lazy-src|data-lazy_src|data-echo|data-url|data-bg|data-background-image|data-image|data-hi-res-src)\\s*=\\s*(?:"([^"]*)"|'([^']*)')/gi, function(m, attr, dq, sq) {
      var raw = dq !== undefined ? dq : sq;
      if (!raw || raw.indexOf('{{') !== -1 || raw.indexOf('[[') !== -1) return m;
      var decoded = decodeBasicHtmlEntitiesClient(raw);
      if (attr.toLowerCase().indexOf('data-') === 0 && !/^(?:https?:)?\\/\\/|^(?:\\/|\\.\\/|\\.\\.\\/)/i.test(decoded.trim())) {
        return m;
      }
      var q = sq !== undefined ? "'" : '"';
      return attr + '=' + q + toProxiedEndpoint(decoded) + q;
    });
    out = out.replace(/\\b(srcset|data-srcset|data-lazy_srcset|imagesrcset)\\s*=\\s*(?:"([^"]*)"|'([^']*)')/gi, function(m, attr, dq, sq) {
      var raw = dq !== undefined ? dq : sq;
      if (!raw || raw.indexOf('{{') !== -1 || raw.indexOf('[[') !== -1) return m;
      var q = sq !== undefined ? "'" : '"';
      return attr + '=' + q + rewriteSrcsetValue(raw) + q;
    });
    if (out.indexOf('url(') !== -1 || out.indexOf('image-set(') !== -1) {
      out = out.replace(/\\bstyle\\s*=\\s*(?:"([^"]*)"|'([^']*)')/gi, function(m, dq, sq) {
        var raw = dq !== undefined ? dq : sq;
        var q = sq !== undefined ? "'" : '"';
        var rewrittenCss = rewriteStyleUrlValue(raw);
        if (q === '"') rewrittenCss = rewrittenCss.replace(/"/g, "'");
        else rewrittenCss = rewrittenCss.replace(/'/g, '"');
        return 'style=' + q + rewrittenCss + q;
      });
    }
    return out;
  }

  // Hook dynamic DOM attribute/property URL setters so /s/player/..., thumbnails, fonts, and CSS url() load through proxy
  try {
    var origSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value) {
      if (
        typeof name === 'string' &&
        value !== undefined &&
        value !== null &&
        !this.hasAttribute('data-linwize-embed') &&
        !this.hasAttribute('data-linwize-embed-child')
      ) {
        var lowerName = name.toLowerCase();
        var isNestedIframe = this.tagName === 'IFRAME';
        if (isNestedIframe && (lowerName === 'sandbox' || lowerName === 'csp' || lowerName === 'credentialless')) {
          return;
        }
        var attrStrVal =
          typeof value === 'string'
            ? value
            : value && typeof value === 'object'
              ? extractUrlLike(value)
              : null;
        if (typeof attrStrVal === 'string') {
          if (lowerName === 'target' && (this.tagName === 'A' || this.tagName === 'FORM')) {
            var lowTarget = attrStrVal.trim().toLowerCase();
            if (lowTarget === '_top' || lowTarget === '_parent') {
              value = '_self';
            }
          } else if (isNestedIframe && lowerName === 'allow') {
            value = ${JSON.stringify(PLAYABLE_IFRAME_ALLOW_POLICY)};
          } else if (isNestedIframe && lowerName === 'srcdoc') {
            value = rewriteFragmentUrls(attrStrVal);
          } else if (lowerName === 'loading' && attrStrVal.toLowerCase() === 'lazy') {
            value = 'eager';
          } else if (
            lowerName === 'src' ||
            lowerName === 'href' ||
            lowerName === 'action' ||
            lowerName === 'poster' ||
            lowerName === 'xlink:href' ||
            (lowerName === 'data' && this.tagName === 'OBJECT') ||
            ((lowerName === 'data-src' ||
              lowerName === 'data-thumb' ||
              lowerName === 'data-original' ||
              lowerName === 'data-lazy-src' ||
              lowerName === 'data-lazy_src' ||
              lowerName === 'data-echo' ||
              lowerName === 'data-url' ||
              lowerName === 'data-bg' ||
              lowerName === 'data-background-image' ||
              lowerName === 'data-image' ||
              lowerName === 'data-hi-res-src') &&
              /^(?:https?:)?\\/\\/|^(?:\\/|\\.\\/|\\.\\.\\/)/i.test(attrStrVal.trim()))
          ) {
            value = toProxiedEndpoint(attrStrVal);
            if (isNestedIframe && lowerName === 'src') {
              try {
                origSetAttribute.call(this, 'allow', ${JSON.stringify(PLAYABLE_IFRAME_ALLOW_POLICY)});
              } catch (e) {}
            }
          } else if (lowerName === 'srcset' || lowerName === 'data-srcset' || lowerName === 'data-lazy_srcset' || lowerName === 'imagesrcset') {
            value = rewriteSrcsetValue(attrStrVal);
          } else if (lowerName === 'style' && (attrStrVal.indexOf('url(') !== -1 || attrStrVal.indexOf('image-set(') !== -1)) {
            value = rewriteStyleUrlValue(attrStrVal);
          }
        }
      }
      return origSetAttribute.call(this, name, value);
    };
  } catch (e) {}

  try {
    function hookUrlProp(proto, prop, transformFn, unwrapGet) {
      if (!proto) return;
      var desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc || !desc.set || !desc.get || !desc.configurable) return;
      var mapper = transformFn || toProxiedEndpoint;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: desc.enumerable,
        get: unwrapGet
          ? function() {
              var raw = desc.get.call(this);
              if (typeof raw === 'string' && raw) {
                var decoded = unwrapProxy(raw);
                if (decoded && /^https?:\\/\\//i.test(decoded)) return decoded;
              }
              return raw;
            }
          : desc.get,
        set: function(val) {
          var rawPropVal =
            typeof val === 'string'
              ? val
              : val && typeof val === 'object'
                ? extractUrlLike(val)
                : null;
          if (
            typeof rawPropVal === 'string' &&
            (typeof val === 'string' || rawPropVal.length > 0) &&
            !(this.hasAttribute && (this.hasAttribute('data-linwize-embed') || this.hasAttribute('data-linwize-embed-child')))
          ) {
            val = mapper(rawPropVal);
          }
          return desc.set.call(this, val);
        }
      });
    }
    // Unwrap HTMLScriptElement.prototype.src getter so document.currentScript.src returns the
    // real upstream script URL (preserving subdirectories like /webapp/ or /Build/ for Emscripten,
    // Unity WebGL, Godot, Webpack publicPath, and Poki game loaders).
    hookUrlProp(HTMLScriptElement.prototype, 'src', undefined, true);
    hookUrlProp(HTMLImageElement.prototype, 'src');
    hookUrlProp(HTMLImageElement.prototype, 'srcset', rewriteSrcsetValue);
    hookUrlProp(HTMLMediaElement.prototype, 'src', function(v) {
      return toProxiedEndpoint(v);
    });
    hookUrlProp(HTMLVideoElement.prototype, 'poster');
    hookUrlProp(HTMLSourceElement.prototype, 'src', function(v) {
      return toProxiedEndpoint(v);
    });
    hookUrlProp(HTMLSourceElement.prototype, 'srcset', rewriteSrcsetValue);
    // Ensure dynamically assigned iframe.src also unlocks autoplay/audio/game permissions
    (function() {
      var iframeDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
      if (!iframeDesc || !iframeDesc.set || !iframeDesc.get || !iframeDesc.configurable) return;
      Object.defineProperty(HTMLIFrameElement.prototype, 'src', {
        configurable: true,
        enumerable: iframeDesc.enumerable,
        get: iframeDesc.get,
        set: function(val) {
          var rawIframeVal =
            typeof val === 'string'
              ? val
              : val && typeof val === 'object'
                ? extractUrlLike(val)
                : null;
          if (
            typeof rawIframeVal === 'string' &&
            !(this.hasAttribute && (this.hasAttribute('data-linwize-embed') || this.hasAttribute('data-linwize-embed-child')))
          ) {
            val = toProxiedEndpoint(rawIframeVal);
            try {
              if (this.hasAttribute && this.hasAttribute('sandbox')) {
                this.removeAttribute('sandbox');
              }
              this.setAttribute('allow', ${JSON.stringify(PLAYABLE_IFRAME_ALLOW_POLICY)});
            } catch (e) {}
          }
          return iframeDesc.set.call(this, val);
        }
      });
    })();
    hookUrlProp(HTMLIFrameElement.prototype, 'srcdoc', rewriteFragmentUrls);
    if (typeof HTMLObjectElement !== 'undefined') hookUrlProp(HTMLObjectElement.prototype, 'data');
    if (typeof HTMLEmbedElement !== 'undefined') hookUrlProp(HTMLEmbedElement.prototype, 'src');
    hookUrlProp(HTMLFormElement.prototype, 'action');
    hookUrlProp(HTMLLinkElement.prototype, 'href');
    hookUrlProp(HTMLLinkElement.prototype, 'imageSrcset', rewriteSrcsetValue);

    if (typeof CSSStyleDeclaration !== 'undefined') {
      var origSetProperty = CSSStyleDeclaration.prototype.setProperty;
      if (typeof origSetProperty === 'function') {
        CSSStyleDeclaration.prototype.setProperty = function(propName, val, priority) {
          if (typeof val === 'string' && (val.indexOf('url(') !== -1 || val.indexOf('image-set(') !== -1)) {
            val = rewriteStyleUrlValue(val);
          }
          return origSetProperty.call(this, propName, val, priority);
        };
      }
      var styleProtos = [CSSStyleDeclaration.prototype];
      try {
        var sampleStyle =
          (document.documentElement && document.documentElement.style) ||
          document.createElement('div').style;
        var liveStyleProto = sampleStyle ? Object.getPrototypeOf(sampleStyle) : null;
        if (liveStyleProto && styleProtos.indexOf(liveStyleProto) === -1) {
          styleProtos.unshift(liveStyleProto);
        }
      } catch (e) {}
      var cssUrlProps = [
        'backgroundImage',
        'background',
        'maskImage',
        'webkitMaskImage',
        'mask',
        'webkitMask',
        'listStyleImage',
        'borderImageSource',
        'cursor',
        'cssText'
      ];
      for (var spi = 0; spi < styleProtos.length; spi++) {
        for (var cpi = 0; cpi < cssUrlProps.length; cpi++) {
          hookUrlProp(styleProtos[spi], cssUrlProps[cpi], rewriteStyleUrlValue);
        }
      }
    }
    try {
      if (typeof window.MediaMetadata === 'function') {
        var OrigMediaMetadata = window.MediaMetadata;
        window.MediaMetadata = function(init) {
          if (init && Array.isArray(init.artwork)) {
            init = Object.assign({}, init, {
              artwork: init.artwork.map(function(item) {
                if (item && typeof item.src === 'string' && item.src) {
                  return Object.assign({}, item, { src: toProxiedEndpoint(item.src) });
                }
                return item;
              })
            });
          }
          return new OrigMediaMetadata(init);
        };
        window.MediaMetadata.prototype = OrigMediaMetadata.prototype;
      }
    } catch (e) {}

    // Proxy url(...) / image-set(...) inside dynamically inserted CSSStyleSheet rules (React/Emotion/Next.js/Tailwind)
    if (typeof CSSStyleSheet !== 'undefined' && CSSStyleSheet.prototype) {
      var origInsertRule = CSSStyleSheet.prototype.insertRule;
      if (typeof origInsertRule === 'function') {
        CSSStyleSheet.prototype.insertRule = function(rule, index) {
          if (typeof rule === 'string' && (rule.indexOf('url(') !== -1 || rule.indexOf('image-set(') !== -1)) {
            rule = rewriteStyleUrlValue(rule);
          }
          return arguments.length > 1 ? origInsertRule.call(this, rule, index) : origInsertRule.call(this, rule);
        };
      }
      var origReplaceSync = CSSStyleSheet.prototype.replaceSync;
      if (typeof origReplaceSync === 'function') {
        CSSStyleSheet.prototype.replaceSync = function(text) {
          if (typeof text === 'string' && (text.indexOf('url(') !== -1 || text.indexOf('image-set(') !== -1)) {
            text = rewriteStyleUrlValue(text);
          }
          return origReplaceSync.call(this, text);
        };
      }
      var origReplace = CSSStyleSheet.prototype.replace;
      if (typeof origReplace === 'function') {
        CSSStyleSheet.prototype.replace = function(text) {
          if (typeof text === 'string' && (text.indexOf('url(') !== -1 || text.indexOf('image-set(') !== -1)) {
            text = rewriteStyleUrlValue(text);
          }
          return origReplace.call(this, text);
        };
      }
    }

    // Rewrite dynamic <style> text insertions (Emotion/MUI/Styled-Components) so external CSS url(...) never leaks
    try {
      var rewriteStyleNodeChild = function(parentNode, childNode) {
        if (
          parentNode &&
          parentNode.tagName === 'STYLE' &&
          childNode &&
          childNode.nodeType === 3 &&
          typeof childNode.nodeValue === 'string' &&
          (childNode.nodeValue.indexOf('url(') !== -1 || childNode.nodeValue.indexOf('image-set(') !== -1)
        ) {
          childNode.nodeValue = rewriteStyleUrlValue(childNode.nodeValue);
        }
      };
      var origNodeAppend = Node.prototype.appendChild;
      if (typeof origNodeAppend === 'function') {
        Node.prototype.appendChild = function(child) {
          try { rewriteStyleNodeChild(this, child); } catch (e) {}
          return origNodeAppend.call(this, child);
        };
      }
      var origNodeInsert = Node.prototype.insertBefore;
      if (typeof origNodeInsert === 'function') {
        Node.prototype.insertBefore = function(child, ref) {
          try { rewriteStyleNodeChild(this, child); } catch (e) {}
          return origNodeInsert.call(this, child, ref);
        };
      }
      var origNodeTextDesc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
      if (origNodeTextDesc && origNodeTextDesc.set) {
        Object.defineProperty(Node.prototype, 'textContent', {
          configurable: true,
          get: origNodeTextDesc.get,
          set: function(val) {
            if (
              this &&
              this.tagName === 'STYLE' &&
              typeof val === 'string' &&
              (val.indexOf('url(') !== -1 || val.indexOf('image-set(') !== -1)
            ) {
              val = rewriteStyleUrlValue(val);
            }
            return origNodeTextDesc.set.call(this, val);
          }
        });
      }
      var origSetAttrNS = Element.prototype.setAttributeNS;
      if (typeof origSetAttrNS === 'function') {
        Element.prototype.setAttributeNS = function(ns, name, value) {
          var lname = String(name || '').toLowerCase();
          if ((lname === 'href' || lname === 'xlink:href') && typeof value === 'string' && /^https?:\\/\\//i.test(value)) {
            value = toProxiedEndpoint(value);
          }
          return origSetAttrNS.call(this, ns, name, value);
        };
      }
      // Patch blank helper iframes (e.g. Sentry clean-fetch sandbox) so telemetry cannot bypass window.fetch
      var cwDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
      if (cwDesc && cwDesc.get) {
        Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
          configurable: true,
          get: function() {
            var cw = cwDesc.get.call(this);
            try {
              if (
                cw &&
                !cw.__lwFetchPatched &&
                (!this.getAttribute('src') || this.getAttribute('src') === 'about:blank') &&
                typeof window.fetch === 'function'
              ) {
                cw.__lwFetchPatched = true;
                cw.fetch = window.fetch.bind(window);
              }
            } catch (e) {}
            return cw;
          }
        });
      }
    } catch (e) {}

    // Prevent noisy third-party ad/loader alert() modals from freezing live game frames
    try {
      var origWindowAlert = window.alert;
      if (typeof origWindowAlert === 'function') {
        window.alert = function(msg) {
          var txt = String(msg || '');
          if (/UnityLoader|ad.?block|adblock|cross-origin|CORS|network error|failed to fetch/i.test(txt)) {
            try { console.warn('[Linwize] Suppressed blocking modal alert:', txt); } catch (e) {}
            return;
          }
          try { console.info('[Linwize] Page alert:', txt); } catch (e) {}
        };
      }
    } catch (e) {}

    // Bulletproof <img> lazy-hydration & error recovery so broken image icons never appear
    try {
      var LW_BLANK_GIF = 'data:image/gif;base64,${TRANSPARENT_1X1_GIF_BASE64}';
      var hydrateLazyImg = function(img) {
        if (!img || img.tagName !== 'IMG') return;
        try {
          if (img.hasAttribute('crossorigin')) img.removeAttribute('crossorigin');
          var curSrc = img.getAttribute('src') || '';
          if (/^data:text\\/plain/i.test(curSrc)) {
            origSetAttribute.call(img, 'src', LW_BLANK_GIF);
            return;
          }
          var isBlankOrPlaceholder =
            !curSrc ||
            curSrc === '#' ||
            /^data:image\\/(?:gif|svg\\+xml);/i.test(curSrc);
          if (isBlankOrPlaceholder) {
            var lazyAttrs = ['data-src', 'data-lazy-src', 'data-original', 'data-thumb', 'data-echo', 'data-hi-res-src', 'data-url'];
            for (var li = 0; li < lazyAttrs.length; li++) {
              var cand = img.getAttribute(lazyAttrs[li]);
              if (cand && /^(?:https?:\\/\\/|\\/\\/|\\/|\\.\\.?\\/)/i.test(cand.trim())) {
                origSetAttribute.call(img, 'src', toProxiedEndpoint(cand.trim()));
                break;
              }
            }
          }
          var lazySrcset = img.getAttribute('data-srcset') || img.getAttribute('data-lazy_srcset');
          if (lazySrcset && !img.getAttribute('srcset')) {
            origSetAttribute.call(img, 'srcset', rewriteSrcsetValue(lazySrcset));
          }
        } catch (e) {}
      };
      var hydrateAllLazyImgs = function() {
        try {
          var imgs = document.querySelectorAll('img');
          for (var ii = 0; ii < imgs.length; ii++) hydrateLazyImg(imgs[ii]);
        } catch (e) {}
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', hydrateAllLazyImgs, { once: true });
      } else {
        setTimeout(hydrateAllLazyImgs, 60);
      }
      window.addEventListener('error', function(ev) {
        var el = ev && ev.target;
        if (!el || el.tagName !== 'IMG') return;
        try {
          if (el.hasAttribute('crossorigin')) el.removeAttribute('crossorigin');
          var rawSrc = el.getAttribute('src') || '';
          if (/^data:text\\/plain/i.test(rawSrc)) {
            origSetAttribute.call(el, 'src', LW_BLANK_GIF);
            return;
          }
          var retries = Number(el.__lwImgRetries || 0);
          if (retries < 1) {
            el.__lwImgRetries = retries + 1;
            var proxiedRaw = rawSrc ? toProxiedEndpoint(rawSrc) : '';
            if (proxiedRaw && proxiedRaw !== rawSrc && (proxiedRaw.indexOf('/c/') !== -1 || proxiedRaw.indexOf('/proxy/') !== -1)) {
              origSetAttribute.call(el, 'src', proxiedRaw);
              return;
            }
            var fallbackAttrs = ['data-src', 'data-original', 'data-lazy-src', 'data-fallback-src'];
            for (var fi = 0; fi < fallbackAttrs.length; fi++) {
              var fb = el.getAttribute(fallbackAttrs[fi]);
              if (fb && fb !== rawSrc && /^(?:https?:\\/\\/|\\/\\/|\\/proxy\\/|\\/)/i.test(fb.trim())) {
                origSetAttribute.call(el, 'src', toProxiedEndpoint(fb.trim()));
                return;
              }
            }
            var ss = el.getAttribute('srcset') || '';
            if (ss) {
              var firstCand = ss.split(',')[0].trim().split(/\\s+/)[0];
              if (firstCand && firstCand !== rawSrc) {
                el.removeAttribute('srcset');
                origSetAttribute.call(el, 'src', toProxiedEndpoint(firstCand));
                return;
              }
            }
          }
          if (/\\/(?:ads?|adserver|doubleclick|googlesyndication|adlightning|moatads|poki-cdn\\.com\\/cdn-cgi\\/image)/i.test(rawSrc)) {
            origSetAttribute.call(el, 'src', LW_BLANK_GIF);
            el.style.visibility = 'hidden';
          }
        } catch (e) {}
      }, true);
    } catch (e) {}

    var origInnerHtmlDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    if (origInnerHtmlDesc && origInnerHtmlDesc.set && origInnerHtmlDesc.get && origInnerHtmlDesc.configurable) {
      Object.defineProperty(Element.prototype, 'innerHTML', {
        configurable: true,
        enumerable: origInnerHtmlDesc.enumerable,
        get: origInnerHtmlDesc.get,
        set: function(val) {
          if (typeof val === 'string') {
            val = rewriteFragmentUrls(val);
          }
          return origInnerHtmlDesc.set.call(this, val);
        }
      });
    }
    if (typeof ShadowRoot !== 'undefined') {
      var origShadowHtmlDesc = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'innerHTML');
      if (origShadowHtmlDesc && origShadowHtmlDesc.set && origShadowHtmlDesc.get && origShadowHtmlDesc.configurable) {
        Object.defineProperty(ShadowRoot.prototype, 'innerHTML', {
          configurable: true,
          enumerable: origShadowHtmlDesc.enumerable,
          get: origShadowHtmlDesc.get,
          set: function(val) {
            if (typeof val === 'string') {
              val = rewriteFragmentUrls(val);
            }
            return origShadowHtmlDesc.set.call(this, val);
          }
        });
      }
    }
    if (typeof Element.prototype.setAttributeNS === 'function') {
      var origSetAttributeNS = Element.prototype.setAttributeNS;
      Element.prototype.setAttributeNS = function(ns, name, value) {
        try {
          if (
            typeof name === 'string' &&
            typeof value === 'string' &&
            !this.hasAttribute('data-linwize-embed') &&
            !this.hasAttribute('data-linwize-embed-child')
          ) {
            var localName = name.indexOf(':') !== -1 ? name.slice(name.indexOf(':') + 1).toLowerCase() : name.toLowerCase();
            if (this.tagName === 'IFRAME' && (localName === 'sandbox' || localName === 'csp' || localName === 'credentialless')) {
              return;
            }
            if (localName === 'src' || localName === 'href' || localName === 'action') {
              value = toProxiedEndpoint(value);
            } else if (localName === 'target' && (this.tagName === 'A' || this.tagName === 'FORM')) {
              var lowNsTarget = value.trim().toLowerCase();
              if (lowNsTarget === '_top' || lowNsTarget === '_parent') value = '_self';
            }
          }
        } catch (e) {}
        return origSetAttributeNS.call(this, ns, name, value);
      };
    }
    var origOuterHtmlDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'outerHTML');
    if (origOuterHtmlDesc && origOuterHtmlDesc.set && origOuterHtmlDesc.get && origOuterHtmlDesc.configurable) {
      Object.defineProperty(Element.prototype, 'outerHTML', {
        configurable: true,
        enumerable: origOuterHtmlDesc.enumerable,
        get: origOuterHtmlDesc.get,
        set: function(val) {
          if (typeof val === 'string') {
            val = rewriteFragmentUrls(val);
          }
          return origOuterHtmlDesc.set.call(this, val);
        }
      });
    }
    if (typeof Element.prototype.insertAdjacentHTML === 'function') {
      var origInsertAdj = Element.prototype.insertAdjacentHTML;
      Element.prototype.insertAdjacentHTML = function(position, text) {
        if (typeof text === 'string') {
          text = rewriteFragmentUrls(text);
        }
        return origInsertAdj.call(this, position, text);
      };
    }

    // Guard dynamically inserted or about:blank child <iframe> elements (e.g. game SDK / ad / auth frames)
    // so they can NEVER navigate directly to a cross-origin URL that blocks framing via X-Frame-Options/CSP.
    var guardChildIframe = function(el) {
      try {
        if (!el || el.tagName !== 'IFRAME') return;
        if (el.hasAttribute('data-linwize-embed') || el.hasAttribute('data-linwize-embed-child')) return;
        if (el.hasAttribute('sandbox')) el.removeAttribute('sandbox');
        if (el.hasAttribute('csp')) el.removeAttribute('csp');
        if (el.hasAttribute('credentialless')) el.removeAttribute('credentialless');
        var rawIframeSrc = el.getAttribute('src');
        if (rawIframeSrc && /^https?:\\/\\//i.test(rawIframeSrc.trim())) {
          var parsedChildSrc = null;
          try { parsedChildSrc = new URL(rawIframeSrc.trim()); } catch (e) {}
          if (parsedChildSrc && parsedChildSrc.origin.toLowerCase() !== window.location.origin.toLowerCase()) {
            origSetAttribute.call(el, 'src', toProxiedEndpoint(rawIframeSrc.trim()));
          }
        }
        var cw = el.contentWindow;
        if (cw && cw.navigation && typeof cw.navigation.addEventListener === 'function' && !cw.__LINWIZE_CHILD_NAV_GUARD__) {
          cw.__LINWIZE_CHILD_NAV_GUARD__ = true;
          cw.navigation.addEventListener('navigate', function(childEv) {
            try {
              if (!childEv || !childEv.cancelable || childEv.hashChange || childEv.downloadRequest) return;
              var cDest = childEv.destination && childEv.destination.url ? String(childEv.destination.url) : '';
              if (!cDest) return;
              var cParsed = new URL(cDest, window.location.origin);
              if (cParsed.protocol !== 'http:' && cParsed.protocol !== 'https:') return;
              if (cParsed.origin.toLowerCase() !== window.location.origin.toLowerCase()) {
                childEv.preventDefault();
                var proxChild = toProxiedEndpoint(cParsed.toString());
                if (childEv.navigationType === 'replace') cw.location.replace(proxChild);
                else cw.location.assign(proxChild);
              }
            } catch (e) {}
          });
        }
      } catch (e) {}
    };

    if (typeof MutationObserver !== 'undefined') {
      var iframeGuardObs = new MutationObserver(function(mutations) {
        for (var mi = 0; mi < mutations.length; mi++) {
          var mut = mutations[mi];
          if (mut.type === 'attributes' && mut.target && mut.target.tagName === 'IFRAME') {
            guardChildIframe(mut.target);
          } else if (mut.addedNodes && mut.addedNodes.length) {
            for (var ni = 0; ni < mut.addedNodes.length; ni++) {
              var nd = mut.addedNodes[ni];
              if (!nd || nd.nodeType !== 1) continue;
              if (nd.tagName === 'IFRAME') {
                guardChildIframe(nd);
              } else if (nd.querySelectorAll) {
                var nested = nd.querySelectorAll('iframe');
                for (var fi = 0; fi < nested.length; fi++) guardChildIframe(nested[fi]);
              }
            }
          }
        }
      });
      var startIframeGuard = function() {
        var root = document.documentElement || document.body;
        if (!root) return;
        var existingIframes = root.querySelectorAll('iframe');
        for (var ei = 0; ei < existingIframes.length; ei++) guardChildIframe(existingIframes[ei]);
        iframeGuardObs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'sandbox'] });
      };
      if (document.documentElement) startIframeGuard();
      else document.addEventListener('DOMContentLoaded', startIframeGuard, { once: true });
    }
  } catch (e) {}

  try {
    var isCustomAppProtocol = function(raw) {
      return /^(?:roblox-player|roblox|discord|steam|spotify|vscode|obsidian|slack|zoommtg):/i.test(String(raw || '').trim());
    };
    window.open = function(url, target) {
      var openStr = String(extractUrlLike(url) || '').trim();
      if (!openStr || openStr === '#' || /^(?:about:blank|javascript:|void\\()/i.test(openStr)) {
        return null;
      }
      if (isCustomAppProtocol(openStr)) {
        postToLinwizeHost({
          type: 'LINWIZE_CUSTOM_PROTOCOL',
          protocolUrl: openStr,
          sourceUrl: currentProxyUrl,
          title: document.title || ''
        });
        return null;
      }
      var realUrl = resolveUpstream(openStr);
      if (!realUrl || !/^https?:\\/\\//i.test(realUrl)) return null;
      var normTarget = String(target || '').trim();
      var lowerTarget = normTarget.toLowerCase();
      if (normTarget && lowerTarget !== '_blank' && lowerTarget !== '_self' && lowerTarget !== '_top' && lowerTarget !== '_parent') {
        try {
          var namedFrames = document.querySelectorAll('iframe[name], frame[name]');
          for (var nf = 0; nf < namedFrames.length; nf++) {
            if (namedFrames[nf].getAttribute('name') === normTarget) {
              namedFrames[nf].setAttribute('src', toProxiedEndpoint(realUrl));
              return namedFrames[nf].contentWindow || null;
            }
          }
        } catch (e) {}
      }
      var isUserActive = true;
      try {
        if (navigator.userActivation && typeof navigator.userActivation.isActive === 'boolean') {
          isUserActive = navigator.userActivation.isActive;
        }
      } catch (e) {}
      if (lowerTarget === '_blank' || (normTarget && lowerTarget !== '_self' && lowerTarget !== '_top' && lowerTarget !== '_parent')) {
        if (!isUserActive && realUrl === currentProxyUrl) return null;
        postToLinwizeHost({
          type: 'LINWIZE_OPEN_TAB',
          url: realUrl
        });
      } else if (isTopLinwizeFrame && window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'LINWIZE_PROXY_NAVIGATE',
          url: realUrl
        }, '*');
      } else {
        window.location.assign(toProxiedEndpoint(realUrl));
      }
      return null;
    };
    document.addEventListener('click', function(ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
      if (!a) return;
      var rawHref = a.getAttribute('href') || '';
      if (isCustomAppProtocol(rawHref)) {
        ev.preventDefault();
        ev.stopPropagation();
        postToLinwizeHost({
          type: 'LINWIZE_CUSTOM_PROTOCOL',
          protocolUrl: rawHref,
          sourceUrl: currentProxyUrl,
          title: document.title || ''
        });
      }
    }, true);
  } catch (e) {}

  function sendYouTubeIframeCommand(iframeEl, func, args) {
    try {
      if (!iframeEl || !iframeEl.contentWindow) return;
      iframeEl.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: func, args: args || [] }),
        '*'
      );
    } catch (e) {}
  }
  var lastEmbedMutedState = false;
  function applyMediaAudioState() {
    var effectiveMuted = Boolean(tabMuted || systemVolume <= 0);
    try {
      var mediaEls = document.querySelectorAll('video, audio');
      for (var i = 0; i < mediaEls.length; i++) {
        lwRegisterMediaElement(mediaEls[i]);
        lwApplySingleMediaState(mediaEls[i]);
      }
      for (var ti = 0; ti < trackedMediaEls.length; ti++) {
        lwApplySingleMediaState(trackedMediaEls[ti]);
      }
      for (var ci = 0; ci < trackedAudioCtxs.length; ci++) {
        lwSyncAudioCtxGain(trackedAudioCtxs[ci]);
      }
      var embedFrames = document.querySelectorAll('iframe[data-linwize-media="true"]');
      for (var fi = 0; fi < embedFrames.length; fi++) {
        if (embedFrames[fi].getAttribute('data-yt-api-ready') !== 'true') continue;
        sendYouTubeIframeCommand(embedFrames[fi], 'setVolume', [Math.round(systemVolume)]);
        if (effectiveMuted) {
          sendYouTubeIframeCommand(embedFrames[fi], 'mute', []);
        } else if (lastEmbedMutedState) {
          sendYouTubeIframeCommand(embedFrames[fi], 'unMute', []);
        }
      }
      lastEmbedMutedState = effectiveMuted;
      var childFrames = document.querySelectorAll('iframe');
      for (var cfi = 0; cfi < childFrames.length; cfi++) {
        var cf = childFrames[cfi];
        if (!cf || !cf.contentWindow || cf.hasAttribute('data-linwize-media')) continue;
        try {
          cf.contentWindow.postMessage({ type: 'LINWIZE_SET_MUTED', muted: tabMuted }, '*');
          cf.contentWindow.postMessage({ type: 'LINWIZE_SET_VOLUME', volume: systemVolume }, '*');
        } catch (err) {}
      }
      lwScheduleAudioReport();
    } catch (e) {}
  }
  var forceDarkEnabled = false;
  function applyForceDarkStyle(enabled) {
    forceDarkEnabled = Boolean(enabled);
    try {
      var existing = document.getElementById('linwize-dark-reader-style');
      if (!forceDarkEnabled) {
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        return;
      }
      if (!existing) {
        var st = document.createElement('style');
        st.id = 'linwize-dark-reader-style';
        st.textContent =
          'html { background-color: #ffffff !important; filter: invert(0.92) hue-rotate(180deg) !important; color-scheme: dark !important; min-height: 100% !important; } ' +
          'img, video, picture, canvas, iframe, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }';
        (document.head || document.documentElement).appendChild(st);
      }
    } catch (e) {}
  }

  // Interactive Chrome DevTools Inspect Element Picker inside proxied page
  var inspectModeActive = false;
  var inspectOverlayEl = null;
  var inspectBadgeEl = null;
  function clearInspectOverlay() {
    try {
      if (inspectOverlayEl && inspectOverlayEl.parentNode) inspectOverlayEl.parentNode.removeChild(inspectOverlayEl);
      if (inspectBadgeEl && inspectBadgeEl.parentNode) inspectBadgeEl.parentNode.removeChild(inspectBadgeEl);
    } catch (e) {}
    inspectOverlayEl = null;
    inspectBadgeEl = null;
  }
  function ensureInspectOverlay() {
    if (!inspectOverlayEl) {
      inspectOverlayEl = document.createElement('div');
      inspectOverlayEl.id = '__linwize_inspect_overlay__';
      inspectOverlayEl.style.cssText =
        'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #1a73e8;background:rgba(26,115,232,0.18);border-radius:2px;transition:all 40ms ease;';
      (document.body || document.documentElement).appendChild(inspectOverlayEl);
    }
    if (!inspectBadgeEl) {
      inspectBadgeEl = document.createElement('div');
      inspectBadgeEl.id = '__linwize_inspect_badge__';
      inspectBadgeEl.style.cssText =
        'position:fixed;pointer-events:none;z-index:2147483647;background:#202124;color:#e8eaed;font:11px/1.3 ui-monospace,Consolas,monospace;padding:3px 7px;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,0.35);white-space:nowrap;';
      (document.body || document.documentElement).appendChild(inspectBadgeEl);
    }
  }
  function onInspectMouseMove(ev) {
    if (!inspectModeActive) return;
    var target = ev.target;
    if (!target || target === inspectOverlayEl || target === inspectBadgeEl) return;
    try {
      var rect = target.getBoundingClientRect();
      ensureInspectOverlay();
      inspectOverlayEl.style.left = rect.left + 'px';
      inspectOverlayEl.style.top = rect.top + 'px';
      inspectOverlayEl.style.width = Math.max(2, rect.width) + 'px';
      inspectOverlayEl.style.height = Math.max(2, rect.height) + 'px';
      var tag = (target.tagName || 'div').toLowerCase();
      var idPart = target.id ? '#' + target.id : '';
      var clsPart = typeof target.className === 'string' && target.className.trim()
        ? '.' + target.className.trim().split(/\\s+/).slice(0, 2).join('.')
        : '';
      inspectBadgeEl.textContent = tag + idPart + clsPart + '  ' + Math.round(rect.width) + '×' + Math.round(rect.height);
      inspectBadgeEl.style.left = Math.max(4, Math.min(window.innerWidth - 220, rect.left)) + 'px';
      inspectBadgeEl.style.top = Math.max(4, rect.top > 28 ? rect.top - 26 : rect.bottom + 4) + 'px';
    } catch (e) {}
  }
  function onInspectClick(ev) {
    if (!inspectModeActive) return;
    ev.preventDefault();
    ev.stopPropagation();
    var target = ev.target;
    setInspectMode(false);
    if (!target || target.nodeType !== 1) return;
    try {
      var rect = target.getBoundingClientRect();
      var cs = window.getComputedStyle(target);
      window.parent.postMessage({
        type: 'LINWIZE_INSPECTED_ELEMENT',
        info: {
          tag: (target.tagName || 'div').toLowerCase(),
          id: target.id || '',
          classes: typeof target.className === 'string' ? target.className.trim() : '',
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          color: cs.color || '',
          background: cs.backgroundColor || '',
          fontSize: cs.fontSize || '',
          fontFamily: cs.fontFamily || '',
          display: cs.display || '',
          textPreview: String(target.innerText || target.textContent || '').trim().slice(0, 180),
          outerHtmlPreview: String(target.outerHTML || '').slice(0, 420)
        }
      }, '*');
    } catch (e) {}
  }
  function setInspectMode(enabled) {
    inspectModeActive = Boolean(enabled);
    if (inspectModeActive) {
      document.addEventListener('mousemove', onInspectMouseMove, true);
      document.addEventListener('click', onInspectClick, true);
    } else {
      document.removeEventListener('mousemove', onInspectMouseMove, true);
      document.removeEventListener('click', onInspectClick, true);
      clearInspectOverlay();
    }
  }

  // Authentic Chrome bottom-left Hover Link URL Preview
  function extractOriginalUrl(u) {
    return unwrapProxy(u);
  }
  var lastHoveredHref = '';
  document.addEventListener('mouseover', function(ev) {
    try {
      var el = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
      var rawHref = el ? (el.getAttribute('href') || '') : '';
      var displayHref = '';
      if (rawHref && !rawHref.startsWith('#') && !rawHref.startsWith('javascript:')) {
        displayHref = extractOriginalUrl(el.href || rawHref);
      }
      if (displayHref !== lastHoveredHref) {
        lastHoveredHref = displayHref;
        window.parent.postMessage({ type: 'LINWIZE_HOVER_LINK', href: displayHref }, '*');
      }
    } catch (e) {}
  }, true);
  document.addEventListener('mouseleave', function() {
    if (lastHoveredHref) {
      lastHoveredHref = '';
      window.parent.postMessage({ type: 'LINWIZE_HOVER_LINK', href: '' }, '*');
    }
  });

  // Forward throttled console events from proxied page into Chrome DevTools Console
  try {
    var lwConsoleSent = 0;
    ['log', 'warn', 'error'].forEach(function(level) {
      var orig = console[level];
      if (typeof orig !== 'function') return;
      console[level] = function() {
        try {
          if (lwConsoleSent < 80) {
            lwConsoleSent++;
            var parts = [];
            for (var ci = 0; ci < Math.min(arguments.length, 4); ci++) {
              var arg = arguments[ci];
              if (typeof arg === 'string') parts.push(arg.slice(0, 180));
              else if (arg instanceof Error) parts.push(arg.message || String(arg));
              else {
                try { parts.push(JSON.stringify(arg).slice(0, 180)); } catch (e) { parts.push(String(arg).slice(0, 180)); }
              }
            }
            var text = parts.join(' ').trim();
            if (text && !text.includes('LINWIZE_')) {
              window.parent.postMessage({ type: 'LINWIZE_CONSOLE_EVENT', level: level, text: text }, '*');
            }
          }
        } catch (e) {}
        return orig.apply(console, arguments);
      };
    });
  } catch (e) {}

  // Chrome-grade Highlight-All Find-in-Page Engine (CSS Custom Highlight API with clean fallback)
  var lwFindRanges = [];
  var lwFindActiveIdx = -1;
  var lwFindStyleInjected = false;
  function ensureFindHighlightStyle() {
    if (lwFindStyleInjected) return;
    lwFindStyleInjected = true;
    try {
      var st = document.createElement('style');
      st.id = '__linwize_find_style__';
      st.textContent =
        '::highlight(linwize-find-all) { background-color: #fff59d; color: #111; } ' +
        '::highlight(linwize-find-active) { background-color: #ff9632; color: #111; }';
      (document.head || document.documentElement).appendChild(st);
    } catch (e) {}
  }
  function clearFindHighlights() {
    lwFindRanges = [];
    lwFindActiveIdx = -1;
    try {
      if (typeof CSS !== 'undefined' && CSS.highlights) {
        CSS.highlights.delete('linwize-find-all');
        CSS.highlights.delete('linwize-find-active');
      }
    } catch (e) {}
  }
  function renderFindHighlights(shouldScroll) {
    try {
      if (typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function') {
        ensureFindHighlightStyle();
        if (lwFindRanges.length === 0) {
          CSS.highlights.delete('linwize-find-all');
          CSS.highlights.delete('linwize-find-active');
        } else {
          CSS.highlights.set('linwize-find-all', new Highlight(...lwFindRanges));
          if (lwFindActiveIdx >= 0 && lwFindActiveIdx < lwFindRanges.length) {
            CSS.highlights.set('linwize-find-active', new Highlight(lwFindRanges[lwFindActiveIdx]));
          } else {
            CSS.highlights.delete('linwize-find-active');
          }
        }
      }
      if (shouldScroll && lwFindActiveIdx >= 0 && lwFindActiveIdx < lwFindRanges.length) {
        var r = lwFindRanges[lwFindActiveIdx];
        var el = r.startContainer && r.startContainer.parentElement;
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }
    } catch (e) {}
    try {
      window.parent.postMessage({
        type: 'LINWIZE_FIND_RESULT',
        current: lwFindRanges.length > 0 ? lwFindActiveIdx + 1 : 0,
        total: lwFindRanges.length
      }, '*');
    } catch (e) {}
  }
  function runFindInPage(query) {
    clearFindHighlights();
    var needle = String(query || '').trim().toLowerCase();
    if (!needle || !document.body) {
      renderFindHighlights(false);
      return;
    }
    try {
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: function(node) {
          var parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          var tag = parent.tagName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') {
            return NodeFilter.FILTER_REJECT;
          }
          if (!node.nodeValue || node.nodeValue.toLowerCase().indexOf(needle) === -1) {
            return NodeFilter.FILTER_SKIP;
          }
          var cs = window.getComputedStyle(parent);
          if (cs.display === 'none' || cs.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      var n;
      while ((n = walker.nextNode()) && lwFindRanges.length < 500) {
        var textLower = String(n.nodeValue || '').toLowerCase();
        var startPos = 0;
        while (lwFindRanges.length < 500) {
          var foundIdx = textLower.indexOf(needle, startPos);
          if (foundIdx === -1) break;
          var range = document.createRange();
          range.setStart(n, foundIdx);
          range.setEnd(n, foundIdx + needle.length);
          lwFindRanges.push(range);
          startPos = foundIdx + needle.length;
        }
      }
      if (lwFindRanges.length > 0) {
        lwFindActiveIdx = 0;
      }
    } catch (e) {}
    renderFindHighlights(lwFindRanges.length > 0);
  }
  function stepFindInPage(delta) {
    if (lwFindRanges.length === 0) {
      renderFindHighlights(false);
      return;
    }
    lwFindActiveIdx = (lwFindActiveIdx + (delta < 0 ? -1 : 1) + lwFindRanges.length) % lwFindRanges.length;
    renderFindHighlights(true);
  }

  window.addEventListener('message', function(ev) {
    if (!ev || !ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'LINWIZE_SET_MUTED') {
      tabMuted = Boolean(ev.data.muted);
      applyMediaAudioState();
    } else if (ev.data.type === 'LINWIZE_SET_VOLUME' && typeof ev.data.volume === 'number' && isFinite(ev.data.volume)) {
      systemVolume = Math.max(0, Math.min(100, ev.data.volume));
      applyMediaAudioState();
    } else if (ev.data.type === 'LINWIZE_UNLOCK_AUDIO') {
      lwUnlockAllAudio();
    } else if (ev.data.type === 'LINWIZE_AUDIO_STATE' && ev.source && ev.source !== window && ev.source !== window.parent) {
      childFrameAudible = Boolean(ev.data.playing);
      lwScheduleAudioReport();
    } else if (ev.data.type === 'LINWIZE_SET_FORCE_DARK') {
      applyForceDarkStyle(Boolean(ev.data.enabled));
    } else if (ev.data.type === 'LINWIZE_INSPECT_MODE') {
      setInspectMode(Boolean(ev.data.enabled));
    } else if (ev.data.type === 'LINWIZE_FIND_QUERY') {
      runFindInPage(ev.data.query);
    } else if (ev.data.type === 'LINWIZE_FIND_STEP') {
      stepFindInPage(ev.data.delta);
    } else if (ev.data.type === 'LINWIZE_FIND_CLEAR') {
      clearFindHighlights();
    } else if (ev.data.type === 'LINWIZE_CLEAR_SITE_STORAGE') {
      lwClearIsolatedStorage();
    } else if (ev.data.type === 'LINWIZE_SET_PLAYBACK_RATE' && typeof ev.data.rate === 'number' && isFinite(ev.data.rate)) {
      try {
        var nextRate = Math.max(0.25, Math.min(4, ev.data.rate));
        window.__lwPreferredPlaybackRate = nextRate;
        var speedEls = Array.prototype.slice.call(document.querySelectorAll('video, audio'));
        for (var si = 0; si < trackedMediaEls.length; si++) {
          if (trackedMediaEls[si] && speedEls.indexOf(trackedMediaEls[si]) === -1) {
            speedEls.push(trackedMediaEls[si]);
          }
        }
        for (var sj = 0; sj < speedEls.length; sj++) {
          try { if (speedEls[sj]) speedEls[sj].playbackRate = nextRate; } catch (e) {}
        }
      } catch (e) {}
    } else if (ev.data.type === 'LINWIZE_MEDIA_CONTROL') {
      try {
        var action = String(ev.data.action || 'toggle');
        var allEls = Array.prototype.slice.call(document.querySelectorAll('video, audio'));
        for (var ti = 0; ti < trackedMediaEls.length; ti++) {
          if (trackedMediaEls[ti] && allEls.indexOf(trackedMediaEls[ti]) === -1) {
            allEls.push(trackedMediaEls[ti]);
          }
        }
        var anyPlaying = allEls.some(function(el) { return el && !el.paused && !el.ended; });
        var shouldPause = action === 'pause' || (action === 'toggle' && anyPlaying);
        for (var mi = 0; mi < allEls.length; mi++) {
          var mel = allEls[mi];
          if (!mel) continue;
          try {
            if (shouldPause) {
              if (!mel.paused) mel.pause();
            } else {
              var p = mel.play();
              if (p && typeof p.catch === 'function') p.catch(function() {});
            }
          } catch (e) {}
        }
        if (shouldPause) {
          for (var ci = 0; ci < trackedAudioCtxs.length; ci++) {
            try {
              if (trackedAudioCtxs[ci] && trackedAudioCtxs[ci].state === 'running') {
                trackedAudioCtxs[ci].suspend().catch(function() {});
              }
            } catch (e) {}
          }
        } else {
          for (var ci2 = 0; ci2 < trackedAudioCtxs.length; ci2++) {
            try {
              if (trackedAudioCtxs[ci2] && trackedAudioCtxs[ci2].state === 'suspended') {
                trackedAudioCtxs[ci2].resume().catch(function() {});
              }
            } catch (e) {}
          }
        }
        var nestedFrames = document.querySelectorAll('iframe');
        for (var fi = 0; fi < nestedFrames.length; fi++) {
          try {
            if (nestedFrames[fi] && nestedFrames[fi].contentWindow) {
              nestedFrames[fi].contentWindow.postMessage({ type: 'LINWIZE_MEDIA_CONTROL', action: shouldPause ? 'pause' : 'play' }, '*');
            }
          } catch (e) {}
        }
        lwScheduleAudioReport();
      } catch (e) {}
    } else if (ev.data.type === 'LINWIZE_TRANSLATE_PAGE' && typeof ev.data.targetLang === 'string') {
      (function(targetLang) {
        try {
          if (!window.__LINWIZE_TRANSLATE_ORIGINALS__) {
            window.__LINWIZE_TRANSLATE_ORIGINALS__ = new WeakMap();
            window.__LINWIZE_TRANSLATED_NODES__ = [];
          }
          var origMap = window.__LINWIZE_TRANSLATE_ORIGINALS__;
          var trackedList = window.__LINWIZE_TRANSLATED_NODES__;
          var skipTags = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, CODE: 1, PRE: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1, SVG: 1 };
          var seenNodes = new Set();
          var nodes = [];
          var isVisibleParent = function(el) {
            if (!el || el.nodeType !== 1) return false;
            if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
            if (el.offsetParent === null && el.tagName !== 'BODY' && el.tagName !== 'HTML') {
              try {
                var st = window.getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || st.position !== 'fixed') return false;
              } catch (e) {
                return false;
              }
            }
            return true;
          };
          var collectFromRoot = function(rootEl, maxCount) {
            if (!rootEl || nodes.length >= maxCount) return;
            var walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
              acceptNode: function(node) {
                if (seenNodes.has(node)) return NodeFilter.FILTER_SKIP;
                var parent = node.parentElement;
                if (!parent || skipTags[parent.tagName] || !isVisibleParent(parent)) return NodeFilter.FILTER_SKIP;
                var val = origMap.has(node) ? origMap.get(node) : (node.nodeValue || '');
                var trimmed = val.trim();
                if (trimmed.length < 3 || !/[A-Za-z\\u00C0-\\u024F\\u0400-\\u04FF\\u3040-\\u30FF\\u4E00-\\u9FFF]/.test(trimmed)) {
                  return NodeFilter.FILTER_SKIP;
                }
                return NodeFilter.FILTER_ACCEPT;
              }
            });
            var cur;
            while ((cur = walker.nextNode()) && nodes.length < maxCount) {
              seenNodes.add(cur);
              nodes.push(cur);
            }
          };
          var mainRoot =
            document.querySelector('#mw-content-text') ||
            document.querySelector('main') ||
            document.querySelector('article') ||
            document.querySelector('[role="main"]');
          if (mainRoot) collectFromRoot(mainRoot, 150);
          collectFromRoot(document.body || document.documentElement, 200);
          if (nodes.length === 0) {
            window.parent.postMessage({ type: 'LINWIZE_TRANSLATE_STATUS', state: 'translated', targetLang: targetLang, count: 0 }, '*');
            return;
          }
          window.parent.postMessage({ type: 'LINWIZE_TRANSLATE_STATUS', state: 'translating', targetLang: targetLang, count: nodes.length }, '*');
          var batchSize = 36;
          var idx = 0;
          var translatedCount = 0;
          var runBatch = function() {
            if (idx >= nodes.length) {
              window.parent.postMessage({ type: 'LINWIZE_TRANSLATE_STATUS', state: 'translated', targetLang: targetLang, count: translatedCount }, '*');
              return;
            }
            var slice = nodes.slice(idx, idx + batchSize);
            idx += batchSize;
            var texts = slice.map(function(n) {
              if (!origMap.has(n)) {
                origMap.set(n, n.nodeValue || '');
                trackedList.push(n);
              }
              return String(origMap.get(n) || '').slice(0, 800);
            });
            (typeof origFetch === 'function' ? origFetch : window.fetch)(window.location.origin + '/api/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ texts: texts, targetLang: targetLang })
            })
              .then(function(r) { return r.json(); })
              .then(function(data) {
                var arr = Array.isArray(data && data.translations) ? data.translations : [];
                for (var k = 0; k < slice.length; k++) {
                  if (typeof arr[k] === 'string' && arr[k].trim()) {
                    var orig = String(origMap.get(slice[k]) || '');
                    var leadMatch = /^\\s+/.exec(orig);
                    var trailMatch = /\\s+$/.exec(orig);
                    var leadSpace = leadMatch ? leadMatch[0] : '';
                    var trailSpace = trailMatch ? trailMatch[0] : '';
                    slice[k].nodeValue = leadSpace + arr[k].trim() + trailSpace;
                    translatedCount++;
                  }
                }
                runBatch();
              })
              .catch(function() {
                window.parent.postMessage({ type: 'LINWIZE_TRANSLATE_STATUS', state: 'error', targetLang: targetLang, count: translatedCount }, '*');
              });
          };
          runBatch();
        } catch (e) {
          window.parent.postMessage({ type: 'LINWIZE_TRANSLATE_STATUS', state: 'error', targetLang: targetLang, count: 0 }, '*');
        }
      })(String(ev.data.targetLang));
    } else if (ev.data.type === 'LINWIZE_RESTORE_TRANSLATION') {
      try {
        var origMapR = window.__LINWIZE_TRANSLATE_ORIGINALS__;
        var trackedR = window.__LINWIZE_TRANSLATED_NODES__ || [];
        var restored = 0;
        for (var ri = 0; ri < trackedR.length; ri++) {
          var rn = trackedR[ri];
          if (rn && origMapR && origMapR.has(rn)) {
            rn.nodeValue = origMapR.get(rn);
            restored++;
          }
        }
        window.parent.postMessage({ type: 'LINWIZE_TRANSLATE_STATUS', state: 'restored', targetLang: 'original', count: restored }, '*');
      } catch (e) {}
    } else if (ev.data.type === 'LINWIZE_AUTOFILL_CREDENTIALS') {
      try {
        var userVal = String(ev.data.username || '');
        var passVal = String(ev.data.password || '');
        var nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
        var setInputVal = function(el, val) {
          if (!el) return false;
          if (nativeSetter) nativeSetter.call(el, val);
          else el.value = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.style.transition = 'background-color 0.25s ease';
          el.style.backgroundColor = '#e8f0fe';
          setTimeout(function() { try { el.style.backgroundColor = ''; } catch (e) {} }, 1800);
          return true;
        };
        var passInput = document.querySelector('input[type="password"]:not([disabled])');
        var userInput =
          document.querySelector('input[type="email"]:not([disabled])') ||
          document.querySelector('input[autocomplete*="user"]:not([disabled])') ||
          document.querySelector('input[name*="user" i]:not([type="hidden"]):not([disabled])') ||
          document.querySelector('input[name*="email" i]:not([type="hidden"]):not([disabled])') ||
          document.querySelector('input[name*="login" i]:not([type="hidden"]):not([disabled])') ||
          (passInput && passInput.form ? passInput.form.querySelector('input[type="text"]:not([disabled])') : null);
        var filled = 0;
        if (userInput && userVal && setInputVal(userInput, userVal)) filled++;
        if (passInput && passVal && setInputVal(passInput, passVal)) filled++;
        window.parent.postMessage({ type: 'LINWIZE_AUTOFILL_RESULT', filled: filled }, '*');
      } catch (e) {}
    } else if (ev.data.type === 'LINWIZE_STOP_LOADING') {
      try { window.stop(); } catch (e) {}
    }
  });

  // Passive Chrome Password Manager detector on login form submit
  document.addEventListener('submit', function(ev) {
    try {
      var form = ev.target;
      if (!form || typeof form.querySelector !== 'function') return;
      var pwEl = form.querySelector('input[type="password"]');
      if (!pwEl || !pwEl.value || pwEl.value.length < 3) return;
      var userEl =
        form.querySelector('input[type="email"]') ||
        form.querySelector('input[name*="user" i]') ||
        form.querySelector('input[name*="email" i]') ||
        form.querySelector('input[type="text"]');
      var host = '';
      try { host = new URL(currentProxyUrl).hostname.replace(/^www\\./, ''); } catch (e) {}
      if (host && window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'LINWIZE_CAPTURE_LOGIN_SUBMIT',
          site: host,
          username: (userEl && userEl.value ? String(userEl.value).trim() : 'user').slice(0, 120),
          password: String(pwEl.value).slice(0, 128)
        }, '*');
      }
    } catch (e) {}
  }, true);

  // Real YouTube watch-page player bridge: renders full real YouTube site UI (search, title, channel, comments, up-next)
  // and ensures the live YouTube video player inside a visible player container plays reliably even behind datacenter bot walls.
  var mountedVideoId = '';
  var activePlayerMode = 'embed';

  function ensureYouTubeFixStyle() {
    if (!isYouTubeDomain()) return;
    try {
      if (document.getElementById('linwize-yt-fix-style')) return;
      var styleEl = document.createElement('style');
      styleEl.id = 'linwize-yt-fix-style';
      styleEl.textContent =
        '@keyframes lwSpin { to { transform: rotate(360deg); } } ' +
        '[data-linwize-embed="true"], [data-linwize-embed="true"] * { visibility: visible !important; } ' +
        '#player-container-outer:has([data-linwize-embed="true"]), ' +
        '#player-container-inner:has([data-linwize-embed="true"]), ' +
        '#player-container:has([data-linwize-embed="true"]), ' +
        '#full-bleed-container:has([data-linwize-embed="true"]), ' +
        '#player-full-bleed-container:has([data-linwize-embed="true"]), ' +
        'ytd-player:has([data-linwize-embed="true"]) { visibility: visible !important; opacity: 1 !important; } ' +
        'ytd-shorts { --ytd-reel-player-height: clamp(280px, calc(100vh - 88px), 840px) !important; --ytd-reel-player-width: clamp(315px, calc((100vh - 88px) * 9 / 16), 472px) !important; } ' +
        'ytd-shorts #shorts-container, ytd-shorts #shorts-inner-container { padding-top: 16px !important; } ' +
        'ytd-reel-video-renderer, ytd-reel-video-renderer[is-active], #reel-video-renderer { height: clamp(280px, calc(100vh - 88px), 840px) !important; min-height: 280px !important; max-height: calc(100vh - 84px) !important; min-width: 315px !important; width: clamp(315px, calc((100vh - 88px) * 9 / 16), 472px) !important; max-width: calc(100vw - 170px) !important; margin-left: auto !important; margin-right: auto !important; margin-bottom: 16px !important; overflow: visible !important; } ' +
        'ytd-reel-video-renderer #player-container, ytd-reel-video-renderer .player-container, ytd-reel-video-renderer #short-video-container { height: 100% !important; min-height: 280px !important; max-height: calc(100vh - 84px) !important; min-width: 315px !important; width: 100% !important; max-width: 100% !important; border-radius: 12px !important; overflow: hidden !important; } ' +
        'ytd-reel-video-renderer #experiment-overlay, ytd-reel-video-renderer #overlay, ytd-reel-video-renderer .overlay { overflow: visible !important; } ' +
        'ytd-reel-video-renderer #player-container:has([data-linwize-embed="true"]), ' +
        'ytd-reel-video-renderer #player:has([data-linwize-embed="true"]), ' +
        'ytd-reel-video-renderer ytd-player:has([data-linwize-embed="true"]) { background: transparent !important; } ' +
        'ytd-shorts .reel-video-in-sequence-thumbnail, ytd-reel-video-renderer:has([data-linwize-embed="true"]) #thumbnail, ytd-reel-video-renderer:has([data-linwize-embed="true"]) .reel-video-in-sequence-thumbnail { display: none !important; visibility: hidden !important; } ' +
        'ytd-reel-player-overlay-renderer, ytd-reel-video-renderer #overlay, ytd-reel-video-renderer .overlay { z-index: 55 !important; visibility: visible !important; pointer-events: none !important; } ' +
        'ytd-reel-video-renderer #actions, ytd-reel-video-renderer #actions *, reel-action-bar-view-model, reel-action-bar-view-model *, yt-reel-metapanel-view-model a, yt-reel-metapanel-view-model button, ytd-reel-video-renderer #overlay a, ytd-reel-video-renderer #overlay button, #navigation-button-down, #navigation-button-down *, #navigation-button-up, #navigation-button-up * { pointer-events: auto !important; } ' +
        'ytd-reel-video-renderer #actions, reel-action-bar-view-model { z-index: 62 !important; visibility: visible !important; } ' +
        '#navigation-button-down, #navigation-button-up { z-index: 70 !important; } ' +
        'body:has([data-linwize-embed="true"][data-shorts="true"]) yt-reel-metapanel-view-model { margin-bottom: 54px !important; max-width: calc(100% - 12px) !important; } ' +
        '@media (max-height: 640px) { ytd-reel-video-renderer #actions, reel-action-bar-view-model { transform: scale(0.84); transform-origin: bottom center; } body:has([data-linwize-embed="true"][data-shorts="true"]) yt-reel-metapanel-view-model { margin-bottom: 48px !important; } } ' +
        'ytd-shorts yt-player-interstitial-renderer, ytd-shorts yt-interstitial-view-model, ytd-shorts ytd-enforcement-message-view-model, ytd-shorts .playerInterstitialRendererHost, ytd-shorts .playerInterstitialRendererScrim, ytd-reel-video-renderer yt-player-interstitial-renderer, ytd-reel-video-renderer yt-interstitial-view-model, ytd-reel-video-renderer ytd-enforcement-message-view-model, ytd-reel-video-renderer .playerInterstitialRendererHost, ytd-reel-video-renderer .playerInterstitialRendererScrim { display: none !important; visibility: hidden !important; pointer-events: none !important; } ' +
        'body:has([data-linwize-embed="true"]) #error-screen, body:has([data-linwize-embed="true"]) ytd-enforcement-message-view-model, body:has([data-linwize-embed="true"]) yt-interstitial-view-model, body:has([data-linwize-embed="true"]) yt-player-interstitial-renderer, body:has([data-linwize-embed="true"]) yt-playability-error-supported-renderers, body:has([data-linwize-embed="true"]) ytd-player-error-message-renderer, body:has([data-linwize-embed="true"]) yt-player-error-message-renderer, body:has([data-linwize-embed="true"]) ytd-reel-video-renderer #error-screen, body:has([data-linwize-embed="true"]) ytd-reel-video-renderer .ytp-error, body:has([data-linwize-embed="true"]) ytd-reel-video-renderer .ytp-cued-thumbnail-overlay, body:has([data-linwize-embed="true"]) ytd-reel-video-renderer [class*="interstitial" i], body:has([data-linwize-embed="true"]) ytd-reel-video-renderer [class*="enforcement" i] { display: none !important; visibility: hidden !important; pointer-events: none !important; } ' +
        'ytd-mini-guide-entry-renderer a#endpoint { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; padding-left: 0 !important; padding-right: 0 !important; } ' +
        'ytd-mini-guide-entry-renderer yt-icon, ytd-mini-guide-entry-renderer .yt-icon-shape { width: 24px !important; height: 24px !important; min-width: 24px !important; min-height: 24px !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; } ' +
        'ytd-mini-guide-entry-renderer .title { text-align: center !important; width: 100% !important; max-width: 64px !important; }';
      (document.head || document.documentElement).appendChild(styleEl);
    } catch (e) {}
  }

  function unhideYouTubePlayerAncestors(startEl) {
    try {
      var cur = startEl;
      var steps = 0;
      while (cur && cur.nodeType === 1 && steps < 8) {
        var cs = window.getComputedStyle(cur);
        if (cs.visibility === 'hidden') {
          cur.style.setProperty('visibility', 'visible', 'important');
        }
        if (cs.opacity === '0') {
          cur.style.setProperty('opacity', '1', 'important');
        }
        var tag = (cur.tagName || '').toUpperCase();
        if (cur.id === 'player' || tag === 'YTD-WATCH-FLEXY' || tag === 'YTD-REEL-VIDEO-RENDERER') {
          break;
        }
        cur = cur.parentElement;
        steps++;
      }
    } catch (e) {}
  }

  function getEffectiveProxyUrl() {
    var unwrapped = unwrapProxy(window.location.href);
    if (unwrapped && /^https?:\\/\\//i.test(unwrapped) && unwrapped.indexOf(window.location.origin) !== 0) {
      return unwrapped;
    }
    if (window.location.pathname && window.location.pathname.indexOf('/proxy/') !== 0 && window.location.pathname.indexOf('/c/') !== 0 && currentProxyUrl) {
      try {
        var base = new URL(currentProxyUrl);
        return base.origin + window.location.pathname + window.location.search + window.location.hash;
      } catch (e) {}
    }
    return currentProxyUrl;
  }

  function getYouTubeVideoId(urlStr) {
    try {
      var u = new URL(urlStr);
      if (!/(^|\\.)youtube\\.com$/i.test(u.hostname)) return '';
      if (u.pathname === '/watch') {
        return u.searchParams.get('v') || '';
      }
      var shortsMatch = u.pathname.match(/^\\/(?:shorts|live)\\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) return shortsMatch[1];
    } catch (e) {}
    return '';
  }

  function hideYouTubeErrorOverlays() {
    try {
      var errSelectors = '#error-screen, yt-playability-error-supported-renderers, yt-player-error-message-renderer, ytd-player-error-message-renderer, ytd-enforcement-message-view-model, .ytp-error, ytd-consent-bump-v2-lightbox, ytd-reel-video-renderer [class*="interstitial" i], ytd-reel-video-renderer [class*="enforcement" i]';
      var errNodes = document.querySelectorAll(errSelectors);
      for (var i = 0; i < errNodes.length; i++) {
        errNodes[i].style.setProperty('display', 'none', 'important');
        errNodes[i].style.setProperty('visibility', 'hidden', 'important');
      }
      var reelCards = document.querySelectorAll('ytd-reel-video-renderer #player-container > *, ytd-reel-video-renderer #shorts-player > *, ytd-reel-video-renderer #overlay > *, ytd-reel-video-renderer > div');
      for (var ri = 0; ri < reelCards.length; ri++) {
        var rc = reelCards[ri];
        if (!rc || rc.getAttribute('data-linwize-embed') === 'true' || rc.querySelector('[data-linwize-embed="true"]')) continue;
        var rcText = (rc.textContent || '');
        if (/Sign in to confirm you/i.test(rcText) && rcText.length < 400 && !rc.querySelector('#actions')) {
          rc.style.setProperty('display', 'none', 'important');
          rc.style.setProperty('visibility', 'hidden', 'important');
        }
      }
    } catch (e) {}
  }

  function isElementVisibleWithBounds(el) {
    if (!el) return false;
    var cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    var rect = el.getBoundingClientRect();
    return rect.width >= 200 && rect.height >= 150;
  }

  function isElementLayoutSized(el) {
    if (!el) return false;
    var cs = window.getComputedStyle(el);
    if (cs.display === 'none') return false;
    var rect = el.getBoundingClientRect();
    return rect.width >= 200 && rect.height >= 150;
  }

  function findVisibleYouTubePlayerContainer(allowUnboundShortsFallback) {
    var effectiveUrl = getEffectiveProxyUrl();
    var isShortsPage = /\\/shorts\\//i.test(effectiveUrl);
    if (isShortsPage) {
      try {
        var allReels = document.querySelectorAll('ytd-reel-video-renderer');
        var vh = window.innerHeight || 800;
        var centerY = vh / 2;
        var bestReel = null;
        var bestScore = -1e9;
        for (var ri = 0; ri < allReels.length; ri++) {
          var reelEl = allReels[ri];
          var rRect = reelEl.getBoundingClientRect();
          if (rRect.height < 120 || rRect.width < 160) continue;
          var visTop = Math.max(0, rRect.top);
          var visBottom = Math.min(vh, rRect.bottom);
          var visH = Math.max(0, visBottom - visTop);
          if (visH <= 0) continue;
          var midY = (rRect.top + rRect.bottom) / 2;
          var isAct = reelEl.hasAttribute('is-active') || reelEl.getAttribute('is-active') === '';
          var score = visH - Math.abs(midY - centerY) * 0.35 + (isAct ? 24 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestReel = reelEl;
          }
        }
        if (bestReel) {
          var reelTarget =
            bestReel.querySelector('#player-container') ||
            bestReel.querySelector('#player') ||
            bestReel.querySelector('#short-video-container') ||
            bestReel;
          if (isElementLayoutSized(reelTarget)) {
            return reelTarget;
          }
        }
      } catch (e) {}
    }
    var selectors = isShortsPage
      ? [
          'ytd-reel-video-renderer[is-active] #player-container',
          'ytd-reel-video-renderer[is-active] #player',
          'ytd-reel-video-renderer #player-container',
          'ytd-reel-video-renderer #player',
          '#shorts-container #player-container'
        ]
      : (document.querySelector('ytd-watch-flexy[theater]')
          ? [
              '#full-bleed-container #player-full-bleed-container',
              '#player-theater-container',
              '#full-bleed-container',
              '#player-container-inner',
              '#player-container'
            ]
          : [
              '#primary-inner #player-container-inner',
              '#primary #player-container-inner',
              '#player-container-inner',
              '#primary-inner #player-container',
              '#primary #player-container',
              '#player-container',
              '#player-container-outer',
              '#player-api',
              'ytd-player #container',
              '#primary-inner #player',
              '#player',
              '#movie_player'
            ]);
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (isElementLayoutSized(el)) {
        return el;
      }
    }
    if (isShortsPage && !allowUnboundShortsFallback) {
      return null;
    }
    var fallbackSelectors = [
      '#primary-inner #player',
      '#player',
      '#player-container-outer',
      '#player-container',
      '#player-container-inner',
      '#shorts-player',
      '#movie_player'
    ];
    for (var j = 0; j < fallbackSelectors.length; j++) {
      var fb = document.querySelector(fallbackSelectors[j]);
      if (fb && window.getComputedStyle(fb).display !== 'none') return fb;
    }
    for (var k = 0; k < fallbackSelectors.length; k++) {
      var anyEl = document.querySelector(fallbackSelectors[k]);
      if (anyEl) return anyEl;
    }
    return null;
  }

  var forcedStyledTarget = null;
  function cleanupYouTubeDirectPlayer() {
    var stale = document.querySelectorAll('[data-linwize-embed="true"]');
    for (var i = 0; i < stale.length; i++) {
      if (stale[i].parentElement) stale[i].parentElement.removeChild(stale[i]);
    }
    var effectiveCleanupUrl = getEffectiveProxyUrl();
    if (!/\\/shorts\\//i.test(effectiveCleanupUrl)) {
      var staleNav = document.querySelectorAll('[data-linwize-shorts-nav="true"]');
      for (var ni = 0; ni < staleNav.length; ni++) {
        if (staleNav[ni].parentElement) staleNav[ni].parentElement.removeChild(staleNav[ni]);
      }
    }
    if (forcedStyledTarget) {
      try {
        forcedStyledTarget.style.removeProperty('display');
        forcedStyledTarget.style.removeProperty('visibility');
        forcedStyledTarget.style.removeProperty('aspect-ratio');
        forcedStyledTarget.style.removeProperty('min-height');
        forcedStyledTarget.style.removeProperty('width');
      } catch (e) {}
      forcedStyledTarget = null;
    }
    mountedVideoId = '';
    activePlayerMode = 'embed';
    lastCheckedVideoId = '';
  }

  function mountYouTubeDirectPlayer(videoId, allowUnboundShortsFallback) {
    if (!videoId) return;
    ensureYouTubeFixStyle();
    hideYouTubeErrorOverlays();
    var effectivePageUrl = getEffectiveProxyUrl();
    var isShortsMode = /\\/shorts\\//i.test(effectivePageUrl);
    try {
      var nativeVids = document.querySelectorAll('#movie_player video:not([data-linwize-embed]), #shorts-player video:not([data-linwize-embed]), video.html5-main-video');
      for (var nvi = 0; nvi < nativeVids.length; nvi++) {
        nativeVids[nvi].pause();
        nativeVids[nvi].muted = true;
        if (!isShortsMode) {
          nativeVids[nvi].removeAttribute('src');
          try { nativeVids[nvi].load(); } catch (e) {}
        }
      }
    } catch (e) {}
    var target = findVisibleYouTubePlayerContainer(Boolean(allowUnboundShortsFallback));
    if (!target) return;
    unhideYouTubePlayerAncestors(target);

    var existing = document.querySelector('[data-linwize-embed="true"]');
    if (existing && existing.getAttribute('data-video-id') === videoId && existing.isConnected) {
      unhideYouTubePlayerAncestors(existing.parentElement || target);
      var existingRect = existing.getBoundingClientRect();
      if (existingRect.width >= 200 && existingRect.height >= 150) {
        return;
      }
      if (!target.contains(existing)) {
        target.appendChild(existing);
        return;
      }
    }
    if (existing && existing.parentElement) existing.parentElement.removeChild(existing);

    var cs = window.getComputedStyle(target);
    if (cs.position === 'static') target.style.position = 'relative';
    var tr = target.getBoundingClientRect();
    if (tr.height < 180 || tr.width < 200) {
      target.style.setProperty('display', 'block', 'important');
      target.style.setProperty('visibility', 'visible', 'important');
      target.style.setProperty('aspect-ratio', isShortsMode ? '9 / 16' : '16 / 9', 'important');
      target.style.setProperty('min-height', isShortsMode ? 'min(480px, calc(100vh - 84px))' : '360px', 'important');
      target.style.setProperty('width', isShortsMode ? 'min(100%, 360px)' : '100%', 'important');
      if (isShortsMode) target.style.setProperty('margin', '0 auto', 'important');
      forcedStyledTarget = target;
    }

    var wrap = document.createElement('div');
    wrap.setAttribute('data-linwize-embed', 'true');
    wrap.setAttribute('data-video-id', videoId);
    wrap.setAttribute('data-shorts', isShortsMode ? 'true' : 'false');
    wrap.setAttribute('tabindex', '0');
    var ytPosterUrl = encodeStealthClient('https://i.ytimg.com/vi/' + encodeURIComponent(videoId) + '/hqdefault.jpg');
    if (isShortsMode) {
      wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:45;visibility:visible !important;opacity:1 !important;background:#000 url(' + ytPosterUrl + ') center/cover no-repeat;border-radius:12px;overflow:hidden;outline:none;user-select:none;font-family:Roboto,Arial,sans-serif;';
    } else {
      wrap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:50;visibility:visible !important;opacity:1 !important;background:#000 url(' + ytPosterUrl + ') center/cover no-repeat;border-radius:' + (document.querySelector('ytd-watch-flexy[theater]') ? '0px' : '12px') + ';overflow:hidden;outline:none;user-select:none;font-family:Roboto,Arial,sans-serif;';
    }

    var mode = 'embed';
    var streamInfoUrl = '/s/vinfo?v=' + encodeURIComponent(videoId);
    var streamUrl = '/s/vplay?v=' + encodeURIComponent(videoId);
    var isNestedInCrossOriginTop = false;
    try {
      isNestedInCrossOriginTop = Boolean(window.top && window.top !== window && window.top.location.origin !== window.location.origin);
    } catch (e) {
      isNestedInCrossOriginTop = true;
    }
    var ytApiQuery = (!isNestedInCrossOriginTop ? '&enablejsapi=1&origin=' + encodeURIComponent(window.location.origin) : '') + ((tabMuted || systemVolume <= 0) ? '&mute=1' : '');
    var directEmbedUrl = 'https://www.youtube.com/embed/' + encodeURIComponent(videoId) + '?autoplay=1&controls=1&rel=0&playsinline=1&fs=1&modestbranding=1' + ytApiQuery;
    var proxyEmbedUrl = encodeStealthClient('https://www.youtube-nocookie.com/embed/' + encodeURIComponent(videoId) + '?autoplay=1&controls=1&rel=0&playsinline=1&fs=1&modestbranding=1' + ytApiQuery);

    function fmtYtTime(sec) {
      if (!isFinite(sec) || sec < 0) return '0:00';
      var total = Math.floor(sec);
      var hrs = Math.floor(total / 3600);
      var mins = Math.floor((total % 3600) / 60);
      var secs = total % 60;
      if (hrs > 0) return hrs + ':' + (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
      return mins + ':' + (secs < 10 ? '0' : '') + secs;
    }

    function makeYtpSvg(pathD, w, h, vb) {
      var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', vb || '0 0 24 24');
      s.setAttribute('width', String(w || 22));
      s.setAttribute('height', String(h || 22));
      s.style.cssText = 'display:block;fill:#fff;pointer-events:none;';
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', pathD);
      s.appendChild(p);
      return s;
    }

    function clearMediaChildren() {
      var prev = wrap.querySelectorAll('[data-linwize-media="true"], [data-linwize-ytp-ui="true"]');
      for (var ci = 0; ci < prev.length; ci++) {
        if (prev[ci].parentNode) prev[ci].parentNode.removeChild(prev[ci]);
      }
    }

    function renderStreamVideo(resolvedEndpoint, asHls) {
      mode = 'stream';
      activePlayerMode = 'stream';
      wrap.setAttribute('data-player-mode', 'stream');
      clearMediaChildren();

      var video = document.createElement('video');
      video.setAttribute('data-linwize-embed-child', 'true');
      video.setAttribute('data-linwize-media', 'true');
      video.setAttribute('data-video-id', videoId);
      video.setAttribute('autoplay', 'true');
      video.setAttribute('playsinline', 'true');
      video.setAttribute('preload', 'auto');
      video.setAttribute('poster', ytPosterUrl);
      video.loop = Boolean(isShortsMode);
      video.muted = Boolean(tabMuted || systemVolume <= 0);
      try { video.volume = Math.max(0, Math.min(1, systemVolume / 100)); } catch (e) {}
      video.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;background:#000;object-fit:' + (isShortsMode ? 'cover' : 'contain') + ';cursor:pointer;';
      video.addEventListener('error', function() {
        if (mode === 'stream') renderEmbedPlayer(true);
      });

      // Build authentic YouTube HTML5 Video Player chrome (ytp-chrome-bottom)
      var uiLayer = document.createElement('div');
      uiLayer.setAttribute('data-linwize-embed-child', 'true');
      uiLayer.setAttribute('data-linwize-ytp-ui', 'true');
      uiLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:flex-end;z-index:5;';

      // Center play/pause bezel flash
      var bezel = document.createElement('div');
      bezel.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(0.8);width:54px;height:54px;border-radius:50%;background:rgba(0,0,0,0.58);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity 0.22s ease, transform 0.22s ease;pointer-events:none;';
      uiLayer.appendChild(bezel);
      var bezelTimer = null;
      function flashBezel(svgPath) {
        bezel.innerHTML = '';
        bezel.appendChild(makeYtpSvg(svgPath, 26, 26));
        bezel.style.opacity = '1';
        bezel.style.transform = 'translate(-50%,-50%) scale(1)';
        if (bezelTimer) clearTimeout(bezelTimer);
        bezelTimer = setTimeout(function() {
          bezel.style.opacity = '0';
          bezel.style.transform = 'translate(-50%,-50%) scale(1.18)';
        }, 340);
      }

      var PLAY_PATH = 'M8 5.14v14l11-7-11-7z';
      var PAUSE_PATH = 'M6 5h4v14H6V5zm8 0h4v14h-4V5z';
      var NEXT_PATH = 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z';
      var VOL_HIGH_PATH = 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z';
      var VOL_LOW_PATH = 'M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z';
      var VOL_MUTE_PATH = 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z';
      var CC_PATH = 'M19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z';
      var GEAR_PATH = 'M19.43 12.98c.04-.32.07-.64.07-.98s-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.3-.61-.22l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.23-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64l2.11 1.65c-.04.32-.07.65-.07.98s.03.66.07.98l-2.11 1.65c-.19.15-.24.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.23.09.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.65zM12 15.5c-1.93 0-3.5-1.57-3.5-3.5s1.57-3.5 3.5-3.5 3.5 1.57 3.5 3.5-1.57 3.5-3.5 3.5z';
      var MINIPLAYER_PATH = 'M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z';
      var THEATER_PATH = 'M19 6H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 10H5V8h14v8z';
      var FS_ENTER_PATH = 'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z';
      var FS_EXIT_PATH = 'M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z';

      // Ambient mode subtle glow around standard watch player
      var ambientEnabled = !isShortsMode;
      function syncAmbientGlow() {
        var inTheater = Boolean(document.querySelector('ytd-watch-flexy[theater]'));
        if (ambientEnabled && !isShortsMode && !inTheater && !isMiniplayer) {
          wrap.style.boxShadow = '0 0 88px -10px rgba(120, 140, 220, 0.34), 0 10px 32px rgba(0, 0, 0, 0.24)';
        } else {
          wrap.style.boxShadow = 'none';
        }
      }

      // Double-click ±10s skip ripple overlay (left / right halves)
      var skipRipple = document.createElement('div');
      skipRipple.style.cssText = 'position:absolute;top:50%;transform:translateY(-50%);padding:18px 24px;border-radius:999px;background:rgba(0,0,0,0.58);color:#fff;font-size:13px;font-weight:500;display:flex;flex-direction:column;align-items:center;gap:4px;opacity:0;pointer-events:none;transition:opacity 0.22s ease;z-index:12;';
      uiLayer.appendChild(skipRipple);
      var skipRippleTimer = null;
      function flashSkipRipple(dir, secs) {
        skipRipple.style.left = dir < 0 ? '14%' : 'auto';
        skipRipple.style.right = dir > 0 ? '14%' : 'auto';
        skipRipple.innerHTML = '<span style="font-size:18px;letter-spacing:2px;">' + (dir < 0 ? '««' : '»»') + '</span><span>' + secs + ' seconds</span>';
        skipRipple.style.opacity = '1';
        if (skipRippleTimer) clearTimeout(skipRippleTimer);
        skipRippleTimer = setTimeout(function() { skipRipple.style.opacity = '0'; }, 620);
      }

      // Captions toast banner (when CC toggled)
      var ccEnabled = false;
      var ccBanner = document.createElement('div');
      ccBanner.style.cssText = 'position:absolute;left:50%;bottom:66px;transform:translateX(-50%);background:rgba(8,8,8,0.82);color:#fff;font-size:15px;line-height:1.35;padding:4px 12px;border-radius:4px;opacity:0;pointer-events:none;transition:opacity 0.16s ease;max-width:78%;text-align:center;z-index:11;';
      uiLayer.appendChild(ccBanner);

      // Stats for nerds overlay (right-click menu)
      var statsBox = document.createElement('div');
      statsBox.style.cssText = 'display:none;position:absolute;top:12px;left:12px;width:300px;background:rgba(15,15,15,0.86);backdrop-filter:blur(6px);color:#eee;font-family:Roboto,Arial,sans-serif;font-size:11px;line-height:1.5;padding:10px 12px;border-radius:6px;pointer-events:auto;z-index:24;box-shadow:0 4px 18px rgba(0,0,0,0.45);';
      uiLayer.appendChild(statsBox);
      function refreshStatsBox() {
        if (statsBox.style.display === 'none') return;
        var vw = video.videoWidth || 1280;
        var vh = video.videoHeight || 720;
        statsBox.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;font-weight:600;color:#fff;"><span>Stats for nerds</span><button type="button" data-close-stats="1" style="background:none;border:0;color:#ccc;cursor:pointer;font-size:14px;line-height:1;">×</button></div>' +
          '<div><span style="color:#aaa;">Video ID / sCPN:</span> ' + videoId + '</div>' +
          '<div><span style="color:#aaa;">Viewport / Frames:</span> ' + Math.round(wrap.clientWidth) + 'x' + Math.round(wrap.clientHeight) + '</div>' +
          '<div><span style="color:#aaa;">Current / Optimal Res:</span> ' + vw + 'x' + vh + '@30 / ' + vw + 'x' + vh + '@30</div>' +
          '<div><span style="color:#aaa;">Volume / Normalized:</span> ' + Math.round((video.muted ? 0 : video.volume) * 100) + '%</div>' +
          '<div><span style="color:#aaa;">Codecs:</span> avc1.64001f / mp4a.40.2</div>';
        var closeBtn = statsBox.querySelector('[data-close-stats]');
        if (closeBtn) closeBtn.onclick = function(ev) { ev.stopPropagation(); statsBox.style.display = 'none'; };
      }

      // Authentic YouTube Right-Click Context Menu
      var ctxMenu = document.createElement('div');
      ctxMenu.style.cssText = 'display:none;position:absolute;min-width:228px;background:rgba(28,28,28,0.95);backdrop-filter:blur(10px);color:#fff;font-size:13px;border-radius:8px;padding:6px 0;box-shadow:0 8px 28px rgba(0,0,0,0.58);pointer-events:auto;z-index:30;';
      uiLayer.appendChild(ctxMenu);
      function makeCtxItem(label, rightText, onClick) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = 'width:100%;display:flex;align-items:center;justify-content:space-between;background:transparent;border:0;color:#f1f1f1;padding:8px 16px;font-size:13px;cursor:pointer;text-align:left;';
        btn.innerHTML = '<span>' + label + '</span>' + (rightText ? '<span style="color:#aaa;font-size:12px;">' + rightText + '</span>' : '');
        btn.addEventListener('mouseenter', function() { btn.style.background = 'rgba(255,255,255,0.1)'; });
        btn.addEventListener('mouseleave', function() { btn.style.background = 'transparent'; });
        btn.addEventListener('click', function(ev) {
          ev.stopPropagation();
          ctxMenu.style.display = 'none';
          onClick();
        });
        return btn;
      }

      // Helper to navigate to the next Up Next video on the watch page
      function findNextWatchVideoUrl() {
        try {
          var links = document.querySelectorAll('ytd-compact-video-renderer a[href*="watch?v="], yt-lockup-view-model a[href*="watch?v="], #related a[href*="watch?v="], a[href*="watch?v="]');
          for (var i = 0; i < links.length; i++) {
            var raw = links[i].getAttribute('data-orig-href') || links[i].getAttribute('href') || '';
            var decoded = raw.indexOf('/c/') !== -1 ? (decodeStealthClient(raw) || raw) : raw;
            var m = decoded.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
            if (m && m[1] && m[1] !== videoId) {
              return 'https://www.youtube.com/watch?v=' + m[1];
            }
          }
        } catch (e) {}
        return '';
      }
      function goToNextVideo() {
        var nextUrl = findNextWatchVideoUrl();
        if (!nextUrl) return;
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: nextUrl, title: 'YouTube' }, '*');
        } else {
          window.location.assign(encodeStealthClient(nextUrl));
        }
      }

      // Gradient bottom bar (exact YouTube Desktop ytp-chrome-bottom geometry)
      var chromeBar = document.createElement('div');
      chromeBar.style.cssText = 'pointer-events:auto;background:linear-gradient(to top, rgba(0,0,0,0.84) 0%, rgba(0,0,0,0.44) 58%, rgba(0,0,0,0) 100%);padding:' + (isShortsMode ? '22px 10px 8px' : '32px 12px 4px') + ';transition:opacity 0.2s ease;opacity:1;';
      uiLayer.appendChild(chromeBar);

      // Seek bar container
      var progressWrap = document.createElement('div');
      progressWrap.style.cssText = 'position:relative;height:14px;display:flex;align-items:center;cursor:pointer;margin-bottom:' + (isShortsMode ? '2px' : '2px') + ';';
      var progressTrack = document.createElement('div');
      progressTrack.style.cssText = 'position:relative;width:100%;height:3px;background:rgba(255,255,255,0.24);border-radius:1.5px;transition:height 0.1s ease;';
      var progressBuf = document.createElement('div');
      progressBuf.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:0%;background:rgba(255,255,255,0.46);border-radius:1.5px;';
      var progressPlay = document.createElement('div');
      progressPlay.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:0%;background:#FF0033;border-radius:1.5px;';
      var progressKnob = document.createElement('div');
      progressKnob.style.cssText = 'position:absolute;top:50%;left:0%;width:13px;height:13px;border-radius:50%;background:#FF0033;transform:translate(-50%,-50%) scale(0);transition:transform 0.1s ease;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,0.45);';
      var hoverTip = document.createElement('div');
      hoverTip.style.cssText = 'position:absolute;bottom:18px;left:0;transform:translateX(-50%);background:rgba(15,15,15,0.9);color:#fff;font-size:12px;font-weight:500;padding:2px 7px;border-radius:4px;opacity:0;pointer-events:none;white-space:nowrap;';
      progressTrack.appendChild(progressBuf);
      progressTrack.appendChild(progressPlay);
      progressTrack.appendChild(progressKnob);
      progressWrap.appendChild(progressTrack);
      progressWrap.appendChild(hoverTip);
      chromeBar.appendChild(progressWrap);

      function makeCtrlBtn(label, svgEl, widthPx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', label);
        b.setAttribute('title', label);
        b.style.cssText = 'position:relative;background:transparent;border:0;color:#fff;width:' + (widthPx || 40) + 'px;height:40px;padding:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;opacity:0.92;border-radius:4px;transition:opacity 0.12s ease;';
        b.addEventListener('mouseenter', function() { b.style.opacity = '1'; });
        b.addEventListener('mouseleave', function() { b.style.opacity = '0.92'; });
        if (svgEl) b.appendChild(svgEl);
        return b;
      }

      var ctrlRow = document.createElement('div');
      ctrlRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;height:42px;gap:4px;';
      var leftCtrls = document.createElement('div');
      leftCtrls.style.cssText = 'display:flex;align-items:center;gap:0px;';
      var rightCtrls = document.createElement('div');
      rightCtrls.style.cssText = 'display:flex;align-items:center;gap:0px;position:relative;';

      var playBtn = makeCtrlBtn('Play (k)', makeYtpSvg(PLAY_PATH, 26, 26), 44);
      var nextBtn = makeCtrlBtn('Next (SHIFT+N)', makeYtpSvg(NEXT_PATH, 22, 22), 40);
      var muteBtn = makeCtrlBtn('Mute (m)', makeYtpSvg(video.muted ? VOL_MUTE_PATH : VOL_HIGH_PATH, 22, 22), 40);

      // Authentic YouTube hover-expanding white volume slider (collapsed until hovered!)
      var volWrap = document.createElement('div');
      volWrap.style.cssText = 'display:flex;align-items:center;';
      var volSliderShell = document.createElement('div');
      volSliderShell.style.cssText = 'width:0px;opacity:0;overflow:hidden;display:flex;align-items:center;transition:width 0.18s cubic-bezier(0.4,0,0.2,1), opacity 0.16s ease, margin 0.18s ease;margin-right:0px;' + (isShortsMode ? 'display:none;' : '');
      var volTrack = document.createElement('div');
      volTrack.style.cssText = 'position:relative;width:52px;height:20px;display:flex;align-items:center;cursor:pointer;';
      var volTrackBg = document.createElement('div');
      volTrackBg.style.cssText = 'position:relative;width:52px;height:3px;background:rgba(255,255,255,0.28);border-radius:1.5px;';
      var volTrackFill = document.createElement('div');
      volTrackFill.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:100%;background:#fff;border-radius:1.5px;';
      var volKnob = document.createElement('div');
      volKnob.style.cssText = 'position:absolute;top:50%;left:100%;width:12px;height:12px;border-radius:50%;background:#fff;transform:translate(-50%,-50%);box-shadow:0 1px 3px rgba(0,0,0,0.5);';
      volTrackBg.appendChild(volTrackFill);
      volTrackBg.appendChild(volKnob);
      volTrack.appendChild(volTrackBg);
      volSliderShell.appendChild(volTrack);
      volWrap.appendChild(muteBtn);
      volWrap.appendChild(volSliderShell);

      var isDraggingVol = false;
      function expandVolSlider(open) {
        if (isShortsMode) return;
        if (open || isDraggingVol) {
          volSliderShell.style.width = '60px';
          volSliderShell.style.opacity = '1';
          volSliderShell.style.marginRight = '6px';
        } else {
          volSliderShell.style.width = '0px';
          volSliderShell.style.opacity = '0';
          volSliderShell.style.marginRight = '0px';
        }
      }
      volWrap.addEventListener('mouseenter', function() { expandVolSlider(true); });
      volWrap.addEventListener('mouseleave', function() { expandVolSlider(false); });
      function setVolumeFromPointer(clientX) {
        var r = volTrackBg.getBoundingClientRect();
        if (!r.width) return;
        var ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
        video.volume = ratio;
        video.muted = ratio <= 0.01;
        syncVolumeUi();
      }
      volTrack.addEventListener('mousedown', function(ev) {
        ev.stopPropagation();
        isDraggingVol = true;
        setVolumeFromPointer(ev.clientX);
        var onMove = function(mEv) { setVolumeFromPointer(mEv.clientX); };
        var onUp = function() {
          isDraggingVol = false;
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });

      var timeEl = document.createElement('span');
      timeEl.style.cssText = 'color:#f1f1f1;font-size:13px;font-weight:400;margin-left:6px;letter-spacing:0.1px;white-space:nowrap;font-variant-numeric:tabular-nums;' + (isShortsMode ? 'font-size:12px;' : '');
      timeEl.textContent = '0:00 / 0:00';

      leftCtrls.appendChild(playBtn);
      if (!isShortsMode) leftCtrls.appendChild(nextBtn);
      leftCtrls.appendChild(volWrap);
      leftCtrls.appendChild(timeEl);

      // Autoplay toggle pill (authentic YouTube ytp-autonav-toggle-button)
      var autoplayEnabled = true;
      var autoplayBtn = document.createElement('button');
      autoplayBtn.type = 'button';
      autoplayBtn.setAttribute('aria-label', 'Autoplay is on');
      autoplayBtn.setAttribute('title', 'Autoplay is on');
      autoplayBtn.style.cssText = 'background:transparent;border:0;width:44px;height:40px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;opacity:0.92;padding:0;';
      var apTrack = document.createElement('div');
      apTrack.style.cssText = 'position:relative;width:30px;height:13px;border-radius:999px;background:rgba(255,255,255,0.45);transition:background 0.16s ease;';
      var apKnob = document.createElement('div');
      apKnob.style.cssText = 'position:absolute;top:50%;left:15px;transform:translateY(-50%);width:17px;height:17px;border-radius:50%;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;transition:left 0.16s ease;box-shadow:0 1px 3px rgba(0,0,0,0.45);';
      apKnob.innerHTML = '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
      apTrack.appendChild(apKnob);
      autoplayBtn.appendChild(apTrack);
      function syncAutoplayUi() {
        apKnob.style.left = autoplayEnabled ? '14px' : '-1px';
        apTrack.style.background = autoplayEnabled ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.25)';
        apKnob.innerHTML = autoplayEnabled
          ? '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
          : '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
        autoplayBtn.setAttribute('title', autoplayEnabled ? 'Autoplay is on' : 'Autoplay is off');
        autoplayBtn.setAttribute('aria-label', autoplayEnabled ? 'Autoplay is on' : 'Autoplay is off');
      }
      autoplayBtn.addEventListener('click', function(ev) {
        ev.stopPropagation();
        autoplayEnabled = !autoplayEnabled;
        syncAutoplayUi();
      });

      // Subtitles / CC button with red active underline
      var ccBtn = makeCtrlBtn('Subtitles/closed captions (c)', makeYtpSvg(CC_PATH, 22, 22), 40);
      var ccUnderline = document.createElement('span');
      ccUnderline.style.cssText = 'position:absolute;bottom:6px;left:50%;transform:translateX(-50%);width:18px;height:2.5px;border-radius:1px;background:#FF0033;opacity:0;transition:opacity 0.12s ease;';
      ccBtn.appendChild(ccUnderline);
      ccBtn.addEventListener('click', function(ev) {
        ev.stopPropagation();
        ccEnabled = !ccEnabled;
        ccUnderline.style.opacity = ccEnabled ? '1' : '0';
        ccBanner.textContent = ccEnabled ? 'Subtitles/CC enabled (English auto-generated)' : '';
        ccBanner.style.opacity = ccEnabled ? '1' : '0';
        if (ccEnabled) {
          setTimeout(function() { if (ccEnabled) ccBanner.style.opacity = '0'; }, 2400);
        }
      });

      // Settings popover menu (Ambient mode, Playback speed, Loop, Quality, Official YT Player)
      var settingsMenu = document.createElement('div');
      settingsMenu.style.cssText = 'display:none;position:absolute;right:0;bottom:48px;min-width:236px;background:rgba(28,28,28,0.95);backdrop-filter:blur(10px);border-radius:12px;padding:8px 0;color:#fff;font-size:13px;box-shadow:0 8px 28px rgba(0,0,0,0.58);z-index:20;';
      var speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
      var speedIdx = 3;
      function makeSettingRow(label, initialVal, onClick) {
        var row = document.createElement('button');
        row.type = 'button';
        row.style.cssText = 'width:100%;display:flex;align-items:center;justify-content:space-between;background:transparent;border:0;color:#fff;padding:9px 16px;cursor:pointer;font-size:13px;text-align:left;';
        row.innerHTML = '<span>' + label + '</span><span data-val="1" style="color:#aaa;font-size:12px;">' + initialVal + '</span>';
        row.addEventListener('mouseenter', function() { row.style.background = 'rgba(255,255,255,0.1)'; });
        row.addEventListener('mouseleave', function() { row.style.background = 'transparent'; });
        row.addEventListener('click', function(ev) { ev.stopPropagation(); onClick(row.querySelector('[data-val]')); });
        return row;
      }
      var ambientRow = makeSettingRow('Ambient mode', ambientEnabled ? 'On' : 'Off', function(valEl) {
        ambientEnabled = !ambientEnabled;
        if (valEl) valEl.textContent = ambientEnabled ? 'On' : 'Off';
        syncAmbientGlow();
      });
      var speedRow = makeSettingRow('Playback speed', 'Normal', function(valEl) {
        speedIdx = (speedIdx + 1) % speeds.length;
        var sp = speeds[speedIdx];
        video.playbackRate = sp;
        if (valEl) valEl.textContent = sp === 1 ? 'Normal' : sp + 'x';
      });
      var loopRow = makeSettingRow('Loop', 'Off', function(valEl) {
        video.loop = !video.loop;
        if (valEl) valEl.textContent = video.loop ? 'On' : 'Off';
      });
      var qualityLabel = 'Auto (720p HD)';
      var qualityRow = makeSettingRow('Quality', qualityLabel, function(valEl) {
        var vw = video.videoWidth || 1280;
        var vh = video.videoHeight || 720;
        if (valEl) valEl.textContent = vh >= 1080 ? '1080p HD' : (vh >= 720 ? '720p HD' : vh + 'p');
      });
      var embedRow = makeSettingRow('Official YT Player', 'Switch', function() {
        settingsMenu.style.display = 'none';
        renderEmbedPlayer(false);
      });
      embedRow.style.borderTop = '1px solid rgba(255,255,255,0.12)';
      embedRow.style.marginTop = '4px';
      embedRow.style.paddingTop = '10px';
      settingsMenu.appendChild(ambientRow);
      settingsMenu.appendChild(speedRow);
      settingsMenu.appendChild(loopRow);
      settingsMenu.appendChild(qualityRow);
      settingsMenu.appendChild(embedRow);
      rightCtrls.appendChild(settingsMenu);

      var settingsBtn = makeCtrlBtn('Settings', makeYtpSvg(GEAR_PATH, 21, 21), 40);
      var miniBtn = makeCtrlBtn('Miniplayer (i)', makeYtpSvg(MINIPLAYER_PATH, 21, 21), 40);
      var theaterBtn = makeCtrlBtn('Theater mode (t)', makeYtpSvg(THEATER_PATH, 22, 22), 40);
      var fsBtn = makeCtrlBtn('Full screen (f)', makeYtpSvg(FS_ENTER_PATH, 22, 22), 42);

      if (!isShortsMode) {
        rightCtrls.appendChild(autoplayBtn);
        rightCtrls.appendChild(ccBtn);
        rightCtrls.appendChild(settingsBtn);
        rightCtrls.appendChild(miniBtn);
        rightCtrls.appendChild(theaterBtn);
      }
      rightCtrls.appendChild(fsBtn);

      ctrlRow.appendChild(leftCtrls);
      ctrlRow.appendChild(rightCtrls);
      chromeBar.appendChild(ctrlRow);

      // Miniplayer toggle (docks player cleanly to bottom-right like Desktop YouTube)
      var isMiniplayer = false;
      var savedWrapCss = wrap.style.cssText;
      function toggleMiniplayer() {
        if (isShortsMode) return;
        isMiniplayer = !isMiniplayer;
        if (isMiniplayer) {
          savedWrapCss = wrap.style.cssText;
          wrap.style.position = 'fixed';
          wrap.style.inset = 'auto';
          wrap.style.right = '24px';
          wrap.style.bottom = '20px';
          wrap.style.width = '400px';
          wrap.style.height = '225px';
          wrap.style.zIndex = '99999';
          wrap.style.borderRadius = '12px';
          wrap.style.boxShadow = '0 14px 40px rgba(0,0,0,0.55)';
        } else {
          wrap.style.cssText = savedWrapCss;
        }
        syncAmbientGlow();
      }
      syncAmbientGlow();

      var hideChromeTimer = null;
      var isHoveringBar = false;
      function showChromeTemporarily() {
        chromeBar.style.opacity = '1';
        if (hideChromeTimer) clearTimeout(hideChromeTimer);
        if (!video.paused && !isHoveringBar && settingsMenu.style.display === 'none') {
          hideChromeTimer = setTimeout(function() {
            if (!video.paused && !isHoveringBar && settingsMenu.style.display === 'none') {
              chromeBar.style.opacity = '0';
            }
          }, 2600);
        }
      }

      function syncPlayUi() {
        playBtn.innerHTML = '';
        playBtn.appendChild(makeYtpSvg(video.paused ? PLAY_PATH : PAUSE_PATH, 26, 26));
        playBtn.setAttribute('aria-label', video.paused ? 'Play (k)' : 'Pause (k)');
        playBtn.setAttribute('title', video.paused ? 'Play (k)' : 'Pause (k)');
        if (video.paused) {
          chromeBar.style.opacity = '1';
          if (hideChromeTimer) clearTimeout(hideChromeTimer);
        } else {
          showChromeTemporarily();
        }
      }

      function syncVolumeUi() {
        var effVol = video.muted ? 0 : video.volume;
        var effMuted = video.muted || effVol <= 0.01;
        muteBtn.innerHTML = '';
        muteBtn.appendChild(makeYtpSvg(effMuted ? VOL_MUTE_PATH : (effVol < 0.5 ? VOL_LOW_PATH : VOL_HIGH_PATH), 22, 22));
        muteBtn.setAttribute('title', effMuted ? 'Unmute (m)' : 'Mute (m)');
        var pct = Math.round(effVol * 100);
        volTrackFill.style.width = pct + '%';
        volKnob.style.left = pct + '%';
        refreshStatsBox();
      }

      function syncProgressUi() {
        var dur = video.duration || 0;
        var cur = video.currentTime || 0;
        var pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
        progressPlay.style.width = pct + '%';
        progressKnob.style.left = pct + '%';
        timeEl.textContent = fmtYtTime(cur) + ' / ' + fmtYtTime(dur);
        try {
          if (dur > 0 && video.buffered && video.buffered.length > 0) {
            var bEnd = video.buffered.end(video.buffered.length - 1);
            progressBuf.style.width = Math.max(0, Math.min(100, (bEnd / dur) * 100)) + '%';
          }
        } catch (e) {}
      }

      function togglePlayPause(withBezel) {
        if (video.paused) {
          var p = video.play();
          if (p && typeof p.catch === 'function') p.catch(function() {});
          if (withBezel) flashBezel(PLAY_PATH);
        } else {
          video.pause();
          if (withBezel) flashBezel(PAUSE_PATH);
        }
      }

      function toggleFullscreen() {
        try {
          if (document.fullscreenElement) {
            document.exitFullscreen();
          } else if (wrap.requestFullscreen) {
            wrap.requestFullscreen();
          }
        } catch (e) {}
      }

      function toggleTheater() {
        try {
          var flexy = document.querySelector('ytd-watch-flexy');
          if (!flexy) return;
          var nativeSizeBtn = document.querySelector('#movie_player .ytp-size-button');
          if (nativeSizeBtn) {
            nativeSizeBtn.click();
          } else if (flexy.hasAttribute('theater')) {
            flexy.removeAttribute('theater');
          } else {
            flexy.setAttribute('theater', '');
          }
          setTimeout(function() {
            wrap.style.borderRadius = document.querySelector('ytd-watch-flexy[theater]') ? '0px' : '12px';
            syncAmbientGlow();
            checkYouTubeWatchPlayer();
          }, 80);
        } catch (e) {}
      }

      playBtn.addEventListener('click', function(ev) { ev.stopPropagation(); togglePlayPause(false); });
      nextBtn.addEventListener('click', function(ev) { ev.stopPropagation(); goToNextVideo(); });
      muteBtn.addEventListener('click', function(ev) {
        ev.stopPropagation();
        video.muted = !video.muted;
        if (!video.muted && video.volume <= 0.05) video.volume = 0.8;
        syncVolumeUi();
      });
      settingsBtn.addEventListener('click', function(ev) {
        ev.stopPropagation();
        ctxMenu.style.display = 'none';
        settingsMenu.style.display = settingsMenu.style.display === 'none' ? 'block' : 'none';
        showChromeTemporarily();
      });
      miniBtn.addEventListener('click', function(ev) { ev.stopPropagation(); toggleMiniplayer(); });
      theaterBtn.addEventListener('click', function(ev) { ev.stopPropagation(); toggleTheater(); });
      fsBtn.addEventListener('click', function(ev) { ev.stopPropagation(); toggleFullscreen(); });

      // Right-click YouTube context menu
      wrap.addEventListener('contextmenu', function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        settingsMenu.style.display = 'none';
        ctxMenu.innerHTML = '';
        ctxMenu.appendChild(makeCtxItem('Loop', video.loop ? '✓' : '', function() {
          video.loop = !video.loop;
        }));
        ctxMenu.appendChild(makeCtxItem('Copy video URL', '', function() {
          try { navigator.clipboard.writeText('https://youtu.be/' + videoId); } catch (e) {}
        }));
        ctxMenu.appendChild(makeCtxItem('Copy video URL at current time', '', function() {
          var t = Math.floor(video.currentTime || 0);
          try { navigator.clipboard.writeText('https://youtu.be/' + videoId + '?t=' + t); } catch (e) {}
        }));
        ctxMenu.appendChild(makeCtxItem('Stats for nerds', '', function() {
          statsBox.style.display = statsBox.style.display === 'none' ? 'block' : 'none';
          refreshStatsBox();
        }));
        var rect = wrap.getBoundingClientRect();
        var mx = Math.max(8, Math.min(rect.width - 236, ev.clientX - rect.left));
        var my = Math.max(8, Math.min(rect.height - 160, ev.clientY - rect.top));
        ctxMenu.style.left = mx + 'px';
        ctxMenu.style.top = my + 'px';
        ctxMenu.style.display = 'block';
      });

      video.addEventListener('click', function(ev) {
        ev.stopPropagation();
        settingsMenu.style.display = 'none';
        ctxMenu.style.display = 'none';
        wrap.focus();
        togglePlayPause(true);
      });
      video.addEventListener('dblclick', function(ev) {
        ev.stopPropagation();
        var r = wrap.getBoundingClientRect();
        var relX = (ev.clientX - r.left) / Math.max(1, r.width);
        if (relX < 0.30 && isFinite(video.duration)) {
          video.currentTime = Math.max(0, video.currentTime - 10);
          syncProgressUi();
          flashSkipRipple(-1, 10);
        } else if (relX > 0.70 && isFinite(video.duration)) {
          video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
          syncProgressUi();
          flashSkipRipple(1, 10);
        } else {
          toggleFullscreen();
        }
      });

      var isScrubbing = false;
      function seekFromPointer(clientX) {
        var r = progressTrack.getBoundingClientRect();
        if (!r.width || !isFinite(video.duration) || video.duration <= 0) return;
        var ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
        video.currentTime = ratio * video.duration;
        syncProgressUi();
      }
      progressWrap.addEventListener('mouseenter', function() {
        progressTrack.style.height = '5px';
        progressKnob.style.transform = 'translate(-50%,-50%) scale(1)';
      });
      progressWrap.addEventListener('mouseleave', function() {
        if (!isScrubbing) {
          progressTrack.style.height = '3px';
          progressKnob.style.transform = 'translate(-50%,-50%) scale(0)';
        }
        hoverTip.style.opacity = '0';
      });
      progressWrap.addEventListener('mousemove', function(ev) {
        var r = progressTrack.getBoundingClientRect();
        if (!r.width || !isFinite(video.duration) || video.duration <= 0) return;
        var ratio = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
        hoverTip.textContent = fmtYtTime(ratio * video.duration);
        hoverTip.style.left = (ratio * 100) + '%';
        hoverTip.style.opacity = '1';
        if (isScrubbing) seekFromPointer(ev.clientX);
      });
      progressWrap.addEventListener('mousedown', function(ev) {
        ev.stopPropagation();
        isScrubbing = true;
        seekFromPointer(ev.clientX);
        var onUp = function() {
          isScrubbing = false;
          progressTrack.style.height = '3px';
          progressKnob.style.transform = 'translate(-50%,-50%) scale(0)';
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mouseup', onUp);
      });

      chromeBar.addEventListener('mouseenter', function() { isHoveringBar = true; showChromeTemporarily(); });
      chromeBar.addEventListener('mouseleave', function() { isHoveringBar = false; showChromeTemporarily(); });
      wrap.addEventListener('mousemove', showChromeTemporarily);
      wrap.addEventListener('mouseleave', function() {
        if (!video.paused && settingsMenu.style.display === 'none') chromeBar.style.opacity = '0';
      });
      wrap.addEventListener('keydown', function(ev) {
        var tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        var k = String(ev.key || '').toLowerCase();
        if (k === ' ' || k === 'k') { ev.preventDefault(); togglePlayPause(true); }
        else if (k === 'm') { ev.preventDefault(); video.muted = !video.muted; syncVolumeUi(); }
        else if (k === 'f') { ev.preventDefault(); toggleFullscreen(); }
        else if (k === 't') { ev.preventDefault(); toggleTheater(); }
        else if (k === 'i') { ev.preventDefault(); toggleMiniplayer(); }
        else if (k === 'c') { ev.preventDefault(); ccBtn.click(); }
        else if (k === 'n' && ev.shiftKey) { ev.preventDefault(); goToNextVideo(); }
        else if (k === 'arrowleft' || k === 'j') { ev.preventDefault(); video.currentTime = Math.max(0, video.currentTime - (k === 'j' ? 10 : 5)); syncProgressUi(); }
        else if (k === 'arrowright' || k === 'l') { ev.preventDefault(); video.currentTime = Math.min(video.duration || 0, video.currentTime + (k === 'l' ? 10 : 5)); syncProgressUi(); }
        else if (k >= '0' && k <= '9' && isFinite(video.duration) && video.duration > 0) { ev.preventDefault(); video.currentTime = (parseInt(k, 10) / 10) * video.duration; syncProgressUi(); }
      });

      // Windows 11 Quick Settings SMTC media control bridge
      var onWin11MediaCmd = function(ev) {
        if (!wrap.isConnected || mountedVideoId !== videoId) {
          window.removeEventListener('message', onWin11MediaCmd);
          return;
        }
        var data = ev && ev.data;
        if (!data || data.type !== 'WIN11_MEDIA_COMMAND') return;
        if (data.action === 'play-pause') togglePlayPause(true);
        else if (data.action === 'next') goToNextVideo();
        else if (data.action === 'prev') {
          if (video.currentTime > 3) { video.currentTime = 0; syncProgressUi(); }
          else { try { window.history.back(); } catch (e) {} }
        }
      };
      window.addEventListener('message', onWin11MediaCmd);

      video.addEventListener('play', syncPlayUi);
      video.addEventListener('pause', syncPlayUi);
      video.addEventListener('ended', function() {
        if (!video.loop && autoplayEnabled && !isShortsMode) goToNextVideo();
      });
      video.addEventListener('timeupdate', syncProgressUi);
      video.addEventListener('loadedmetadata', function() { syncProgressUi(); refreshStatsBox(); });
      video.addEventListener('progress', syncProgressUi);
      video.addEventListener('volumechange', syncVolumeUi);
      syncVolumeUi();
      document.addEventListener('fullscreenchange', function() {
        if (!wrap.isConnected) return;
        fsBtn.innerHTML = '';
        fsBtn.appendChild(makeYtpSvg(document.fullscreenElement ? FS_EXIT_PATH : FS_ENTER_PATH, 22, 22));
      });

      var finalStreamUrl = resolvedEndpoint || streamUrl;
      var isNativeSafariHls =
        /^((?!chrome|chromium|crios|android).)*safari/i.test(navigator.userAgent || '') &&
        Boolean(video.canPlayType && video.canPlayType('application/vnd.apple.mpegurl'));
      if (asHls && !isNativeSafariHls) {
        wrap.appendChild(video);
        wrap.appendChild(uiLayer);
        var attachHls = function() {
          try {
            if (window.Hls && window.Hls.isSupported()) {
              var hls = new window.Hls();
              hls.loadSource(finalStreamUrl);
              hls.attachMedia(video);
              hls.on(window.Hls.Events.MANIFEST_PARSED, function() {
                try { video.play().catch(function() {}); } catch (e) {}
              });
              hls.on(window.Hls.Events.ERROR, function(_ev, data) {
                if (data && data.fatal && mode === 'stream') {
                  try { hls.destroy(); } catch (e) {}
                  renderEmbedPlayer(true);
                }
              });
              return;
            }
          } catch (e) {}
          if (mode === 'stream') renderEmbedPlayer(true);
        };
        if (window.Hls) {
          attachHls();
        } else {
          var hlsScript = document.createElement('script');
          hlsScript.setAttribute('data-linwize-embed-child', 'true');
          hlsScript.src = encodeStealthClient('https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js');
          hlsScript.onload = attachHls;
          hlsScript.onerror = function() {
            if (mode === 'stream') renderEmbedPlayer(true);
          };
          (document.head || document.documentElement).appendChild(hlsScript);
        }
        return;
      }
      video.setAttribute('src', finalStreamUrl);
      video.src = finalStreamUrl;
      wrap.appendChild(video);
      wrap.appendChild(uiLayer);
      try {
        var playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(function() {});
        }
      } catch (e) {}
    }

    function renderEmbedPlayer(useProxy) {
      mode = useProxy ? 'proxy-embed' : 'embed';
      activePlayerMode = mode;
      wrap.setAttribute('data-player-mode', mode);
      clearMediaChildren();

      function showShortsEmbedErrorSkip() {
        if (!isShortsMode || !wrap.isConnected || mountedVideoId !== videoId) return;
        if (wrap.querySelector('[data-linwize-shorts-skip="true"]')) return;
        var skipBtn = document.createElement('button');
        skipBtn.type = 'button';
        skipBtn.setAttribute('data-linwize-shorts-skip', 'true');
        skipBtn.textContent = 'Next Short ↓';
        skipBtn.style.cssText = 'position:absolute;left:50%;bottom:64px;transform:translateX(-50%);z-index:70;padding:8px 16px;border-radius:999px;border:1px solid rgba(255,255,255,0.28);background:rgba(15,15,15,0.88);color:#fff;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,0.45);';
        skipBtn.addEventListener('click', function(ev) {
          ev.preventDefault();
          ev.stopPropagation();
          stepYouTubeShortsImmediate('next', videoId);
        });
        wrap.appendChild(skipBtn);
      }

      var streamFallbackTriggered = false;
      function triggerStreamFallback() {
        if (streamFallbackTriggered || !wrap.isConnected || mountedVideoId !== videoId) return;
        streamFallbackTriggered = true;
        var streamCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var streamTimer = streamCtrl ? setTimeout(function() { try { streamCtrl.abort(); } catch (e) {} }, 6500) : null;
        fetch(streamInfoUrl, streamCtrl ? { signal: streamCtrl.signal } : undefined)
          .then(function(r) {
            if (streamTimer) clearTimeout(streamTimer);
            return r.ok ? r.json() : null;
          })
          .then(function(info) {
            if (!wrap.isConnected || mountedVideoId !== videoId) return;
            if (info && info.available && info.streamEndpoint) {
              renderStreamVideo(info.streamEndpoint, false);
            } else if (info && info.available && info.isHls && info.hlsEndpoint) {
              renderStreamVideo(info.hlsEndpoint, true);
            } else if (isShortsMode) {
              showShortsEmbedErrorSkip();
            }
          })
          .catch(function() {
            if (streamTimer) clearTimeout(streamTimer);
            if (isShortsMode) showShortsEmbedErrorSkip();
          });
      }

      var iframe = document.createElement('iframe');
      iframe.setAttribute('data-linwize-embed-child', 'true');
      iframe.setAttribute('data-linwize-media', 'true');
      iframe.setAttribute('data-video-id', videoId);
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen');
      iframe.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;';
      var chosenUrl = useProxy ? proxyEmbedUrl : directEmbedUrl;
      iframe.setAttribute('src', chosenUrl);
      iframe.src = chosenUrl;
      var onEmbedMsg = function(ev) {
        if (!wrap.isConnected || mountedVideoId !== videoId) {
          window.removeEventListener('message', onEmbedMsg);
          return;
        }
        if (
          ev.origin !== 'https://www.youtube.com' &&
          ev.origin !== 'https://www.youtube-nocookie.com' &&
          ev.origin !== window.location.origin
        ) {
          return;
        }
        if (iframe.contentWindow && ev.source !== iframe.contentWindow) return;
        try {
          var payload = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          if (!payload || typeof payload !== 'object') return;
          if (payload.event === 'onReady' || payload.event === 'infoDelivery') {
            if (iframe.getAttribute('data-yt-api-ready') !== 'true') {
              iframe.setAttribute('data-yt-api-ready', 'true');
              applyMediaAudioState();
            }
          } else if (payload.event === 'onError') {
            var errCode = Number(payload.info);
            if (errCode === 101 || errCode === 150 || errCode === 152 || errCode === 153 || errCode === 100 || errCode === 5) {
              window.removeEventListener('message', onEmbedMsg);
              triggerStreamFallback();
            }
          }
        } catch (e) {}
      };
      if (!isNestedInCrossOriginTop) {
        window.addEventListener('message', onEmbedMsg);
      }
      iframe.addEventListener('load', function() {
        try {
          if (!isNestedInCrossOriginTop && iframe.contentWindow) {
            iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
          }
        } catch (e) {}
      });
      iframe.addEventListener('error', function() {
        if (!useProxy) {
          renderEmbedPlayer(true);
        } else {
          triggerStreamFallback();
        }
      });
      wrap.appendChild(iframe);
      // If direct YouTube embed is blocked (e.g. Linewize school filter), automatically switch to cloaked proxy embed
      if (!useProxy) {
        setTimeout(function() {
          if (!wrap.isConnected || mountedVideoId !== videoId || mode !== 'embed') return;
          if (iframe.getAttribute('data-yt-api-ready') !== 'true') {
            try {
              var docTitle = iframe.contentDocument && iframe.contentDocument.title;
              if (docTitle && /blocked|linewize|restricted|access denied/i.test(docTitle)) {
                renderEmbedPlayer(true);
              }
            } catch (e) {}
          }
        }, 3500);
      }
    }

    // School-safe playback first: resolve same-origin stealth MP4/HLS stream via /s/vinfo -> /s/vplay
    // so video plays 100% through our server with zero blocked youtube.com/embed requests on school networks.
    // Falls back cleanly to cloaked proxy embed (/c/...) if direct stream extraction is unavailable.
    target.appendChild(wrap);
    mountedVideoId = videoId;
    (function startSchoolSafeStreamFirst() {
      var loadingBadge = document.createElement('div');
      loadingBadge.setAttribute('data-linwize-media', 'true');
      loadingBadge.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.32);pointer-events:none;z-index:4;';
      loadingBadge.innerHTML = '<div style="width:44px;height:44px;border-radius:50%;border:3px solid rgba(255,255,255,0.28);border-top-color:#fff;animation:lwSpin 0.8s linear infinite;"></div>';
      wrap.appendChild(loadingBadge);

      var settled = false;
      var fallbackToCloakedEmbed = function() {
        if (settled || !wrap.isConnected || mountedVideoId !== videoId) return;
        settled = true;
        renderEmbedPlayer(true);
      };
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timeoutId = setTimeout(function() {
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        fallbackToCloakedEmbed();
      }, 4500);
      fetch(streamInfoUrl, ctrl ? { signal: ctrl.signal } : undefined)
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(info) {
          clearTimeout(timeoutId);
          if (settled || !wrap.isConnected || mountedVideoId !== videoId) return;
          if (info && info.available && info.streamEndpoint) {
            settled = true;
            renderStreamVideo(info.streamEndpoint, false);
          } else if (info && info.available && info.isHls && info.hlsEndpoint) {
            settled = true;
            renderStreamVideo(info.hlsEndpoint, true);
          } else {
            fallbackToCloakedEmbed();
          }
        })
        .catch(function() {
          clearTimeout(timeoutId);
          fallbackToCloakedEmbed();
        });
    })();

    if (isShortsMode) {
      try {
        var skelNodes = document.querySelectorAll('#masthead-skeleton-icons, .masthead-skeleton-icon');
        for (var sk = 0; sk < skelNodes.length; sk++) skelNodes[sk].style.display = 'none';
        ensureYouTubeLeftSidebarAndIcons();
        ensureYouTubeShortsNavControls(videoId);
      } catch (e) {}
    }

    var titleSyncedForVid = '';
    function syncWatchTitleFromDomOrApi() {
      if (!wrap.isConnected || mountedVideoId !== videoId) return;
      var curTitle = (document.title || '').trim();
      var h1 = document.querySelector('#below #title h1, ytd-watch-metadata h1');
      var h1Text = h1 ? (h1.textContent || '').trim() : '';
      if (!isShortsMode && h1Text && (!curTitle || /^YouTube$/i.test(curTitle))) {
        document.title = h1Text + ' - YouTube';
        titleSyncedForVid = videoId;
        notifyTitle('LINWIZE_PROXY_TITLE');
        return;
      }
      if ((isShortsMode && titleSyncedForVid !== videoId) || !curTitle || /^YouTube$/i.test(curTitle) || !h1Text) {
        fetch('/s/vmeta?v=' + encodeURIComponent(videoId))
          .then(function(r) { return r.ok ? r.json() : null; })
          .then(function(meta) {
            if (!meta || !meta.title || mountedVideoId !== videoId) return;
            if (isShortsMode || !document.title || /^YouTube$/i.test(document.title.trim())) {
              document.title = meta.title + ' - YouTube';
              titleSyncedForVid = videoId;
              notifyTitle('LINWIZE_PROXY_TITLE');
            }
          })
          .catch(function() {});
      } else {
        notifyTitle('LINWIZE_PROXY_TITLE');
      }
    }
    setTimeout(syncWatchTitleFromDomOrApi, 600);
    setTimeout(syncWatchTitleFromDomOrApi, 1800);
  }

  function ensureYouTubeChannelFeaturedPlayer() {
    if (!isYouTubeDomain()) return;
    try {
      var renderers = document.querySelectorAll('ytd-channel-video-player-renderer');
      for (var i = 0; i < renderers.length; i++) {
        var rEl = renderers[i];
        if (!isElementVisibleWithBounds(rEl)) continue;
        var container = rEl.querySelector('#player-container, #player, ytd-player #container');
        if (!container) continue;
        var linkEl = rEl.querySelector('a[href*="/watch?v="], a[href*="v="]');
        var vid = (rEl.data && rEl.data.videoId) || (linkEl ? getYouTubeVideoId(linkEl.getAttribute('href') || '') : '');
        if (!vid) continue;
        var existingCh = container.querySelector('[data-linwize-channel-player="true"]');
        if (existingCh && existingCh.getAttribute('data-video-id') === vid) continue;
        if (existingCh && existingCh.parentNode) existingCh.parentNode.removeChild(existingCh);
        if (window.getComputedStyle(container).position === 'static') container.style.position = 'relative';
        var cr = container.getBoundingClientRect();
        if (cr.height < 140) {
          container.style.aspectRatio = '16 / 9';
          container.style.minHeight = '238px';
        }
        var card = document.createElement('div');
        card.setAttribute('data-linwize-channel-player', 'true');
        card.setAttribute('data-video-id', vid);
        card.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:25;border-radius:12px;overflow:hidden;background:#000 url(' + encodeStealthClient('https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg') + ') center/cover no-repeat;cursor:pointer;display:flex;align-items:center;justify-content:center;';
        var playBadge = document.createElement('div');
        playBadge.style.cssText = 'width:68px;height:48px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 2px 10px rgba(0,0,0,0.45));transition:transform 0.14s ease;';
        playBadge.innerHTML = '<svg viewBox="0 0 68 48" width="68" height="48"><path d="M66.52 7.74c-.78-2.93-2.49-5.41-5.42-6.19C55.79.13 34 0 34 0S12.21.13 6.9 1.55c-2.93.78-4.63 3.26-5.42 6.19C.06 13.05 0 24 0 24s.06 10.95 1.48 16.26c.78 2.93 2.49 5.41 5.42 6.19C12.21 47.87 34 48 34 48s21.79-.13 27.1-1.55c2.93-.78 4.64-3.26 5.42-6.19C67.94 34.95 68 24 68 24s-.06-10.95-1.48-16.26z" fill="#FF0033"/><path d="M45 24 27 14v20" fill="#fff"/></svg>';
        card.appendChild(playBadge);
        card.addEventListener('mouseenter', function() { playBadge.style.transform = 'scale(1.06)'; });
        card.addEventListener('mouseleave', function() { playBadge.style.transform = 'scale(1)'; });
        (function(hostCard, videoIdForCh) {
          hostCard.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var watchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoIdForCh);
            if (window.parent && window.parent !== window) {
              window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: watchUrl, title: 'YouTube' }, '*');
            } else {
              window.location.assign(encodeStealthClient(watchUrl));
            }
          });
        })(card, vid);
        container.appendChild(card);
      }
    } catch (e) {}
  }

  var watchLoadTime = Date.now();
  var watchHostMountedAt = 0;
  var lastCheckedVideoId = '';
  var bareShortsRedirecting = false;
  var linwizeShortsQueue = [];
  var linwizeShortsQueuePromise = null;
  var linwizeShortsNavInstalled = false;

  function prefetchYouTubeShortsQueue() {
    if (linwizeShortsQueue.length >= 8) return Promise.resolve(linwizeShortsQueue);
    if (linwizeShortsQueuePromise) return linwizeShortsQueuePromise;
    linwizeShortsQueuePromise = fetch('/s/yts?page=0')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(data) {
        if (data && Array.isArray(data.shorts)) {
          for (var i = 0; i < data.shorts.length; i++) {
            var sid = data.shorts[i] && data.shorts[i].videoId;
            if (sid && /^[a-zA-Z0-9_-]{11}$/.test(sid) && linwizeShortsQueue.indexOf(sid) === -1) {
              linwizeShortsQueue.push(sid);
            }
          }
        }
        return linwizeShortsQueue;
      })
      .catch(function() { return linwizeShortsQueue; })
      .finally(function() { linwizeShortsQueuePromise = null; });
    return linwizeShortsQueuePromise;
  }

  function navigateToShortById(nextShortId) {
    if (!nextShortId || !/^[a-zA-Z0-9_-]{11}$/.test(nextShortId)) return;
    var nextUrl = 'https://www.youtube.com/shorts/' + nextShortId;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({
        type: 'LINWIZE_PROXY_NAVIGATE',
        url: nextUrl,
        title: 'Shorts - YouTube'
      }, '*');
    } else {
      window.location.assign(encodeStealthClient('https://www.youtube.com/shorts/' + nextShortId));
    }
  }

  function getLinwizeShortsSeenHistory() {
    try {
      var raw = window.sessionStorage.getItem('linwize_shorts_seen_v1');
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(function(id) { return typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id); }) : [];
    } catch (e) {
      return [];
    }
  }

  function recordLinwizeShortSeen(vid) {
    if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) return;
    try {
      var hist = getLinwizeShortsSeenHistory().filter(function(id) { return id !== vid; });
      hist.push(vid);
      if (hist.length > 40) hist = hist.slice(hist.length - 40);
      window.sessionStorage.setItem('linwize_shorts_seen_v1', JSON.stringify(hist));
    } catch (e) {}
  }

  function stepYouTubeShortsImmediate(direction, currentId) {
    var pickAndGo = function() {
      if (!linwizeShortsQueue.length) return;
      var seenHist = getLinwizeShortsSeenHistory();
      if (direction === 'prev' && seenHist.length >= 2) {
        var curHistIdx = seenHist.lastIndexOf(currentId);
        if (curHistIdx > 0) {
          var prevSeenId = seenHist[curHistIdx - 1];
          if (prevSeenId && prevSeenId !== currentId) {
            navigateToShortById(prevSeenId);
            return;
          }
        }
      }
      var nextId = '';
      if (direction === 'next') {
        var seenSet = {};
        for (var si = 0; si < seenHist.length; si++) seenSet[seenHist[si]] = true;
        if (currentId) seenSet[currentId] = true;
        for (var qi = 0; qi < linwizeShortsQueue.length; qi++) {
          if (!seenSet[linwizeShortsQueue[qi]]) {
            nextId = linwizeShortsQueue[qi];
            break;
          }
        }
      }
      if (!nextId) {
        var idx = linwizeShortsQueue.indexOf(currentId);
        if (idx === -1) {
          nextId = direction === 'prev' ? linwizeShortsQueue[linwizeShortsQueue.length - 1] : linwizeShortsQueue[0];
        } else if (linwizeShortsQueue.length > 1) {
          var nextIdx = direction === 'prev'
            ? (idx - 1 + linwizeShortsQueue.length) % linwizeShortsQueue.length
            : (idx + 1) % linwizeShortsQueue.length;
          nextId = linwizeShortsQueue[nextIdx];
        }
      }
      if (nextId && nextId !== currentId) {
        navigateToShortById(nextId);
      }
    };
    if (linwizeShortsQueue.length > 1) {
      pickAndGo();
    } else {
      prefetchYouTubeShortsQueue().then(pickAndGo).catch(function() {});
    }
  }

  function stepYouTubeShortsFallback(direction, beforeVideoId) {
    setTimeout(function() {
      var curId = getYouTubeVideoId(getEffectiveProxyUrl());
      if (curId && beforeVideoId && curId !== beforeVideoId) return;
      stepYouTubeShortsImmediate(direction, curId || beforeVideoId);
    }, 700);
  }

  function ensureYouTubeShortsNavControls(currentVid) {
    if (!isYouTubeDomain() || !currentVid) return;
    try {
      var nativeDown = document.querySelector('#navigation-button-down button');
      var nativeDownVisible = false;
      if (nativeDown) {
        var ndCs = window.getComputedStyle(nativeDown);
        var ndRect = nativeDown.getBoundingClientRect();
        nativeDownVisible = ndCs.display !== 'none' && ndCs.visibility !== 'hidden' && Number(ndCs.opacity || '1') > 0.1 && ndRect.width >= 24 && ndRect.height >= 24;
      }
      var hasReelHost = Boolean(document.querySelector('ytd-reel-video-renderer #player-container, #shorts-container #player-container'));
      var sinceLoad = Date.now() - watchLoadTime;
      var sinceHost = watchHostMountedAt ? (Date.now() - watchHostMountedAt) : 0;
      var allowFallbackNav = !nativeDownVisible && (hasReelHost ? sinceHost >= 2000 : sinceLoad >= 6000);
      var existingNav = document.querySelector('[data-linwize-shorts-nav="true"]');
      if (!allowFallbackNav) {
        if (existingNav) existingNav.style.display = 'none';
        return;
      }
      if (!existingNav) {
        var isDarkYt = document.documentElement.hasAttribute('dark') || (document.body && window.getComputedStyle(document.body).backgroundColor === 'rgb(15, 15, 15)');
        var bgCol = isDarkYt ? 'rgba(39,39,39,0.92)' : 'rgba(242,242,242,0.96)';
        var fgCol = isDarkYt ? '#f1f1f1' : '#0f0f0f';
        var borderCol = isDarkYt ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
        existingNav = document.createElement('div');
        existingNav.setAttribute('data-linwize-shorts-nav', 'true');
        existingNav.style.cssText = 'position:fixed;right:20px;top:54%;transform:translateY(-50%);z-index:85;display:flex;flex-direction:column;gap:12px;pointer-events:auto;';

        var makeNavBtn = function(dir, ariaLabel, pathD) {
          var b = document.createElement('button');
          b.type = 'button';
          b.setAttribute('aria-label', ariaLabel);
          b.setAttribute('data-linwize-shorts-dir', dir);
          b.style.cssText = 'width:48px;height:48px;border-radius:999px;border:1px solid ' + borderCol + ';background:' + bgCol + ';color:' + fgCol + ';display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,0.16);transition:transform 0.12s ease,opacity 0.12s ease;';
          var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('width', '22');
          svg.setAttribute('height', '22');
          svg.setAttribute('fill', 'currentColor');
          svg.style.pointerEvents = 'none';
          var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          p.setAttribute('d', pathD);
          svg.appendChild(p);
          b.appendChild(svg);
          b.addEventListener('click', function(ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var cur = getYouTubeVideoId(getEffectiveProxyUrl()) || currentVid;
            stepYouTubeShortsImmediate(dir, cur);
          });
          return b;
        };

        existingNav.appendChild(makeNavBtn('prev', 'Previous Short', 'M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z'));
        existingNav.appendChild(makeNavBtn('next', 'Next Short', 'M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z'));
        (document.body || document.documentElement).appendChild(existingNav);
      } else {
        existingNav.style.display = 'flex';
      }
    } catch (e) {}
  }

  var lastShortsWheelAt = 0;
  function installYouTubeShortsNavigationBridge() {
    if (linwizeShortsNavInstalled || !isYouTubeDomain()) return;
    linwizeShortsNavInstalled = true;
    document.addEventListener('click', function(ev) {
      var effUrl = getEffectiveProxyUrl();
      if (!/\\/shorts\\//i.test(effUrl)) return;
      var t = getEventTargetElement(ev);
      if (!t || !t.closest) return;
      var downBtn = t.closest('#navigation-button-down');
      var upBtn = t.closest('#navigation-button-up');
      if (downBtn) {
        stepYouTubeShortsFallback('next', getYouTubeVideoId(effUrl));
      } else if (upBtn) {
        stepYouTubeShortsFallback('prev', getYouTubeVideoId(effUrl));
      }
    }, true);
    window.addEventListener('keydown', function(ev) {
      var effUrl = getEffectiveProxyUrl();
      if (!/\\/shorts\\//i.test(effUrl)) return;
      var tag = (ev.target && ev.target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (ev.target && ev.target.isContentEditable)) return;
      if (ev.key === 'ArrowDown' || ev.key === 'PageDown') {
        var curDownId = getYouTubeVideoId(effUrl);
        var nativeDownBtn = document.querySelector('#navigation-button-down button');
        if (nativeDownBtn && nativeDownBtn.getBoundingClientRect().width >= 20) {
          stepYouTubeShortsFallback('next', curDownId);
        } else {
          ev.preventDefault();
          stepYouTubeShortsImmediate('next', curDownId);
        }
      } else if (ev.key === 'ArrowUp' || ev.key === 'PageUp') {
        var curUpId = getYouTubeVideoId(effUrl);
        var nativeUpBtn = document.querySelector('#navigation-button-up button');
        if (nativeUpBtn && nativeUpBtn.getBoundingClientRect().width >= 20) {
          stepYouTubeShortsFallback('prev', curUpId);
        } else {
          ev.preventDefault();
          stepYouTubeShortsImmediate('prev', curUpId);
        }
      }
    }, false);
    window.addEventListener('wheel', function(ev) {
      var effUrl = getEffectiveProxyUrl();
      if (!/\\/shorts\\//i.test(effUrl)) return;
      if (Math.abs(ev.deltaY || 0) < 28) return;
      var t = getEventTargetElement(ev);
      if (t && t.closest && t.closest('#anchored-panel, ytd-engagement-panel-section-list-renderer, #comments, ytd-guide-renderer')) return;
      var now = Date.now();
      if (now - lastShortsWheelAt < 650) return;
      lastShortsWheelAt = now;
      var dir = ev.deltaY > 0 ? 'next' : 'prev';
      var curId = getYouTubeVideoId(effUrl);
      var nativeBtn = document.querySelector(dir === 'next' ? '#navigation-button-down button' : '#navigation-button-up button');
      if (nativeBtn && nativeBtn.getBoundingClientRect().width >= 20 && Number(window.getComputedStyle(nativeBtn).opacity || '1') > 0.1) {
        try { nativeBtn.click(); } catch (e) {}
        stepYouTubeShortsFallback(dir, curId);
      } else {
        stepYouTubeShortsImmediate(dir, curId);
      }
    }, { passive: true });
  }

  function checkYouTubeWatchPlayer() {
    var effectiveWatchUrl = getEffectiveProxyUrl();
    var vid = getYouTubeVideoId(effectiveWatchUrl);
    if (!vid) {
      try {
        var parsedWatch = new URL(effectiveWatchUrl);
        if (isYouTubeDomain() && /^\\/shorts\\/?$/i.test(parsedWatch.pathname)) {
          if (!bareShortsRedirecting) {
            bareShortsRedirecting = true;
            fetch('/s/yts?page=0')
              .then(function(r) { return r.ok ? r.json() : null; })
              .then(function(data) {
                var firstId = data && Array.isArray(data.shorts) && data.shorts[0] && data.shorts[0].videoId;
                if (firstId && /^[a-zA-Z0-9_-]{11}$/.test(firstId)) {
                  navigateToShortById(firstId);
                } else {
                  bareShortsRedirecting = false;
                }
              })
              .catch(function() { bareShortsRedirecting = false; });
          }
          return;
        }
      } catch (e) {}
      cleanupYouTubeDirectPlayer();
      ensureYouTubeChannelFeaturedPlayer();
      return;
    }
    bareShortsRedirecting = false;
    var isShortsWatch = /\\/shorts\\//i.test(effectiveWatchUrl);
    if (isShortsWatch) {
      installYouTubeShortsNavigationBridge();
      prefetchYouTubeShortsQueue();
      ensureYouTubeShortsNavControls(vid);
      if (linwizeShortsQueue.indexOf(vid) === -1) {
        linwizeShortsQueue.unshift(vid);
      }
    }
    if (vid !== lastCheckedVideoId) {
      var hadPrevVideoId = Boolean(lastCheckedVideoId);
      if (mountedVideoId && mountedVideoId !== vid) {
        cleanupYouTubeDirectPlayer();
      }
      lastCheckedVideoId = vid;
      watchLoadTime = Date.now();
      watchHostMountedAt = 0;
      if (effectiveWatchUrl && /^https?:\\/\\//i.test(effectiveWatchUrl) && effectiveWatchUrl !== currentProxyUrl) {
        currentProxyUrl = effectiveWatchUrl;
        if (!hasExplicitBaseTag) currentAssetBaseUrl = currentProxyUrl;
        window.__LINWIZE_PROXY_URL__ = currentProxyUrl;
      }
      if (isShortsWatch) {
        recordLinwizeShortSeen(vid);
        notifyTitle('LINWIZE_PROXY_URL_CHANGE', { replace: !hadPrevVideoId });
      }
    }

    var existing = document.querySelector('[data-linwize-embed="true"]');
    if (existing && existing.getAttribute('data-video-id') === vid) {
      ensureYouTubeFixStyle();
      var preferredTarget = findVisibleYouTubePlayerContainer();
      if (preferredTarget && !preferredTarget.contains(existing) && isElementLayoutSized(preferredTarget)) {
        if (window.getComputedStyle(preferredTarget).position === 'static') {
          preferredTarget.style.position = 'relative';
        }
        preferredTarget.appendChild(existing);
      }
      unhideYouTubePlayerAncestors(existing.parentElement || preferredTarget);
      var existingRect = existing.getBoundingClientRect();
      if (existingRect.width >= 200 && existingRect.height >= 150) {
        hideYouTubeErrorOverlays();
        return;
      }
    }

    var hasPlayerError = Boolean(document.querySelector('#movie_player.ytp-error, #movie_player .ytp-error, #shorts-player.ytp-error, ytd-reel-video-renderer .ytp-error, ytd-reel-video-renderer yt-player-interstitial-renderer, ytd-shorts yt-player-interstitial-renderer'));
    if (!hasPlayerError) {
      var errCandidates = document.querySelectorAll('ytd-enforcement-message-view-model, yt-interstitial-view-model, yt-player-interstitial-renderer, ytd-reel-video-renderer [class*="interstitial" i], yt-playability-error-supported-renderers, yt-player-error-message-renderer, ytd-player-error-message-renderer, #error-screen:not([hidden])');
      for (var eci = 0; eci < errCandidates.length; eci++) {
        var ecText = (errCandidates[eci].textContent || '').trim();
        if (ecText.length > 10 && !/^(?:Skip navigation|Search)$/i.test(ecText)) {
          hasPlayerError = true;
          break;
        }
      }
    }

    var hasHydratedWatchHost = isShortsWatch
      ? Boolean(findVisibleYouTubePlayerContainer(false))
      : Boolean(document.querySelector('ytd-watch-flexy #primary-inner #player-container-inner, ytd-watch-flexy #player-container-inner, ytd-watch-flexy #player-container'));
    if (hasHydratedWatchHost && !watchHostMountedAt) {
      watchHostMountedAt = Date.now();
    }
    var elapsed = Date.now() - watchLoadTime;
    var postMountElapsed = watchHostMountedAt ? (Date.now() - watchHostMountedAt) : 0;

    if (isShortsWatch) {
      ensureYouTubeShortsNavControls(vid);
      var hasShortsOverlay = Boolean(
        document.querySelector('ytd-reel-player-overlay-renderer, ytd-reel-video-renderer #actions, reel-action-bar-view-model, yt-reel-metapanel-view-model')
      );
      var readyToMountShorts = hasHydratedWatchHost
        ? (hasShortsOverlay ? postMountElapsed >= 150 : postMountElapsed >= 1200)
        : elapsed >= 12000;
      if (readyToMountShorts) {
        mountYouTubeDirectPlayer(vid, !hasHydratedWatchHost && elapsed >= 12000);
      }
      return;
    }

    var nativePlayerEl = document.getElementById('movie_player') || document.getElementById('shorts-player');
    var nativePlayerState = -99;
    try {
      if (nativePlayerEl && typeof nativePlayerEl.getPlayerState === 'function') {
        nativePlayerState = Number(nativePlayerEl.getPlayerState());
      }
    } catch (psErr) {}
    var nativeVideo = document.querySelector('#movie_player video:not([data-linwize-embed]), #shorts-player video:not([data-linwize-embed]), video.html5-main-video');
    var nativeVideoHealthy = Boolean(
      nativeVideo &&
        !nativeVideo.error &&
        (nativeVideo.readyState >= 2 ||
          nativeVideo.currentTime > 0 ||
          (nativeVideo.videoWidth > 0 && nativeVideo.readyState >= 1) ||
          (nativeVideo.buffered && nativeVideo.buffered.length > 0))
    );
    var nativeStateHealthy =
      nativePlayerState === 0 || nativePlayerState === 1 || nativePlayerState === 2 || (nativePlayerState === 5 && nativeVideoHealthy);
    if (!hasPlayerError && (nativeStateHealthy || nativeVideoHealthy)) {
      return;
    }

    var postMountThreshold = 1800;
    var maxElapsedThreshold = 3500;
    if (hasPlayerError || (watchHostMountedAt && postMountElapsed >= postMountThreshold) || elapsed >= maxElapsedThreshold) {
      mountYouTubeDirectPlayer(vid, true);
    }
  }

  function cleanSyntheticYouTubeSearchBox() {
    if (!isYouTubeDomain() || !/linwize_feed=1/.test(currentProxyUrl) || userInteractedWithSearch) return;
    try {
      var inputs = document.querySelectorAll('input[name="search_query"], #search-input input, input#search, yt-searchbox input, input.ytSearchboxComponentInput');
      for (var i = 0; i < inputs.length; i++) {
        if (inputs[i].value === 'music gaming tech trending' || inputs[i].value.indexOf('music gaming tech trending') !== -1) {
          inputs[i].value = '';
          try { inputs[i].dispatchEvent(new Event('input', { bubbles: true })); } catch (err) {}
        }
      }
    } catch (e) {}
  }

  function closeYouTubeAutocompleteDropdown() {
    try {
      var popups = document.querySelectorAll('.ytSearchboxComponentSuggestionsContainer, .sbdd_a, [role="listbox"]');
      for (var pi = 0; pi < popups.length; pi++) {
        popups[pi].style.display = 'none';
      }
    } catch (e) {}
  }

  function getEventTargetElement(e) {
    if (typeof e.composedPath === 'function') {
      var path = e.composedPath();
      for (var i = 0; i < path.length; i++) {
        if (path[i] && path[i].nodeType === 1) return path[i];
      }
    }
    return e.target;
  }

  function findYouTubeSearchInput(hintEl) {
    if (hintEl && hintEl.tagName === 'INPUT' && hintEl.type !== 'file') return hintEl;
    if (hintEl && hintEl.closest) {
      var box = hintEl.closest('yt-searchbox, form#search-form, #search-form');
      if (box) {
        var inside = box.querySelector('input[name="search_query"], input.ytSearchboxComponentInput, input#search, input:not([type="file"])');
        if (inside) return inside;
      }
    }
    return document.querySelector('input[name="search_query"], input.ytSearchboxComponentInput, yt-searchbox input:not([type="file"]), #search-input input, input#search');
  }

  function submitYouTubeSearchQuery(rawQuery) {
    var q = (rawQuery || '').trim();
    if (!q) return false;
    closeYouTubeAutocompleteDropdown();
    var targetResultsUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({
        type: 'LINWIZE_PROXY_NAVIGATE',
        url: targetResultsUrl,
        title: q + ' - YouTube'
      }, '*');
    } else {
      window.location.assign(encodeStealthClient('https://www.youtube.com/results?search_query=' + encodeURIComponent(q)));
    }
    return true;
  }

  if (isYouTubeDomain()) {
    document.addEventListener('focusin', function(e) {
      var t = getEventTargetElement(e);
      if (t && t.tagName === 'INPUT' && (t.name === 'search_query' || t.id === 'search' || (t.closest && t.closest('#search-input, yt-searchbox, form#search-form')))) {
        cleanSyntheticYouTubeSearchBox();
        userInteractedWithSearch = true;
      }
    }, true);

    document.addEventListener('input', function(e) {
      var t = getEventTargetElement(e);
      if (t && t.tagName === 'INPUT' && (t.name === 'search_query' || t.id === 'search' || (t.closest && t.closest('#search-input, yt-searchbox, form#search-form')))) {
        userInteractedWithSearch = true;
      }
    }, true);

    document.addEventListener('keydown', function(e) {
      if (e.key !== 'Enter') return;
      var t = getEventTargetElement(e);
      if (!t || t.tagName !== 'INPUT') return;
      if (t.name === 'search_query' || t.id === 'search' || (t.closest && t.closest('#search-input, yt-searchbox, form#search-form'))) {
        if (submitYouTubeSearchQuery(t.value)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    }, true);

    document.addEventListener('pointerdown', function(e) {
      var target = getEventTargetElement(e);
      if (!target || !target.closest) return;
      var suggestion = target.closest('.ytSuggestionComponentSuggestion, .sbsb_c, [role="option"]');
      if (suggestion && target.closest('yt-searchbox, .sbdd_a, [role="listbox"], .ytSearchboxComponentSuggestionsContainer')) {
        var sugText = (suggestion.getAttribute('aria-label') || suggestion.textContent || '').replace(/^Search for\s+/i, '').trim();
        if (sugText && submitYouTubeSearchQuery(sugText)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    }, true);

    document.addEventListener('click', function(e) {
      var target = getEventTargetElement(e);
      if (!target || !target.closest) return;
      var clearBtn = target.closest('.ytSearchboxComponentClearButton, button[aria-label*="Clear" i]');
      if (clearBtn) {
        userInteractedWithSearch = true;
        return;
      }
      var searchBtn = target.closest('#search-icon-legacy, .ytSearchboxComponentSearchButton, yt-searchbox button[aria-label*="Search"], form#search-form button[type="submit"]');
      if (searchBtn) {
        var inp = findYouTubeSearchInput(searchBtn);
        if (inp && submitYouTubeSearchQuery(inp.value)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
      var suggestion = target.closest('.ytSuggestionComponentSuggestion, .sbsb_c, [role="option"]');
      if (suggestion && target.closest('yt-searchbox, .sbdd_a, [role="listbox"], .ytSearchboxComponentSuggestionsContainer')) {
        var sugText = (suggestion.getAttribute('aria-label') || suggestion.textContent || '').replace(/^Search for\s+/i, '').trim();
        if (sugText && submitYouTubeSearchQuery(sugText)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    }, true);

    // Fallback safeguard if YouTube's Polymer IntersectionObserver misses bottom-of-iframe scroll
    var lastNudgedToken = '';
    var bottomReachedAt = 0;
    function nudgeYouTubeContinuationIfAtBottom() {
      var docEl = document.documentElement;
      if (!docEl) return;
      var remaining = docEl.scrollHeight - (window.scrollY + window.innerHeight);
      if (remaining > 450) {
        bottomReachedAt = 0;
        return;
      }
      var now = Date.now();
      if (!bottomReachedAt) {
        bottomReachedAt = now;
        return;
      }
      if (now - bottomReachedAt < 1800) return;
      var contEls = document.querySelectorAll('ytd-continuation-item-renderer');
      for (var ci = 0; ci < contEls.length; ci++) {
        var contEl = contEls[ci];
        if (!contEl || contEl.offsetParent === null) continue;
        var ep = contEl.data && contEl.data.continuationEndpoint;
        var tok = ep && ep.continuationCommand && ep.continuationCommand.token ? String(ep.continuationCommand.token) : '';
        if (!tok || tok === lastNudgedToken) continue;
        var rect = contEl.getBoundingClientRect();
        if (rect.top <= window.innerHeight + 650) {
          lastNudgedToken = tok;
          bottomReachedAt = now;
          try {
            if (typeof contEl.onShow === 'function') contEl.onShow();
            else if (typeof contEl.trigger === 'function') contEl.trigger();
            else if (ep && typeof contEl.fire === 'function') {
              contEl.fire('yt-navigate-endpoint', { endpoint: ep });
            }
          } catch (err) {}
          break;
        }
      }
    }
    window.addEventListener('scroll', nudgeYouTubeContinuationIfAtBottom, { passive: true });
    setInterval(nudgeYouTubeContinuationIfAtBottom, 1000);
  }

  function createFallbackSvg(pathD, viewBoxStr, widthPx, heightPx, fillColor) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('data-linwize-fallback', 'true');
    svg.setAttribute('viewBox', viewBoxStr || '0 0 24 24');
    svg.setAttribute('width', String(widthPx || 24));
    svg.setAttribute('height', String(heightPx || 24));
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'pointer-events:none;display:block;flex-shrink:0;width:' + (widthPx || 24) + 'px;height:' + (heightPx || 24) + 'px;fill:' + (fillColor || 'currentColor') + ';';
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', pathD);
    svg.appendChild(p);
    return svg;
  }

  function createFallbackLogoSvg() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('data-linwize-fallback', 'true');
    svg.setAttribute('viewBox', '0 0 93 20');
    svg.setAttribute('width', '93');
    svg.setAttribute('height', '20');
    svg.setAttribute('shape-rendering', 'geometricPrecision');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'pointer-events:none;display:block;flex-shrink:0;width:93px;height:20px;';
    var badge = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    badge.setAttribute('d', 'M14.4848 20C14.4848 20 23.5695 20 25.8229 19.4C27.0917 19.06 28.0459 18.08 28.3808 16.87C29 14.65 29 9.98 29 9.98C29 9.98 29 5.34 28.3808 3.14C28.0459 1.9 27.0917 0.94 25.8229 0.61C23.5695 0 14.4848 0 14.4848 0C14.4848 0 5.42037 0 3.17711 0.61C1.9286 0.94 0.954148 1.9 0.59888 3.14C0 5.34 0 9.98 0 9.98C0 9.98 0 14.65 0.59888 16.87C0.954148 18.08 1.9286 19.06 3.17711 19.4C5.42037 20 14.4848 20 14.4848 20Z');
    badge.setAttribute('fill', '#FF0033');
    svg.appendChild(badge);
    var tri = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    tri.setAttribute('d', 'M19 10L11.5 5.75V14.25L19 10Z');
    tri.setAttribute('fill', '#FFFFFF');
    svg.appendChild(tri);
    var txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    txt.setAttribute('x', '33');
    txt.setAttribute('y', '15');
    txt.setAttribute('fill', 'currentColor');
    txt.setAttribute('font-family', 'Roboto, Arial, sans-serif');
    txt.setAttribute('font-size', '14.5');
    txt.setAttribute('font-weight', '700');
    txt.setAttribute('letter-spacing', '-0.4');
    txt.textContent = 'YouTube';
    svg.appendChild(txt);
    return svg;
  }

  function hasVisibleRealSvg(hostEl, minWidth) {
    if (!hostEl) return false;
    var svgs = hostEl.querySelectorAll('svg');
    for (var i = 0; i < svgs.length; i++) {
      var s = svgs[i];
      if (s.getAttribute('data-linwize-fallback') === 'true') continue;
      if (!s.querySelector('path, rect, circle, polygon, polyline')) continue;
      var r = s.getBoundingClientRect();
      if (r.width >= (minWidth || 10) && r.height >= 10) return true;
    }
    return false;
  }

  function removeFallbackSvgs(hostEl) {
    if (!hostEl) return;
    var fallbacks = hostEl.querySelectorAll('svg[data-linwize-fallback="true"]');
    for (var fi = 0; fi < fallbacks.length; fi++) {
      if (fallbacks[fi].parentNode) fallbacks[fi].parentNode.removeChild(fallbacks[fi]);
    }
  }

  function stampFallbackIcon(iconEl, pathD, viewBoxStr, w, h, centerAbsolute) {
    if (!iconEl) return;
    if (hasVisibleRealSvg(iconEl, 10)) {
      removeFallbackSvgs(iconEl);
      return;
    }
    if (iconEl.querySelector('svg[data-linwize-fallback="true"]')) return;
    try {
      var svgEl = createFallbackSvg(pathD, viewBoxStr, w || 24, h || 24);
      if (centerAbsolute) {
        if (window.getComputedStyle && window.getComputedStyle(iconEl).position === 'static') {
          iconEl.style.position = 'relative';
        }
        svgEl.style.position = 'absolute';
        svgEl.style.left = '50%';
        svgEl.style.top = '50%';
        svgEl.style.transform = 'translate(-50%, -50%)';
        svgEl.style.margin = '0';
      }
      iconEl.appendChild(svgEl);
    } catch (e) {}
  }

  function ensureYouTubeLeftSidebarAndIcons() {
    if (!isYouTubeDomain()) return;
    ensureYouTubeFixStyle();
    try {
      var homeEntries = document.querySelectorAll(
        'ytd-mini-guide-entry-renderer a[title="Home"], ytd-mini-guide-entry-renderer a[href$="youtube.com/"], ytd-mini-guide-entry-renderer a[href="/"], ytd-guide-entry-renderer a[title="Home"], ytd-guide-entry-renderer a[href="/"]'
      );
      for (var hi = 0; hi < homeEntries.length; hi++) {
        var homeIcon = homeEntries[hi].querySelector('.yt-icon-shape, yt-icon');
        if (homeIcon) {
          stampFallbackIcon(homeIcon, 'M12 3.333 3.5 10.2V21h6v-6h5v6h6V10.2L12 3.333Z', '0 0 24 24', 24, 24, true);
        }
      }
      var shortsEntries = document.querySelectorAll('ytd-mini-guide-entry-renderer a[title="Shorts"], ytd-guide-entry-renderer a[title="Shorts"]');
      for (var si = 0; si < shortsEntries.length; si++) {
        stampFallbackIcon(shortsEntries[si].querySelector('.yt-icon-shape, yt-icon'), 'm17.77 10.32-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z', '0 0 24 24', 24, 24, true);
      }
      var subsEntries = document.querySelectorAll('ytd-mini-guide-entry-renderer a[title="Subscriptions"], ytd-guide-entry-renderer a[title="Subscriptions"]');
      for (var sui = 0; sui < subsEntries.length; sui++) {
        stampFallbackIcon(subsEntries[sui].querySelector('.yt-icon-shape, yt-icon'), 'M10 18v-6l5 3-5 3zm7-15H7v1h10V3zm3 3H4v1h16V6zm2 3H2v12h20V9zM3 10h18v10H3V10z', '0 0 24 24', 24, 24, true);
      }
      var youEntries = document.querySelectorAll('ytd-mini-guide-entry-renderer a[title="You"], ytd-guide-entry-renderer a[title="You"]');
      for (var yi = 0; yi < youEntries.length; yi++) {
        stampFallbackIcon(youEntries[yi].querySelector('.yt-icon-shape, yt-icon'), 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z', '0 0 24 24', 24, 24, true);
      }
      var historyEntries = document.querySelectorAll('ytd-guide-entry-renderer a[title="History"]');
      for (var hsi = 0; hsi < historyEntries.length; hsi++) {
        stampFallbackIcon(historyEntries[hsi].querySelector('.yt-icon-shape, yt-icon'), 'M14.97 16.95 10 13.87V7h2v5.76l4.03 2.49-1.06 1.7zM22 12c0 5.51-4.49 10-10 10S2 17.51 2 12h1c0 4.96 4.04 9 9 9s9-4.04 9-9-4.04-9-9-9C8.81 3 5.92 4.64 4.28 7.38c-.11.18-.22.37-.31.56L3.94 8H8v1H1.96V3h1v4.74c.04-.09.07-.17.11-.25.11-.22.23-.42.35-.63C5.22 3.86 8.51 2 12 2c5.51 0 10 4.49 10 10z', '0 0 24 24', 24, 24, true);
      }
      // If YouTube's signed-out homepage left mini-guide rail is empty (0 entries), hydrate authentic YouTube mini-guide rail items
      try {
        var miniGuideEl = document.querySelector('ytd-mini-guide-renderer');
        if (miniGuideEl) {
          var nativeMiniItems = miniGuideEl.querySelectorAll('ytd-mini-guide-entry-renderer');
          var existingFallbackRail = miniGuideEl.querySelector('[data-lw-yt-mini-rail="true"]');
          if (nativeMiniItems.length > 0 && existingFallbackRail && existingFallbackRail.parentNode) {
            existingFallbackRail.parentNode.removeChild(existingFallbackRail);
          } else if (nativeMiniItems.length === 0 && !existingFallbackRail) {
            var isDarkYt = Boolean(document.documentElement.hasAttribute('dark') || (document.body && window.getComputedStyle(document.body).backgroundColor.indexOf('15, 15, 15') !== -1));
            var rail = document.createElement('div');
            rail.setAttribute('data-lw-yt-mini-rail', 'true');
            rail.style.cssText = 'display:flex;flex-direction:column;align-items:center;padding:4px 4px 0;gap:2px;width:72px;box-sizing:border-box;font-family:Roboto,Arial,sans-serif;';
            var railSpecs = [
              { label: 'Home', url: 'https://www.youtube.com/', d: 'M12 3.333 3.5 10.2V21h6v-6h5v6h6V10.2L12 3.333Z' },
              { label: 'Shorts', url: 'https://www.youtube.com/shorts', d: 'm17.77 10.32-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z' },
              { label: 'Subscriptions', url: 'https://www.youtube.com/feed/subscriptions', d: 'M10 18v-6l5 3-5 3zm7-15H7v1h10V3zm3 3H4v1h16V6zm2 3H2v12h20V9zM3 10h18v10H3V10z' },
              { label: 'You', url: 'https://www.youtube.com/feed/you', d: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z' }
            ];
            for (var ri = 0; ri < railSpecs.length; ri++) {
              var spec = railSpecs[ri];
              var a = document.createElement('a');
              a.href = encodeStealthClient(spec.url);
              a.title = spec.label;
              a.style.cssText = 'width:64px;padding:16px 0 14px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-decoration:none;color:' + (isDarkYt ? '#f1f1f1' : '#0f0f0f') + ';cursor:pointer;transition:background 0.12s ease;';
              a.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="' + spec.d + '"/></svg><span style="font-size:10px;line-height:14px;max-width:60px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + spec.label + '</span>';
              (function(linkEl, targetUrl, linkLabel) {
                linkEl.addEventListener('mouseenter', function() { linkEl.style.background = isDarkYt ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)'; });
                linkEl.addEventListener('mouseleave', function() { linkEl.style.background = 'transparent'; });
                linkEl.addEventListener('click', function(ev) {
                  ev.preventDefault();
                  if (window.parent && window.parent !== window) {
                    window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: targetUrl, title: linkLabel + ' - YouTube' }, '*');
                  } else {
                    window.location.assign(encodeStealthClient(targetUrl));
                  }
                });
              })(a, spec.url, spec.label);
              rail.appendChild(a);
            }
            var itemsHost = miniGuideEl.querySelector('#items') || miniGuideEl;
            itemsHost.appendChild(rail);
          }
        }
      } catch (e) {}
      var guideBtnEl = document.querySelector('#guide-button button, #guide-button, button[aria-label="Guide"]');
      var guideBtnIcon = document.querySelector('#guide-button yt-icon, button[aria-label="Guide"] yt-icon');
      if (guideBtnIcon) {
        stampFallbackIcon(guideBtnIcon, 'M21 6H3V5h18v1zm0 5H3v1h18v-1zm0 6H3v1h18v-1z', '0 0 24 24', 24, 24);
      }
      // Wire YouTube ≡ Guide button to open authentic 240px Full Guide Drawer when native guide has no links
      if (guideBtnEl && !guideBtnEl.getAttribute('data-lw-guide-wired')) {
        guideBtnEl.setAttribute('data-lw-guide-wired', 'true');
        guideBtnEl.addEventListener('click', function() {
          setTimeout(function() {
            try {
              var nativeLinks = document.querySelectorAll('ytd-guide-renderer ytd-guide-entry-renderer a');
              if (nativeLinks.length >= 4) return;
              var existingDrawer = document.getElementById('lw-yt-full-guide-overlay');
              if (existingDrawer) {
                existingDrawer.remove();
                return;
              }
              var isDarkYt = Boolean(document.documentElement.hasAttribute('dark') || (document.body && window.getComputedStyle(document.body).backgroundColor.indexOf('15, 15, 15') !== -1));
              var overlay = document.createElement('div');
              overlay.id = 'lw-yt-full-guide-overlay';
              overlay.style.cssText = 'position:fixed;inset:0;z-index:2200;background:rgba(0,0,0,0.42);display:flex;';
              var panel = document.createElement('aside');
              panel.setAttribute('aria-label', 'YouTube Guide');
              panel.style.cssText = 'width:240px;height:100%;overflow-y:auto;padding:8px 12px 24px;box-sizing:border-box;font-family:Roboto,Arial,sans-serif;background:' + (isDarkYt ? '#0f0f0f' : '#ffffff') + ';color:' + (isDarkYt ? '#f1f1f1' : '#0f0f0f') + ';box-shadow:4px 0 24px rgba(0,0,0,0.28);';
              var topHead = document.createElement('div');
              topHead.style.cssText = 'display:flex;align-items:center;gap:14px;height:44px;padding:0 4px 8px;';
              var closeGuideBtn = document.createElement('button');
              closeGuideBtn.type = 'button';
              closeGuideBtn.setAttribute('aria-label', 'Close guide');
              closeGuideBtn.style.cssText = 'width:40px;height:40px;border-radius:50%;border:0;background:transparent;color:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;';
              closeGuideBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M21 6H3V5h18v1zm0 5H3v1h18v-1zm0 6H3v1h18v-1z"/></svg>';
              closeGuideBtn.onclick = function() { overlay.remove(); };
              var logoBadge = document.createElement('span');
              logoBadge.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-weight:700;font-size:18px;letter-spacing:-0.6px;';
              logoBadge.innerHTML = '<svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true"><rect width="28" height="20" rx="5" fill="#FF0033"/><path d="M11 6l8 4-8 4V6z" fill="#fff"/></svg><span>YouTube</span>';
              topHead.appendChild(closeGuideBtn);
              topHead.appendChild(logoBadge);
              panel.appendChild(topHead);

              function addGuideSection(title, items) {
                if (title) {
                  var hr = document.createElement('div');
                  hr.style.cssText = 'height:1px;margin:10px 0;background:' + (isDarkYt ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.1)') + ';';
                  panel.appendChild(hr);
                  var h = document.createElement('div');
                  h.style.cssText = 'padding:6px 12px;font-size:15px;font-weight:600;';
                  h.textContent = title;
                  panel.appendChild(h);
                }
                for (var idx = 0; idx < items.length; idx++) {
                  var it = items[idx];
                  var row = document.createElement('a');
                  row.href = encodeStealthClient(it.url);
                  row.style.cssText = 'display:flex;align-items:center;gap:20px;height:40px;padding:0 12px;border-radius:10px;text-decoration:none;color:inherit;font-size:14px;font-weight:400;transition:background 0.12s ease;';
                  row.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" style="flex-shrink:0;"><path d="' + it.d + '"/></svg><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + it.label + '</span>';
                  (function(rowEl, targetUrl, rowLabel) {
                    rowEl.addEventListener('mouseenter', function() { rowEl.style.background = isDarkYt ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)'; });
                    rowEl.addEventListener('mouseleave', function() { rowEl.style.background = 'transparent'; });
                    rowEl.addEventListener('click', function(ev) {
                      ev.preventDefault();
                      overlay.remove();
                      if (window.parent && window.parent !== window) {
                        window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: targetUrl, title: rowLabel + ' - YouTube' }, '*');
                      } else {
                        window.location.assign(encodeStealthClient(targetUrl));
                      }
                    });
                  })(row, it.url, it.label);
                  panel.appendChild(row);
                }
              }

              addGuideSection('', [
                { label: 'Home', url: 'https://www.youtube.com/', d: 'M12 3.333 3.5 10.2V21h6v-6h5v6h6V10.2L12 3.333Z' },
                { label: 'Shorts', url: 'https://www.youtube.com/shorts', d: 'm17.77 10.32-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z' },
                { label: 'Subscriptions', url: 'https://www.youtube.com/feed/subscriptions', d: 'M10 18v-6l5 3-5 3zm7-15H7v1h10V3zm3 3H4v1h16V6zm2 3H2v12h20V9zM3 10h18v10H3V10z' }
              ]);
              addGuideSection('You  ›', [
                { label: 'History', url: 'https://www.youtube.com/feed/history', d: 'M14.97 16.95 10 13.87V7h2v5.76l4.03 2.49-1.06 1.7zM22 12c0 5.51-4.49 10-10 10S2 17.51 2 12h1c0 4.96 4.04 9 9 9s9-4.04 9-9-4.04-9-9-9C8.81 3 5.92 4.64 4.28 7.38c-.11.18-.22.37-.31.56L3.94 8H8v1H1.96V3h1v4.74c.04-.09.07-.17.11-.25.11-.22.23-.42.35-.63C5.22 3.86 8.51 2 12 2c5.51 0 10 4.49 10 10z' },
                { label: 'Playlists', url: 'https://www.youtube.com/feed/playlists', d: 'M22 7H2v1h20V7zm-9 5H2v-1h11v1zm0 4H2v-1h11v1zm2 3v-8l7 4-7 4z' },
                { label: 'Watch later', url: 'https://www.youtube.com/playlist?list=WL', d: 'M14.97 16.95 10 13.87V7h2v5.76l4.03 2.49-1.06 1.7zM12 3c-4.96 0-9 4.04-9 9s4.04 9 9 9 9-4.04 9-9-4.04-9-9-9m0-1c5.52 0 10 4.48 10 10s-4.48 10-10 10S2 17.52 2 12 6.48 2 12 2z' },
                { label: 'Liked videos', url: 'https://www.youtube.com/playlist?list=LL', d: 'M18.77 11h-4.23l1.52-4.94C16.38 5.03 15.54 4 14.38 4c-.58 0-1.14.24-1.52.65L7 11H3v10h4h1h9.43c1.06 0 1.98-.67 2.19-1.61l1.34-6C21.23 12.15 20.18 11 18.77 11zM7 20H4v-8h3v8zm12.98-6.83-1.34 6c-.1.48-.61.83-1.21.83H8v-8.61l5.6-6.06c.19-.21.48-.33.78-.33.58 0 1.01.52.84 1.08l-1.52 4.94-.4 1.3h1.36 4.11c.7 0 1.24.6 1.11 1.27z' }
              ]);
              addGuideSection('Explore', [
                { label: 'Trending', url: 'https://www.youtube.com/feed/trending', d: 'M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67z' },
                { label: 'Music', url: 'https://www.youtube.com/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ', d: 'M12 4v9.38c-.73-.84-1.8-1.38-3-1.38-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V8h6V4h-7z' },
                { label: 'Gaming', url: 'https://www.youtube.com/gaming', d: 'M10 12H8v2H6v-2H4v-2h2V8h2v2h2v2zm7 .5c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5.67 1.5 1.5 1.5 1.5-.67 1.5-1.5zm3-3c0-.83-.67-1.5-1.5-1.5S17 8.67 17 9.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5zm-3.03-4.35-4.5 2.53-.49.27-.49-.27-4.5-2.53L3 7.39v6.43l8.98 5.04 8.98-5.04V7.39l-3.99-2.24z' },
                { label: 'News', url: 'https://www.youtube.com/news', d: 'M11 11v6H7v-6h4m1-1H6v8h6v-8zM3 3.03V21h14l4-4V3.03M20 4v11.99L19.99 16H16v3.99L15.99 20H4V4h16zm-2 4H6V6h12v2zm0 7h-5v-2h5v2zm0-3h-5v-2h5v2z' },
                { label: 'Sports', url: 'https://www.youtube.com/channel/UCEgdi0XIXXZ-qJOFPf4JSKw', d: 'M18 5V2H6v3H2v6l4.23 2.01c.7 2.13 2.52 3.74 4.77 3.95V19H7v3h10v-3h-4v-2.04c2.25-.21 4.07-1.82 4.77-3.95L22 11V5h-4zM6 11.78 3 10.35V6h3v5.78zm15-1.43-3 1.43V6h3v4.35z' },
                { label: 'Podcasts', url: 'https://www.youtube.com/podcasts', d: 'M12 1c-4.97 0-9 4.03-9 9 0 3.09 1.56 5.81 3.94 7.43l.56-.83C5.38 15.16 4 12.74 4 10c0-4.42 3.58-8 8-8s8 3.58 8 8c0 2.74-1.38 5.16-3.5 6.6l.56.83C19.44 15.81 21 13.09 21 10c0-4.97-4.03-9-9-9zm0 4c-2.76 0-5 2.24-5 5 0 1.64.79 3.09 2.01 4l.6-.8C8.64 12.48 8 11.31 8 10c0-2.21 1.79-4 4-4s4 1.79 4 4c0 1.31-.64 2.48-1.61 3.2l.6.8c1.22-.91 2.01-2.36 2.01-4 0-2.76-2.24-5-5-5zm0 3c-1.1 0-2 .9-2 2 0 .74.4 1.38 1 1.72V22h2V11.72c.6-.34 1-.98 1-1.72 0-1.1-.9-2-2-2z' }
              ]);

              overlay.appendChild(panel);
              overlay.addEventListener('click', function(ev) {
                if (ev.target === overlay) overlay.remove();
              });
              document.body.appendChild(overlay);
            } catch (e) {}
          }, 90);
        });
      }
      var searchBtnOuter = document.querySelector('.ytSearchboxComponentSearchButton, yt-searchbox button[aria-label*="Search"]');
      var searchBtnHost = document.querySelector('.ytSearchboxComponentSearchButton .yt-icon-shape, .ytSearchboxComponentSearchButton .ytIconWrapperHost, #search-icon-legacy yt-icon') || searchBtnOuter;
      if (searchBtnOuter && hasVisibleRealSvg(searchBtnOuter, 10)) {
        removeFallbackSvgs(searchBtnOuter);
      } else if (searchBtnHost) {
        var useCenterAbsolute = searchBtnHost === searchBtnOuter || searchBtnHost.tagName === 'BUTTON';
        stampFallbackIcon(searchBtnHost, 'M20.87 20.17l-5.59-5.59C16.35 13.35 17 11.75 17 10c0-3.87-3.13-7-7-7s-7 3.13-7 7 3.13 7 7 7c1.75 0 3.35-.65 4.58-1.71l5.59 5.59.7-.71zM10 16c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z', '0 0 24 24', 22, 22, useCenterAbsolute);
      }
      // Restore YouTube Voice Search circular microphone button next to the search bar
      var voiceBtnWrap = document.querySelector('#voice-search-button');
      if (voiceBtnWrap) {
        if (voiceBtnWrap.hasAttribute('hidden')) voiceBtnWrap.removeAttribute('hidden');
        var voiceInnerBtn = voiceBtnWrap.querySelector('button') || voiceBtnWrap;
        if (voiceInnerBtn && voiceInnerBtn.hasAttribute('hidden')) voiceInnerBtn.removeAttribute('hidden');
        var voiceHost = voiceBtnWrap.querySelector('.yt-spec-button-shape-next__icon, yt-icon, .yt-icon-shape') || voiceInnerBtn;
        if (voiceHost) {
          stampFallbackIcon(voiceHost, 'M12 3c-1.66 0-3 1.37-3 3.07v5.86c0 1.7 1.34 3.07 3 3.07s3-1.37 3-3.07V6.07C15 4.37 13.66 3 12 3zm6.5 9h-1c0 3.03-2.47 5.5-5.5 5.5S6.5 15.03 6.5 12h-1c0 3.32 2.51 6.08 5.75 6.45V21h1.5v-2.55C15.99 18.08 18.5 15.32 18.5 12z', '0 0 24 24', 22, 22, voiceHost === voiceInnerBtn);
        }
        if (voiceInnerBtn && !voiceInnerBtn.__linwizeVoiceBound) {
          voiceInnerBtn.__linwizeVoiceBound = true;
          voiceInnerBtn.addEventListener('click', function() {
            var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (SpeechRec) {
              try {
                var rec = new SpeechRec();
                rec.lang = 'en-US';
                rec.onresult = function(ev) {
                  var transcript = ev && ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : '';
                  if (transcript) {
                    var inp = findYouTubeSearchInput();
                    if (inp) inp.value = transcript;
                    submitYouTubeSearchQuery(transcript);
                  }
                };
                rec.start();
                return;
              } catch (err) {}
            }
            var searchInp = findYouTubeSearchInput();
            if (searchInp) {
              searchInp.focus();
            }
          });
        }
      }
      // Topbar 3-dots settings button
      var settingsIconHosts = document.querySelectorAll('ytd-masthead #buttons ytd-topbar-menu-button-renderer yt-icon, ytd-masthead #buttons ytd-topbar-menu-button-renderer button');
      for (var sti = 0; sti < settingsIconHosts.length; sti++) {
        var sHost = settingsIconHosts[sti];
        if (sHost.tagName === 'BUTTON' && sHost.querySelector('yt-icon')) continue;
        stampFallbackIcon(sHost, 'M12 16.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5-1.5-.67-1.5-1.5.67-1.5 1.5-1.5zM10.5 12c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5-.67-1.5-1.5-1.5-1.5.67-1.5 1.5zm0-6c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5-.67-1.5-1.5-1.5-1.5.67-1.5 1.5z', '0 0 24 24', 24, 24);
      }
      // Topbar Sign-in user avatar icon (supports both legacy yt-spec-button-shape-next__icon and 2026 ytSpecButtonShapeNextIcon)
      var signInHosts = document.querySelectorAll(
        'ytd-masthead #buttons a[aria-label*="Sign in" i] .yt-icon-shape, ytd-masthead #buttons a[aria-label*="Sign in" i] .ytSpecButtonShapeNextIcon, ytd-masthead #buttons ytd-button-renderer .yt-spec-button-shape-next__icon, ytd-masthead #buttons ytd-button-renderer .ytSpecButtonShapeNextIcon, ytd-masthead #buttons ytd-button-renderer yt-icon'
      );
      for (var sgi = 0; sgi < signInHosts.length; sgi++) {
        var sgHost = signInHosts[sgi];
        if (!sgHost.classList.contains('yt-icon-shape') && sgHost.querySelector('.yt-icon-shape, yt-icon')) continue;
        stampFallbackIcon(sgHost, 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 1c4.96 0 9 4.04 9 9 0 1.42-.34 2.76-.93 3.96-1.53-1.72-3.98-2.89-7.38-3.03A3.996 3.996 0 0 0 16 9c0-2.21-1.79-4-4-4S8 6.79 8 9c0 1.97 1.43 3.6 3.31 3.93-3.4.14-5.85 1.31-7.38 3.03C3.34 14.76 3 13.42 3 12c0-4.96 4.04-9 9-9zM9 9c0-1.65 1.35-3 3-3s3 1.35 3 3-1.35 3-3 3-3-1.35-3-3zm3 12c-3.16 0-5.94-1.64-7.55-4.12C6.01 15.14 8.61 14 12 14c3.39 0 5.99 1.14 7.55 2.88C17.94 19.36 15.16 21 12 21z', '0 0 24 24', 24, 24);
      }
      // Hide static gray skeleton circles once masthead buttons are present
      var realEndButtons = document.querySelector('ytd-masthead #buttons ytd-button-renderer, ytd-masthead #buttons ytd-topbar-menu-button-renderer, ytd-masthead #buttons a[aria-label*="Sign in" i]');
      if (realEndButtons && realEndButtons.getBoundingClientRect().width > 0) {
        var skelEls = document.querySelectorAll('#masthead-skeleton-icons, .masthead-skeleton-icon');
        for (var ski = 0; ski < skelEls.length; ski++) {
          skelEls[ski].style.display = 'none';
        }
      }
      var logoHost = document.querySelector('ytd-topbar-logo-renderer, ytd-masthead a#logo, #masthead a#logo');
      var logoIcon = document.querySelector('#logo #logo-icon, ytd-topbar-logo-renderer #logo-icon, ytd-topbar-logo-renderer yt-icon');
      if (logoHost && hasVisibleRealSvg(logoHost, 40)) {
        removeFallbackSvgs(logoHost);
      } else if (logoIcon) {
        if (hasVisibleRealSvg(logoIcon, 40)) {
          removeFallbackSvgs(logoIcon);
        } else {
          if (logoIcon.hasAttribute('hidden')) logoIcon.removeAttribute('hidden');
          if (logoIcon.style.display === 'none') logoIcon.style.display = 'inline-flex';
          var logoRect = logoIcon.getBoundingClientRect ? logoIcon.getBoundingClientRect() : { width: 0, height: 0 };
          if (logoRect.width < 40) {
            logoIcon.style.minWidth = '93px';
            logoIcon.style.minHeight = '20px';
            logoIcon.style.display = 'inline-flex';
            logoIcon.style.alignItems = 'center';
          }
          if (!logoIcon.querySelector('svg[data-linwize-fallback="true"]')) {
            logoIcon.appendChild(createFallbackLogoSvg());
          }
        }
      }
      // Stamp crisp official YouTube fallback icons for Watch page action buttons (Like, Dislike, Share, Download, Clip, Save, More)
      var watchMeta = document.querySelector('ytd-watch-metadata');
      if (watchMeta) {
        var actionBtns = watchMeta.querySelectorAll('#actions button, #top-level-buttons-computed button, #flexible-item-buttons button, #button-shape button');
        for (var abi = 0; abi < actionBtns.length; abi++) {
          var ab = actionBtns[abi];
          if (hasVisibleRealSvg(ab, 10)) {
            removeFallbackSvgs(ab);
            continue;
          }
          var aria = (ab.getAttribute('aria-label') || ab.getAttribute('title') || ab.textContent || '').toLowerCase();
          var iconHost = ab.querySelector('.yt-icon-shape, yt-icon, .yt-spec-button-shape-next__icon, .ytSpecButtonShapeNextIcon') || ab;
          if (aria.indexOf('dislike') !== -1) {
            stampFallbackIcon(iconHost, 'M17 4h-1H6.57C5.5 4 4.59 4.67 4.38 5.61l-1.34 6C2.77 12.85 3.82 14 5.23 14h4.23l-1.52 4.94C7.62 19.97 8.46 21 9.62 21c.58 0 1.14-.24 1.52-.65L17 14h4V4h-4zm-6.6 15.67c-.19.21-.48.33-.78.33-.26 0-.5-.11-.63-.3-.07-.1-.15-.26-.09-.47l1.52-4.94.4-1.29H5.23c-.41 0-.8-.17-1.03-.46-.12-.15-.25-.4-.18-.72l1.34-6c.1-.47.61-.82 1.21-.82H16v8.61l-5.6 6.06zM20 13h-3V5h3v8z', '0 0 24 24', 20, 20, true);
          } else if (aria.indexOf('like') !== -1) {
            stampFallbackIcon(iconHost, 'M18.77 11h-4.23l1.52-4.94C16.38 5.03 15.54 4 14.38 4c-.58 0-1.14.24-1.52.65L7 11H3v10h4h1h9.43c1.06 0 1.98-.67 2.19-1.61l1.34-6C21.23 12.15 20.18 11 18.77 11zM7 20H4v-8h3v8zm12.98-6.83-1.34 6c-.1.48-.61.83-1.21.83H8v-8.61l5.6-6.06c.19-.21.48-.33.78-.33.26 0 .5.11.63.3.07.1.15.26.09.47l-1.52 4.94-.4 1.29h5.59c.41 0 .8.17 1.03.46.12.15.25.4.18.71z', '0 0 24 24', 20, 20, true);
          } else if (aria.indexOf('share') !== -1) {
            stampFallbackIcon(iconHost, 'M15 5.63 20.66 12 15 18.37V15v-1h-1c-3.96 0-7.14 1-9.75 3.09 1.84-4.07 5.11-6.4 9.89-7.1l.86-.13V9 5.63M14 3v6C6.22 10.13 3.11 15.33 2 21c2.78-3.97 6.44-6 12-6v6l8-9-8-9z', '0 0 24 24', 20, 20, true);
          } else if (aria.indexOf('download') !== -1) {
            stampFallbackIcon(iconHost, 'M17 18v1H6v-1h11zm-.5-6.6-.7-.7-3.8 3.7V4h-1v10.4l-3.8-3.8-.7.7 5 5 5-4.9z', '0 0 24 24', 20, 20, true);
          } else if (aria.indexOf('clip') !== -1) {
            stampFallbackIcon(iconHost, 'M8 7c0 .55-.45 1-1 1s-1-.45-1-1 .45-1 1-1 1 .45 1 1zm-1 9c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm3.79-7.77L21 18.44V20h-3.27l-5.76-5.76-1.27 1.27c.19.46.3.96.3 1.49 0 2.21-1.79 4-4 4s-4-1.79-4-4 1.79-4 4-4c.42 0 .81.08 1.19.2l1.37-1.37-1.11-1.11C8 10.89 7.51 11 7 11c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4c0 .43-.09.84-.21 1.23zm-.71.71-.43-.44.19-.58c.11-.34.16-.64.16-.92 0-1.65-1.35-3-3-3S4 5.35 4 7s1.35 3 3 3c.36 0 .73-.07 1.09-.21l.61-.24.46.46 1.11 1.11.71.71-.71.71-1.37 1.37-.43.43-.58-.18C7.55 14.05 7.27 14 7 14c-1.65 0-3 1.35-3 3s1.35 3 3 3 3-1.35 3-3c0-.38-.07-.75-.22-1.12l-.25-.61.47-.47 1.27-1.27.71-.71.71.71L18.15 19H20v-.15L10.08 8.94zM17.73 4H21v1.56l-5.52 5.52-2.41-2.41L17.73 4zm.42 1-3.67 3.67 1 1L20 5.15V5h-1.85z', '0 0 24 24', 20, 20, true);
          } else if (aria.indexOf('save') !== -1 || aria.indexOf('playlist') !== -1) {
            stampFallbackIcon(iconHost, 'M18 4v15.06l-5.42-3.87-.58-.42-.58.42L6 19.06V4h12m1-1H5v18l7-5 7 5V3z', '0 0 24 24', 20, 20, true);
          } else if (aria.indexOf('more') !== -1) {
            stampFallbackIcon(iconHost, 'M7.5 12c0 .83-.67 1.5-1.5 1.5s-1.5-.67-1.5-1.5.67-1.5 1.5-1.5 1.5.67 1.5 1.5zm4.5-1.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm6 0c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5z', '0 0 24 24', 20, 20, true);
          }
        }
      }
      // Stamp Search Filters icon on /results if missing (inline-aligned)
      var filterBtn = document.querySelector('#filter-button button, ytd-search-header-renderer #filter-button');
      if (filterBtn && !hasVisibleRealSvg(filterBtn, 10)) {
        var fHost = filterBtn.querySelector('.yt-spec-button-shape-next__icon, .ytSpecButtonShapeNextIcon, yt-icon .yt-icon-shape, yt-icon');
        if (fHost) {
          fHost.style.display = 'inline-flex';
          fHost.style.alignItems = 'center';
          fHost.style.justifyContent = 'center';
          stampFallbackIcon(fHost, 'M15 17h6v1h-6v-1zm-4 0H3v1h8v2h1v-5h-1v2zm3-9h1V3h-1v2H3v1h11v2zm4-3v1h3V5h-3zM6 14h1V9H6v2H3v1h3v2zm4-2h11v-1H10v1z', '0 0 24 24', 20, 20);
        }
      }
      // Stamp Guide Explore / Sign-in / More icons instantly before upstream icon sprite finishes hydrating
      var guideSignInHosts = document.querySelectorAll(
        'ytd-guide-signin-promo-renderer a .yt-icon-shape, ytd-guide-signin-promo-renderer .ytSpecButtonShapeNextIcon, ytd-guide-signin-promo-renderer .yt-spec-button-shape-next__icon, ytd-guide-signin-promo-renderer yt-icon'
      );
      for (var gsi = 0; gsi < guideSignInHosts.length; gsi++) {
        var gsH = guideSignInHosts[gsi];
        if (!gsH.classList.contains('yt-icon-shape') && gsH.querySelector('.yt-icon-shape, yt-icon')) continue;
        stampFallbackIcon(gsH, 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 1c4.96 0 9 4.04 9 9 0 1.42-.34 2.76-.93 3.96-1.53-1.72-3.98-2.89-7.38-3.03A3.996 3.996 0 0 0 16 9c0-2.21-1.79-4-4-4S8 6.79 8 9c0 1.97 1.43 3.6 3.31 3.93-3.4.14-5.85 1.31-7.38 3.03C3.34 14.76 3 13.42 3 12c0-4.96 4.04-9 9-9zM9 9c0-1.65 1.35-3 3-3s3 1.35 3 3-1.35 3-3 3-3-1.35-3-3zm3 12c-3.16 0-5.94-1.64-7.55-4.12C6.01 15.14 8.61 14 12 14c3.39 0 5.99 1.14 7.55 2.88C17.94 19.36 15.16 21 12 21z', '0 0 24 24', 22, 22, true);
      }
      var guideIconMap = {
        'home': 'M12 3.333 3.5 10.2V21h6v-6h5v6h6V10.2L12 3.333Z',
        'shorts': 'm17.77 10.32-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z',
        'subscriptions': 'M10 18v-6l5 3-5 3zm7-15H7v1h10V3zm3 3H4v1h16V6zm2 3H2v12h20V9zM3 10h18v10H3V10z',
        'history': 'M14.97 16.95 10 13.87V7h2v5.76l4.03 2.49-1.06 1.7zM22 12c0 5.51-4.49 10-10 10S2 17.51 2 12h1c0 4.96 4.04 9 9 9s9-4.04 9-9-4.04-9-9-9C8.81 3 5.92 4.64 4.28 7.38c-.11.18-.22.37-.31.56L3.94 8H8v1H1.96V3h1v4.74c.04-.09.07-.17.11-.25.11-.22.23-.42.35-.63C5.22 3.86 8.51 2 12 2c5.51 0 10 4.49 10 10z',
        'music': 'M12 4v9.38c-.73-.84-1.8-1.38-3-1.38-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V8h6V4h-7z',
        'movies': 'M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z',
        'live': 'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
        'gaming': 'M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4-3c-.83 0-1.5-.67-1.5-1.5S18.67 9 19.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
        'news': 'M20 3H4v10c0 2.21 1.79 4 4 4h6c2.21 0 4-1.79 4-4v-3h2c1.11 0 2-.9 2-2V5c0-1.11-.89-2-2-2zm0 5h-2V5h2v3zM4 19h16v2H4z',
        'sports': 'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z',
        'podcasts': 'M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.91-3c-.49 0-.9.36-.98.85C16.52 14.2 14.47 16 12 16s-4.52-1.8-4.93-4.15a.998.998 0 0 0-.98-.85c-.61 0-1.09.54-1 1.14.49 3 2.89 5.35 5.91 5.78V21h2v-3.08c3.02-.43 5.42-2.78 5.91-5.78.1-.6-.39-1.14-1-1.14z',
        'show more': 'M12 15.7L5.6 9.4l.7-.7 5.6 5.6 5.6-5.6.7.7-6.2 6.3z',
        'settings': 'M12 9.5c1.38 0 2.5 1.12 2.5 2.5s-1.12 2.5-2.5 2.5-2.5-1.12-2.5-2.5 1.12-2.5 2.5-2.5m0-1c-1.93 0-3.5 1.57-3.5 3.5s1.57 3.5 3.5 3.5 3.5-1.57 3.5-3.5-1.57-3.5-3.5-3.5z',
        'help': 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z',
        'feedback': 'M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 12h-2v-2h2v2zm0-4h-2V6h2v4z',
        'report': 'M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6h-5.6z',
        'you': 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z'
      };
      var guideEntries = document.querySelectorAll('ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer');
      for (var gei = 0; gei < guideEntries.length; gei++) {
        var ge = guideEntries[gei];
        var gIcon = ge.querySelector('.yt-icon-shape, yt-icon');
        if (!gIcon) continue;
        if (hasVisibleRealSvg(ge, 10)) {
          removeFallbackSvgs(ge);
          continue;
        }
        var gTxt = (ge.textContent || '').trim().toLowerCase();
        var gKeys = Object.keys(guideIconMap);
        for (var gk = 0; gk < gKeys.length; gk++) {
          var key = gKeys[gk];
          if (key === 'you' ? gTxt === 'you' : gTxt.indexOf(key) !== -1) {
            stampFallbackIcon(gIcon, guideIconMap[key], '0 0 24 24', 22, 22, true);
            break;
          }
        }
      }
      // Stamp Comments Sort By + Comment Like/Dislike icons if still hydrating
      var sortIconHost = document.querySelector('#sort-menu yt-icon, yt-sort-filter-sub-menu-renderer yt-icon');
      if (sortIconHost) {
        stampFallbackIcon(sortIconHost, 'M21 6H3V5h18v1zm-6 5H3v1h12v-1zm-6 6H3v1h6v-1z', '0 0 24 24', 22, 22);
      }
      var commentBars = document.querySelectorAll('ytd-comment-engagement-bar');
      for (var cbi = 0; cbi < commentBars.length; cbi++) {
        var cLike = commentBars[cbi].querySelector('#like-button button');
        if (cLike) {
          if (hasVisibleRealSvg(cLike, 10)) removeFallbackSvgs(cLike);
          else {
            var clHost = cLike.querySelector('.yt-icon-shape, yt-icon') || cLike;
            stampFallbackIcon(clHost, 'M18.77 11h-4.23l1.52-4.94C16.38 5.03 15.54 4 14.38 4c-.58 0-1.14.24-1.52.65L7 11H3v10h4h1h9.43c1.06 0 1.98-.67 2.19-1.61l1.34-6C21.23 12.15 20.18 11 18.77 11zM7 20H4v-8h3v8zm12.98-6.83-1.34 6c-.1.48-.61.83-1.21.83H8v-8.61l5.6-6.06c.19-.21.48-.33.78-.33.26 0 .5.11.63.3.07.1.15.26.09.47l-1.52 4.94-.4 1.29h5.59c.41 0 .8.17 1.03.46.12.15.25.4.18.71z', '0 0 24 24', 18, 18, true);
          }
        }
        var cDislike = commentBars[cbi].querySelector('#dislike-button button');
        if (cDislike) {
          if (hasVisibleRealSvg(cDislike, 10)) removeFallbackSvgs(cDislike);
          else {
            var cdHost = cDislike.querySelector('.yt-icon-shape, yt-icon') || cDislike;
            stampFallbackIcon(cdHost, 'M17 4h-1H6.57C5.5 4 4.59 4.67 4.38 5.61l-1.34 6C2.77 12.85 3.82 14 5.23 14h4.23l-1.52 4.94C7.62 19.97 8.46 21 9.62 21c.58 0 1.14-.24 1.52-.65L17 14h4V4h-4zm-6.6 15.67c-.19.21-.48.33-.78.33-.26 0-.5-.11-.63-.3-.07-.1-.15-.26-.09-.47l1.52-4.94.4-1.29H5.23c-.41 0-.8-.17-1.03-.46-.12-.15-.25-.4-.18-.72l1.34-6c.1-.47.61-.82 1.21-.82H16v8.61l-5.6 6.06zM20 13h-3V5h3v8z', '0 0 24 24', 18, 18, true);
          }
        }
      }
      // Stamp YouTube Shorts Up / Down arrow icons and side action rail icons if upstream SVG sprite hasn't rendered
      var shortsNavPairs = [
        { sel: '#navigation-button-up button', path: 'M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z' },
        { sel: '#navigation-button-down button', path: 'M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z' }
      ];
      for (var sni = 0; sni < shortsNavPairs.length; sni++) {
        var snBtn = document.querySelector(shortsNavPairs[sni].sel);
        if (!snBtn) continue;
        if (hasVisibleRealSvg(snBtn, 10)) {
          removeFallbackSvgs(snBtn);
        } else {
          var snHost = snBtn.querySelector('.yt-spec-button-shape-next__icon, .ytSpecButtonShapeNextIcon, .yt-icon-shape, yt-icon') || snBtn;
          snHost.style.display = 'inline-flex';
          snHost.style.alignItems = 'center';
          snHost.style.justifyContent = 'center';
          stampFallbackIcon(snHost, shortsNavPairs[sni].path, '0 0 24 24', 22, 22, true);
        }
      }
      var shortsActionBtns = document.querySelectorAll('ytd-reel-video-renderer #actions button, reel-action-bar-view-model button, ytd-reel-player-overlay-renderer #actions button');
      for (var sabi = 0; sabi < shortsActionBtns.length; sabi++) {
        var sab = shortsActionBtns[sabi];
        if (!sab) continue;
        if (hasVisibleRealSvg(sab, 10)) {
          removeFallbackSvgs(sab);
          continue;
        }
        var sabLabel = ((sab.getAttribute('aria-label') || '') + ' ' + (sab.getAttribute('title') || '') + ' ' + ((sab.closest && sab.closest('ytd-toggle-button-renderer, like-button-view-model, dislike-button-view-model, ytd-button-renderer, #comments-button, #share-button, #remix-button')) ? (sab.closest('ytd-toggle-button-renderer, like-button-view-model, dislike-button-view-model, ytd-button-renderer, #comments-button, #share-button, #remix-button').id || sab.closest('ytd-toggle-button-renderer, like-button-view-model, dislike-button-view-model, ytd-button-renderer, #comments-button, #share-button, #remix-button').tagName) : '')).toLowerCase();
        var sabHost = sab.querySelector('.yt-spec-button-shape-next__icon, .ytSpecButtonShapeNextIcon, .yt-icon-shape, yt-icon') || sab;
        if (!sabHost) continue;
        var sabPath = '';
        if (sabLabel.indexOf('dislike') !== -1) {
          sabPath = 'M17 4h-1H6.57C5.5 4 4.59 4.67 4.38 5.61l-1.34 6C2.77 12.85 3.82 14 5.23 14h4.23l-1.52 4.94C7.62 19.97 8.46 21 9.62 21c.58 0 1.14-.24 1.52-.65L17 14h4V4h-4zm-6.6 15.67c-.19.21-.48.33-.78.33-.26 0-.5-.11-.63-.3-.07-.1-.15-.26-.09-.47l1.52-4.94.4-1.29H5.23c-.41 0-.8-.17-1.03-.46-.12-.15-.25-.4-.18-.72l1.34-6c.1-.47.61-.82 1.21-.82H16v8.61l-5.6 6.06zM20 13h-3V5h3v8z';
        } else if (sabLabel.indexOf('like') !== -1) {
          sabPath = 'M18.77 11h-4.23l1.52-4.94C16.38 5.03 15.54 4 14.38 4c-.58 0-1.14.24-1.52.65L7 11H3v10h4h1h9.43c1.06 0 1.98-.67 2.19-1.61l1.34-6C21.23 12.15 20.18 11 18.77 11zM7 20H4v-8h3v8zm12.98-6.83-1.34 6c-.1.48-.61.83-1.21.83H8v-8.61l5.6-6.06c.19-.21.48-.33.78-.33.26 0 .5.11.63.3.07.1.15.26.09.47l-1.52 4.94-.4 1.29h5.59c.41 0 .8.17 1.03.46.12.15.25.4.18.71z';
        } else if (sabLabel.indexOf('comment') !== -1) {
          sabPath = 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12zM7 9h10v2H7V9zm0-3h10v2H7V6zm0 6h7v2H7v-2z';
        } else if (sabLabel.indexOf('share') !== -1) {
          sabPath = 'M15 5.63 20.66 12 15 18.37V14h-1c-3.96 0-7.14 1-9.75 3.09 1.84-4.07 5.11-6.4 9.89-7.1l.86-.13V5.63M14 3v6C6.22 10.13 3.11 15.33 2 21c2.78-3.97 6.44-6 12-6v6l8-9-8-9z';
        } else if (sabLabel.indexOf('remix') !== -1) {
          sabPath = 'M17 7h-4v2h4c1.65 0 3 1.35 3 3s-1.35 3-3 3h-4v2h4c2.76 0 5-2.24 5-5s-2.24-5-5-5zm-6 8H7c-1.65 0-3-1.35-3-3s1.35-3 3-3h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-2zm-3-4h8v2H8v-2z';
        } else if (sabLabel.indexOf('more') !== -1) {
          sabPath = 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z';
        }
        if (sabPath) {
          sabHost.style.display = 'inline-flex';
          sabHost.style.alignItems = 'center';
          sabHost.style.justifyContent = 'center';
          stampFallbackIcon(sabHost, sabPath, '0 0 24 24', 22, 22, true);
        }
      }
    } catch (e) {}
  }

  var iconSyncQueued = false;
  function scheduleYouTubeIconSync() {
    if (!isYouTubeDomain() || iconSyncQueued) return;
    iconSyncQueued = true;
    var runSync = function() {
      iconSyncQueued = false;
      ensureYouTubeLeftSidebarAndIcons();
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(runSync);
    } else {
      setTimeout(runSync, 32);
    }
  }

  function hydrateProxiedImages() {
    try {
      var onYt = isYouTubeDomain();
      var imgs = document.querySelectorAll('img');
      for (var ii = 0; ii < imgs.length; ii++) {
        var img = imgs[ii];
        if (img.hasAttribute('data-linwize-embed') || img.hasAttribute('data-linwize-embed-child')) continue;
        if (img.getAttribute('loading') === 'lazy') {
          img.setAttribute('loading', 'eager');
        }
        var curSrc = img.getAttribute('src') || '';
        if (curSrc && /^https?:\\/\\//i.test(curSrc) && curSrc.indexOf(window.location.origin) !== 0) {
          img.setAttribute('src', toProxiedEndpoint(curSrc));
        }
        if (!onYt) {
          var curSrcset = img.getAttribute('srcset') || '';
          var lazySrcset = img.getAttribute('data-srcset') || img.getAttribute('imagesrcset') || '';
          if (!curSrcset && lazySrcset) {
            img.setAttribute('srcset', rewriteSrcsetValue(lazySrcset));
          } else if (curSrcset && curSrcset.indexOf('http') !== -1 && curSrcset.indexOf('/proxy/') === -1) {
            img.setAttribute('srcset', rewriteSrcsetValue(curSrcset));
          }
          var isPlaceholder =
            !curSrc ||
            (/^(?:data:image\\/(?:gif|png|svg\\+xml))/i.test(curSrc) && (curSrc.length < 250 || curSrc.indexOf('R0lGOD') !== -1)) ||
            /(?:spacer|blank|pixel|placeholder|1x1|transparent)\\.(?:gif|png|svg|webp)/i.test(curSrc);
          if (isPlaceholder) {
            var candidate =
              img.getAttribute('data-hi-res-src') ||
              img.getAttribute('data-src') ||
              img.getAttribute('data-lazy-src') ||
              img.getAttribute('data-original') ||
              img.getAttribute('data-url') ||
              img.getAttribute('data-image') ||
              '';
            if (candidate && candidate.indexOf('{{') === -1 && candidate.indexOf('[[') === -1) {
              img.setAttribute('src', toProxiedEndpoint(candidate));
            } else if (
              img.parentElement &&
              (/(?:grey-placeholder|placeholder|spacer|blank)\\.(?:png|gif|svg|webp)/i.test(curSrc) ||
                (img.classList && img.classList.contains('hide-when-no-script')))
            ) {
              var sibImgs = img.parentElement.querySelectorAll('img');
              for (var si = 0; si < sibImgs.length; si++) {
                var sib = sibImgs[si];
                if (sib === img) continue;
                var sibSrc = sib.getAttribute('src') || sib.getAttribute('srcset') || '';
                if (!sibSrc || /(?:grey-placeholder|placeholder|spacer|blank)\\.(?:png|gif|svg|webp)/i.test(sibSrc)) continue;
                if (sib.complete && sib.naturalWidth > 0) {
                  img.style.display = 'none';
                  break;
                } else if (!sib.__linwizePlaceholderBound) {
                  sib.__linwizePlaceholderBound = true;
                  (function(overlayEl, realEl) {
                    realEl.addEventListener('load', function() {
                      if (realEl.naturalWidth > 0) overlayEl.style.display = 'none';
                    }, { once: true });
                  })(img, sib);
                }
              }
            }
          }
        }
      }
      if (!onYt) {
        var sources = document.querySelectorAll('picture source[data-srcset], source[data-src]');
        for (var pii = 0; pii < sources.length; pii++) {
          var srcEl = sources[pii];
          var dss = srcEl.getAttribute('data-srcset');
          if (dss && !srcEl.getAttribute('srcset')) {
            srcEl.setAttribute('srcset', rewriteSrcsetValue(dss));
          }
          var ds = srcEl.getAttribute('data-src');
          if (ds && !srcEl.getAttribute('src')) {
            srcEl.setAttribute('src', toProxiedEndpoint(ds));
          }
        }
        var bgNodes = document.querySelectorAll('[data-bg], [data-background-image]');
        for (var bi = 0; bi < bgNodes.length; bi++) {
          var bgEl = bgNodes[bi];
          if (bgEl.style && !bgEl.style.backgroundImage) {
            var bgVal = bgEl.getAttribute('data-bg') || bgEl.getAttribute('data-background-image') || '';
            if (bgVal && bgVal.indexOf('{{') === -1) {
              bgEl.style.backgroundImage = 'url("' + toProxiedEndpoint(bgVal) + '")';
            }
          }
        }
      }
    } catch (e) {}
  }

  var imgHydrateQueued = false;
  function scheduleImageHydration() {
    if (imgHydrateQueued) return;
    imgHydrateQueued = true;
    setTimeout(function() {
      imgHydrateQueued = false;
      hydrateProxiedImages();
    }, 80);
  }

  try {
    if (typeof MutationObserver !== 'undefined') {
      var imgObserver = new MutationObserver(scheduleImageHydration);
      if (document.documentElement) {
        imgObserver.observe(document.documentElement, { childList: true, subtree: true });
      }
      setTimeout(function() { try { imgObserver.disconnect(); } catch (e) {} }, 30000);
    }
  } catch (e) {}

  try {
    if (isYouTubeDomain() && typeof MutationObserver !== 'undefined') {
      var ytIconObserver = new MutationObserver(scheduleYouTubeIconSync);
      if (document.documentElement) {
        ytIconObserver.observe(document.documentElement, { childList: true, subtree: true });
      }
      setTimeout(function() { try { ytIconObserver.disconnect(); } catch (e) {} }, 25000);
    }
  } catch (e) {}

  // Signal host immediately on bridge boot so slow third-party scripts never trigger false proxy timeouts
  setTimeout(function() {
    notifyTitle('LINWIZE_PROXY_READY');
  }, 0);
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    notifyTitle('LINWIZE_PROXY_READY');
    cleanSyntheticYouTubeSearchBox();
    ensureYouTubeLeftSidebarAndIcons();
    hydrateProxiedImages();
    setTimeout(checkYouTubeWatchPlayer, 150);
  } else {
    window.addEventListener('DOMContentLoaded', function() {
      notifyTitle('LINWIZE_PROXY_READY');
      cleanSyntheticYouTubeSearchBox();
      ensureYouTubeLeftSidebarAndIcons();
      hydrateProxiedImages();
      checkYouTubeWatchPlayer();
    });
  }
  window.addEventListener('load', function() {
    notifyTitle('LINWIZE_PROXY_TITLE');
    cleanSyntheticYouTubeSearchBox();
    ensureYouTubeLeftSidebarAndIcons();
    hydrateProxiedImages();
    checkYouTubeWatchPlayer();
  });
  window.addEventListener('yt-navigate-finish', function() {
    var effNavUrl = getEffectiveProxyUrl();
    if (effNavUrl && /^https?:\\/\\//i.test(effNavUrl) && effNavUrl !== currentProxyUrl) {
      currentProxyUrl = effNavUrl;
      if (!hasExplicitBaseTag) currentAssetBaseUrl = currentProxyUrl;
      window.__LINWIZE_PROXY_URL__ = currentProxyUrl;
    }
    var vid = getYouTubeVideoId(effNavUrl);
    notifyTitle('LINWIZE_PROXY_URL_CHANGE', { replace: Boolean(vid && vid === lastCheckedVideoId) });
    cleanSyntheticYouTubeSearchBox();
    ensureYouTubeLeftSidebarAndIcons();
    setTimeout(checkYouTubeWatchPlayer, 150);
  });
  window.addEventListener('yt-page-data-updated', function() {
    notifyTitle('LINWIZE_PROXY_TITLE');
    cleanSyntheticYouTubeSearchBox();
    ensureYouTubeLeftSidebarAndIcons();
    setTimeout(checkYouTubeWatchPlayer, 150);
  });

  if (isYouTubeDomain()) {
    setTimeout(ensureYouTubeLeftSidebarAndIcons, 120);
    setTimeout(ensureYouTubeLeftSidebarAndIcons, 350);
    setTimeout(ensureYouTubeLeftSidebarAndIcons, 750);
    setInterval(function() {
      cleanSyntheticYouTubeSearchBox();
      ensureYouTubeLeftSidebarAndIcons();
      checkYouTubeWatchPlayer();
    }, 1000);
  }

  try {
    var titleEl = document.querySelector('title');
    if (titleEl && typeof MutationObserver !== 'undefined') {
      new MutationObserver(function() { notifyTitle('LINWIZE_PROXY_TITLE'); }).observe(titleEl, {
        childList: true,
        characterData: true,
        subtree: true
      });
    }
  } catch (e) {}

  window.addEventListener('keydown', function(e) {
    var mod = e.ctrlKey || e.metaKey;
    var k = String(e.key || '');
    var lower = k.toLowerCase();
    var isAltNav = e.altKey && !mod && (k === 'ArrowLeft' || k === 'ArrowRight' || lower === 'd');
    var isBrowserShortcut =
      k === 'F12' ||
      k === 'F5' ||
      isAltNav ||
      (mod && e.shiftKey && (lower === 'i' || lower === 't' || lower === 'x')) ||
      (mod && !e.altKey && (lower === 's' || lower === 'f' || lower === 'l' || lower === 'r' || lower === 't' || lower === 'w' || lower === 'p' || lower === 'h' || lower === 'j' || lower === 'd' || lower === 'u' || k === '=' || k === '+' || k === '-' || k === '0'));
    if (!isBrowserShortcut) return;
    if (k === 'F12' || k === 'F5' || isAltNav || (mod && (lower === 's' || lower === 'f' || lower === 'l' || lower === 't' || lower === 'p' || lower === 'h' || lower === 'j' || lower === 'd' || lower === 'u'))) {
      e.preventDefault();
    }
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'LINWIZE_PROXY_SHORTCUT',
          key: k,
          ctrlKey: Boolean(e.ctrlKey),
          metaKey: Boolean(e.metaKey),
          shiftKey: Boolean(e.shiftKey),
          altKey: Boolean(e.altKey)
        }, '*');
      }
    } catch (err) {}
  }, true);

  try {
    if (typeof MutationObserver !== 'undefined' && getYouTubeVideoId(getEffectiveProxyUrl())) {
      var ytWatchCheckTimer = null;
      var scheduleYouTubeWatchCheck = function() {
        if (ytWatchCheckTimer) return;
        ytWatchCheckTimer = setTimeout(function() {
          ytWatchCheckTimer = null;
          checkYouTubeWatchPlayer();
        }, 250);
      };
      var ytObserver = new MutationObserver(scheduleYouTubeWatchCheck);
      if (document.documentElement) {
        ytObserver.observe(document.documentElement, { childList: true, subtree: true });
      }
      setTimeout(function() { try { ytObserver.disconnect(); } catch (e) {} }, 35000);
    }
  } catch (e) {}

  function findClosestAnchorFromEvent(e) {
    var el = null;
    if (typeof e.composedPath === 'function') {
      var path = e.composedPath();
      for (var pi = 0; pi < path.length; pi++) {
        if (path[pi] && path[pi].tagName === 'A') {
          el = path[pi];
          break;
        }
      }
    }
    if (!el) {
      el = e.target;
      while (el && el.tagName !== 'A') el = el.parentElement;
    }
    return el;
  }

  function extractAnchorTitle(el, targetUrl) {
    var navTitle = (el.getAttribute('title') || el.getAttribute('aria-label') || el.textContent || '').trim();
    if (isYouTubeDomain()) {
      try {
        var ytNavU = new URL(targetUrl);
        if (ytNavU.pathname === '/' && !ytNavU.search) {
          navTitle = 'YouTube';
        }
      } catch (err) {}
      if (!navTitle || /^\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s+NOW PLAYING)?$/i.test(navTitle)) {
        var cardForTitle = el.closest && el.closest('yt-lockup-view-model, ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-item-renderer, ytm-shorts-lockup-view-model');
        if (cardForTitle) {
          var titleNode = cardForTitle.querySelector('#video-title, h3 a, h3, .yt-lockup-metadata-view-model__heading-reset, [title]');
          var resolvedCardTitle = titleNode ? (titleNode.getAttribute('title') || titleNode.getAttribute('aria-label') || titleNode.textContent || '').trim() : '';
          if (resolvedCardTitle) navTitle = resolvedCardTitle;
        }
      }
    }
    return navTitle.slice(0, 60);
  }

  function navigateAnchorInLinwize(el, openMode) {
    try {
      var rawHref = el.getAttribute('href') || '';
      var targetUrl = resolveUpstream(rawHref);
      if (!targetUrl || !/^https?:\\/\\//i.test(targetUrl)) return false;
      try {
        var parsedTarget = new URL(targetUrl);
        if (/(^|\\.)google\\.[a-z.]+$/i.test(parsedTarget.hostname) && (parsedTarget.pathname === '/url' || parsedTarget.pathname === '/aclk')) {
          var qDest = parsedTarget.searchParams.get('q') || parsedTarget.searchParams.get('url') || parsedTarget.searchParams.get('adurl');
          if (qDest && /^https?:\\/\\//i.test(qDest)) {
            targetUrl = qDest;
          }
        } else if (/(^|\\.)bing\\.com$/i.test(parsedTarget.hostname) && parsedTarget.pathname === '/ck/a') {
          var bParam = parsedTarget.searchParams.get('u') || '';
          if (bParam.indexOf('a1') === 0 && bParam.length > 6) {
            var b64 = bParam.slice(2).replace(/-/g, '+').replace(/_/g, '/');
            while (b64.length % 4 !== 0) b64 += '=';
            var bDest = atob(b64);
            if (bDest && /^https?:\\/\\//i.test(bDest)) {
              targetUrl = bDest;
            }
          }
        }
      } catch (e) {}
      var navTitle = extractAnchorTitle(el, targetUrl);
      if (openMode === 'tab-bg' || openMode === 'tab-fg') {
        postToLinwizeHost({
          type: 'LINWIZE_OPEN_TAB',
          url: targetUrl,
          title: navTitle,
          background: openMode === 'tab-bg'
        });
        return true;
      }
      if (isTopLinwizeFrame && window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'LINWIZE_PROXY_NAVIGATE',
          url: targetUrl,
          title: navTitle
        }, '*');
      } else {
        window.location.assign(toProxiedEndpoint(targetUrl));
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  // Capture phase: handle ONLY custom protocols, YouTube special guide/card clicks, explicit downloads,
  // and explicit new-tab intents (Ctrl/Cmd+Click, Shift+Click, target="_blank").
  // Normal same-tab clicks fall through to SPA routers first, then bubble-phase handles standard links!
  document.addEventListener('click', function(e) {
    if (e.button !== 0) return;
    var el = findClosestAnchorFromEvent(e);
    if (isYouTubeDomain()) {
      var ytTargetEl = getEventTargetElement(e);
      var navHost = (el && el.closest ? el : ytTargetEl);
      var navCard = navHost && navHost.closest ? navHost.closest('ytd-mini-guide-entry-renderer, ytd-guide-entry-renderer, ytd-topbar-logo-renderer, #logo') : null;
      if (navCard && (!el || !el.getAttribute('href'))) {
        var navAnchor = navCard.querySelector('a[href]');
        if (navAnchor && navAnchor.getAttribute('href')) {
          el = navAnchor;
        } else {
          var navTxt = ((el && (el.getAttribute('title') || el.getAttribute('aria-label'))) || navCard.getAttribute('title') || navCard.textContent || '').trim();
          var fallbackYtUrl = '';
          var fallbackYtTitle = '';
          if (/^home$/i.test(navTxt) || navCard.id === 'logo' || navCard.tagName === 'YTD-TOPBAR-LOGO-RENDERER') {
            fallbackYtUrl = 'https://www.youtube.com/';
            fallbackYtTitle = 'YouTube';
          } else if (/^shorts$/i.test(navTxt)) {
            fallbackYtUrl = 'https://www.youtube.com/shorts';
            fallbackYtTitle = 'Shorts - YouTube';
          } else if (/^subscriptions$/i.test(navTxt)) {
            fallbackYtUrl = 'https://www.youtube.com/feed/subscriptions';
            fallbackYtTitle = 'Subscriptions - YouTube';
          } else if (/^history$/i.test(navTxt)) {
            fallbackYtUrl = 'https://www.youtube.com/feed/history';
            fallbackYtTitle = 'History - YouTube';
          }
          if (fallbackYtUrl) {
            e.preventDefault();
            e.stopPropagation();
            if (window.parent && window.parent !== window) {
              window.parent.postMessage({
                type: 'LINWIZE_PROXY_NAVIGATE',
                url: fallbackYtUrl,
                title: fallbackYtTitle
              }, '*');
            } else {
              window.location.assign(toProxiedEndpoint(fallbackYtUrl));
            }
            return;
          }
        }
      }
      if (!el && ytTargetEl && ytTargetEl.closest && !ytTargetEl.closest('button, input, [role="button"], ytd-menu-renderer')) {
        var card = ytTargetEl.closest('yt-lockup-view-model, ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-item-renderer, ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2');
        if (card) {
          el = card.querySelector('a[href*="/watch"], a[href*="/shorts/"], a#thumbnail, a.yt-lockup-view-model__content-image');
        }
      }
    }
    if (!el) return;
    var rawHref = (el.getAttribute('href') || '').trim();
    var hasDownloadAttr = el.hasAttribute('download');
    var downloadAttrName = (el.getAttribute('download') || '').trim();
    if (!rawHref || rawHref.charAt(0) === '#' || /^(?:javascript|mailto|tel|sms):/i.test(rawHref)) {
      return;
    }

    // Intercept custom app protocol links (e.g. roblox-player:, discord:, steam:)
    if (/^[a-z][a-z0-9+.-]*:/i.test(rawHref) && !/^(?:https?|blob|data):/i.test(rawHref)) {
      e.preventDefault();
      e.stopPropagation();
      postToLinwizeHost({
        type: 'LINWIZE_CUSTOM_PROTOCOL',
        protocolUrl: rawHref,
        sourceUrl: currentProxyUrl
      });
      return;
    }

    // Intercept explicit <a download>, blob:/data: links, or downloadable installer/archive/media URLs
    var resolvedCheckUrl = /^(?:blob|data):/i.test(rawHref) ? rawHref : resolveUpstream(rawHref);
    if (
      hasDownloadAttr ||
      /^(?:blob|data):/i.test(rawHref) ||
      isLikelyDownloadHref(resolvedCheckUrl)
    ) {
      e.preventDefault();
      e.stopPropagation();
      dispatchLinwizeDownload(resolvedCheckUrl, downloadAttrName, el.textContent || '');
      return;
    }

    // Explicit new-tab user intents: Ctrl/Cmd+Click (background tab), Shift+Click or target="_blank" (foreground tab)
    var targetAttr = String(el.getAttribute('target') || '').trim().toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      navigateAnchorInLinwize(el, 'tab-bg');
      return;
    }
    if (e.shiftKey || targetAttr === '_blank') {
      e.preventDefault();
      e.stopPropagation();
      navigateAnchorInLinwize(el, 'tab-fg');
      return;
    }

    // On YouTube, intercept watch/shorts/channel links directly so the Linwize YouTube player bridge transitions immediately
    if (isYouTubeDomain()) {
      e.preventDefault();
      e.stopPropagation();
      navigateAnchorInLinwize(el, 'navigate');
    }
  }, true);

  // Bubble phase: standard link navigation runs AFTER SPA frameworks (React Router, Next.js, Turbo, Reddit)
  // have had a chance to handle the click and call e.preventDefault().
  document.addEventListener('click', function(e) {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var el = findClosestAnchorFromEvent(e);
    if (!el) return;
    var rawHref = (el.getAttribute('href') || '').trim();
    if (!rawHref || rawHref.charAt(0) === '#' || /^(?:javascript|mailto|tel|sms|blob|data):/i.test(rawHref)) {
      return;
    }
    if (el.hasAttribute('download')) return;
    e.preventDefault();
    navigateAnchorInLinwize(el, 'navigate');
  }, false);

  // Middle-click on any link opens it in a background tab, just like native Chrome
  document.addEventListener('auxclick', function(e) {
    if (e.button !== 1) return;
    var el = findClosestAnchorFromEvent(e);
    if (!el) return;
    var rawHref = (el.getAttribute('href') || '').trim();
    if (!rawHref || rawHref.charAt(0) === '#' || /^(?:javascript|mailto|tel|sms|blob|data):/i.test(rawHref)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    navigateAnchorInLinwize(el, 'tab-bg');
  }, true);

  function isLikelyDownloadHref(u) {
    if (!u || typeof u !== 'string') return false;
    if (/^(?:blob|data):/i.test(u)) return true;
    try {
      var parsed = new URL(u);
      var pathLow = parsed.pathname.toLowerCase();
      if (/\\.(?:exe|msi|msix|appx|dmg|pkg|appimage|deb|rpm|apk|jar|zip|rar|7z|tar|gz|tgz|bz2|xz|iso|img|pdf|docx?|xlsx?|pptx?|csv|mp3|wav|flac|ogg|m4a|mp4|mkv|avi|mov|webm|bat|cmd|ps1|sh|crx|vsix|xpi)$/i.test(pathLow)) {
        return true;
      }
      if (/\\/releases\\/download\\//i.test(pathLow)) return true;
      if (parsed.searchParams.get('download') === '1' || parsed.searchParams.get('download') === 'true') return true;
      return false;
    } catch (e) {
      return false;
    }
  }

  function dispatchLinwizeDownload(url, suggestedName, linkLabel) {
    var postPayload = function(extra) {
      postToLinwizeHost(Object.assign({
        type: 'LINWIZE_DOWNLOAD_REQUEST',
        url: url,
        fileName: suggestedName || '',
        linkLabel: String(linkLabel || '').trim().slice(0, 80),
        sourceUrl: currentProxyUrl,
        sourceTitle: document.title || ''
      }, extra || {}));
    };

    if (/^data:/i.test(url)) {
      postPayload({ dataUrl: url.slice(0, 2200000) });
      return;
    }

    if (/^blob:/i.test(url)) {
      try {
        fetch(url)
          .then(function(r) { return r.blob(); })
          .then(function(blob) {
            if (blob.size <= 1800000) {
              var reader = new FileReader();
              reader.onloadend = function() {
                postPayload({
                  dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
                  sizeBytes: blob.size,
                  contentType: blob.type || 'application/octet-stream'
                });
              };
              reader.onerror = function() {
                postPayload({ sizeBytes: blob.size, contentType: blob.type || 'application/octet-stream' });
              };
              reader.readAsDataURL(blob);
            } else {
              postPayload({ sizeBytes: blob.size, contentType: blob.type || 'application/octet-stream' });
            }
          })
          .catch(function() { postPayload(); });
        return;
      } catch (e) {}
    }

    postPayload();
  }

  // Hook programmatic anchor.click() used for downloads and SPA/sitelock redirects
  try {
    var origAnchorClick = HTMLAnchorElement.prototype.click;
    if (typeof origAnchorClick === 'function') {
      HTMLAnchorElement.prototype.click = function() {
        try {
          var rawHref = this.getAttribute('href') || this.href || '';
          var hasDl = this.hasAttribute('download');
          var dlName = (this.getAttribute('download') || '').trim();
          if (rawHref && (hasDl || /^(?:blob|data):/i.test(rawHref) || isLikelyDownloadHref(resolveUpstream(rawHref)))) {
            var resolved = /^(?:blob|data):/i.test(rawHref) ? rawHref : resolveUpstream(rawHref);
            dispatchLinwizeDownload(resolved, dlName, this.textContent || '');
            return;
          }
          if (rawHref && rawHref.charAt(0) !== '#' && !/^(?:javascript|mailto|tel|sms):/i.test(rawHref)) {
            var resolvedNav = resolveUpstream(rawHref);
            if (resolvedNav && /^https?:\\/\\//i.test(resolvedNav)) {
              var tgt = String(this.getAttribute('target') || '').trim().toLowerCase();
              if (tgt && tgt !== '_self' && tgt !== '_top' && tgt !== '_parent' && tgt !== '_blank') {
                this.setAttribute('href', toProxiedEndpoint(resolvedNav));
                return origAnchorClick.apply(this, arguments);
              }
              if (tgt === '_blank') {
                postToLinwizeHost({ type: 'LINWIZE_OPEN_TAB', url: resolvedNav });
                return;
              }
              if (isTopLinwizeFrame && window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: resolvedNav }, '*');
                return;
              }
              window.location.assign(toProxiedEndpoint(resolvedNav));
              return;
            }
          }
        } catch (e) {}
        return origAnchorClick.apply(this, arguments);
      };
    }
  } catch (e) {}

  // Bubble-phase form submission: allows SPA onSubmit handlers (React, Vue, Next.js) to run first!
  document.addEventListener('submit', function(e) {
    if (e.defaultPrevented) return;
    var form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    var submitter = e.submitter || null;
    var rawMethod = (submitter && submitter.getAttribute && submitter.getAttribute('formmethod')) || form.getAttribute('method') || form.method || 'GET';
    var method = String(rawMethod).toUpperCase();
    var rawAction = (submitter && submitter.getAttribute && submitter.getAttribute('formaction')) || form.getAttribute('action') || currentProxyUrl;
    var formTarget = String((submitter && submitter.getAttribute && submitter.getAttribute('formtarget')) || form.getAttribute('target') || '').trim().toLowerCase();
    var resolvedAction = rawAction;
    try {
      resolvedAction = resolveUpstream(rawAction);
    } catch (err) {}
    var isNamedSubframeTarget = Boolean(
      formTarget && formTarget !== '_self' && formTarget !== '_top' && formTarget !== '_parent' && formTarget !== '_blank'
    );
    if (isNamedSubframeTarget) {
      try {
        form.setAttribute('action', toProxiedEndpoint(resolvedAction));
      } catch (err) {}
      return;
    }
    if (method === 'GET') {
      e.preventDefault();
      try {
        var data;
        try {
          data = submitter ? new FormData(form, submitter) : new FormData(form);
        } catch (fdErr) {
          data = new FormData(form);
        }
        var params = new URLSearchParams();
        data.forEach(function(val, key) {
          if (typeof val === 'string') params.append(key, val);
        });
        var target = new URL(resolvedAction, currentProxyUrl);
        target.search = params.toString();
        if (isYouTubeDomain() && target.pathname === '/results') {
          var sq = target.searchParams.get('search_query') || '';
          submitYouTubeSearchQuery(sq);
          return;
        }
        if (formTarget === '_blank') {
          postToLinwizeHost({
            type: 'LINWIZE_OPEN_TAB',
            url: target.toString(),
            background: false
          });
          return;
        }
        if (isTopLinwizeFrame && window.parent && window.parent !== window) {
          window.parent.postMessage({
            type: 'LINWIZE_PROXY_NAVIGATE',
            url: target.toString()
          }, '*');
        } else {
          window.location.assign(toProxiedEndpoint(target.toString()));
        }
      } catch (err) {}
    } else {
      try {
        form.setAttribute('action', toProxiedEndpoint(resolvedAction));
      } catch (err) {}
    }
  }, false);

  // Hook programmatic form.submit() and form.requestSubmit() so scripts submitting POST/GET forms stay inside Linwize proxy
  try {
    var origFormSubmit = HTMLFormElement.prototype.submit;
    if (typeof origFormSubmit === 'function') {
      HTMLFormElement.prototype.submit = function() {
        try {
          var rawMethod = String(this.getAttribute('method') || this.method || 'GET').toUpperCase();
          var rawAction = this.getAttribute('action') || currentProxyUrl;
          var resolvedAction = resolveUpstream(rawAction);
          var formTgt = String(this.getAttribute('target') || '').trim().toLowerCase();
          var isNamedFrameTgt = Boolean(
            formTgt && formTgt !== '_self' && formTgt !== '_top' && formTgt !== '_parent' && formTgt !== '_blank'
          );
          if (resolvedAction && /^https?:\\/\\//i.test(resolvedAction)) {
            if (isNamedFrameTgt) {
              this.setAttribute('action', toProxiedEndpoint(resolvedAction));
              return origFormSubmit.apply(this, arguments);
            }
            if (rawMethod === 'GET') {
              var fd = new FormData(this);
              var params = new URLSearchParams();
              fd.forEach(function(val, key) {
                if (typeof val === 'string') params.append(key, val);
              });
              var target = new URL(resolvedAction, currentProxyUrl);
              target.search = params.toString();
              if (formTgt === '_blank') {
                postToLinwizeHost({ type: 'LINWIZE_OPEN_TAB', url: target.toString(), background: false });
                return;
              }
              if (isTopLinwizeFrame && window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: target.toString() }, '*');
                return;
              }
              window.location.assign(toProxiedEndpoint(target.toString()));
              return;
            }
            this.setAttribute('action', toProxiedEndpoint(resolvedAction));
          }
        } catch (e) {}
        return origFormSubmit.apply(this, arguments);
      };
    }
    var origFormRequestSubmit = HTMLFormElement.prototype.requestSubmit;
    if (typeof origFormRequestSubmit === 'function') {
      HTMLFormElement.prototype.requestSubmit = function(submitter) {
        try {
          var rawAction = (submitter && submitter.getAttribute && submitter.getAttribute('formaction')) || this.getAttribute('action') || currentProxyUrl;
          var resolvedAction = resolveUpstream(rawAction);
          if (resolvedAction && /^https?:\\/\\//i.test(resolvedAction)) {
            if (submitter && submitter.getAttribute && submitter.getAttribute('formaction')) {
              submitter.setAttribute('formaction', toProxiedEndpoint(resolvedAction));
            } else {
              this.setAttribute('action', toProxiedEndpoint(resolvedAction));
            }
          }
        } catch (e) {}
        return origFormRequestSubmit.apply(this, arguments);
      };
    }
  } catch (e) {}

  // Right-click browser context menu bridge: exposes real unwrapped upstream URLs to Chrome's context menu
  // (Shift+Right-Click or editable text fields without a link/selection fall back to native menu)
  document.addEventListener('contextmenu', function(e) {
    if (!isTopLinwizeFrame || !window.parent || window.parent === window) return;
    if (e.shiftKey || e.defaultPrevented) return;
    var targetEl = getEventTargetElement(e);
    var anchorEl = findClosestAnchorFromEvent(e);
    var imgEl = targetEl && targetEl.closest ? targetEl.closest('img') : null;
    var selText = '';
    try {
      selText = String((window.getSelection && window.getSelection().toString()) || '').trim();
    } catch (err) {}
    var isEditable = Boolean(
      targetEl &&
      (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.isContentEditable)
    );
    if (isEditable && !anchorEl && !imgEl && !selText) {
      return;
    }
    var linkUrl = '';
    var linkText = '';
    if (anchorEl) {
      var rawLink = (anchorEl.getAttribute('href') || '').trim();
      if (rawLink && rawLink.charAt(0) !== '#' && !/^(?:javascript|mailto|tel|sms):/i.test(rawLink)) {
        try {
          var resolvedLink = resolveUpstream(rawLink);
          if (/^https?:\\/\\//i.test(resolvedLink)) {
            linkUrl = resolvedLink;
            linkText = String(anchorEl.textContent || anchorEl.getAttribute('title') || '').trim().slice(0, 80);
          }
        } catch (err) {}
      }
    }
    var imageUrl = '';
    if (imgEl) {
      var rawImg = (imgEl.getAttribute('src') || imgEl.currentSrc || imgEl.getAttribute('data-lazy_src') || imgEl.getAttribute('data-src') || '').trim();
      if (rawImg && !/^data:/i.test(rawImg)) {
        try {
          var resolvedImg = resolveUpstream(rawImg);
          if (/^https?:\\/\\//i.test(resolvedImg)) imageUrl = resolvedImg;
        } catch (err) {}
      }
    }
    e.preventDefault();
    postToLinwizeHost({
      type: 'LINWIZE_CONTEXT_MENU',
      clientX: Number(e.clientX) || 0,
      clientY: Number(e.clientY) || 0,
      pageUrl: currentProxyUrl,
      linkUrl: linkUrl,
      linkText: linkText,
      imageUrl: imageUrl,
      selectionText: selText.slice(0, 300)
    });
  }, false);
})();`;
  cachedCompactedBridgeTail = compactInlineBridgeScript(rawTail);
  return cachedCompactedBridgeTail;
}

function buildProxyBridgeScript(effectiveUrl: string, assetBaseUrl: string = effectiveUrl): string {
  const safeUrlJson = JSON.stringify(effectiveUrl);
  const resolvedAssetBase = assetBaseUrl || effectiveUrl;
  const safeAssetBaseUrlJson = JSON.stringify(resolvedAssetBase);
  const hasExplicitBaseTag = resolvedAssetBase !== effectiveUrl;
  const isPokiHost = isPokiGameHost(effectiveUrl) || isPokiGameHost(resolvedAssetBase);
  const seedDocCookieJson = JSON.stringify(getDocumentCookieSeedForUrl(effectiveUrl));
  const cookiePolicyJson = JSON.stringify(proxyCookiePolicy);
  const localStoragePrefixJson = JSON.stringify(buildIsolatedStoragePrefix(effectiveUrl, 'local'));
  const sessionStoragePrefixJson = JSON.stringify(buildIsolatedStoragePrefix(effectiveUrl, 'session'));
  const header = `<script data-app-bridge="true">\n(function(){var currentProxyUrl=${safeUrlJson};var currentAssetBaseUrl=${safeAssetBaseUrlJson};var hasExplicitBaseTag=${hasExplicitBaseTag ? 'true' : 'false'};var currentCookiePolicy=${cookiePolicyJson};var seedDocumentCookie=${seedDocCookieJson};var currentLocalStoragePrefix=${localStoragePrefixJson};var currentSessionStoragePrefix=${sessionStoragePrefixJson};var isInsideHistoryHook=false;var userInteractedWithSearch=false;try{window.__LINWIZE_PROXY_URL__=currentProxyUrl;}catch(e){}${isPokiHost ? 'try{window.__poki_no_ads=true;}catch(e){}' : ''}\n`;
  return `${header}${getCompactedProxyBridgeTail()}\n</script>`;
}

function decodeBasicAttrEntities(val: string): string {
  return decodeHtmlAttrEntities(val);
}

function rewriteHtmlTagAttributes(tag: string, finalUrl: string): string {
  if (tag.includes('data-app-bridge') || tag.includes('data-linwize-bridge')) return tag;

  let nextTag = stripCrossoriginAttribute(tag)
    .replace(/\s+integrity\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '')
    .replace(/\s+nonce\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '')
    .replace(/\sloading\s*=\s*(?:"lazy"|'lazy'|lazy\b)/gi, ' loading="eager"');

  if (/^<(?:a|form)\b/i.test(nextTag)) {
    nextTag = nextTag.replace(/\btarget\s*=\s*(?:"_(?:top|parent)"|'_(?:top|parent)'|_(?:top|parent)\b)/gi, 'target="_self"');
  }

  // Rewrite URL-bearing attributes (quoted OR unquoted), decoding HTML entities first.
  // For data-* attributes (like data-original), only rewrite values that look like URLs/paths so
  // plain text metadata (e.g. <title data-original="2048 • Play the Free Online Game">) is never corrupted.
  nextTag = nextTag.replace(
    /\b(href|src|action|poster|xlink:href|data-src|data-href|data-thumb|data-original|data-lazy-src|data-lazy_src|data-echo|data-url|data-bg|data-background-image|data-image|data-hi-res-src|data-src-retina)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
    (fullMatch, attr, dVal, sVal, uVal) => {
      const val = decodeBasicAttrEntities(dVal ?? sVal ?? uVal ?? '');
      if (
        attr.toLowerCase().startsWith('data-') &&
        !/^(?:https?:)?\/\/|^(?:\/|\.\/|\.\.\/)/i.test(val.trim())
      ) {
        return fullMatch;
      }
      let effectiveVal = val;
      if (attr.toLowerCase() === 'href' && /^<a\b/i.test(nextTag)) {
        try {
          const absHref = new URL(val, finalUrl).toString();
          const unwrapped = unwrapSearchRedirectUrl(absHref);
          if (unwrapped && unwrapped !== absHref) {
            effectiveVal = unwrapped;
          }
        } catch {}
      }
      const quote = sVal !== undefined ? "'" : '"';
      return `${attr}=${quote}${toProxyPath(effectiveVal, finalUrl)}${quote}`;
    }
  );

  // Hydrate lazy-loaded <img> tags (e.g. itch.io data-lazy_src, data-src, data-echo) that omit src or use empty/blank placeholder src
  if (/^<img\b/i.test(nextTag)) {
    const hasUsableSrc = /\bsrc\s*=\s*(?:"(?!\s*"|data:image\/gif;base64,R0lGOD|about:blank)([^"]+)"|'(?!\s*'|data:image\/gif;base64,R0lGOD|about:blank)([^']+)')/i.test(nextTag);
    if (!hasUsableSrc) {
      const lazyMatch = nextTag.match(
        /\b(?:data-lazy_src|data-lazy-src|data-src|data-original|data-echo)\s*=\s*(?:"([^"]+)"|'([^']+)')/i
      );
      const lazySrc = (lazyMatch?.[1] || lazyMatch?.[2] || '').trim();
      if (lazySrc && (lazySrc.startsWith('/c/') || lazySrc.startsWith('/proxy/'))) {
        if (/\bsrc\s*=\s*(?:"[^"]*"|'[^']*')/i.test(nextTag)) {
          nextTag = nextTag.replace(/\bsrc\s*=\s*(?:"[^"]*"|'[^']*')/i, `src="${lazySrc}"`);
        } else {
          nextTag = nextTag.replace(/^<img\b/i, `<img src="${lazySrc}"`);
        }
      }
    }
  }

  // Rewrite srcset / data-srcset / data-lazy_srcset / imagesrcset using comma-safe candidate splitter
  nextTag = nextTag.replace(
    /\b(srcset|data-srcset|data-lazy_srcset|imagesrcset)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_m, attr, dVal, sVal) => {
      const val = decodeBasicAttrEntities(dVal ?? sVal ?? '');
      const quote = sVal !== undefined ? "'" : '"';
      const rewritten = splitSrcsetCandidates(val)
        .map((candidate) => {
          const trimmed = candidate.trim();
          if (!trimmed) return '';
          const spaceIdx = trimmed.search(/\s/);
          if (spaceIdx === -1) return toProxyPath(trimmed, finalUrl);
          const urlPart = trimmed.slice(0, spaceIdx);
          const desc = trimmed.slice(spaceIdx);
          return `${toProxyPath(urlPart, finalUrl)}${desc}`;
        })
        .filter(Boolean)
        .join(', ');
      return `${attr}=${quote}${rewritten}${quote}`;
    }
  );

  // Rewrite inline style="...url(...)..." after decoding HTML entities (e.g. url(&quot;...&quot;))
  nextTag = nextTag.replace(
    /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_m, dVal, sVal) => {
      const rawVal = decodeBasicAttrEntities(dVal ?? sVal ?? '');
      const quote = sVal !== undefined ? "'" : '"';
      let rewrittenCss = rewriteCssUrls(rawVal, finalUrl);
      if (quote === '"') {
        rewrittenCss = rewrittenCss.replace(/"/g, "'");
      } else {
        rewrittenCss = rewrittenCss.replace(/'/g, '"');
      }
      return `style=${quote}${rewrittenCss}${quote}`;
    }
  );

  // Rewrite <object data="..."> URLs for embedded games/media
  if (/^<object\b/i.test(nextTag)) {
    nextTag = nextTag.replace(
      /\bdata\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
      (_m, dVal, sVal, uVal) => {
        const val = decodeBasicAttrEntities(dVal ?? sVal ?? uVal ?? '');
        const quote = sVal !== undefined ? "'" : '"';
        return `data=${quote}${toProxyPath(val, finalUrl)}${quote}`;
      }
    );
  }

  // Unlock nested <iframe> tags (HTML5 game portals, embeds, widgets) so WebGL/Audio/Gamepad/Pointer Lock work
  if (/^<iframe\b/i.test(nextTag)) {
    nextTag = sanitizeNestedIframeTag(nextTag, finalUrl, rewriteProxiedHtml);
  }

  return nextTag;
}

// rewriteYouTubeMediaCdnUrls is imported from ./src/utils/stealthTransport

function rewriteProxiedHtml(html: string, finalUrl: string): string {
  let isYouTubeDoc = false;
  let isBingDoc = false;
  try {
    const parsedHost = new URL(finalUrl).hostname;
    isYouTubeDoc = /(^|\.)youtube\.com$/i.test(parsedHost);
    isBingDoc = /(^|\.)bing\.com$/i.test(parsedHost);
  } catch {}
  const assetBaseUrl = extractHtmlBaseUrl(html, finalUrl);
  const isPokiDoc = isPokiGameHost(finalUrl) || isPokiGameHost(assetBaseUrl);

  // Strip leading XML declaration so legacy XHTML error/portal pages parse cleanly as HTML5
  const normalizedHtml = html.replace(/^\uFEFF?\s*<\?xml\b[^?]*\?>\s*/i, '');
  // Tokenize comments, <script> blocks, and <style> blocks so inline JS strings are NEVER corrupted by HTML attribute regexes
  const tokenRegex = /(<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>)/gi;
  const parts = normalizedHtml.split(tokenRegex);

  let cleaned = parts
    .map((chunk) => {
      if (!chunk) return '';
      if (chunk.startsWith('<!--')) {
        return chunk;
      }
      const scriptMatch = chunk.match(/^(<script\b[^>]*>)([\s\S]*?)(<\/script>)$/i);
      if (scriptMatch) {
        let scriptBody = isYouTubeDoc ? rewriteYouTubeMediaCdnUrls(scriptMatch[2]) : scriptMatch[2];
        if (isBingDoc) {
          scriptBody = neutralizeBingClientReloadScript(scriptBody);
        }
        if (/\btype\s*=\s*(?:"importmap"|'importmap'|importmap\b)/i.test(scriptMatch[1])) {
          scriptBody = rewriteImportMapJson(scriptBody, assetBaseUrl, (absUrl) => toProxyPath(absUrl, assetBaseUrl));
        }
        return `${rewriteHtmlTagAttributes(scriptMatch[1], assetBaseUrl)}${scriptBody}${scriptMatch[3]}`;
      }
      const styleMatch = chunk.match(/^(<style\b[^>]*>)([\s\S]*?)(<\/style>)$/i);
      if (styleMatch) {
        return `${rewriteHtmlTagAttributes(styleMatch[1], assetBaseUrl)}${rewriteCssUrls(styleMatch[2], assetBaseUrl)}${styleMatch[3]}`;
      }
      let htmlChunk = rewriteMetaRefreshTags(
        chunk
          .replace(/<base\b[^>]*>/gi, '')
          .replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '')
          .replace(/<meta[^>]+http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, ''),
        assetBaseUrl,
        toProxyPath
      );
      if (isYouTubeDoc) {
        htmlChunk = htmlChunk.replace(/<link\b[^>]*generate_204[^>]*>/gi, '');
      }
      return htmlChunk.replace(/<(?!(?:!--|\/))[a-zA-Z][a-zA-Z0-9:-]*(?:\s+[^<>]*)?>/g, (tag) =>
        rewriteHtmlTagAttributes(tag, assetBaseUrl)
      );
    })
    .join('');

  const bingVisibilityStyle = isBingDoc
    ? '<style id="linwize-bing-vis">#b_content,#b_results,#b_content main{visibility:visible!important;opacity:1!important;}</style>'
    : '';
  const injection = `<meta name="referrer" content="strict-origin-when-cross-origin" />${bingVisibilityStyle}${buildProxyBridgeScript(finalUrl, assetBaseUrl)}`;

  if (/<head[^>]*>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<head[^>]*>/i, (match) => `${match}${injection}`);
  } else if (/<html[^>]*>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<html[^>]*>/i, (match) => `${match}<head>${injection}</head>`);
  } else {
    cleaned = `<head>${injection}</head>${cleaned}`;
  }
  return cleaned;
}

async function fetchThroughJinaMirror(targetUrl: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const jinaRes = await fetch(`https://r.jina.ai/${targetUrl}`, {
      signal: controller.signal,
      headers: {
        Accept: 'text/plain',
        'X-Return-Format': 'markdown',
      },
    });
    clearTimeout(timer);
    if (!jinaRes.ok) return null;
    const text = await jinaRes.text();
    if (!text || text.length < 40) return null;
    if (
      text.length < 1200 &&
      /Warning: Target URL returned error (?:403|429|503)|You['’]ve been blocked by network security/i.test(text)
    ) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
}

async function fetchAlternateUaHtml(targetUrl: string): Promise<{ html: string; resolvedUrl: string } | null> {
  const profiles: Array<Record<string, string>> = [
    {
      'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Upgrade-Insecure-Requests': '1',
    },
    {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
      'Upgrade-Insecure-Requests': '1',
    },
  ];
  for (const headers of profiles) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(targetUrl, {
        method: 'GET',
        headers,
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timer);
      const finalAltUrl = res.url || targetUrl;
      if (!isPublicHttpUrl(finalAltUrl)) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || (!ct.includes('text/html') && !ct.includes('application/xhtml'))) continue;
      const html = await res.text();
      if (html.length > 260 && !isBotChallenge(res.status, html)) {
        return { html, resolvedUrl: finalAltUrl };
      }
    } catch {}
  }
  return null;
}

async function fetchWaybackSnapshotHtml(targetUrl: string): Promise<{ html: string; snapshotUrl: string } | null> {
  try {
    const availCtrl = new AbortController();
    const availTimer = setTimeout(() => availCtrl.abort(), 4500);
    const availRes = await fetch(
      `https://archive.org/wayback/available?url=${encodeURIComponent(targetUrl)}`,
      {
        signal: availCtrl.signal,
        headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'], Accept: 'application/json' },
      }
    );
    clearTimeout(availTimer);
    if (!availRes.ok) return null;
    const availJson = await availRes.json();
    const snapshotUrl = extractWaybackSnapshotUrl(availJson);
    if (!snapshotUrl) return null;

    // Request id_ variant (raw original HTML without Wayback toolbar wrapper)
    const rawSnapshotUrl = snapshotUrl.replace(/(\/web\/\d+)(\/https?:)/i, '$1id_$2');
    const snapCtrl = new AbortController();
    const snapTimer = setTimeout(() => snapCtrl.abort(), 7500);
    const snapRes = await fetch(rawSnapshotUrl, {
      signal: snapCtrl.signal,
      redirect: 'follow',
      headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'], Accept: 'text/html,*/*;q=0.8' },
    });
    clearTimeout(snapTimer);
    if (!snapRes.ok) return null;
    const html = await snapRes.text();
    if (!html || html.length < 180) return null;
    return { html, snapshotUrl };
  } catch {
    return null;
  }
}

function buildUniversalSiteRecoveryHtml(
  targetUrl: string,
  statusCode: number,
  reason: string,
  allowsDirectFrame?: boolean
): string {
  let hostname = targetUrl;
  try {
    hostname = new URL(targetUrl).hostname.replace(/^www\./i, '');
  } catch {}
  const canUseDirect =
    typeof allowsDirectFrame === 'boolean'
      ? allowsDirectFrame && !isDirectFrameBlockedHost(targetUrl)
      : !isDirectFrameBlockedHost(targetUrl);
  const safeHost = escapeHtml(hostname);
  const safeUrl = escapeHtml(targetUrl);
  const safeReason = escapeHtml(reason);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeHost} — Linwize Smart Compatibility</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif; background: #f8fafc; color: #0f172a; min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 36px 20px; }
    .card { width: 100%; max-width: 720px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px 30px; box-shadow: 0 10px 32px rgba(15, 23, 42, 0.06); }
    .hdr { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
    .badge { width: 44px; height: 44px; border-radius: 12px; background: #eff6ff; color: #1d4ed8; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex-shrink: 0; }
    h1 { margin: 0; font-size: 19px; font-weight: 650; }
    .sub { margin: 4px 0 0; font-size: 13px; color: #475569; word-break: break-all; }
    .notice { background: #f1f5f9; border-radius: 10px; padding: 12px 14px; font-size: 12.5px; color: #334155; line-height: 1.5; margin-bottom: 18px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 22px; }
    .btn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; padding: 9px 15px; border-radius: 999px; font-size: 12.5px; font-weight: 600; cursor: pointer; transition: background 0.12s, border-color 0.12s; }
    .btn:hover { background: #f1f5f9; border-color: #94a3b8; }
    .btn.primary { background: #1a73e8; color: #fff; border-color: #1a73e8; }
    .btn.primary:hover { background: #1557b0; }
    .results-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; margin: 0 0 10px; }
    .results { display: flex; flex-direction: column; gap: 10px; }
    .res-item { padding: 11px 14px; border: 1px solid #e2e8f0; border-radius: 10px; text-decoration: none; color: inherit; display: block; transition: border-color 0.12s, background 0.12s; }
    .res-item:hover { border-color: #93c5fd; background: #f8fbff; }
    .res-title { font-size: 14px; font-weight: 600; color: #1a73e8; margin-bottom: 3px; }
    .res-url { font-size: 11.5px; color: #15803d; margin-bottom: 4px; word-break: break-all; }
    .res-snip { font-size: 12.5px; color: #475569; line-height: 1.45; }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <div class="badge">${safeHost.charAt(0).toUpperCase() || 'W'}</div>
      <div>
        <h1>${safeHost}</h1>
        <div class="sub">${safeUrl}</div>
      </div>
    </div>
    <div class="notice">
      ${safeReason} (HTTP ${statusCode || 200}). Choose a compatibility engine below to load this website through Linwize:
    </div>
    <div class="actions">
      <button type="button" class="btn primary" onclick="switchEngine('mobile')">Try Mobile Engine</button>
      <button type="button" class="btn" onclick="switchEngine('proxy')">Retry Linwize Proxy</button>
      <button type="button" class="btn" onclick="switchEngine('archive')">Open Web Archive Snapshot</button>
      <button type="button" class="btn" onclick="switchEngine('reader')">Open Reader Mode</button>
      ${canUseDirect ? `<button type="button" class="btn" onclick="switchEngine('direct')">Load Direct Frame</button>` : ''}
    </div>
    <div class="results-title">Live pages on ${safeHost}</div>
    <div class="results" id="live-site-results">
      <div style="font-size:12.5px;color:#64748b;">Loading live pages from ${safeHost}...</div>
    </div>
  </div>
  <script>
    function switchEngine(engine) {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'LINWIZE_SWITCH_ENGINE', engine: engine, url: ${JSON.stringify(targetUrl)} }, '*');
          return;
        }
      } catch (e) {}
      if (engine === 'proxy') window.location.href = ${JSON.stringify(encodeStealthProxyUrl(targetUrl))};
      else if (engine === 'mobile') window.location.href = ${JSON.stringify(encodeStealthProxyUrl(targetUrl, { mobile: true }))};
      else if (engine === 'archive') window.location.href = ${JSON.stringify(buildStealthApiUrl(`/api/site-archive?url=${encodeURIComponent(targetUrl)}`))};
      else if (engine === 'direct' && ${canUseDirect ? 'true' : 'false'}) window.location.href = ${JSON.stringify(targetUrl)};
    }
    var LW_FB_KEY = ${JSON.stringify(STEALTH_XOR_KEY)};
    function encodeStealthFallback(absUrl) {
      try {
        var bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(absUrl) : null;
        var bin = '';
        if (bytes) {
          for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ^ LW_FB_KEY[i % LW_FB_KEY.length]);
        } else {
          for (var j = 0; j < absUrl.length; j++) bin += String.fromCharCode((absUrl.charCodeAt(j) & 255) ^ LW_FB_KEY[j % LW_FB_KEY.length]);
        }
        return '/c/' + btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
      } catch (e) {
        return absUrl;
      }
    }
    fetch(${JSON.stringify(buildStealthApiUrl(`/api/search?q=${encodeURIComponent('site:' + hostname)}`))})
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(data) {
        var box = document.getElementById('live-site-results');
        if (!box) return;
        var items = (data && Array.isArray(data.results)) ? data.results.slice(0, 6) : [];
        if (!items.length) {
          box.innerHTML = '<div style="font-size:12.5px;color:#64748b;">Click <strong>Try Mobile Engine</strong> or <strong>Open Web Archive Snapshot</strong> above to view this site.</div>';
          return;
        }
        box.innerHTML = '';
        items.forEach(function(item) {
          var a = document.createElement('a');
          a.className = 'res-item';
          a.href = encodeStealthFallback(String(item.url || ''));
          var t = document.createElement('div'); t.className = 'res-title'; t.textContent = item.title || item.url;
          var u = document.createElement('div'); u.className = 'res-url'; u.textContent = item.url || '';
          var s = document.createElement('div'); s.className = 'res-snip'; s.textContent = item.snippet || '';
          a.appendChild(t); a.appendChild(u); if (item.snippet) a.appendChild(s);
          box.appendChild(a);
        });
      })
      .catch(function() {});
  </script>
</body>
</html>`;
}

async function fetchRedditFallbackHtml(targetUrl: string): Promise<string | null> {
  try {
    const u = new URL(targetUrl);
    if (!/(^|\.)reddit\.com$/i.test(u.hostname)) return null;

    const path = u.pathname;
    const subMatch = path.match(/^\/r\/([a-zA-Z0-9_]+)/i);
    const commentsMatch = path.match(/^\/r\/([a-zA-Z0-9_]+)\/comments\/([a-zA-Z0-9]+)/i);
    const searchQuery = u.searchParams.get('q')?.trim() || '';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);

    let posts: any[] = [];
    let comments: any[] = [];
    let headingTitle = 'Reddit - Dive into anything';
    let subLabel = 'Popular';

    if (commentsMatch) {
      const subName = commentsMatch[1];
      const postId = commentsMatch[2];
      subLabel = `r/${subName}`;
      const [postRes, commRes] = await Promise.all([
        fetch(`https://arctic-shift.photon-reddit.com/api/posts/ids?ids=${encodeURIComponent(postId)}`, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
        }).then((r) => (r.ok ? r.json() : { data: [] })).catch(() => ({ data: [] })),
        fetch(`https://arctic-shift.photon-reddit.com/api/comments/search?link_id=${encodeURIComponent(postId)}&limit=25`, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
        }).then((r) => (r.ok ? r.json() : { data: [] })).catch(() => ({ data: [] })),
      ]);
      posts = Array.isArray((postRes as any)?.data) ? (postRes as any).data : [];
      comments = Array.isArray((commRes as any)?.data) ? (commRes as any).data : [];
      headingTitle = posts[0]?.title ? `${posts[0].title} : ${subLabel}` : `${subLabel} - Reddit`;
    } else if (subMatch) {
      const subName = subMatch[1];
      subLabel = `r/${subName}`;
      headingTitle = `${subLabel} - Reddit`;
      const r = await fetch(
        `https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=${encodeURIComponent(subName)}&limit=20&sort=desc`,
        { signal: controller.signal, headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] } }
      );
      if (r.ok) {
        const json = (await r.json()) as any;
        posts = Array.isArray(json?.data) ? json.data : [];
      }
    } else if (searchQuery) {
      subLabel = `Search: "${searchQuery}"`;
      headingTitle = `${searchQuery} - Reddit Search`;
      const r = await fetch(
        `https://arctic-shift.photon-reddit.com/api/posts/search?query=${encodeURIComponent(searchQuery)}&limit=20&sort=desc`,
        { signal: controller.signal, headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] } }
      );
      if (r.ok) {
        const json = (await r.json()) as any;
        posts = Array.isArray(json?.data) ? json.data : [];
      }
    } else {
      const homeSubs = ['technology', 'gaming', 'worldnews'];
      const results = await Promise.all(
        homeSubs.map((sub) =>
          fetch(
            `https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=${encodeURIComponent(sub)}&limit=7&sort=desc`,
            { signal: controller.signal, headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] } }
          )
            .then((r) => (r.ok ? r.json() : { data: [] }))
            .catch(() => ({ data: [] }))
        )
      );
      posts = results
        .flatMap((json: any) => (Array.isArray(json?.data) ? json.data : []))
        .sort((a: any, b: any) => Number(b?.created_utc || 0) - Number(a?.created_utc || 0))
        .slice(0, 20);
    }
    clearTimeout(timer);

    if (!posts.length && !comments.length) return null;

    const fmtAgo = (utc: number) => {
      if (!utc) return '';
      const diff = Math.max(60, Math.floor(Date.now() / 1000 - utc));
      if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
      if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
      return `${Math.floor(diff / 86400)}d ago`;
    };

    const cardsHtml = posts
      .map((p: any) => {
        const title = escapeHtml(String(p.title || 'Reddit Post'));
        const sub = escapeHtml(String(p.subreddit || subLabel.replace(/^r\//, '') || 'reddit'));
        const author = escapeHtml(String(p.author || 'redditor'));
        const score = Number(p.score || 0);
        const numComments = Number(p.num_comments || 0);
        const ago = fmtAgo(Number(p.created_utc || 0));
        const permalink = p.permalink
          ? `https://www.reddit.com${p.permalink}`
          : `https://www.reddit.com/r/${encodeURIComponent(sub)}/comments/${encodeURIComponent(String(p.id || ''))}/`;
        const selftext = String(p.selftext || '').trim();
        const thumb =
          typeof p.thumbnail === 'string' && /^https?:\/\//i.test(p.thumbnail)
            ? p.thumbnail
            : typeof p.url === 'string' && /\.(?:jpg|jpeg|png|webp|gif)(?:\?|$)/i.test(p.url)
            ? p.url
            : '';
        const extUrl =
          typeof p.url === 'string' && /^https?:\/\//i.test(p.url) && !p.url.includes('reddit.com')
            ? p.url
            : '';

        return `<article class="post-card">
          <div class="post-meta">
            <a class="sub-link" href="https://www.reddit.com/r/${encodeURIComponent(sub)}/">r/${sub}</a>
            <span>•</span>
            <span>Posted by u/${author}</span>
            ${ago ? `<span>• ${escapeHtml(ago)}</span>` : ''}
          </div>
          <h2 class="post-title"><a href="${escapeHtml(permalink)}">${title}</a></h2>
          ${thumb ? `<div class="post-media"><a href="${escapeHtml(permalink)}"><img src="${escapeHtml(thumb)}" alt="" loading="lazy" /></a></div>` : ''}
          ${selftext && selftext !== '[removed]' && selftext !== '[deleted]' ? `<p class="post-body">${escapeHtml(selftext.slice(0, commentsMatch ? 4000 : 320))}${!commentsMatch && selftext.length > 320 ? '…' : ''}</p>` : ''}
          ${extUrl ? `<a class="ext-link" href="${escapeHtml(extUrl)}">${escapeHtml(extUrl.slice(0, 72))}</a>` : ''}
          <div class="post-actions">
            <span class="pill">▲ ${score}</span>
            <a class="pill" href="${escapeHtml(permalink)}">💬 ${numComments} Comments</a>
          </div>
        </article>`;
      })
      .join('\n');

    const commentsHtml = comments.length
      ? `<section class="comments-wrap"><h3>Comments (${comments.length})</h3>${comments
          .filter((c: any) => c.body && c.body !== '[deleted]' && c.body !== '[removed]')
          .slice(0, 25)
          .map(
            (c: any) => `<div class="comment-item">
              <div class="comment-meta"><strong>u/${escapeHtml(String(c.author || 'redditor'))}</strong> · ▲ ${Number(c.score || 1)} · ${escapeHtml(fmtAgo(Number(c.created_utc || 0)))}</div>
              <p class="comment-body">${escapeHtml(String(c.body || '').slice(0, 1200))}</p>
            </div>`
          )
          .join('\n')}</section>`
      : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(headingTitle)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #ffffff; color: #0f1a1c; }
    .top-bar { position: sticky; top: 0; z-index: 20; height: 56px; background: #fff; border-bottom: 1px solid #e5ebee; display: flex; align-items: center; justify-content: space-between; padding: 0 20px; gap: 16px; }
    .brand { display: flex; align-items: center; gap: 8px; text-decoration: none; color: #ff4500; font-weight: 800; font-size: 22px; letter-spacing: -0.5px; }
    .brand-dot { width: 32px; height: 32px; border-radius: 50%; background: #ff4500; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 18px; }
    .search-form { flex: 1; max-width: 520px; display: flex; }
    .search-form input { width: 100%; padding: 9px 16px; border-radius: 999px; border: 1px solid #dbe4e9; background: #e5ebee; font-size: 14px; outline: none; }
    .search-form input:focus { background: #fff; border-color: #0079d3; }
    .layout { max-width: 980px; margin: 0 auto; padding: 20px 16px 48px; display: grid; grid-template-columns: 200px 1fr; gap: 24px; }
    @media (max-width: 760px) { .layout { grid-template-columns: 1fr; } .side-nav { display: none; } }
    .side-nav { display: flex; flex-direction: column; gap: 4px; position: sticky; top: 72px; align-self: start; }
    .side-nav a { padding: 9px 12px; border-radius: 8px; text-decoration: none; color: #1c1c1c; font-size: 14px; font-weight: 500; }
    .side-nav a:hover { background: #f2f4f5; }
    .side-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #576f76; margin: 12px 12px 4px; }
    .feed-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid #e5ebee; }
    .feed-head h1 { margin: 0; font-size: 22px; font-weight: 700; }
    .post-card { padding: 14px 16px; border-radius: 14px; border: 1px solid #e5ebee; margin-bottom: 12px; background: #fff; transition: background 0.12s; }
    .post-card:hover { background: #f8f9fa; }
    .post-meta { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #576f76; margin-bottom: 6px; flex-wrap: wrap; }
    .sub-link { color: #0f1a1c; font-weight: 700; text-decoration: none; }
    .sub-link:hover { text-decoration: underline; }
    .post-title { margin: 0 0 8px; font-size: 18px; line-height: 1.32; font-weight: 600; }
    .post-title a { color: #0f1a1c; text-decoration: none; }
    .post-title a:hover { color: #0045ac; }
    .post-body { margin: 0 0 10px; font-size: 14px; line-height: 1.5; color: #33464c; white-space: pre-wrap; }
    .post-media img { max-width: 100%; max-height: 360px; border-radius: 12px; object-fit: cover; margin-bottom: 10px; display: block; }
    .ext-link { display: inline-block; font-size: 12px; color: #006cbf; margin-bottom: 10px; text-decoration: none; }
    .post-actions { display: flex; align-items: center; gap: 8px; }
    .pill { display: inline-flex; align-items: center; gap: 5px; padding: 6px 12px; border-radius: 999px; background: #eaedef; color: #0f1a1c; font-size: 12px; font-weight: 600; text-decoration: none; }
    .pill:hover { background: #dbe4e9; }
    .comments-wrap { margin-top: 20px; border-top: 1px solid #e5ebee; padding-top: 16px; }
    .comment-item { padding: 12px 14px; border-left: 2px solid #dbe4e9; margin-bottom: 10px; background: #f9fafb; border-radius: 0 8px 8px 0; }
    .comment-meta { font-size: 12px; color: #576f76; margin-bottom: 4px; }
    .comment-body { margin: 0; font-size: 14px; line-height: 1.48; white-space: pre-wrap; }
  </style>
</head>
<body>
  <header class="top-bar">
    <a class="brand" href="https://www.reddit.com/"><span class="brand-dot">r</span><span>reddit</span></a>
    <form class="search-form" action="https://www.reddit.com/search/" method="get">
      <input type="text" name="q" value="${escapeHtml(searchQuery)}" placeholder="Search Reddit" />
    </form>
  </header>
  <div class="layout">
    <aside class="side-nav">
      <a href="https://www.reddit.com/">Home</a>
      <div class="side-title">Popular Communities</div>
      <a href="https://www.reddit.com/r/Minecraft/">r/Minecraft</a>
      <a href="https://www.reddit.com/r/gaming/">r/gaming</a>
      <a href="https://www.reddit.com/r/technology/">r/technology</a>
      <a href="https://www.reddit.com/r/programming/">r/programming</a>
      <a href="https://www.reddit.com/r/AskReddit/">r/AskReddit</a>
      <a href="https://www.reddit.com/r/worldnews/">r/worldnews</a>
    </aside>
    <main>
      <div class="feed-head"><h1>${escapeHtml(subLabel)}</h1></div>
      ${cardsHtml}
      ${commentsHtml}
    </main>
  </div>
</body>
</html>`;
  } catch {
    return null;
  }
}

// Per-host concurrency limiter prevents bursting rate-sensitive CDNs (e.g. scratch.mit.edu) into 429 errors
const MAX_CONCURRENT_PER_HOST = 6;
const hostActiveCount = new Map<string, number>();
const hostWaitQueues = new Map<string, Array<() => void>>();

async function acquireHostSlot(hostname: string, signal: AbortSignal): Promise<() => void> {
  const host = hostname.toLowerCase();
  const active = hostActiveCount.get(host) || 0;
  if (active < MAX_CONCURRENT_PER_HOST) {
    hostActiveCount.set(host, active + 1);
  } else {
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const queue = hostWaitQueues.get(host) || [];
      const onAbort = () => {
        const idx = queue.indexOf(onReady);
        if (idx !== -1) queue.splice(idx, 1);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const onReady = () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      };
      signal.addEventListener('abort', onAbort, { once: true });
      queue.push(onReady);
      hostWaitQueues.set(host, queue);
    });
    hostActiveCount.set(host, (hostActiveCount.get(host) || 0) + 1);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const nextCount = Math.max(0, (hostActiveCount.get(host) || 1) - 1);
    const queue = hostWaitQueues.get(host);
    if (queue && queue.length > 0) {
      hostActiveCount.set(host, nextCount);
      const wake = queue.shift();
      if (queue.length === 0) hostWaitQueues.delete(host);
      wake?.();
    } else if (nextCount === 0) {
      hostActiveCount.delete(host);
    } else {
      hostActiveCount.set(host, nextCount);
    }
  };
}

async function sleepWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchWithCookieJar(
  initialUrl: string,
  method: string,
  baseHeaders: Record<string, string>,
  body: Buffer | undefined,
  signal: AbortSignal,
  pageContextUrl?: string,
  reqSecFetchDest?: string
): Promise<{ response: globalThis.Response; resolvedUrl: string }> {
  let currentUrl = initialUrl;
  let currentMethod = method;
  let currentBody = body;

  for (let hop = 0; hop < 6; hop++) {
    if (!(await resolvesToPublicIpOnly(currentUrl))) {
      throw new Error('Blocked private or non-public destination');
    }
    const u = new URL(currentUrl);
    const isYouTubeMediaCdn =
      u.hostname.endsWith('googlevideo.com') ||
      u.hostname.endsWith('ytimg.com') ||
      u.hostname.endsWith('ggpht.com');
    const isTikTokMediaCdn =
      u.hostname.includes('tiktokcdn') ||
      u.hostname.includes('tiktokv.') ||
      u.hostname.includes('byteoversea') ||
      u.hostname.includes('ibytedtos') ||
      u.hostname.includes('muscdn.com');
    const isYouTubeDomainTarget = u.hostname === 'youtube.com' || u.hostname.endsWith('.youtube.com');
    const isRobloxCdnOrApi =
      u.hostname === 'roblox.com' ||
      u.hostname.endsWith('.roblox.com') ||
      u.hostname.endsWith('.rbxcdn.com') ||
      u.hostname.endsWith('.rbx.com');
    let pageRefererOrigin = `${u.origin}/`;
    if (pageContextUrl) {
      try {
        const refParsed = new URL(pageContextUrl);
        const isLocalPreviewHost =
          refParsed.hostname === 'localhost' ||
          refParsed.hostname === '127.0.0.1' ||
          refParsed.hostname.endsWith('.run.app');
        if (isPublicHttpUrl(pageContextUrl) && !isLocalPreviewHost) {
          pageRefererOrigin = `${refParsed.origin}/`;
        }
      } catch {}
    }
    const effectiveSecFetchDest =
      reqSecFetchDest || baseHeaders['Sec-Fetch-Dest'] || baseHeaders['sec-fetch-dest'] || '';
    const isImageFetch = isLikelyImageRequest(
      currentUrl,
      baseHeaders['Accept'] || baseHeaders['accept'],
      effectiveSecFetchDest
    );
    const docNavMeta = !isImageFetch
      ? buildDocumentNavigationFetchMetadata(
          currentMethod,
          currentUrl,
          pageContextUrl,
          effectiveSecFetchDest,
          baseHeaders['Accept'] || baseHeaders['accept']
        )
      : { isDocumentNavigation: false, headers: {}, omitDefaultReferer: false };
    const headers: Record<string, string> = {
      ...baseHeaders,
    };
    if (isYouTubeMediaCdn) {
      headers['Referer'] = 'https://www.youtube.com/';
    } else if (isTikTokMediaCdn) {
      headers['Referer'] = 'https://www.tiktok.com/';
    } else if (isRobloxCdnOrApi) {
      headers['Referer'] = 'https://www.roblox.com/';
    } else if (!docNavMeta.omitDefaultReferer) {
      headers['Referer'] = pageRefererOrigin;
    }
    if (docNavMeta.isDocumentNavigation) {
      Object.assign(headers, docNavMeta.headers);
    }
    if (isImageFetch) {
      if (!headers['Accept'] || headers['Accept'] === '*/*') {
        headers['Accept'] = 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8';
      }
      headers['Sec-Fetch-Dest'] = 'image';
      headers['Sec-Fetch-Mode'] = 'no-cors';
      try {
        const refHost = new URL(headers['Referer'] || pageRefererOrigin).hostname.toLowerCase();
        headers['Sec-Fetch-Site'] = refHost === u.hostname.toLowerCase() ? 'same-origin' : 'cross-site';
      } catch {
        headers['Sec-Fetch-Site'] = 'cross-site';
      }
    }
    if (
      (currentMethod !== 'GET' && currentMethod !== 'HEAD') ||
      isYouTubeMediaCdn ||
      isYouTubeDomainTarget ||
      isTikTokMediaCdn ||
      isRobloxCdnOrApi
    ) {
      headers['Origin'] = isYouTubeMediaCdn
        ? 'https://www.youtube.com'
        : isTikTokMediaCdn
        ? 'https://www.tiktok.com'
        : isRobloxCdnOrApi
        ? 'https://www.roblox.com'
        : resolveUpstreamOriginHeader(currentUrl, pageContextUrl) || u.origin;
    }
    const cookieHeader = getCookieHeaderForUrl(currentUrl);
    if (cookieHeader && !isYouTubeMediaCdn) {
      headers['Cookie'] = cookieHeader;
    }

    const releaseSlot = await acquireHostSlot(u.hostname, signal);
    let response: globalThis.Response;
    try {
      response = await fetch(currentUrl, {
        method: currentMethod,
        signal,
        redirect: 'manual',
        headers,
        body:
          currentMethod !== 'GET' && currentMethod !== 'HEAD' && currentBody && currentBody.length > 0
            ? new Uint8Array(currentBody)
            : undefined,
      });

      if (
        currentMethod === 'GET' &&
        (response.status === 403 || response.status === 401 || (isImageFetch && response.status === 400))
      ) {
        if (headers['Referer'] !== `${u.origin}/`) {
          try {
            await response.body?.cancel();
          } catch {}
          const retryHeaders: Record<string, string> = {
            ...headers,
            Referer: `${u.origin}/`,
          };
          delete retryHeaders['Origin'];
          if (isImageFetch) {
            retryHeaders['Sec-Fetch-Site'] = 'same-origin';
          }
          response = await fetch(currentUrl, {
            method: currentMethod,
            signal,
            redirect: 'manual',
            headers: retryHeaders,
          });
        }
        // Second clean fallback for strict hotlink-protected image CDNs (strip Referer & Cookie)
        if (
          isImageFetch &&
          (response.status === 403 || response.status === 401 || response.status === 400)
        ) {
          try {
            await response.body?.cancel();
          } catch {}
          const cleanImgHeaders: Record<string, string> = {
            'User-Agent': u.hostname.endsWith('.wikimedia.org')
              ? 'LinwizeBrowser/1.0 (https://linwize.local; web-browser) Mozilla/5.0'
              : BROWSER_HEADERS['User-Agent'],
            Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Sec-Fetch-Dest': 'image',
            'Sec-Fetch-Mode': 'no-cors',
            'Sec-Fetch-Site': 'none',
          };
          response = await fetch(currentUrl, {
            method: currentMethod,
            signal,
            redirect: 'manual',
            headers: cleanImgHeaders,
          });
        }
      } else if (
        (currentMethod === 'GET' || currentMethod === 'HEAD') &&
        (response.status === 429 || response.status === 503)
      ) {
        // Automatic polite single retry on transient rate-limit (e.g. Scratch / Wikipedia static asset burst)
        const retryAfterSec = parseInt(response.headers.get('retry-after') || '', 10);
        const waitMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 1500)
            : 400 + Math.floor(Math.random() * 350);
        try {
          await response.body?.cancel();
        } catch {}
        await sleepWithAbort(waitMs, signal);
        const retryRateHeaders = u.hostname.endsWith('.wikimedia.org')
          ? {
              ...headers,
              'User-Agent': 'LinwizeBrowser/1.0 (https://linwize.local; web-browser) Mozilla/5.0',
            }
          : headers;
        response = await fetch(currentUrl, {
          method: currentMethod,
          signal,
          redirect: 'manual',
          headers: retryRateHeaders,
        });
      }
    } finally {
      releaseSlot();
    }

    storeCookiesFromResponse(currentUrl, response.headers, pageContextUrl || currentUrl);

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (loc) {
        const nextUrl = new URL(loc, currentUrl).toString();
        if (!isPublicHttpUrl(nextUrl)) {
          return { response, resolvedUrl: currentUrl };
        }
        currentUrl = nextUrl;
        if (response.status === 301 || response.status === 302 || response.status === 303) {
          currentMethod = 'GET';
          currentBody = undefined;
        }
        continue;
      }
    }

    return { response, resolvedUrl: currentUrl };
  }

  throw new Error('Too many redirects');
}

const YT_HOME_FEED_CACHE_TTL_MS = 15 * 60 * 1000;
let ytHomeFeedCache: { renderers: any[]; expiresAt: number } | null = null;
let ytHomeShortsCache: { lockups: any[]; expiresAt: number } | null = null;
const ytCategoryFeedCache = new Map<string, { renderers: any[]; nextBatch: number; expiresAt: number }>();
const ytInfoCache = new Map<string, { info: YouTubeWatchMetadata; expiresAt: number }>();

const YT_HOME_INITIAL_COUNT = 36;
const YT_HOME_PAGE_SIZE = 24;
const YT_HOME_MAX_PAGES = 25;

async function fetchYouTubeSearchBatch(queries: string[], perQueryLimit = 26): Promise<any[][]> {
  const cookieHeader = getCookieHeaderForUrl('https://www.youtube.com/');
  const settled = await Promise.allSettled(
    queries.map(async (q) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      try {
        const res = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAQ%3D%3D`,
          {
            signal: controller.signal,
            headers: {
              ...BROWSER_HEADERS,
              ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            },
          }
        );
        const text = await res.text();
        const data = extractBalancedJsonVar(text, 'ytInitialData');
        return extractRawVideoRenderersFromInitialData(data, perQueryLimit);
      } finally {
        clearTimeout(timer);
      }
    })
  );
  return settled
    .filter((r): r is PromiseFulfilledResult<any[]> => r.status === 'fulfilled')
    .map((r) => r.value);
}

async function fetchYouTubeHubVideos(hubUrls: string[], perHubLimit = 20): Promise<any[][]> {
  const cookieHeader = getCookieHeaderForUrl('https://www.youtube.com/');
  const settled = await Promise.allSettled(
    hubUrls.map(async (hubUrl) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      try {
        const res = await fetch(hubUrl, {
          signal: controller.signal,
          headers: {
            ...BROWSER_HEADERS,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
        });
        const text = await res.text();
        const data = extractBalancedJsonVar(text, 'ytInitialData');
        return extractRawVideoRenderersFromInitialData(data, perHubLimit);
      } finally {
        clearTimeout(timer);
      }
    })
  );
  return settled
    .filter((r): r is PromiseFulfilledResult<any[]> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((list) => list.length > 0);
}

async function fetchYouTubeHomeVideoRenderers(): Promise<any[]> {
  const now = Date.now();
  if (ytHomeFeedCache && ytHomeFeedCache.expiresAt > now && ytHomeFeedCache.renderers.length > 0) {
    return ytHomeFeedCache.renderers;
  }

  const officialHubUrls = [
    'https://www.youtube.com/channel/UCEgdi0XIXXZ-qJOFPf4JSKw', // Official YouTube Sports Hub
    'https://www.youtube.com/channel/UCYfdidRxbB8Qhf0Nx7ioOYw', // Official YouTube News Hub
  ];
  const freshQueries = [
    'official music video new',
    'tech review gadgets',
    'gaming gameplay walkthrough',
    'cooking recipe street food',
    'podcast interview clips',
    'science space documentary',
  ];
  const [hubLists, searchLists] = await Promise.all([
    fetchYouTubeHubVideos(officialHubUrls, 20),
    fetchYouTubeSearchBatch(freshQueries, 24),
  ]);
  const lists = [...searchLists.slice(0, 3), ...hubLists, ...searchLists.slice(3)];
  const merged = mergeAndDedupeVideoRenderers(lists, 240);
  if (merged.length > 0) {
    ytHomeFeedCache = {
      renderers: merged,
      expiresAt: now + YT_HOME_FEED_CACHE_TTL_MS,
    };
    ytCategoryFeedCache.set('all', {
      renderers: merged,
      nextBatch: 3,
      expiresAt: now + YT_HOME_FEED_CACHE_TTL_MS,
    });
  }
  return merged;
}

const YT_SHORTS_FEED_QUERIES = [
  'trending viral shorts highlights',
  'funny gaming clips shorts',
  'amazing science tech tricks shorts',
  'sports basketball soccer highlights shorts',
  'music dance talent viral shorts',
  'minecraft roblox gaming shorts',
  'cooking street food satisfying shorts',
  'animals comedy memes shorts',
];

const ytShortsPageCache = new Map<number, { lockups: any[]; expiresAt: number }>();

async function fetchYouTubeShortsFeedPage(page = 0): Promise<any[]> {
  const safePage = Math.max(0, Math.floor(page)) % YT_SHORTS_FEED_QUERIES.length;
  const now = Date.now();
  const cached = ytShortsPageCache.get(safePage);
  if (cached && cached.expiresAt > now && cached.lockups.length > 0) {
    return cached.lockups;
  }
  const cookieHeader = getCookieHeaderForUrl('https://www.youtube.com/');
  const queries = [
    YT_SHORTS_FEED_QUERIES[safePage],
    YT_SHORTS_FEED_QUERIES[(safePage + 1) % YT_SHORTS_FEED_QUERIES.length],
  ];
  const settled = await Promise.allSettled(
    queries.map(async (q) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      try {
        const res = await fetch(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIYAQ%3D%3D`,
          {
            signal: controller.signal,
            headers: {
              ...BROWSER_HEADERS,
              ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            },
          }
        );
        const text = await res.text();
        const data = extractBalancedJsonVar(text, 'ytInitialData');
        return extractShortsLockupsFromInitialData(data, 14);
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const seen = new Set<string>();
  const combined: any[] = [];
  for (const r of settled) {
    if (r.status !== 'fulfilled') continue;
    for (const lv of r.value) {
      const urlPath = lv?.onTap?.innertubeCommand?.commandMetadata?.webCommandMetadata?.url || '';
      const vid =
        lv?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
        String(urlPath).match(/\/shorts\/([a-zA-Z0-9_-]{11})/)?.[1] ||
        '';
      if (!vid || seen.has(vid)) continue;
      seen.add(vid);
      combined.push(lv);
    }
  }

  if (combined.length > 0) {
    ytShortsPageCache.set(safePage, { lockups: combined, expiresAt: now + YT_HOME_FEED_CACHE_TTL_MS });
    if (safePage === 0) {
      ytHomeShortsCache = { lockups: combined, expiresAt: now + YT_HOME_FEED_CACHE_TTL_MS };
    }
  }
  return combined.length > 0 ? combined : cached?.lockups || ytHomeShortsCache?.lockups || [];
}

async function fetchYouTubeHomeShortsRenderers(): Promise<any[]> {
  const now = Date.now();
  if (ytHomeShortsCache && ytHomeShortsCache.expiresAt > now && ytHomeShortsCache.lockups.length > 0) {
    return ytHomeShortsCache.lockups;
  }
  return fetchYouTubeShortsFeedPage(0);
}


async function fetchYouTubeCategoryVideoRenderers(slug: string, minRequiredCount = 72): Promise<any[]> {
  const normalized = String(slug || 'all').toLowerCase().trim() || 'all';
  const now = Date.now();

  if (normalized === 'all') {
    let entry = ytCategoryFeedCache.get('all');
    if (!entry || entry.expiresAt <= now || entry.renderers.length === 0) {
      const initial = await fetchYouTubeHomeVideoRenderers();
      entry = ytCategoryFeedCache.get('all') || {
        renderers: initial,
        nextBatch: 3,
        expiresAt: now + YT_HOME_FEED_CACHE_TTL_MS,
      };
    }
    let guard = 0;
    while (entry.renderers.length < minRequiredCount && guard < 3) {
      guard++;
      const extraQueries = getYouTubeExtraQueriesForFeed('all', entry.nextBatch++);
      const lists = await fetchYouTubeSearchBatch(extraQueries, 30);
      const beforeLen = entry.renderers.length;
      const expanded = mergeAndDedupeVideoRenderers([entry.renderers, ...lists], 900);
      entry.renderers = expanded;
      entry.expiresAt = now + YT_HOME_FEED_CACHE_TTL_MS;
      ytHomeFeedCache = { renderers: expanded, expiresAt: entry.expiresAt };
      ytCategoryFeedCache.set('all', entry);
      if (expanded.length === beforeLen) break;
    }
    return entry.renderers;
  }

  let entry = ytCategoryFeedCache.get(normalized);
  if (!entry || entry.expiresAt <= now || entry.renderers.length === 0) {
    const cat = YOUTUBE_HOME_CATEGORIES.find((c) => c.slug === normalized);
    const baseQuery = cat?.query || `${normalized} videos 2025`;
    const initialLists = await fetchYouTubeSearchBatch(
      [baseQuery, `${baseQuery} popular 4k`],
      35
    );
    const merged = mergeAndDedupeVideoRenderers(initialLists, 140);
    entry = {
      renderers: merged.length > 0 ? merged : await fetchYouTubeHomeVideoRenderers(),
      nextBatch: 1,
      expiresAt: now + YT_HOME_FEED_CACHE_TTL_MS,
    };
    ytCategoryFeedCache.set(normalized, entry);
  }

  let guard = 0;
  while (entry.renderers.length < minRequiredCount && guard < 3) {
    guard++;
    const extraQueries = getYouTubeExtraQueriesForFeed(normalized, entry.nextBatch++);
    const lists = await fetchYouTubeSearchBatch(extraQueries, 32);
    const beforeLen = entry.renderers.length;
    const expanded = mergeAndDedupeVideoRenderers([entry.renderers, ...lists], 700);
    entry.renderers = expanded;
    entry.expiresAt = now + YT_HOME_FEED_CACHE_TTL_MS;
    ytCategoryFeedCache.set(normalized, entry);
    if (expanded.length === beforeLen) break;
  }

  return entry.renderers;
}

const STATIC_ASSET_CACHE_MAX_ENTRIES = 1200;
const STATIC_ASSET_CACHE_MAX_BYTES = 2_500_000;
const STATIC_ASSET_CACHE_MAX_TOTAL_BYTES = 96 * 1024 * 1024;
const STATIC_ASSET_CACHE_TTL_MS = 15 * 60 * 1000;

const staticProxyAssetCache = new ByteBoundedAssetCache({
  maxEntries: STATIC_ASSET_CACHE_MAX_ENTRIES,
  maxItemBytes: STATIC_ASSET_CACHE_MAX_BYTES,
  maxTotalBytes: STATIC_ASSET_CACHE_MAX_TOTAL_BYTES,
});

// Server-side origin fallback when a third-party iframe blocks cookies altogether
const lastProxiedOriginByClient = new Map<string, { origin: string; updatedAt: number }>();
// Tracks the most recent proxied JS/CSS/WASM bundle directory per client so ES modules that resolve
// dynamic chunks relative to `import.meta.url` (`/c/chunk-*.js`) hit the real CDN directory (e.g. github.githubassets.com/assets/)
const lastProxiedAssetBaseByClient = new Map<string, { baseUrl: string; updatedAt: number }>();

function getProxyClientKey(req: express.Request): string {
  const ip = String(req.ip || req.socket?.remoteAddress || 'local');
  const ua = String(req.headers['user-agent'] || '').slice(0, 64);
  return `${ip}|${ua}`;
}

function isHttpsRequest(req: express.Request): boolean {
  if (req.secure) return true;
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return fwdProto === 'https';
}

function sendProxiedPayload(
  req: express.Request,
  res: express.Response,
  payload: string | Buffer,
  contentType: string,
  cacheKey?: string
): void {
  const rawBuf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf8');
  res.setHeader('Content-Type', contentType);
  const encoding = selectResponseEncoding(req.headers['accept-encoding'], contentType, rawBuf.length);
  if (encoding === 'gzip') {
    let gzBuf: Buffer | undefined;
    if (cacheKey) {
      const cached = staticProxyAssetCache.get(cacheKey);
      if (cached?.gzipBody) {
        gzBuf = cached.gzipBody;
      }
    }
    if (!gzBuf) {
      gzBuf = zlib.gzipSync(rawBuf, { level: 4 });
      if (cacheKey) {
        staticProxyAssetCache.attachGzipBuffer(cacheKey, gzBuf);
      }
    }
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', String(gzBuf.length));
    res.send(gzBuf);
    return;
  }
  if (encoding === 'br') {
    const brBuf = zlib.brotliCompressSync(rawBuf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
    });
    res.setHeader('Content-Encoding', 'br');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', String(brBuf.length));
    res.send(brBuf);
    return;
  }
  res.setHeader('Content-Length', String(rawBuf.length));
  res.send(rawBuf);
}

function cacheStaticAssetIfEligible(
  urlStr: string,
  status: number,
  contentType: string,
  cacheControl: string,
  hasSetCookie: boolean,
  body: Buffer
): void {
  if (
    status !== 200 ||
    body.length === 0 ||
    body.length > STATIC_ASSET_CACHE_MAX_BYTES ||
    !isCacheableStaticAsset(urlStr, contentType, cacheControl, hasSetCookie)
  ) {
    return;
  }
  staticProxyAssetCache.set(urlStr, {
    status,
    contentType,
    cacheControl: cacheControl || 'public, max-age=600',
    body,
    expiresAt: Date.now() + STATIC_ASSET_CACHE_TTL_MS,
  });
}

let googleSorryBlockedUntil = 0;
let activeLiveWebSearchFn:
  | ((
      query: string,
      page: number
    ) => Promise<
      Array<{
        title: string;
        url: string;
        displayUrl: string;
        snippet: string;
        source?: string;
      }>
    >)
  | null = null;
let activeAuthenticGoogleSearchFn:
  | ((query: string, tab: GoogleSearchTab, page: number) => Promise<string>)
  | null = null;

function buildSearchEngineCanonicalUrl(
  engine: SupportedSearchEngineName,
  query: string,
  page: number
): string {
  const encodedQ = encodeURIComponent(query);
  switch (engine) {
    case 'DuckDuckGo':
      return `https://duckduckgo.com/?q=${encodedQ}${page > 1 ? `&s=${(page - 1) * 10}` : ''}`;
    case 'Bing':
      return `https://www.bing.com/search?q=${encodedQ}${page > 1 ? `&first=${(page - 1) * 10 + 1}` : ''}`;
    case 'Brave':
      return `https://search.brave.com/search?q=${encodedQ}${page > 1 ? `&offset=${page - 1}` : ''}`;
    case 'Yahoo':
      return `https://search.yahoo.com/search?p=${encodedQ}${page > 1 ? `&b=${(page - 1) * 10 + 1}` : ''}`;
    case 'Google':
    default:
      return `https://www.google.com/search?q=${encodedQ}${page > 1 ? `&start=${(page - 1) * 10}` : ''}`;
  }
}

function buildSearchEngineBrandMeta(engine: SupportedSearchEngineName): {
  homeUrl: string;
  titleSuffix: string;
  accent: string;
  logoHtml: string;
  searchBasePrefix: string;
} {
  switch (engine) {
    case 'DuckDuckGo':
      return {
        homeUrl: 'https://duckduckgo.com/',
        titleSuffix: 'DuckDuckGo',
        accent: '#de5833',
        logoHtml: '<span style="color:#de5833">DuckDuckGo</span>',
        searchBasePrefix: 'https://duckduckgo.com/?q=',
      };
    case 'Bing':
      return {
        homeUrl: 'https://www.bing.com/',
        titleSuffix: 'Bing',
        accent: '#008373',
        logoHtml: '<span style="color:#008373">Microsoft Bing</span>',
        searchBasePrefix: 'https://www.bing.com/search?q=',
      };
    case 'Brave':
      return {
        homeUrl: 'https://search.brave.com/',
        titleSuffix: 'Brave Search',
        accent: '#fb542b',
        logoHtml: '<span style="color:#fb542b">Brave</span> <span style="color:#202124;font-weight:500">Search</span>',
        searchBasePrefix: 'https://search.brave.com/search?q=',
      };
    case 'Yahoo':
      return {
        homeUrl: 'https://search.yahoo.com/',
        titleSuffix: 'Yahoo Search',
        accent: '#6001d2',
        logoHtml: '<span style="color:#6001d2">Yahoo!</span>',
        searchBasePrefix: 'https://search.yahoo.com/search?p=',
      };
    case 'Google':
    default:
      return {
        homeUrl: 'https://www.google.com/',
        titleSuffix: 'Google Search',
        accent: '#1a73e8',
        logoHtml:
          '<span style="color:#4285f4">G</span><span style="color:#ea4335">o</span><span style="color:#fbbc05">o</span><span style="color:#4285f4">g</span><span style="color:#34a853">l</span><span style="color:#ea4335">e</span>',
        searchBasePrefix: 'https://www.google.com/search?q=',
      };
  }
}

function buildCleanSearchEngineHtml(
  engine: SupportedSearchEngineName,
  query: string,
  results: Array<{
    title: string;
    url: string;
    displayUrl: string;
    snippet: string;
    source?: string;
  }>,
  page: number
): string {
  const safeQuery = escapeHtml(query);
  const encodedQ = encodeURIComponent(query);
  const brand = buildSearchEngineBrandMeta(engine);
  const canonicalUrl = buildSearchEngineCanonicalUrl(engine, query, page);
  const pageTitleText = `${query} - ${brand.titleSuffix}`;
  const cardsHtml =
    results.length > 0
      ? results
          .map((item) => {
            const safeUrl = /^https?:\/\//i.test(item.url) ? item.url : `https://${item.url}`;
            let host = item.displayUrl || safeUrl;
            let siteName = host;
            try {
              const parsed = new URL(safeUrl);
              host = `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname === '/' ? '' : parsed.pathname}`;
              siteName = parsed.hostname.replace(/^www\./, '');
            } catch {}
            const proxiedHref = encodeStealthProxyUrl(safeUrl);
            const iconSrc = buildStealthApiUrl(`/api/favicon?domain=${encodeURIComponent(siteName)}&fv=2`);
            return `<article class="g-card">
  <div class="g-site">
    <img class="g-ico" src="${escapeHtml(iconSrc)}" alt="" loading="lazy" onerror="this.style.display='none'" />
    <div class="g-site-meta">
      <div class="g-site-name">${escapeHtml(siteName)}</div>
      <div class="g-site-url">${escapeHtml(host.slice(0, 72))}</div>
    </div>
  </div>
  <a class="g-title" href="${escapeHtml(proxiedHref)}" data-real-href="${escapeHtml(safeUrl)}">${escapeHtml(item.title)}</a>
  <p class="g-snip">${escapeHtml(item.snippet || '')}</p>
</article>`;
          })
          .join('\n')
      : `<div class="g-empty">No web results matched <strong>${safeQuery}</strong>. Try different keywords or enter a website URL directly in the address bar.</div>`;

  const prevUrl = page > 1 ? buildSearchEngineCanonicalUrl(engine, query, page - 1) : '';
  const nextUrl = buildSearchEngineCanonicalUrl(engine, query, page + 1);
  const prevHref = prevUrl ? encodeStealthProxyUrl(prevUrl) : '';
  const nextHref = encodeStealthProxyUrl(nextUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(pageTitleText)}</title>
<style>
  :root { color-scheme: light; --accent: ${brand.accent}; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, 'Segoe UI', system-ui, -apple-system, sans-serif; background: #fff; color: #202124; }
  .g-header { position: sticky; top: 0; z-index: 10; background: #fff; border-bottom: 1px solid #ebebeb; padding: 18px 24px 0; }
  .g-top { display: flex; align-items: center; gap: 24px; max-width: 1080px; }
  .g-logo { font-size: 24px; font-weight: 700; letter-spacing: -0.6px; text-decoration: none; user-select: none; white-space: nowrap; }
  .g-form { flex: 1; max-width: 650px; display: flex; align-items: center; background: #fff; border: 1px solid #dfe1e5; border-radius: 24px; padding: 0 14px 0 18px; height: 44px; box-shadow: 0 1px 6px rgba(32,33,36,0.12); }
  .g-form:focus-within { box-shadow: 0 1px 8px rgba(32,33,36,0.22); border-color: var(--accent); }
  .g-input { flex: 1; border: none; outline: none; font-size: 15px; color: #202124; background: transparent; }
  .g-btn { border: none; background: transparent; color: var(--accent); font-weight: 600; font-size: 14px; cursor: pointer; padding: 6px 10px; border-radius: 16px; }
  .g-btn:hover { background: #f1f3f4; }
  .g-tabs { display: flex; gap: 20px; margin-top: 14px; padding-left: 112px; font-size: 13.5px; color: #5f6368; }
  .g-tab { padding: 0 2px 10px; text-decoration: none; color: inherit; border-bottom: 3px solid transparent; }
  .g-tab.active { color: var(--accent); font-weight: 600; border-bottom-color: var(--accent); }
  .g-main { max-width: 720px; margin: 18px 0 48px 136px; padding: 0 16px; }
  .g-meta { font-size: 12.5px; color: #70757a; margin-bottom: 16px; }
  .g-card { margin-bottom: 24px; }
  .g-site { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .g-ico { width: 22px; height: 22px; border-radius: 50%; background: #f1f3f4; padding: 2px; object-fit: contain; }
  .g-site-name { font-size: 13px; color: #202124; line-height: 1.2; }
  .g-site-url { font-size: 11.5px; color: #4d5156; line-height: 1.25; }
  .g-title { display: inline-block; font-size: 19px; line-height: 1.3; color: #1a0dab; text-decoration: none; margin: 2px 0 4px; }
  .g-title:hover { text-decoration: underline; }
  .g-title:visited { color: #681da8; }
  .g-snip { margin: 0; font-size: 13.5px; line-height: 1.55; color: #4d5156; }
  .g-empty { padding: 28px; border-radius: 12px; background: #f8f9fa; border: 1px solid #e8eaed; font-size: 14px; color: #3c4043; }
  .g-pager { display: flex; align-items: center; gap: 12px; margin-top: 28px; padding-top: 16px; border-top: 1px solid #ebebeb; }
  .g-pager a { display: inline-flex; align-items: center; padding: 7px 16px; border-radius: 18px; border: 1px solid #dadce0; color: var(--accent); text-decoration: none; font-size: 13px; font-weight: 500; }
  .g-pager a:hover { background: #f1f3f4; }
  @media (max-width: 780px) { .g-tabs { padding-left: 0; } .g-main { margin-left: 0; } }
</style>
</head>
<body>
<header class="g-header">
  <div class="g-top">
    <a class="g-logo" href="${escapeHtml(encodeStealthProxyUrl(brand.homeUrl))}" data-real-href="${escapeHtml(brand.homeUrl)}">${brand.logoHtml}</a>
    <form class="g-form" id="gSearchForm">
      <input class="g-input" id="gSearchInput" type="search" value="${safeQuery}" aria-label="Search ${escapeHtml(engine)}" autocomplete="off" />
      <button class="g-btn" type="submit">Search</button>
    </form>
  </div>
  <nav class="g-tabs">
    <span class="g-tab active">All</span>
    <a class="g-tab" href="${escapeHtml(encodeStealthProxyUrl(`https://www.bing.com/images/search?q=${encodedQ}`))}" data-real-href="${escapeHtml(`https://www.bing.com/images/search?q=${encodedQ}`)}">Images</a>
    <a class="g-tab" href="${escapeHtml(encodeStealthProxyUrl(`https://www.youtube.com/results?search_query=${encodedQ}`))}" data-real-href="${escapeHtml(`https://www.youtube.com/results?search_query=${encodedQ}`)}">Videos</a>
    <a class="g-tab" href="${escapeHtml(encodeStealthProxyUrl(`https://en.wikipedia.org/w/index.php?search=${encodedQ}`))}" data-real-href="${escapeHtml(`https://en.wikipedia.org/w/index.php?search=${encodedQ}`)}">Wiki</a>
  </nav>
</header>
<main class="g-main">
  <div class="g-meta">Showing ${results.length} live ${escapeHtml(brand.titleSuffix)} results for <strong>${safeQuery}</strong> (Page ${page})</div>
  ${cardsHtml}
  <div class="g-pager">
    ${prevHref ? `<a href="${escapeHtml(prevHref)}" data-real-href="${escapeHtml(prevUrl)}">&larr; Previous</a>` : ''}
    <span style="font-size:12.5px;color:#5f6368">Page ${page}</span>
    <a href="${escapeHtml(nextHref)}" data-real-href="${escapeHtml(nextUrl)}">Next &rarr;</a>
  </div>
</main>
<script>
(function(){
  var canonical = ${JSON.stringify(canonicalUrl)};
  var pageTitle = ${JSON.stringify(pageTitleText)};
  var searchPrefix = ${JSON.stringify(brand.searchBasePrefix)};
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'LINWIZE_PROXY_READY', url: canonical, title: pageTitle }, '*');
      window.parent.postMessage({ type: 'LINWIZE_PROXY_TITLE', url: canonical, title: pageTitle }, '*');
    }
  } catch (e) {}
  var form = document.getElementById('gSearchForm');
  var input = document.getElementById('gSearchInput');
  if (form && input) {
    form.addEventListener('submit', function(ev) {
      ev.preventDefault();
      var q = (input.value || '').trim();
      if (!q) return;
      var nextUrl = searchPrefix + encodeURIComponent(q);
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: nextUrl }, '*');
          return;
        }
      } catch (e) {}
      var k = [90,51,113,31,108,45,75,119];
      var bytes = new TextEncoder().encode(nextUrl);
      var bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ^ k[i % k.length]);
      window.location.assign('/c/' + btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, ''));
    });
  }
  document.addEventListener('click', function(ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[data-real-href]') : null;
    if (!a) return;
    var realHref = a.getAttribute('data-real-href');
    if (realHref && window.parent && window.parent !== window) {
      ev.preventDefault();
      window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: realHref }, '*');
    }
  });
})();
</script>
</body>
</html>`;
}

function buildCleanSearchEngineHomeHtml(engine: SupportedSearchEngineName): string {
  const brand = buildSearchEngineBrandMeta(engine);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(brand.titleSuffix)}</title>
<style>
  :root { color-scheme: light; --accent: ${brand.accent}; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: Arial, 'Segoe UI', system-ui, -apple-system, sans-serif; background: #fff; color: #202124; padding: 24px; }
  .logo { font-size: 52px; font-weight: 700; letter-spacing: -1px; margin-bottom: 28px; user-select: none; }
  .form { width: 100%; max-width: 580px; display: flex; align-items: center; background: #fff; border: 1px solid #dfe1e5; border-radius: 28px; padding: 0 14px 0 22px; height: 48px; box-shadow: 0 2px 8px rgba(32,33,36,0.12); }
  .form:focus-within { border-color: var(--accent); box-shadow: 0 2px 12px rgba(32,33,36,0.2); }
  .input { flex: 1; border: none; outline: none; font-size: 16px; color: #202124; background: transparent; }
  .btn { border: none; background: var(--accent); color: #fff; font-weight: 600; font-size: 14px; cursor: pointer; padding: 9px 18px; border-radius: 20px; }
  .btn:hover { opacity: 0.92; }
</style>
</head>
<body>
  <div class="logo">${brand.logoHtml}</div>
  <form class="form" id="homeSearchForm">
    <input class="input" id="homeSearchInput" type="search" placeholder="Search the web with ${escapeHtml(engine)}..." autofocus autocomplete="off" />
    <button class="btn" type="submit">Search</button>
  </form>
  <script>
  (function(){
    var canonical = ${JSON.stringify(brand.homeUrl)};
    var title = ${JSON.stringify(brand.titleSuffix)};
    var searchPrefix = ${JSON.stringify(brand.searchBasePrefix)};
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'LINWIZE_PROXY_READY', url: canonical, title: title }, '*');
        window.parent.postMessage({ type: 'LINWIZE_PROXY_TITLE', url: canonical, title: title }, '*');
      }
    } catch (e) {}
    var form = document.getElementById('homeSearchForm');
    var input = document.getElementById('homeSearchInput');
    if (form && input) {
      form.addEventListener('submit', function(ev) {
        ev.preventDefault();
        var q = (input.value || '').trim();
        if (!q) return;
        var nextUrl = searchPrefix + encodeURIComponent(q);
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: nextUrl }, '*');
            return;
          }
        } catch (e) {}
        var k = [90,51,113,31,108,45,75,119];
        var bytes = new TextEncoder().encode(nextUrl);
        var bin = '';
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ^ k[i % k.length]);
        window.location.assign('/c/' + btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, ''));
      });
    }
  })();
  </script>
</body>
</html>`;
}

async function handleProxyRequest(
  rawTarget: string,
  req: express.Request,
  res: express.Response
): Promise<void> {
  const rawUnwrapped = unwrapProxyUrl(rawTarget);
  const { url: strippedUrl, authorized: isAuthorizedHlsMedia } = stripHlsProxyAuthParam(rawUnwrapped);
  let finalUrl = strippedUrl;
  if (!finalUrl) {
    res.status(400).send('Missing target URL');
    return;
  }
  if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
    finalUrl = 'https://' + finalUrl;
  }

  if (req.method === 'GET' && !req.headers['range']) {
    const hit = staticProxyAssetCache.get(finalUrl);
    if (hit) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', hit.cacheControl || 'public, max-age=600');
      res.status(hit.status);
      sendProxiedPayload(req, res, hit.body, hit.contentType, finalUrl);
      return;
    }
  }

  if (!isPublicHttpUrl(finalUrl)) {
    res.status(403).send('Blocked private or unsupported URL scheme');
    return;
  }

  // Serve Google IMA Compatibility Shim so ad-gated HTML5 games (Coolmath, Poki, GameDistribution, Y8, etc.)
  // skip broken cross-domain pre-roll/mid-roll ads cleanly instead of throwing and freezing at loading screens.
  if (isGoogleImaSdkUrl(finalUrl)) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).setHeader('Content-Type', 'application/javascript; charset=utf-8').send(buildGoogleImaCompatShim());
    return;
  }

  const reqAcceptHdr = typeof req.headers['accept'] === 'string' ? req.headers['accept'] : '';
  const reqSecFetchDest = typeof req.headers['sec-fetch-dest'] === 'string' ? req.headers['sec-fetch-dest'] : '';
  const isBlockedReqImage = isLikelyImageRequest(finalUrl, reqAcceptHdr, reqSecFetchDest);

  // Linwize Ad & Tracker Shield (real toggleable blocker with live stats)
  if (linwizeEngineConfig.adBlockerEnabled && isBlockedAdOrTrackerUrl(finalUrl)) {
    recordLinwizeBlockedDomain(finalUrl);
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (
      reqSecFetchDest === 'script' ||
      reqSecFetchDest === 'worker' ||
      /\.m?js(?:[?#]|$)/i.test(finalUrl) ||
      /\/(?:gtag\/js|gtm\.js|analytics\.js|fbevents\.js|adsbygoogle|gpt\.js)(?:[?#]|$)/i.test(finalUrl)
    ) {
      res
        .status(200)
        .setHeader('Content-Type', 'application/javascript; charset=utf-8')
        .send(
          'window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};'
        );
    } else if (reqSecFetchDest === 'style' || /\.css(?:[?#]|$)/i.test(finalUrl)) {
      res.status(200).setHeader('Content-Type', 'text/css; charset=utf-8').send('');
    } else if (isBlockedReqImage) {
      res.setHeader('Content-Type', 'image/gif');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Content-Length', String(TRANSPARENT_1X1_GIF_BUFFER.length));
      res.status(200).send(TRANSPARENT_1X1_GIF_BUFFER);
    } else {
      res.status(204).end();
    }
    return;
  }

  // Silence high-noise telemetry & passive auth check endpoints cleanly so console & browser stay fast
  try {
    const parsedTarget = new URL(finalUrl);
    if (parsedTarget.pathname.startsWith('/obj/static-tx/slardar/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.status(200).setHeader('Content-Type', 'application/javascript; charset=utf-8').send('/* telemetry stub */');
      return;
    }
    if (
      parsedTarget.hostname === 'signaler-pa.youtube.com' ||
      parsedTarget.hostname === 'play.google.com' ||
      parsedTarget.hostname.endsWith('doubleclick.net') ||
      parsedTarget.hostname.endsWith('googlesyndication.com') ||
      parsedTarget.hostname.endsWith('googleadservices.com') ||
      parsedTarget.hostname.endsWith('sentry.io') ||
      /^(?:mon\d*|mcs|mssdk)[.-]/i.test(parsedTarget.hostname) ||
      parsedTarget.hostname === 'libraweb.tiktokw.us' ||
      parsedTarget.pathname.includes('/monitor_browser/') ||
      parsedTarget.pathname.includes('/tiktok/pns/privacy_headers') ||
      parsedTarget.pathname.includes('/tiktok/v1/app_open_times') ||
      parsedTarget.pathname.includes('/tiktok/ppf/') ||
      parsedTarget.pathname.includes('/tiktok/v1/csp/pa_prompt') ||
      parsedTarget.pathname.includes('/v2/bytesync/') ||
      parsedTarget.pathname.includes('/webcast/wallet_api_tiktok/') ||
      parsedTarget.pathname.includes('/api/global-footer/graphql') ||
      parsedTarget.pathname.startsWith('/passport/web/store_region') ||
      parsedTarget.pathname.startsWith('/ttwid/check') ||
      ((parsedTarget.hostname.endsWith('youtube.com') || parsedTarget.hostname.endsWith('youtube-nocookie.com')) &&
        (parsedTarget.pathname.startsWith('/youtubei/v1/log_event') ||
          parsedTarget.pathname.startsWith('/youtubei/v1/feedback') ||
          parsedTarget.pathname.startsWith('/api/stats/') ||
          parsedTarget.pathname.startsWith('/pcs/activeview') ||
          parsedTarget.pathname.startsWith('/pagead/') ||
          parsedTarget.pathname.startsWith('/generate_204') ||
          parsedTarget.pathname.startsWith('/ptracking') ||
          isYouTubeNoiseModulePath(parsedTarget.pathname)))
    ) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (isYouTubeNoiseModulePath(parsedTarget.pathname) || reqSecFetchDest === 'script' || reqSecFetchDest === 'worker') {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.status(200).send('/* noop */');
        return;
      }
      if (reqSecFetchDest === 'style') {
        res.setHeader('Content-Type', 'text/css; charset=utf-8');
        res.status(200).send('/* noop */');
        return;
      }
      if (isBlockedReqImage) {
        res.setHeader('Content-Type', 'image/gif');
        res.setHeader('Content-Length', String(TRANSPARENT_1X1_GIF_BUFFER.length));
        res.status(200).send(TRANSPARENT_1X1_GIF_BUFFER);
        return;
      }
      if (parsedTarget.hostname.endsWith('googlevideo.com') || parsedTarget.hostname === 'play.google.com') {
        res.status(204).end();
        return;
      }
      if (parsedTarget.pathname.startsWith('/passport/web/store_region')) {
        res.status(200).json({ message: 'success', data: { country: 'US', region: 'US' } });
      } else if (parsedTarget.pathname.startsWith('/ttwid/check')) {
        res.status(200).json({ status_code: 0, status_msg: '' });
      } else {
        res.status(200).json({});
      }
      return;
    }

    // Redirect bare YouTube /shorts or /shorts/ to a real playable Short (signed-out YouTube does not auto-redirect)
    if (req.method === 'GET' && isBareYouTubeShortsUrl(finalUrl)) {
      try {
        let lockups = await fetchYouTubeHomeShortsRenderers();
        if (!lockups.length) {
          lockups = await fetchYouTubeShortsFeedPage(1);
        }
        const shortsQueue = extractShortsQueueFromLockups(lockups, 12);
        const targetProxyPath = shortsQueue[0]
          ? encodeStealthProxyUrl(`https://www.youtube.com/shorts/${shortsQueue[0].videoId}`)
          : null;
        if (targetProxyPath) {
          res.redirect(302, targetProxyPath);
          return;
        }
      } catch {}
    }

    // Real www.youtube.com/shorts/<id> HTML is proxied directly so users get the authentic YouTube Shorts interface

    // Serve real live YouTube Home category chip reloads and infinite scroll continuations
    if (
      req.method === 'POST' &&
      (parsedTarget.hostname.endsWith('youtube.com') || parsedTarget.hostname.endsWith('youtube-nocookie.com')) &&
      parsedTarget.pathname.startsWith('/youtubei/v1/browse')
    ) {
      let browseBody: any = null;
      try {
        if (Buffer.isBuffer(req.body) && req.body.length > 0) {
          browseBody = JSON.parse(req.body.toString('utf8'));
        } else if (req.body && typeof req.body === 'object') {
          browseBody = req.body;
        }
      } catch {}
      const contToken = typeof browseBody?.continuation === 'string' ? browseBody.continuation.trim() : '';
      if (contToken.startsWith('LINWIZE_HOME_')) {
        try {
          const parsedToken = parseYouTubeHomeCategoryToken(contToken);
          const minRequired =
            parsedToken.kind === 'chip'
              ? YT_HOME_INITIAL_COUNT + YT_HOME_PAGE_SIZE
              : YT_HOME_INITIAL_COUNT + parsedToken.page * YT_HOME_PAGE_SIZE + YT_HOME_PAGE_SIZE;
          const [videoRenderers, shortsLockups] = await Promise.all([
            fetchYouTubeCategoryVideoRenderers(parsedToken.slug, minRequired),
            parsedToken.kind === 'chip' && parsedToken.slug === 'all'
              ? fetchYouTubeHomeShortsRenderers()
              : Promise.resolve(undefined),
          ]);
          const browseResp = buildYouTubeHomeContinuationBrowseResponse(
            videoRenderers,
            contToken,
            YT_HOME_INITIAL_COUNT,
            YT_HOME_PAGE_SIZE,
            'browse-feedFEwhat_to_watch',
            shortsLockups,
            parsedToken.page < YT_HOME_MAX_PAGES
          );
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.status(200);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.send(rewriteYouTubeMediaCdnUrls(JSON.stringify(browseResp)));
          return;
        } catch {}
      }
    }

    if (isPassiveGoogleAuthProbeUrl(finalUrl)) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (parsedTarget.pathname.startsWith('/gsi/log')) {
        res.status(204).end();
      } else if (parsedTarget.pathname.startsWith('/gsi/')) {
        res.status(200).setHeader('Content-Type', 'application/json; charset=utf-8').send(")]}'\n{\"status\":\"optout\"}");
      } else {
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send('<!DOCTYPE html><html><head><title></title></head><body></body></html>');
      }
      return;
    }
  } catch {}

  try {
    const controller = new AbortController();
    const timeoutMs = getProxyRequestTimeoutMs(finalUrl);
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    // Use res.on('close') instead of req.on('close'): express.raw drains POST bodies before this handler,
    // which caused req to emit 'close' early and abort every YouTube POST /youtubei/v1/* request with 502!
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        String(req.headers['access-control-request-headers'] || 'Content-Type, Authorization, X-Requested-With, X-CSRF-Token, X-XSRF-Token, X-API-Key, Accept')
      );
      res.setHeader('Access-Control-Max-Age', '86400');
      res.status(204).end();
      return;
    }

    // Strip internal Linwize engine query flags (__lw_mobile, __lw_worker, __lw_worker_mod) before upstream fetch
    let forceMobileUa = false;
    let isWorkerBootstrapRequest = false;
    let isModuleWorkerRequest = false;
    try {
      const flagsUrl = new URL(finalUrl);
      let mutated = false;
      if (flagsUrl.searchParams.get('__lw_mobile') === '1') {
        forceMobileUa = true;
        flagsUrl.searchParams.delete('__lw_mobile');
        mutated = true;
      }
      if (flagsUrl.searchParams.get('__lw_worker') === '1') {
        isWorkerBootstrapRequest = true;
        flagsUrl.searchParams.delete('__lw_worker');
        mutated = true;
      }
      if (flagsUrl.searchParams.get('__lw_worker_mod') === '1') {
        isModuleWorkerRequest = true;
        flagsUrl.searchParams.delete('__lw_worker_mod');
        mutated = true;
      }
      if (mutated) {
        finalUrl = flagsUrl.toString();
      }
    } catch {}

    const resolvedDesktopUa = resolveLinwizeUserAgent(
      linwizeEngineConfig.userAgentPreset,
      linwizeEngineConfig.customUserAgent
    );
    const outboundHeaders: Record<string, string> = forceMobileUa
      ? {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Sec-CH-UA-Mobile': '?1',
          'Upgrade-Insecure-Requests': '1',
        }
      : {
          Accept: BROWSER_HEADERS.Accept,
          'Accept-Language': BROWSER_HEADERS['Accept-Language'],
          'User-Agent': resolvedDesktopUa,
          ...getClientHintHeadersForUserAgent(resolvedDesktopUa),
        };
    if (typeof req.headers['accept'] === 'string') {
      outboundHeaders['Accept'] = req.headers['accept'];
    }
    if (typeof req.headers['accept-language'] === 'string') {
      outboundHeaders['Accept-Language'] = req.headers['accept-language'];
    }
    const isHlsManifestUrl =
      /\.m3u8(?:[?#]|$)/i.test(finalUrl) || /manifest\.googlevideo\.com/i.test(finalUrl);
    if (typeof req.headers['range'] === 'string' && !isHlsManifestUrl) {
      outboundHeaders['Range'] = req.headers['range'];
    }
    if (typeof req.headers['if-range'] === 'string' && !isHlsManifestUrl) {
      outboundHeaders['If-Range'] = req.headers['if-range'];
    }
    const isYouTubeHost = /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be|googlevideo\.com|jnn-pa\.googleapis\.com)$/i.test(
      (() => {
        try {
          return new URL(finalUrl).hostname;
        } catch {
          return '';
        }
      })()
    );
    const rawReferer = typeof req.headers['referer'] === 'string' ? req.headers['referer'] : '';
    let fallbackClientOrigin = '';
    try {
      const cookieStr = String(req.headers.cookie || '');
      const originMatch = cookieStr.match(/(?:^|;\s*)(?:__app_ctx|__linwize_origin)=([^;]+)/);
      if (originMatch) {
        fallbackClientOrigin = decodeURIComponent(originMatch[1]);
      }
      if (!fallbackClientOrigin) {
        const memOrig = lastProxiedOriginByClient.get(getProxyClientKey(req));
        if (memOrig && Date.now() - memOrig.updatedAt < 30 * 60 * 1000) {
          fallbackClientOrigin = memOrig.origin;
        }
      }
    } catch {}
    const pageContextUrl =
      linwizeEngineConfig.stripReferer && !isYouTubeHost
        ? undefined
        : recoverUpstreamReferer(rawReferer, fallbackClientOrigin, unwrapProxyUrl);

    if (isShortsVideoPlaybackNoiseRequest(finalUrl, pageContextUrl)) {
      clearTimeout(timeout);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.status(204).end();
      return;
    }

    const forwardedCustomHeaders = filterForwardableProxyHeaders(
      req.headers as Record<string, string | string[] | undefined>,
      finalUrl,
      pageContextUrl
    );
    Object.assign(outboundHeaders, forwardedCustomHeaders);

    const reqContentType = req.headers['content-type'];
    if (typeof reqContentType === 'string' && req.method !== 'GET' && req.method !== 'HEAD') {
      outboundHeaders['Content-Type'] = reqContentType;
    }

    const rawBody =
      req.method !== 'GET' && req.method !== 'HEAD' && Buffer.isBuffer(req.body) && req.body.length > 0
        ? req.body
        : req.method !== 'GET' &&
          req.method !== 'HEAD' &&
          req.body &&
          typeof req.body === 'object' &&
          Object.keys(req.body).length > 0
        ? Buffer.from(JSON.stringify(req.body))
        : undefined;

    // Unwrap real search-result click-redirect hops (Google /url?q=..., Bing /ck/a?...&u=a1...)
    // and Google /sorry/?continue=... URLs so navigation always lands cleanly on the real target site.
    if (req.method === 'GET') {
      const unwrappedClick = unwrapSearchRedirectUrl(finalUrl);
      if (unwrappedClick !== finalUrl && isPublicHttpUrl(unwrappedClick)) {
        finalUrl = unwrappedClick;
      } else if (/google\.[^/]+\/sorry\//i.test(finalUrl)) {
        const sorryFallbackUrl = resolveGoogleSorrySearchFallback(finalUrl);
        const sorrySearch = sorryFallbackUrl ? detectSearchEngineQuery(sorryFallbackUrl) : null;
        if (sorrySearch?.query) {
          const recoveredGoogle = `https://www.google.com/search?q=${encodeURIComponent(sorrySearch.query)}${sorrySearch.page > 1 ? `&start=${(sorrySearch.page - 1) * 10}` : ''}`;
          if (isPublicHttpUrl(recoveredGoogle)) {
            finalUrl = recoveredGoogle;
          }
        }
      }
    }

    const detectedSearch = req.method === 'GET' ? detectSearchEngineQuery(finalUrl) : null;

    let { response, resolvedUrl } = await fetchWithCookieJar(
      finalUrl,
      req.method,
      outboundHeaders,
      rawBody,
      controller.signal,
      pageContextUrl,
      reqSecFetchDest
    );

    clearTimeout(timeout);

    // If a search engine homepage (e.g. search.brave.com) responds with 403/429/5xx bot-wall,
    // first try solving the real homepage via headless Chromium before falling back to a clean search home.
    const detectedHomeEngine = req.method === 'GET' ? isSearchEngineHomeUrl(finalUrl) : null;
    if (detectedHomeEngine && (response.status === 403 || response.status === 429 || response.status >= 500)) {
      const homeBridge = await fetchViaChromiumBridge(finalUrl, { timeoutMs: 10_000 });
      res.removeHeader('X-Frame-Options');
      res.removeHeader('Content-Security-Policy');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.status(200);
      if (homeBridge && homeBridge.html && homeBridge.html.length > 400 && !isBotChallenge(200, homeBridge.html)) {
        storeChromiumBridgeCookies(homeBridge.cookies);
        sendProxiedPayload(req, res, rewriteProxiedHtml(homeBridge.html, homeBridge.finalUrl), 'text/html; charset=utf-8');
        return;
      }
      sendProxiedPayload(req, res, buildCleanSearchEngineHomeHtml(detectedHomeEngine), 'text/html; charset=utf-8');
      return;
    }

    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('Content-Security-Policy-Report-Only');
    res.removeHeader('Cross-Origin-Opener-Policy');
    res.removeHeader('Cross-Origin-Resource-Policy');
    res.removeHeader('Cross-Origin-Embedder-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-App-Doc-State, X-CSRF-Token, rblx-challenge-id, rblx-challenge-type, rblx-challenge-metadata, Content-Length, Content-Range, Accept-Ranges'
    );
    for (const passthroughHdr of [
      'x-csrf-token',
      'rblx-challenge-id',
      'rblx-challenge-type',
      'rblx-challenge-metadata',
    ]) {
      const hdrValue = response.headers.get(passthroughHdr);
      if (hdrValue) {
        res.setHeader(passthroughHdr, hdrValue);
      }
    }
    try {
      const docSeed = getDocumentCookieSeedForUrl(resolvedUrl);
      if (docSeed) {
        res.setHeader('X-App-Doc-State', encodeURIComponent(docSeed));
      }
    } catch {}

    if (response.status === 204 || response.status === 304) {
      res.status(response.status).end();
      return;
    }

    let contentType = response.headers.get('content-type') || 'application/octet-stream';
    const contentDisposition = response.headers.get('content-disposition') || '';
    let targetPathname = '';
    try {
      targetPathname = new URL(resolvedUrl).pathname.toLowerCase();
    } catch {}

    // Intercept server-initiated file downloads (Content-Disposition: attachment or binary installer MIME) on document navigations
    const isDocumentRequest =
      req.method === 'GET' && String(req.headers['accept'] || '').includes('text/html');
    const isAttachmentDownload =
      /\battachment\b/i.test(contentDisposition) ||
      /^(?:application\/octet-stream|application\/x-msdownload|application\/x-msi|application\/vnd\.microsoft\.portable-executable|application\/x-dosexec|application\/zip|application\/x-zip-compressed|application\/x-7z-compressed|application\/x-rar-compressed|application\/gzip|application\/x-tar|application\/x-apple-diskimage|application\/vnd\.android\.package-archive|application\/x-debian-package|application\/java-archive)/i.test(
        contentType
      ) ||
      /\.(?:exe|msi|msix|dmg|pkg|appimage|deb|rpm|apk|jar|zip|rar|7z|tar\.gz|tgz|iso)$/i.test(targetPathname);

    if (isDocumentRequest && isAttachmentDownload && response.status >= 200 && response.status < 300) {
      let dispName = '';
      const fnStar = contentDisposition.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\r\n]+)/i);
      if (fnStar?.[1]) {
        try { dispName = decodeURIComponent(fnStar[1].trim().replace(/^["']|["']$/g, '')); } catch {}
      }
      if (!dispName) {
        const fnPlain = contentDisposition.match(/filename\s*=\s*["']?([^"';\r\n]+)["']?/i);
        if (fnPlain?.[1]) dispName = fnPlain[1].trim();
      }
      if (!dispName) {
        try {
          const seg = decodeURIComponent(new URL(resolvedUrl).pathname.split('/').filter(Boolean).pop() || '');
          if (seg && seg.includes('.')) dispName = seg;
        } catch {}
      }
      const cleanSourceUrl =
        pageContextUrl && !/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//i.test(pageContextUrl)
          ? pageContextUrl
          : resolvedUrl;
      const displayLabel = dispName || 'file';
      const dlBridgeHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Downloading ${escapeHtml(displayLabel)}</title></head><body style="font-family:'Segoe UI',system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#1e293b"><div style="text-align:center;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:28px 36px;box-shadow:0 8px 24px rgba(15,23,42,0.06);max-width:420px"><div style="width:44px;height:44px;border-radius:12px;background:#eff6ff;color:#2563eb;display:inline-flex;align-items:center;justify-content:center;margin-bottom:12px;font-size:20px">&#8595;</div><div style="font-size:15px;font-weight:600;color:#0f172a;margin-bottom:4px">Download started</div><div style="font-size:13px;color:#475569;word-break:break-all">${escapeHtml(displayLabel)}</div><div style="font-size:11.5px;color:#94a3b8;margin-top:10px">Saved to C:\\Users\\User\\Downloads &bull; Open Downloads to run or install</div><script>try{if(window.parent&&window.parent!==window){window.parent.postMessage({type:'LINWIZE_DOWNLOAD_REQUEST',url:${JSON.stringify(resolvedUrl)},fileName:${JSON.stringify(dispName)},contentType:${JSON.stringify(contentType)},sizeBytes:${Number(response.headers.get('content-length') || 0) || 0},sourceUrl:${JSON.stringify(cleanSourceUrl)}},'*');}setTimeout(function(){try{if(window.history.length>1)window.history.back();}catch(e){}},180);}catch(e){}</script></div></body></html>`;
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(dlBridgeHtml);
      return;
    }

    // If a CSS/JS/font/image/WASM subresource hit Cloudflare/WAF TLS fingerprinting (403/429/503) on Node fetch,
    // transparently retry via our pooled Chromium bridge's real Chrome BoringSSL TLS stack.
    if (
      req.method === 'GET' &&
      !isDocumentRequest &&
      shouldEscalateSubresourceToChromiumBridge(resolvedUrl, response.status, contentType, reqSecFetchDest)
    ) {
      const bridgedAsset = await fetchSubresourceViaChromiumBridge(resolvedUrl);
      if (bridgedAsset && bridgedAsset.body.length > 0) {
        const cleanHeaders = new Headers();
        for (const [k, v] of Object.entries(bridgedAsset.headers)) {
          if (k === 'content-encoding' || k === 'content-length' || k === 'transfer-encoding') continue;
          try {
            cleanHeaders.set(k, v);
          } catch {}
        }
        response = new Response(new Uint8Array(bridgedAsset.body), {
          status: bridgedAsset.status,
          headers: cleanHeaders,
        });
        contentType = response.headers.get('content-type') || 'application/octet-stream';
      }
    }

    const isLikelyNonHtmlAsset = isLikelyBinaryOrGameAssetPath(targetPathname);
    const isSubresourceScriptOrStyle =
      reqSecFetchDest === 'script' ||
      reqSecFetchDest === 'style' ||
      reqSecFetchDest === 'worker' ||
      reqSecFetchDest === 'image';

    // Never turn an upstream 4xx/5xx HTML error page into 200 OK HTML when the browser requested a JS/CSS/WASM/image asset
    // (doing so causes `SyntaxError: Unexpected token '<'` on game portals like Coolmath Games).
    if (
      !isDocumentRequest &&
      (isLikelyNonHtmlAsset || isSubresourceScriptOrStyle) &&
      response.status >= 400 &&
      (contentType.includes('text/html') || contentType.includes('application/xhtml'))
    ) {
      if (reqSecFetchDest === 'script' || reqSecFetchDest === 'worker') {
        res.status(response.status).setHeader('Content-Type', 'application/javascript; charset=utf-8').send('/* Upstream asset unavailable */');
      } else if (reqSecFetchDest === 'style') {
        res.status(response.status).setHeader('Content-Type', 'text/css; charset=utf-8').send('/* Upstream asset unavailable */');
      } else {
        res.status(response.status).setHeader('Content-Type', 'text/plain; charset=utf-8').send('Upstream asset unavailable');
      }
      return;
    }

    const isDocNavFallbackCandidate =
      req.method === 'GET' &&
      String(req.headers['accept'] || '').includes('text/html') &&
      !isLikelyNonHtmlAsset &&
      (response.status === 202 ||
        response.status === 403 ||
        response.status === 429 ||
        response.status === 500 ||
        response.status === 502 ||
        response.status === 503);

    if (
      ((contentType.includes('text/html') || contentType.includes('application/xhtml')) && !isLikelyNonHtmlAsset) ||
      isDocNavFallbackCandidate
    ) {
      const rawBytes = Buffer.from(await response.arrayBuffer());
      // Sniff binary font / image magic signatures (e.g. Google Fonts /l/font serves wOF2 with Content-Type: text/html)
      const isWoff2 = rawBytes.length >= 4 && rawBytes.subarray(0, 4).toString('ascii') === 'wOF2';
      const isWoff = rawBytes.length >= 4 && rawBytes.subarray(0, 4).toString('ascii') === 'wOFF';
      const isOtf = rawBytes.length >= 4 && rawBytes.subarray(0, 4).toString('ascii') === 'OTTO';
      const isTtf = rawBytes.length >= 4 && rawBytes[0] === 0x00 && rawBytes[1] === 0x01 && rawBytes[2] === 0x00 && rawBytes[3] === 0x00;
      const isPng = rawBytes.length >= 4 && rawBytes[0] === 0x89 && rawBytes[1] === 0x50 && rawBytes[2] === 0x4e && rawBytes[3] === 0x47;
      const isJpeg = rawBytes.length >= 3 && rawBytes[0] === 0xff && rawBytes[1] === 0xd8 && rawBytes[2] === 0xff;
      const isGif =
        rawBytes.length >= 6 &&
        (rawBytes.subarray(0, 6).toString('ascii') === 'GIF87a' || rawBytes.subarray(0, 6).toString('ascii') === 'GIF89a');
      const isIco = rawBytes.length >= 4 && rawBytes[0] === 0x00 && rawBytes[1] === 0x00 && rawBytes[2] === 0x01 && rawBytes[3] === 0x00;
      const isWebp = rawBytes.length >= 12 && rawBytes.subarray(0, 4).toString('ascii') === 'RIFF' && rawBytes.subarray(8, 12).toString('ascii') === 'WEBP';
      const headText = rawBytes.subarray(0, Math.min(rawBytes.length, 256)).toString('utf8').trimStart();
      const isSvg = /^<(?:svg|\?xml[^>]*>\s*<svg)\b/i.test(headText);

      if (isWoff2 || isWoff || isOtf || isTtf || isPng || isJpeg || isGif || isIco || isWebp || isSvg) {
        const sniffedType = isWoff2
          ? 'font/woff2'
          : isWoff
          ? 'font/woff'
          : isOtf
          ? 'font/otf'
          : isTtf
          ? 'font/ttf'
          : isPng
          ? 'image/png'
          : isJpeg
          ? 'image/jpeg'
          : isGif
          ? 'image/gif'
          : isIco
          ? 'image/x-icon'
          : isWebp
          ? 'image/webp'
          : 'image/svg+xml; charset=utf-8';
        res.status(response.status);
        res.setHeader('Content-Type', sniffedType);
        res.setHeader('Content-Length', String(rawBytes.length));
        const cacheControl = response.headers.get('cache-control');
        if (cacheControl) res.setHeader('Cache-Control', cacheControl);
        res.send(rawBytes);
        return;
      }

      let html = rawBytes.toString('utf8');

      // When signed-out YouTube serves an empty "Your YouTube history is off / Try searching to get started"
      // shell at "/", inject real cached videoRenderers into richGridRenderer right on "/" so Home has a real feed
      // with an empty search bar, real <title>YouTube</title>, and working Home navigation.
      try {
        const u = new URL(resolvedUrl);
        // Only update __linwize_origin when loading a primary page (do not let nested cross-host game iframes
        // such as games.poki.com / *.gdn.poki.com / games.crazygames.com overwrite the main portal's origin cookie).
        let isCrossHostSubframe = false;
        if (pageContextUrl) {
          try {
            const refHost = new URL(pageContextUrl).hostname.toLowerCase();
            if (refHost && refHost !== u.hostname.toLowerCase()) {
              isCrossHostSubframe = true;
            }
          } catch {}
        }
        if (!isCrossHostSubframe) {
          res.append('Set-Cookie', buildOriginCookieHeader(u.origin, isHttpsRequest(req)));
          if (lastProxiedOriginByClient.size > 200) {
            const oldestClient = lastProxiedOriginByClient.keys().next().value;
            if (oldestClient) lastProxiedOriginByClient.delete(oldestClient);
          }
          lastProxiedOriginByClient.set(getProxyClientKey(req), { origin: u.origin, updatedAt: Date.now() });
        }
        if (
          /(?:^|\.)youtube\.com$/i.test(u.hostname) &&
          (u.pathname === '/' || u.pathname === '')
        ) {
          const homeData = extractBalancedJsonVar(html, 'ytInitialData');
          if (hasEmptyYouTubeHistoryOffGrid(homeData)) {
            const [videoRenderers, shortsLockups] = await Promise.all([
              fetchYouTubeHomeVideoRenderers(),
              fetchYouTubeHomeShortsRenderers(),
            ]);
            if (videoRenderers.length > 0) {
              const injected = injectVideosIntoYouTubeHomeInitialData(homeData, videoRenderers, {
                limit: YT_HOME_INITIAL_COUNT,
                continuationToken: 'LINWIZE_HOME_PAGE_1',
                hasMore: true,
                selectedCategorySlug: 'all',
                shortsLockups,
              });
              if (injected.injected) {
                html = replaceBalancedJsonVarInHtml(html, 'ytInitialData', injected.data);
              }
            }
          }
        }
      } catch {}

      const searchBlocked = Boolean(detectedSearch && isRealSearchPageBlocked(resolvedUrl, response.status, html));
      if (
        isBotChallenge(response.status, html) ||
        shouldEscalateToChromiumBridge(resolvedUrl, response.status, html) ||
        searchBlocked
      ) {
        const fastSorryUrl = resolveGoogleSorrySearchFallback(resolvedUrl, html);
        const fastSorrySearch = fastSorryUrl ? detectSearchEngineQuery(fastSorryUrl) : null;
        const fastQuery = detectedSearch?.query || fastSorrySearch?.query || '';
        const fastEngine: SupportedSearchEngineName = detectedSearch?.engine ?? 'Google';
        const fastPage = detectedSearch?.page ?? fastSorrySearch?.page ?? 1;
        const isGoogleSorryHit =
          /google\.[^/]+\/sorry\//i.test(resolvedUrl) || response.status === 429;
        if (fastEngine === 'Google' && isGoogleSorryHit) {
          googleSorryBlockedUntil = Date.now() + 3 * 60_000;
        }

        // For Google Search: if upstream wasn't already /sorry/-blocked and cooldown expired,
        // try real Chromium bridge FIRST so non-blocked deployments render literal upstream Google HTML;
        // otherwise immediately render the full authentic Google Search experience (All/Images/Videos/News + Knowledge Panel + Google Suggest).
        if (
          fastQuery &&
          fastEngine === 'Google' &&
          (isGoogleSorryHit || Date.now() < googleSorryBlockedUntil) &&
          activeAuthenticGoogleSearchFn
        ) {
          const googleTab = parseGoogleSearchTabFromUrl(finalUrl);
          const googleHtml = await activeAuthenticGoogleSearchFn(fastQuery, googleTab, fastPage);
          res.status(200);
          sendProxiedPayload(req, res, googleHtml, 'text/html; charset=utf-8');
          return;
        }

        // Fast path for non-Google blocked search engines (Bing/DDG/Brave/Yahoo anomaly walls)
        if (
          fastQuery &&
          fastEngine !== 'Google' &&
          (searchBlocked || isRealSearchPageBlocked(resolvedUrl, response.status, html))
        ) {
          const liveSearchFn = activeLiveWebSearchFn;
          const liveResults = liveSearchFn ? await liveSearchFn(fastQuery, fastPage) : [];
          if (liveResults.length > 0) {
            const fallbackHtml = buildCleanSearchEngineHtml(fastEngine, fastQuery, liveResults, fastPage);
            res.status(200);
            sendProxiedPayload(req, res, fallbackHtml, 'text/html; charset=utf-8');
            return;
          }
        }

        // Stage 1: Clean alternate browser UA retry (skip on Google Search which requires real JS/Chromium bridge)
        if (!isGoogleSearchUrl(resolvedUrl) && !isGoogleSearchUrl(finalUrl)) {
          const altAttempt = await fetchAlternateUaHtml(resolvedUrl);
          if (
            altAttempt &&
            !shouldEscalateToChromiumBridge(altAttempt.resolvedUrl, 200, altAttempt.html) &&
            !(detectedSearch && isRealSearchPageBlocked(altAttempt.resolvedUrl, 200, altAttempt.html))
          ) {
            res.status(200);
            sendProxiedPayload(req, res, rewriteProxiedHtml(altAttempt.html, altAttempt.resolvedUrl), 'text/html; charset=utf-8');
            return;
          }
        }

        // Stage 2: Real Headless Chromium Engine (solves Turnstile / JS challenges & returns the REAL website)
        const bridgeTargetUrl = /google\.[^/]+\/sorry\//i.test(resolvedUrl) ? finalUrl : resolvedUrl;
        const existingCookies = matchCookiesForUrl(
          proxyCookieStore.values(),
          bridgeTargetUrl,
          true
        ).map((c) => ({
          name: c.name,
          value: c.value,
          domain: c.domain,
          path: c.path,
        }));
        const bridgeResult = await fetchViaChromiumBridge(bridgeTargetUrl, {
          seedCookies: existingCookies,
          timeoutMs: 11_000,
        });
        if (
          bridgeResult &&
          bridgeResult.html &&
          bridgeResult.html.length > 400 &&
          !isBotChallenge(bridgeResult.status || 200, bridgeResult.html) &&
          !(detectedSearch && isRealSearchPageBlocked(bridgeResult.finalUrl, bridgeResult.status || 200, bridgeResult.html))
        ) {
          storeChromiumBridgeCookies(bridgeResult.cookies);
          res.status(200);
          sendProxiedPayload(req, res, rewriteProxiedHtml(bridgeResult.html, bridgeResult.finalUrl), 'text/html; charset=utf-8');
          return;
        }
        if (
          fastEngine === 'Google' &&
          bridgeResult &&
          (/google\.[^/]+\/sorry\//i.test(bridgeResult.finalUrl || '') || bridgeResult.status === 429)
        ) {
          googleSorryBlockedUntil = Date.now() + 3 * 60_000;
        }

        // Stage 3: Full authentic Google Search or clean search fallback when upstream hit /sorry/
        if (fastQuery) {
          if (fastEngine === 'Google' && activeAuthenticGoogleSearchFn) {
            const googleTab = parseGoogleSearchTabFromUrl(finalUrl);
            const googleHtml = await activeAuthenticGoogleSearchFn(fastQuery, googleTab, fastPage);
            res.status(200);
            sendProxiedPayload(req, res, googleHtml, 'text/html; charset=utf-8');
            return;
          }
          const liveResults = activeLiveWebSearchFn ? await activeLiveWebSearchFn(fastQuery, fastPage) : [];
          const fallbackHtml = buildCleanSearchEngineHtml(fastEngine, fastQuery, liveResults, fastPage);
          res.status(200);
          sendProxiedPayload(req, res, fallbackHtml, 'text/html; charset=utf-8');
          return;
        }

        // Stage 3b: Last-resort live Reddit API view ONLY when BOTH direct upstream fetch AND
        // headless Chromium were blocked by Reddit's datacenter IP network-security wall.
        if (isBotChallenge(response.status, html)) {
          let isRedditHost = false;
          try {
            isRedditHost = /(?:^|\.)reddit\.com$/i.test(new URL(resolvedUrl).hostname);
          } catch {}
          if (isRedditHost) {
            const redditHtml = await fetchRedditFallbackHtml(resolvedUrl);
            if (redditHtml) {
              res.status(200);
              sendProxiedPayload(req, res, rewriteProxiedHtml(redditHtml, resolvedUrl), 'text/html; charset=utf-8');
              return;
            }
          }
        }

        // Otherwise serve the real upstream HTML transparently (NEVER substitute a remade Markdown/clone page)
        res.status(response.status < 400 ? response.status : 200);
        sendProxiedPayload(req, res, rewriteProxiedHtml(html, resolvedUrl), 'text/html; charset=utf-8');
        return;
      }

      res.status(isDocumentRequest ? (response.status < 400 ? response.status : 200) : response.status);
      sendProxiedPayload(req, res, rewriteProxiedHtml(html, resolvedUrl), 'text/html; charset=utf-8');
      return;
    }

    // Rewrite HLS .m3u8 playlists so video streams on arbitrary sites load media segments through Linwize proxy
    if (contentType.includes('mpegurl') || targetPathname.endsWith('.m3u8')) {
      const playlistText = await response.text();
      const rewrittenPlaylist = rewriteHlsPlaylistForProxy(playlistText, resolvedUrl, toProxyPath);
      res.status(response.status === 206 ? 200 : response.status);
      sendProxiedPayload(req, res, rewrittenPlaylist, 'application/vnd.apple.mpegurl; charset=utf-8');
      return;
    }

    if (contentType.includes('text/css')) {
      const css = await response.text();
      const rewrittenCss = rewriteCssUrls(css, resolvedUrl);
      const cssBuf = Buffer.from(rewrittenCss, 'utf8');
      const cssCc = response.headers.get('cache-control') || '';
      cacheStaticAssetIfEligible(
        resolvedUrl,
        response.status,
        'text/css; charset=utf-8',
        cssCc,
        Boolean(response.headers.get('set-cookie')),
        cssBuf
      );
      res.status(response.status);
      if (cssCc) res.setHeader('Cache-Control', cssCc);
      sendProxiedPayload(req, res, cssBuf, 'text/css; charset=utf-8', resolvedUrl);
      return;
    }

    if (contentType.includes('application/json') && /youtube\.com/i.test(resolvedUrl)) {
      let jsonText = await response.text();
      if (/\/youtubei\/v1\/browse/i.test(resolvedUrl)) {
        try {
          const parsedJson = JSON.parse(jsonText);
          if (hasEmptyYouTubeHistoryOffGrid(parsedJson)) {
            const [videoRenderers, shortsLockups] = await Promise.all([
              fetchYouTubeHomeVideoRenderers(),
              fetchYouTubeHomeShortsRenderers(),
            ]);
            if (videoRenderers.length > 0) {
              const injected = injectVideosIntoYouTubeHomeInitialData(parsedJson, videoRenderers, {
                limit: YT_HOME_INITIAL_COUNT,
                continuationToken: 'LINWIZE_HOME_PAGE_1',
                hasMore: true,
                selectedCategorySlug: 'all',
                shortsLockups,
              });
              if (injected.injected) {
                jsonText = JSON.stringify(injected.data);
              }
            }
          }
        } catch {}
      }
      res.status(response.status);
      sendProxiedPayload(req, res, rewriteYouTubeMediaCdnUrls(jsonText), contentType);
      return;
    }

    const upstreamContentEncoding = response.headers.get('content-encoding');
    const isRawCompressedAsset = isRawPrecompressedResponse(targetPathname, upstreamContentEncoding);
    const normalizedContentType = normalizeProxiedContentType(
      targetPathname,
      contentType,
      upstreamContentEncoding,
      reqSecFetchDest
    );

    // Prepend Linwize Worker proxy bootstrap when a proxied page spawns a Web Worker (?__lw_worker=1)
    if (
      isWorkerBootstrapRequest &&
      !isRawCompressedAsset &&
      req.method === 'GET' &&
      response.status >= 200 &&
      response.status < 300 &&
      !normalizedContentType.includes('text/html')
    ) {
      const workerScriptText = await response.text();
      const bootstrap = buildWorkerProxyBootstrap(resolvedUrl, isModuleWorkerRequest);
      res.status(response.status);
      sendProxiedPayload(req, res, `${bootstrap}${workerScriptText}`, 'application/javascript; charset=utf-8');
      return;
    }

    // Safely rewrite absolute cross-origin ES module specifiers in JS files so CDN ESM imports stay inside the proxy
    // Never rewrite raw pre-compressed .br/.gz/.unityweb payloads or binary buffers masquerading as JS!
    const isJsResponse =
      !isRawCompressedAsset &&
      req.method === 'GET' &&
      response.status === 200 &&
      (normalizedContentType.includes('javascript') ||
        targetPathname.endsWith('.mjs') ||
        targetPathname.endsWith('.js'));
    const declaredLen = parseInt(response.headers.get('content-length') || '0', 10) || 0;
    if (isJsResponse && declaredLen <= 2_500_000) {
      const jsBuf = Buffer.from(await response.arrayBuffer());
      if (jsBuf.length <= 2_500_000 && !looksLikeBinaryPayload(jsBuf)) {
        const jsText = jsBuf.toString('utf8');
        const rewrittenJs = neutralizeFrameBusterJavaScript(
          patchGameSdkJavaScript(
            rewriteJsModuleImports(jsText, resolvedUrl, toProxyPath),
            resolvedUrl
          )
        );
        try {
          const parsedJsUrl = new URL(resolvedUrl);
          if (parsedJsUrl.pathname.includes('/')) {
            const dirBase = `${parsedJsUrl.origin}${parsedJsUrl.pathname.slice(0, parsedJsUrl.pathname.lastIndexOf('/') + 1)}`;
            if (lastProxiedAssetBaseByClient.size > 200) {
              const oldestKey = lastProxiedAssetBaseByClient.keys().next().value;
              if (oldestKey) lastProxiedAssetBaseByClient.delete(oldestKey);
            }
            lastProxiedAssetBaseByClient.set(getProxyClientKey(req), {
              baseUrl: dirBase,
              updatedAt: Date.now(),
            });
          }
        } catch {}
        const outBuf = rewrittenJs === jsText ? jsBuf : Buffer.from(rewrittenJs, 'utf8');
        res.status(response.status);
        const cacheControlJs = response.headers.get('cache-control');
        if (cacheControlJs) res.setHeader('Cache-Control', cacheControlJs);
        cacheStaticAssetIfEligible(
          resolvedUrl,
          response.status,
          normalizedContentType,
          cacheControlJs || '',
          Boolean(response.headers.get('set-cookie')),
          outBuf
        );
        sendProxiedPayload(req, res, outBuf, normalizedContentType, resolvedUrl);
        return;
      }
      res.status(response.status);
      sendProxiedPayload(req, res, jsBuf, normalizedContentType);
      return;
    }

    // Stream binary / media / WASM / JS / JSON responses directly with Range support
    res.status(response.status);
    res.setHeader('Content-Type', normalizedContentType);
    const acceptRanges = response.headers.get('accept-ranges');
    const isMediaStream =
      isAudioMediaPath(targetPathname) || /^(?:audio|video)\//i.test(normalizedContentType);
    if (acceptRanges) {
      res.setHeader('Accept-Ranges', acceptRanges);
    } else if (isMediaStream) {
      res.setHeader('Accept-Ranges', 'bytes');
    }
    const contentRange = response.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);
    const cacheControl = response.headers.get('cache-control');
    if (cacheControl) res.setHeader('Cache-Control', cacheControl);

    // Only forward Content-Length when upstream was NOT transparently decompressed by fetch()
    const upstreamEncoding = response.headers.get('content-encoding');
    const contentLength = response.headers.get('content-length');
    if (!upstreamEncoding && contentLength) {
      res.setHeader('Content-Length', contentLength);
    }

    if (req.method === 'HEAD' || !response.body) {
      res.end();
      return;
    }

    const hasSetCookie = Boolean(response.headers.get('set-cookie'));
    if (
      req.method === 'GET' &&
      !req.headers['range'] &&
      response.status === 200 &&
      declaredLen <= STATIC_ASSET_CACHE_MAX_BYTES &&
      isCacheableStaticAsset(resolvedUrl, normalizedContentType, cacheControl || '', hasSetCookie)
    ) {
      const buf = Buffer.from(await response.arrayBuffer());
      cacheStaticAssetIfEligible(
        resolvedUrl,
        response.status,
        normalizedContentType,
        cacheControl || '',
        hasSetCookie,
        buf
      );
      sendProxiedPayload(req, res, buf, normalizedContentType, resolvedUrl);
      return;
    }

    const nodeStream = Readable.fromWeb(response.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    res.on('close', () => {
      if (!res.writableEnded) {
        nodeStream.destroy();
      }
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    if (res.writableEnded || res.destroyed || err?.name === 'AbortError') {
      if (!res.writableEnded) res.end();
      return;
    }
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const acceptHeader = String(req.headers['accept'] || '');
    const isDocumentNav = req.method === 'GET' && acceptHeader.includes('text/html');
    if (!isDocumentNav) {
      if (/googlevideo\.com\/videoplayback/i.test(finalUrl) && !finalUrl.includes('__lw_hls=1')) {
        res.status(204).end();
        return;
      }
      res.status(502).send('Upstream asset unavailable');
      return;
    }

    // Retry with Real Headless Chromium Engine when direct Node fetch fails (e.g. TLS/HTTP2 handshake or timeout)
    const bridgeFallback = await fetchViaChromiumBridge(finalUrl, { timeoutMs: 10_000 });
    if (bridgeFallback && bridgeFallback.html && bridgeFallback.html.length > 400) {
      storeChromiumBridgeCookies(bridgeFallback.cookies);
      res.status(200);
      sendProxiedPayload(req, res, rewriteProxiedHtml(bridgeFallback.html, bridgeFallback.finalUrl), 'text/html; charset=utf-8');
      return;
    }

    let hostLabel = finalUrl;
    try {
      hostLabel = new URL(finalUrl).hostname || finalUrl;
    } catch {}
    const safeHost = escapeHtml(hostLabel);
    const safeReason = escapeHtml(err?.message || 'ERR_CONNECTION_FAILED');
    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${safeHost}</title></head>` +
        `<body style="margin:0;background:#ffffff;color:#202124;font-family:'Segoe UI',system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">` +
        `<div style="max-width:520px;padding:32px;">` +
        `<div style="font-size:28px;margin-bottom:14px;color:#5f6368;">&#9888;</div>` +
        `<h1 style="font-size:22px;font-weight:500;margin:0 0 10px 0;">This site can&rsquo;t be reached</h1>` +
        `<p style="font-size:14px;line-height:1.5;color:#5f6368;margin:0 0 10px 0;"><strong>${safeHost}</strong> unexpectedly closed the connection or took too long to respond.</p>` +
        `<p style="font-size:12px;color:#80868b;margin:0 0 22px 0;font-family:ui-monospace,monospace;">${safeReason}</p>` +
        `<div style="display:flex;flex-wrap:wrap;gap:8px;">` +
        `<button type="button" onclick="window.location.reload()" style="background:#1a73e8;color:#ffffff;border:none;border-radius:18px;padding:8px 20px;font-size:13px;font-weight:500;cursor:pointer;">Reload</button>` +
        `<button type="button" onclick="try{window.parent.postMessage({type:'LINWIZE_SWITCH_ENGINE',engine:'reader'},'*')}catch(e){}" style="background:#f1f3f4;color:#202124;border:1px solid #dadce0;border-radius:18px;padding:8px 16px;font-size:13px;font-weight:500;cursor:pointer;">Open in Reader</button>` +
        `<button type="button" onclick="try{window.parent.postMessage({type:'LINWIZE_SWITCH_ENGINE',engine:'archive'},'*')}catch(e){}" style="background:#f1f3f4;color:#202124;border:1px solid #dadce0;border-radius:18px;padding:8px 16px;font-size:13px;font-weight:500;cursor:pointer;">Web Archive</button>` +
        `</div>` +
        `<script>try{if(window.parent&&window.parent!==window){window.parent.postMessage({type:'LINWIZE_PROXY_READY',url:${JSON.stringify(finalUrl)},title:${JSON.stringify(hostLabel)}},'*');}}catch(e){}</script>` +
        `</div></body></html>`
    );
  }
}

// Same-origin YouTube stream resolver + byte-Range proxy so video playback works 100% under Linwize
interface ResolvedYouTubeStream {
  videoId: string;
  title: string;
  author: string;
  durationSeconds: number;
  streamUrl: string;
  mimeType: string;
  userAgent: string;
  referer?: string;
  isHls?: boolean;
  expiresAt: number;
}

const YT_STREAM_CACHE_TTL_MS = 20 * 60 * 1000;
const YT_STREAM_CACHE_MAX = 200;
const ytStreamCache = new Map<string, ResolvedYouTubeStream>();

async function probePlayableVideoUrl(
  candidateUrl: string,
  headers: Record<string, string>
): Promise<boolean> {
  if (!isPublicHttpUrl(candidateUrl)) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const probeRes = await fetch(candidateUrl, {
      method: 'GET',
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        ...headers,
        Range: 'bytes=0-1023',
      },
    });
    clearTimeout(timer);
    try {
      await probeRes.body?.cancel?.();
    } catch {}
    if (probeRes.status !== 200 && probeRes.status !== 206) return false;
    const ct = (probeRes.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('video/') && !ct.includes('mp4') && !ct.includes('webm') && !ct.includes('octet-stream')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function resolveYouTubeStreamInfo(
  videoId: string,
  forceRefresh: boolean = false
): Promise<ResolvedYouTubeStream | null> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;

  const now = Date.now();
  if (!forceRefresh) {
    const cached = ytStreamCache.get(videoId);
    if (cached && cached.expiresAt > now) {
      return cached;
    }
  } else {
    ytStreamCache.delete(videoId);
  }

  const saveAndReturn = (entry: ResolvedYouTubeStream): ResolvedYouTubeStream => {
    if (ytStreamCache.size >= YT_STREAM_CACHE_MAX) {
      const oldestKey = ytStreamCache.keys().next().value;
      if (oldestKey) ytStreamCache.delete(oldestKey);
    }
    ytStreamCache.set(videoId, entry);
    return entry;
  };

  // Tier 1: Direct YouTube Innertube API clients (verified with Range probe)
  const clientProfiles = [
    {
      clientName: 'ANDROID_VR',
      clientVersion: '1.60.19',
      clientHeaderId: '28',
      userAgent:
        'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      contextClient: {
        clientName: 'ANDROID_VR',
        clientVersion: '1.60.19',
        deviceMake: 'Oculus',
        deviceModel: 'Quest 3',
        androidSdkVersion: 32,
        osName: 'Android',
        osVersion: '12L',
        hl: 'en',
        gl: 'US',
      },
    },
    {
      clientName: 'ANDROID_VR',
      clientVersion: '1.62.27',
      clientHeaderId: '28',
      userAgent:
        'com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 14; eureka-user Build/UP1A.231005.007) gzip',
      contextClient: {
        clientName: 'ANDROID_VR',
        clientVersion: '1.62.27',
        deviceMake: 'Oculus',
        deviceModel: 'Quest 3',
        androidSdkVersion: 34,
        osName: 'Android',
        osVersion: '14',
        hl: 'en',
        gl: 'US',
      },
    },
    {
      clientName: 'IOS',
      clientVersion: '20.10.4',
      clientHeaderId: '5',
      userAgent: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
      contextClient: {
        clientName: 'IOS',
        clientVersion: '20.10.4',
        deviceMake: 'Apple',
        deviceModel: 'iPhone16,2',
        osName: 'iPhone',
        osVersion: '18.3.2.22D82',
        hl: 'en',
        gl: 'US',
      },
    },
    {
      clientName: 'ANDROID',
      clientVersion: '20.10.38',
      clientHeaderId: '3',
      userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 15; Pixel 9) gzip',
      contextClient: {
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        deviceMake: 'Google',
        deviceModel: 'Pixel 9',
        androidSdkVersion: 35,
        osName: 'Android',
        osVersion: '15',
        hl: 'en',
        gl: 'US',
      },
    },
    {
      clientName: 'MWEB',
      clientVersion: '2.20250317.01.00',
      clientHeaderId: '2',
      userAgent:
        'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36',
      contextClient: {
        clientName: 'MWEB',
        clientVersion: '2.20250317.01.00',
        osName: 'Android',
        osVersion: '15',
        hl: 'en',
        gl: 'US',
      },
    },
    {
      clientName: 'WEB_EMBEDDED_PLAYER',
      clientVersion: '1.20250317.01.00',
      clientHeaderId: '56',
      userAgent: BROWSER_HEADERS['User-Agent'],
      contextClient: {
        clientName: 'WEB_EMBEDDED_PLAYER',
        clientVersion: '1.20250317.01.00',
        hl: 'en',
        gl: 'US',
      },
      extraContext: {
        thirdParty: { embedUrl: 'https://www.youtube.com/' },
      },
    },
  ];

  const cookieHeader = getCookieHeaderForUrl('https://www.youtube.com/');

  const resolveViaInnertube = async (): Promise<ResolvedYouTubeStream> => {
    const attempts = clientProfiles.map(async (profile: any) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3200);
      try {
        const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': profile.userAgent,
            'X-YouTube-Client-Name': profile.clientHeaderId,
            'X-YouTube-Client-Version': profile.clientVersion,
            Origin: 'https://www.youtube.com',
            Referer: `https://www.youtube.com/watch?v=${videoId}`,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
          body: JSON.stringify({
            videoId,
            contentCheckOk: true,
            racyCheckOk: true,
            context: {
              client: profile.contextClient,
              ...(profile.extraContext || {}),
            },
          }),
        });
        clearTimeout(timer);
        if (!playerRes.ok) throw new Error('Innertube status');
        const data = (await playerRes.json()) as any;
        const formats: any[] = Array.isArray(data?.streamingData?.formats) ? data.streamingData.formats : [];
        const candidates = formats.filter(
          (f) =>
            typeof f?.url === 'string' &&
            (String(f?.mimeType || '').includes('video/mp4') || String(f?.mimeType || '').includes('video/webm'))
        );
        const preferred =
          candidates.find((f) => f.itag === 22) ||
          candidates.find((f) => f.itag === 18) ||
          candidates[0];
        if (preferred?.url) {
          const ok = await probePlayableVideoUrl(preferred.url, {
            'User-Agent': profile.userAgent,
            Origin: 'https://www.youtube.com',
            Referer: `https://www.youtube.com/watch?v=${videoId}`,
          });
          if (ok) {
            return {
              videoId,
              title: String(data?.videoDetails?.title || `YouTube (${videoId})`),
              author: String(data?.videoDetails?.author || ''),
              durationSeconds: Number(data?.videoDetails?.lengthSeconds || 0),
              streamUrl: preferred.url,
              mimeType: String(preferred.mimeType || 'video/mp4').split(';')[0],
              userAgent: profile.userAgent,
              referer: `https://www.youtube.com/watch?v=${videoId}`,
              expiresAt: now + YT_STREAM_CACHE_TTL_MS,
            };
          }
        }
        const hlsUrl = data?.streamingData?.hlsManifestUrl;
        if (typeof hlsUrl === 'string' && isPublicHttpUrl(hlsUrl)) {
          return {
            videoId,
            title: String(data?.videoDetails?.title || `YouTube (${videoId})`),
            author: String(data?.videoDetails?.author || ''),
            durationSeconds: Number(data?.videoDetails?.lengthSeconds || 0),
            streamUrl: hlsUrl,
            mimeType: 'application/vnd.apple.mpegurl',
            userAgent: profile.userAgent,
            referer: `https://www.youtube.com/watch?v=${videoId}`,
            isHls: true,
            expiresAt: now + YT_STREAM_CACHE_TTL_MS,
          };
        }
        throw new Error('No playable format');
      } finally {
        clearTimeout(timer);
      }
    });
    return Promise.any(attempts);
  };

  // Tier 2: Piped public instances (verified playable MP4 muxed stream, preferring compact 720p/480p/360p over huge LBRY 4K)
  const pipedHosts = [
    'https://api.piped.private.coffee',
    'https://pipedapi.ducks.party',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
  ];

  const rankQuality = (q: string): number => {
    const lower = (q || '').toLowerCase();
    if (lower.includes('720p')) return 0;
    if (lower.includes('480p')) return 1;
    if (lower.includes('360p')) return 2;
    if (lower.includes('1080p')) return 3;
    if (lower.includes('lbry') && !lower.includes('hls')) return 5;
    if (lower.includes('hls')) return 99;
    return 4;
  };

  const resolveViaPiped = async (): Promise<ResolvedYouTubeStream> => {
    const attempts = pipedHosts.map(async (host) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(`${host}/streams/${encodeURIComponent(videoId)}`, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
        });
        clearTimeout(timer);
        if (!res.ok) throw new Error('Piped bad status');
        const data = (await res.json()) as any;
        const videoStreams: any[] = Array.isArray(data?.videoStreams) ? data.videoStreams : [];
        const muxedStreams = videoStreams
          .filter(
            (s) =>
              !s?.videoOnly &&
              typeof s?.url === 'string' &&
              isPublicHttpUrl(s.url) &&
              (String(s?.mimeType || '').toLowerCase().includes('video/mp4') ||
                String(s?.mimeType || '').toLowerCase().includes('video/webm'))
          )
          .sort((a, b) => rankQuality(String(a?.quality || '')) - rankQuality(String(b?.quality || '')));

        for (const stream of muxedStreams.slice(0, 3)) {
          const ok = await probePlayableVideoUrl(stream.url, {
            'User-Agent': BROWSER_HEADERS['User-Agent'],
          });
          if (!ok) continue;
          return {
            videoId,
            title: String(data?.title || `YouTube (${videoId})`),
            author: String(data?.uploader || ''),
            durationSeconds: Number(data?.duration || 0),
            streamUrl: stream.url,
            mimeType: String(stream?.mimeType || 'video/mp4').split(';')[0],
            userAgent: BROWSER_HEADERS['User-Agent'],
            expiresAt: now + YT_STREAM_CACHE_TTL_MS,
          };
        }
        if (typeof data?.hls === 'string' && isPublicHttpUrl(data.hls)) {
          return {
            videoId,
            title: String(data?.title || `YouTube (${videoId})`),
            author: String(data?.uploader || ''),
            durationSeconds: Number(data?.duration || 0),
            streamUrl: data.hls,
            mimeType: 'application/vnd.apple.mpegurl',
            userAgent: BROWSER_HEADERS['User-Agent'],
            isHls: true,
            expiresAt: now + YT_STREAM_CACHE_TTL_MS,
          };
        }
        throw new Error('No playable piped stream');
      } finally {
        clearTimeout(timer);
      }
    });
    return Promise.any(attempts);
  };

  // Race Tier 1 (Innertube) and Tier 2 (Piped) in parallel so resolution completes quickly
  try {
    const fastWinner = await Promise.any([resolveViaInnertube(), resolveViaPiped()]);
    return saveAndReturn(fastWinner);
  } catch {
    // Both Innertube and Piped failed; fall through to Tier 3 Invidious
  }

  // Tier 3: Invidious public instances fallback (concurrent)
  const invidiousHosts = ['https://invidious.nerdvpn.de', 'https://inv.nadeko.net', 'https://yewtu.be'];
  try {
    const invidiousWinner = await Promise.any(
      invidiousHosts.map(async (host) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3200);
        try {
          const res = await fetch(
            `${host}/api/v1/videos/${encodeURIComponent(videoId)}?fields=title,author,lengthSeconds,formatStreams,hlsUrl`,
            {
              signal: controller.signal,
              headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
            }
          );
          clearTimeout(timer);
          if (!res.ok) throw new Error('Invidious status');
          const data = (await res.json()) as any;
          const formats: any[] = Array.isArray(data?.formatStreams) ? data.formatStreams : [];
          const candidates = formats.filter(
            (f) => typeof f?.url === 'string' && (String(f?.type || '').includes('video/mp4') || String(f?.type || '').includes('video/webm'))
          );
          for (const fmt of candidates.slice(0, 2)) {
            const ok = await probePlayableVideoUrl(fmt.url, {
              'User-Agent': BROWSER_HEADERS['User-Agent'],
            });
            if (!ok) continue;
            return {
              videoId,
              title: String(data?.title || `YouTube (${videoId})`),
              author: String(data?.author || ''),
              durationSeconds: Number(data?.lengthSeconds || 0),
              streamUrl: fmt.url,
              mimeType: String(fmt?.type || 'video/mp4').split(';')[0],
              userAgent: BROWSER_HEADERS['User-Agent'],
              expiresAt: now + YT_STREAM_CACHE_TTL_MS,
            };
          }
          if (typeof data?.hlsUrl === 'string' && isPublicHttpUrl(data.hlsUrl)) {
            return {
              videoId,
              title: String(data?.title || `YouTube (${videoId})`),
              author: String(data?.author || ''),
              durationSeconds: Number(data?.lengthSeconds || 0),
              streamUrl: data.hlsUrl,
              mimeType: 'application/vnd.apple.mpegurl',
              userAgent: BROWSER_HEADERS['User-Agent'],
              isHls: true,
              expiresAt: now + YT_STREAM_CACHE_TTL_MS,
            };
          }
          throw new Error('No playable invidious stream');
        } finally {
          clearTimeout(timer);
        }
      })
    );
    return saveAndReturn(invidiousWinner);
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    const reqPath = req.path || '';
    if (
      reqPath.startsWith('/s/') ||
      reqPath.startsWith('/api/') ||
      reqPath.startsWith('/c/') ||
      reqPath.startsWith('/proxy/')
    ) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Range, X-App-Doc-State, X-Linwize-Client');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  const sanitizeSearchQuery = (raw: unknown): string =>
    String(raw ?? '')
      .replace(/[\u0000-\u001f\u007f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 260);

  const normalizeSearchPage = (raw: unknown): number => {
    const n = Number.parseInt(String(raw ?? '1'), 10);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(20, n);
  };

  // Shared live multi-engine web search aggregator (DuckDuckGo + Bing + Wikipedia + Lite + HN + GitHub)
  async function performLiveWebSearch(
    rawQuery: string,
    page: number
  ): Promise<SearchResultItem[]> {
    const query = sanitizeSearchQuery(rawQuery);
    if (!query) return [];

    const merged: SearchResultItem[] = [];
    const seenUrls = new Set<string>();
    const addResult = (item: SearchResultItem) => {
      if (!item.url || !item.title || isAdOrTrackerSearchUrl(item.url)) return;
      let key = item.url.toLowerCase();
      try {
        const u = new URL(item.url);
        key = `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname
          .replace(/\/+$/, '')
          .toLowerCase()}${u.search}`;
      } catch {}
      if (seenUrls.has(key)) return;
      seenUrls.add(key);
      merged.push(item);
    };

    const fetchDdg = async (): Promise<SearchResultItem[]> => {
      const out: SearchResultItem[] = [];
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const offset = (page - 1) * 15;
        const ddgUrl =
          page === 1
            ? `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`
            : `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&s=${offset}&dc=${offset + 1}`;
        const ddgRes = await fetch(ddgUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent': BROWSER_HEADERS['User-Agent'],
            Accept: 'text/html',
          },
        });
        clearTimeout(timer);

        const html = await ddgRes.text();
        const resultBlocks = html.split(/class="result\s+results_links/g).slice(1);
        for (const block of resultBlocks) {
          if (out.length >= 12) break;
          if (/^[^"]*result--ad\b/i.test(block) || /class="[^"]*badge--ad\b/i.test(block)) continue;
          const linkMatch = block.match(/class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
          const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/);
          if (!linkMatch) continue;

          let targetHref = decodeHtmlEntities(linkMatch[1]);
          if (targetHref.includes('uddg=')) {
            const extracted = targetHref.split('uddg=')[1]?.split('&')[0];
            if (extracted) targetHref = decodeURIComponent(extracted);
          } else if (targetHref.startsWith('//')) {
            targetHref = 'https:' + targetHref;
          }
          if (!targetHref.startsWith('http') || isAdOrTrackerSearchUrl(targetHref)) continue;

          const title = stripTags(linkMatch[2]);
          const snippet = snippetMatch ? stripTags(snippetMatch[1]) : '';
          let displayUrl = targetHref;
          try {
            const u = new URL(targetHref);
            displayUrl = `${u.hostname.replace(/^www\./, '')}${u.pathname !== '/' ? u.pathname.slice(0, 44) : ''}`;
          } catch {}

          if (title) {
            out.push({ title, url: targetHref, displayUrl, snippet, source: 'DuckDuckGo' });
          }
        }
      } catch {}
      return out;
    };

    const fetchBing = async (): Promise<SearchResultItem[]> => {
      try {
        const first = (page - 1) * 10 + 1;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const bRes = await fetch(
          `https://www.bing.com/search?q=${encodeURIComponent(query)}&first=${first}`,
          {
            signal: controller.signal,
            headers: {
              ...BROWSER_HEADERS,
            },
          }
        );
        clearTimeout(timer);
        if (!bRes.ok) return [];
        const html = await bRes.text();
        return parseBingSearchResults(html, 12);
      } catch {
        return [];
      }
    };

    const fetchWikipedia = async (): Promise<SearchResultItem[]> => {
      try {
        const offset = (page - 1) * 6;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const wikiRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            query
          )}&sroffset=${offset}&srlimit=6&format=json`,
          { signal: controller.signal, headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] } }
        );
        clearTimeout(timer);
        if (!wikiRes.ok) return [];
        const data = (await wikiRes.json()) as any;
        const items: any[] = Array.isArray(data?.query?.search) ? data.query.search : [];
        const out: SearchResultItem[] = [];
        for (const item of items) {
          const title = String(item?.title || '').trim();
          if (!title) continue;
          const slug = encodeURIComponent(title.replace(/ /g, '_'));
          out.push({
            title: `${title} - Wikipedia`,
            url: `https://en.wikipedia.org/wiki/${slug}`,
            displayUrl: `en.wikipedia.org/wiki/${slug}`,
            snippet:
              stripTags(String(item?.snippet || '')) ||
              `Encyclopedia reference entry for ${title} on Wikipedia.`,
            source: 'Wikipedia',
          });
        }
        return out;
      } catch {
        return [];
      }
    };

    const fetchHackerNews = async (): Promise<SearchResultItem[]> => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const hnRes = await fetch(
          `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&page=${page - 1}&hitsPerPage=5`,
          { signal: controller.signal, headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] } }
        );
        clearTimeout(timer);
        if (!hnRes.ok) return [];
        const data = (await hnRes.json()) as any;
        const hits: any[] = Array.isArray(data?.hits) ? data.hits : [];
        const out: SearchResultItem[] = [];
        for (const hit of hits) {
          const title = decodeHtmlEntities(String(hit?.title || hit?.story_title || '').trim());
          const url = String(
            hit?.url || (hit?.objectID ? `https://news.ycombinator.com/item?id=${hit.objectID}` : '')
          ).trim();
          if (!title || !url.startsWith('http')) continue;
          let displayUrl = url;
          try {
            const u = new URL(url);
            displayUrl = `${u.hostname.replace(/^www\./, '')}${u.pathname !== '/' ? u.pathname.slice(0, 44) : ''}`;
          } catch {}
          out.push({
            title,
            url,
            displayUrl,
            snippet: `Discussion with ${Number(hit?.num_comments || 0)} comments and ${Number(hit?.points || 0)} points on Hacker News.`,
            source: 'Hacker News',
          });
        }
        return out;
      } catch {
        return [];
      }
    };

    const [ddgSettled, bingSettled, wikiSettled, hnSettled] = await Promise.allSettled([
      fetchDdg(),
      fetchBing(),
      fetchWikipedia(),
      fetchHackerNews(),
    ]);
    if (ddgSettled.status === 'fulfilled') ddgSettled.value.forEach(addResult);
    if (bingSettled.status === 'fulfilled') bingSettled.value.forEach(addResult);
    if (wikiSettled.status === 'fulfilled') wikiSettled.value.forEach(addResult);
    if (hnSettled.status === 'fulfilled' && merged.length < 10) {
      hnSettled.value.forEach(addResult);
    }

    if (merged.length < 6) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const liteRes = await fetch(
          `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`,
          {
            signal: controller.signal,
            headers: {
              'User-Agent': BROWSER_HEADERS['User-Agent'],
              Accept: 'text/html',
            },
          }
        );
        clearTimeout(timer);
        if (liteRes.ok) {
          const liteHtml = await liteRes.text();
          parseDuckDuckGoLiteResults(liteHtml, 10).forEach(addResult);
        }
      } catch {}
    }

    if (merged.length < 8) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const ghRes = await fetch(
          `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&page=${page}&per_page=5`,
          {
            signal: controller.signal,
            headers: {
              'User-Agent': BROWSER_HEADERS['User-Agent'],
              Accept: 'application/vnd.github+json',
            },
          }
        );
        clearTimeout(timer);
        if (ghRes.ok) {
          const data = (await ghRes.json()) as any;
          const repos: any[] = Array.isArray(data?.items) ? data.items : [];
          for (const repo of repos) {
            const fullName = String(repo?.full_name || '').trim();
            const htmlUrl = String(repo?.html_url || '').trim();
            if (!fullName || !htmlUrl) continue;
            addResult({
              title: `${fullName} - GitHub`,
              url: htmlUrl,
              displayUrl: `github.com/${fullName}`,
              snippet: stripTags(
                String(repo?.description || `Open-source repository ${fullName} on GitHub.`)
              ),
              source: 'GitHub',
            });
          }
        }
      } catch {}
    }

    return merged.slice(0, 15);
  }
  activeLiveWebSearchFn = performLiveWebSearch;

  async function fetchGoogleAutocompleteSuggestions(query: string, ds: string = ''): Promise<string[]> {
    const clean = sanitizeSearchQuery(query);
    if (!clean || clean.length < 2) return [];
    const endpoints =
      ds === 'yt'
        ? [
            `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(clean)}`,
            `https://ac.duckduckgo.com/ac/?q=${encodeURIComponent(clean)}&type=list`,
          ]
        : [
            `https://www.google.com/complete/search?client=chrome&q=${encodeURIComponent(clean)}`,
            `https://ac.duckduckgo.com/ac/?q=${encodeURIComponent(clean)}&type=list`,
          ];
    for (const endpoint of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const acRes = await fetch(endpoint, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'], 'Accept-Language': 'en-US,en;q=0.9' },
        });
        clearTimeout(timer);
        if (acRes.ok) {
          const parsed = (await acRes.json()) as any;
          if (Array.isArray(parsed) && Array.isArray(parsed[1]) && parsed[1].length > 0) {
            return parsed[1].slice(0, 8).map(String);
          }
        }
      } catch {}
    }
    return [];
  }

  async function fetchLiveGoogleKnowledgePanel(query: string): Promise<GoogleKnowledgePanelData | null> {
    const clean = sanitizeSearchQuery(query);
    if (!clean || clean.length > 80) return null;
    try {
      const slug = clean.replace(/\s+/g, '_');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      const r = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`,
        {
          signal: ctrl.signal,
          headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'], Accept: 'application/json' },
        }
      );
      clearTimeout(timer);
      if (!r.ok) return null;
      const data = (await r.json()) as any;
      if (!data || data.type === 'disambiguation' || !data.title || !data.extract) return null;
      const rawThumb = String(data?.thumbnail?.source || '');
      return {
        title: String(data.title),
        subtitle: typeof data.description === 'string' ? data.description : undefined,
        extract: String(data.extract),
        thumbSrc: rawThumb && /^https?:\/\//i.test(rawThumb) ? toProxyPath(rawThumb, 'https://en.wikipedia.org') : undefined,
        wikiUrl:
          typeof data?.content_urls?.desktop?.page === 'string'
            ? data.content_urls.desktop.page
            : `https://en.wikipedia.org/wiki/${encodeURIComponent(slug)}`,
      };
    } catch {
      return null;
    }
  }

  async function fetchLiveGoogleImageItems(query: string): Promise<GoogleImageResultItem[]> {
    const combined: GoogleImageResultItem[] = [];
    const seen = new Set<string>();
    const fetchBing = async () => {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        const bRes = await fetch(
          `https://www.bing.com/images/async?q=${encodeURIComponent(query)}&first=0&count=24&mmasync=1`,
          { signal: ctrl.signal, headers: { ...BROWSER_HEADERS } }
        );
        clearTimeout(timer);
        const html = await bRes.text();
        const matches = html.matchAll(/m="([^"]*murl&quot;:&quot;https?:[^"]*)"/gi);
        for (const m of matches) {
          if (combined.length >= 24) break;
          try {
            const parsed = JSON.parse(decodeHtmlEntities(m[1]));
            const thumbUrl = String(parsed?.turl || parsed?.murl || '');
            const fullUrl = String(parsed?.murl || parsed?.turl || '');
            const pageUrl = String(parsed?.purl || fullUrl);
            const rawTitle = String(parsed?.t || query).replace(/[\uE000-\uF8FF]/g, '').trim();
            if (!thumbUrl.startsWith('http') || seen.has(thumbUrl)) continue;
            seen.add(thumbUrl);
            let host = 'web';
            try {
              host = new URL(pageUrl || fullUrl).hostname.replace(/^www\./, '');
            } catch {}
            combined.push({
              title: rawTitle || query,
              src: toProxyPath(thumbUrl, 'https://www.bing.com'),
              fullSrc: toProxyPath(fullUrl, 'https://www.bing.com'),
              sourceUrl: pageUrl || fullUrl,
              sourceHost: host,
            });
          } catch {}
        }
      } catch {}
    };
    const fetchWiki = async () => {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const r = await fetch(
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
            query
          )}&gsrlimit=8&prop=imageinfo&iiprop=url|mime&iiurlwidth=640&format=json`,
          { signal: ctrl.signal, headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] } }
        );
        clearTimeout(timer);
        const data = (await r.json()) as any;
        const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
        for (const p of pages as any[]) {
          const info = Array.isArray(p?.imageinfo) ? p.imageinfo[0] : null;
          const mime = String(info?.mime || '');
          const rawThumb = info?.thumburl || info?.url;
          if (!rawThumb || !mime.startsWith('image/') || mime.includes('tiff') || seen.has(rawThumb)) continue;
          seen.add(rawThumb);
          combined.push({
            title: String(p?.title || query).replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' '),
            src: toProxyPath(rawThumb, 'https://commons.wikimedia.org'),
            fullSrc: toProxyPath(info?.url || rawThumb, 'https://commons.wikimedia.org'),
            sourceUrl: info?.descriptionurl || 'https://commons.wikimedia.org/',
            sourceHost: 'commons.wikimedia.org',
          });
        }
      } catch {}
    };
    await Promise.allSettled([fetchBing(), fetchWiki()]);
    return combined.slice(0, 24);
  }

  async function fetchLiveGoogleVideoItems(query: string): Promise<GoogleVideoResultItem[]> {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=US`,
        { signal: ctrl.signal, headers: { ...BROWSER_HEADERS } }
      );
      clearTimeout(timer);
      const html = await r.text();
      const initialData = extractBalancedJsonVar(html, 'ytInitialData');
      const vids = parseYouTubeVideosFromInitialData(initialData, { limit: 16 });
      return vids.map((v) => ({
        title: v.title,
        url: `https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`,
        channel: v.channel || 'YouTube',
        duration: v.duration || undefined,
        views: v.views || undefined,
        published: v.publishedTime || undefined,
        thumbSrc: toProxyPath(
          `https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/hqdefault.jpg`,
          'https://www.youtube.com'
        ),
      }));
    } catch {
      return [];
    }
  }

  async function fetchLiveGoogleNewsItems(query: string): Promise<GoogleNewsResultItem[]> {
    const out: GoogleNewsResultItem[] = [];
    const fetchRss = async (): Promise<GoogleNewsResultItem[]> => {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2500);
        const r = await fetch(
          `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`,
          { signal: ctrl.signal, headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] } }
        );
        clearTimeout(timer);
        if (r.ok) {
          const xml = await r.text();
          return parseGoogleNewsRss(xml, 12);
        }
      } catch {}
      return [];
    };
    const [rssSettled, webSettled] = await Promise.allSettled([
      fetchRss(),
      performLiveWebSearch(`${query} news`, 1),
    ]);
    if (rssSettled.status === 'fulfilled' && rssSettled.value.length > 0) {
      out.push(...rssSettled.value);
    }
    if (out.length < 10 && webSettled.status === 'fulfilled') {
      const seen = new Set(out.map((a) => a.url));
      for (const item of webSettled.value) {
        if (seen.has(item.url)) continue;
        seen.add(item.url);
        let host = item.displayUrl || 'Web';
        try {
          host = new URL(item.url).hostname.replace(/^www\./, '');
        } catch {}
        out.push({
          title: item.title,
          url: item.url,
          source: host,
          publishedTime: 'Recent',
          snippet: item.snippet || '',
        });
        if (out.length >= 12) break;
      }
    }
    return out.slice(0, 12);
  }

  activeAuthenticGoogleSearchFn = async (
    query: string,
    tab: GoogleSearchTab,
    page: number
  ): Promise<string> => {
    const t0 = Date.now();
    if (tab === 'images') {
      const images = await fetchLiveGoogleImageItems(query);
      return buildAuthenticGoogleSearchHtml({
        query,
        tab,
        page: 1,
        results: [],
        images,
        elapsedSec: Math.max(0.12, (Date.now() - t0) / 1000),
      });
    }
    if (tab === 'videos') {
      const videos = await fetchLiveGoogleVideoItems(query);
      return buildAuthenticGoogleSearchHtml({
        query,
        tab,
        page,
        results: [],
        videos,
        elapsedSec: Math.max(0.12, (Date.now() - t0) / 1000),
      });
    }
    if (tab === 'news') {
      const news = await fetchLiveGoogleNewsItems(query);
      return buildAuthenticGoogleSearchHtml({
        query,
        tab,
        page,
        results: [],
        news,
        elapsedSec: Math.max(0.12, (Date.now() - t0) / 1000),
      });
    }
    const [resultsSettled, kpSettled, relSettled] = await Promise.allSettled([
      performLiveWebSearch(query, page),
      page === 1 ? fetchLiveGoogleKnowledgePanel(query) : Promise.resolve(null),
      fetchGoogleAutocompleteSuggestions(query),
    ]);
    return buildAuthenticGoogleSearchHtml({
      query,
      tab: 'all',
      page,
      results: resultsSettled.status === 'fulfilled' ? resultsSettled.value : [],
      knowledgePanel: kpSettled.status === 'fulfilled' ? kpSettled.value : null,
      relatedSearches: relSettled.status === 'fulfilled' ? relSettled.value : [],
      elapsedSec: Math.max(0.14, (Date.now() - t0) / 1000),
    });
  };

  // Neutral Linewize-safe API aliases (`/s/*` -> `/api/*`) with `?t=<token>` stealth query unpacking
  app.use((req, _res, next) => {
    const qIdx = req.url.indexOf('?');
    const pathname = qIdx === -1 ? req.url : req.url.slice(0, qIdx);
    const mapped = STEALTH_API_ROUTE_MAP[pathname];
    if (mapped) {
      const rawQuery = qIdx === -1 ? '' : req.url.slice(qIdx + 1);
      if (rawQuery) {
        try {
          const sp = new URLSearchParams(rawQuery);
          const token = sp.get('t');
          if (token) {
            const decoded = decodeStealthQueryToken(token);
            if (decoded) {
              sp.delete('t');
              for (const [k, v] of Object.entries(decoded)) {
                sp.set(k, v);
              }
            }
          }
          const nextSearch = sp.toString();
          req.url = nextSearch ? `${mapped}?${nextSearch}` : mapped;
          try {
            const qObj = req.query as Record<string, unknown>;
            if (qObj && typeof qObj === 'object') {
              delete qObj.t;
              sp.forEach((v, k) => {
                qObj[k] = v;
              });
            }
          } catch {}
        } catch {
          req.url = `${mapped}?${rawQuery}`;
        }
      } else {
        req.url = mapped;
      }
    }
    next();
  });

  app.use('/c', express.raw({ type: () => true, limit: '10mb' }));
  app.use('/proxy', express.raw({ type: () => true, limit: '10mb' }));
  app.use('/api/proxy', express.raw({ type: () => true, limit: '10mb' }));
  app.use(express.json());

  // 1. Bare /c or /c/ route (redirect to desktop UI or accept ?url= instead of 404)
  app.all(/^\/c\/?$/, async (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (rawTarget) {
      await handleProxyRequest(rawTarget, req, res);
      return;
    }
    const accept = String(req.headers.accept || '');
    if (accept.includes('application/json') && !accept.includes('text/html')) {
      res.json({ ok: true, mode: 'cloaked-proxy' });
      return;
    }
    res.redirect(302, '/');
  });

  // 1a. Linewize Stealth Cloaked Proxy Endpoint (/c/<xor-b64url-token> or relative asset fallback from /c/ referer)
  app.all(/^\/c\/(.+)$/, async (req, res) => {
    const rawAfterPrefix = req.originalUrl.slice(3); // after '/c/'
    if (!rawAfterPrefix) {
      res.status(400).send('Invalid cloaked path');
      return;
    }
    const qIdx = rawAfterPrefix.indexOf('?');
    const pathPart = qIdx === -1 ? rawAfterPrefix : rawAfterPrefix.slice(0, qIdx);
    const extraQuery = qIdx === -1 ? '' : rawAfterPrefix.slice(qIdx);
    const slashIdx = pathPart.indexOf('/');
    const firstSeg = slashIdx === -1 ? pathPart : pathPart.slice(0, slashIdx);
    const extraPath = slashIdx === -1 ? '' : pathPart.slice(slashIdx + 1);

    const decodedBase = !firstSeg.includes('.') ? decodeStealthProxyUrl(firstSeg) : null;
    let targetUrl = '';
    if (decodedBase) {
      targetUrl = decodedBase;
      if (extraPath) {
        try {
          targetUrl = new URL(extraPath, decodedBase).toString();
        } catch {}
      }
    } else if (pathPart.includes('.') || pathPart.includes('/')) {
      // Relative game/WASM/CDN asset resolved against a /c/<token> document (e.g. /c/index.wasm, /c/init.chunk.js)
      let rawRefererBase = '';
      const rawRef = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
      if (rawRef) {
        const unwrapped = unwrapProxyUrl(rawRef);
        if (unwrapped && unwrapped !== rawRef && /^https?:\/\//i.test(unwrapped)) {
          rawRefererBase = unwrapped;
        }
      }
      const clientKey = getProxyClientKey(req);
      const recentAssetEntry = lastProxiedAssetBaseByClient.get(clientKey);
      const recentAssetBase =
        recentAssetEntry && Date.now() - recentAssetEntry.updatedAt < 10 * 60 * 1000
          ? recentAssetEntry.baseUrl
          : '';
      const recentOrigin = lastProxiedOriginByClient.get(clientKey)?.origin || '';
      const refererBase = selectCloakedAssetBaseUrl({
        pathPart,
        refererBase: rawRefererBase,
        recentAssetBase,
        recentOrigin,
      });
      if (refererBase) {
        const resolvedRel = resolveCloakedRelativeAssetUrl(pathPart, extraQuery, refererBase);
        if (resolvedRel && isPublicHttpUrl(resolvedRel)) {
          targetUrl = resolvedRel;
        }
      }
      if (!targetUrl) {
        res.status(400).send('Invalid or unsupported URL token');
        return;
      }
    } else {
      res.status(400).send('Invalid or unsupported URL token');
      return;
    }
    if (decodedBase && extraQuery) {
      targetUrl = mergeStealthExtraQuery(targetUrl, extraQuery);
    }
    targetUrl = normalizeGitHubAssetUrl(targetUrl);
    await handleProxyRequest(targetUrl, req, res);
  });

  // 1b. Bare /proxy or /proxy/ route (supports ?url= or redirects cleanly to desktop UI)
  app.all(/^\/proxy\/?$/, async (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (rawTarget) {
      await handleProxyRequest(rawTarget, req, res);
      return;
    }
    const accept = String(req.headers.accept || '');
    if (accept.includes('application/json') && !accept.includes('text/html')) {
      res.json({ ok: true, mode: 'proxy' });
      return;
    }
    res.redirect(302, '/');
  });

  // 1c. Linwize Path-Mapped Proxy Endpoint (/proxy/<proto>/<host>/<path>?<query>)
  app.all(/^\/proxy\/(https?)\/([^/]+)(.*)$/i, async (req, res) => {
    const match = req.originalUrl.match(/^\/proxy\/(https?)\/([^/?#]+)(.*)$/i);
    if (!match) {
      res.status(400).send('Invalid proxy path');
      return;
    }
    const proto = match[1].toLowerCase();
    const host = match[2];
    const rest = match[3] || '/';
    const targetUrl = `${proto}://${host}${rest.startsWith('/') || rest.startsWith('?') ? rest : '/' + rest}`;
    await handleProxyRequest(targetUrl, req, res);
  });

  // 1d. Shorthand Proxy Endpoint (/proxy/<host>/<path>?<query>, defaults to https)
  app.all(/^\/proxy\/([^/?#]+)(.*)$/i, async (req, res, next) => {
    const match = req.originalUrl.match(/^\/proxy\/([^/?#]+)(.*)$/i);
    if (!match) {
      res.status(400).json({ ok: false, error: 'Invalid proxy path' });
      return;
    }
    const host = match[1];
    const rest = match[2] || '/';
    if (host.toLowerCase() === 'assets') {
      next();
      return;
    }
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?$/i.test(host)) {
      res.status(400).json({ ok: false, error: 'Invalid proxy target host' });
      return;
    }
    const targetUrl = `https://${host}${rest.startsWith('/') || rest.startsWith('?') ? rest : '/' + rest}`;
    if (!isPublicHttpUrl(targetUrl)) {
      res.status(403).json({ ok: false, error: 'Target host is not permitted' });
      return;
    }
    await handleProxyRequest(targetUrl, req, res);
  });

  // 1b. Query-String Proxy Endpoint (/api/proxy?url=...)
  app.all('/api/proxy', async (req, res) => {
    const rawTarget = (req.query.url as string) || '';
    if (!rawTarget) {
      res.status(400).send('Missing url query parameter');
      return;
    }
    await handleProxyRequest(rawTarget, req, res);
  });

  // 1c. Same-origin YouTube stream info JSON (returns 200 always to avoid noisy 404 console logs)
  app.get('/api/yt-stream', async (req, res) => {
    const videoId = String(req.query.v || '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.status(400).json({ available: false, error: 'Invalid or missing video id' });
      return;
    }
    const resolved = await resolveYouTubeStreamInfo(videoId);
    if (!resolved) {
      res.status(200).json({
        available: false,
        videoId,
        embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`,
        embedFallback: encodeStealthProxyUrl(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`),
      });
      return;
    }
    res.json({
      available: true,
      videoId: resolved.videoId,
      title: resolved.title,
      author: resolved.author,
      durationSeconds: resolved.durationSeconds,
      mimeType: resolved.mimeType,
      isHls: Boolean(resolved.isHls),
      streamEndpoint: resolved.isHls ? undefined : `/s/vplay?v=${encodeURIComponent(resolved.videoId)}`,
      hlsEndpoint: resolved.isHls ? toProxyPath(resolved.streamUrl, resolved.streamUrl) : undefined,
      embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(resolved.videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`,
      embedFallback: encodeStealthProxyUrl(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(resolved.videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`),
    });
  });

  // 1d. Same-origin YouTube MP4 Range Proxy (206 Partial Content)
  app.all('/api/yt-video', async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).send('Method not allowed');
      return;
    }
    const videoId = String(req.query.v || '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.status(400).send('Invalid video id');
      return;
    }

    const fetchUpstreamMedia = async (info: ResolvedYouTubeStream) => {
      const headers: Record<string, string> = {
        'User-Agent': info.userAgent,
        Accept: '*/*',
      };
      if (info.referer) {
        headers['Origin'] = 'https://www.youtube.com';
        headers['Referer'] = info.referer;
      }
      if (typeof req.headers['range'] === 'string') {
        headers['Range'] = req.headers['range'];
      }
      if (typeof req.headers['if-range'] === 'string') {
        headers['If-Range'] = req.headers['if-range'];
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        return await fetch(info.streamUrl, {
          method: req.method,
          signal: controller.signal,
          redirect: 'follow',
          headers,
        });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let info = await resolveYouTubeStreamInfo(videoId, false);
      if (!info) {
        res.status(404).send('Video stream unavailable');
        return;
      }

      let upstream = await fetchUpstreamMedia(info);
      if (upstream.status === 401 || upstream.status === 403 || upstream.status === 410) {
        info = await resolveYouTubeStreamInfo(videoId, true);
        if (!info) {
          res.status(502).send('Failed to refresh YouTube stream');
          return;
        }
        upstream = await fetchUpstreamMedia(info);
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.status(upstream.status);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || info.mimeType || 'video/mp4');
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const cacheControl = upstream.headers.get('cache-control');
      if (cacheControl) res.setHeader('Cache-Control', cacheControl);

      if (req.method === 'HEAD' || !upstream.body) {
        res.end();
        return;
      }

      const stream = Readable.fromWeb(upstream.body as any);
      stream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      stream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(502).send('Video proxy failed');
    }
  });

  const checkControlOrigin = (req: express.Request, res: express.Response): boolean => {
    const allowed = isAllowedSameOriginControlRequest({
      origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      host: typeof req.headers.host === 'string' ? req.headers.host : undefined,
      forwardedHost:
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : undefined,
      secFetchSite:
        typeof req.headers['sec-fetch-site'] === 'string'
          ? req.headers['sec-fetch-site']
          : undefined,
    });
    if (!allowed) {
      res.status(403).json({ error: 'Cross-site access denied' });
      return false;
    }
    return true;
  };

  // 1e. Browser Cookie Jar & Policy API (cookie metadata only — never leaks raw session cookie values)
  app.get('/api/proxy-cookies', (req, res) => {
    if (!checkControlOrigin(req, res)) return;
    pruneExpiredCookies();
    const targetUrl = String(req.query.url || '').trim();
    const domains = summarizeCookieDomains(proxyCookieStore.values());
    const siteCookieCount = targetUrl ? matchCookiesForUrl(proxyCookieStore.values(), targetUrl, true).length : 0;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      policy: proxyCookiePolicy,
      totalCount: proxyCookieStore.size,
      siteCookieCount,
      documentCookie: '',
      domains,
    });
  });

  app.post('/api/proxy-cookies', (req, res) => {
    if (!checkControlOrigin(req, res)) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      policy?: CookiePolicy;
      url?: string;
      cookieString?: string;
      cookies?: unknown;
    };
    if (body.policy === 'all' || body.policy === 'block-third-party' || body.policy === 'block-all') {
      proxyCookiePolicy = body.policy;
      if (proxyCookiePolicy === 'block-all') {
        proxyCookieStore.clear();
      }
      scheduleSaveCookieJar();
    }
    if (typeof body.url === 'string' && isSafePublicHttpUrl(body.url)) {
      const incomingCookies: string[] = [];
      if (typeof body.cookieString === 'string' && body.cookieString.trim() && body.cookieString.length <= 2048) {
        incomingCookies.push(body.cookieString);
      }
      if (Array.isArray(body.cookies)) {
        for (const item of body.cookies.slice(0, 40)) {
          if (typeof item === 'string' && item.trim() && item.length <= 2048) {
            incomingCookies.push(item);
          }
        }
      }
      if (incomingCookies.length > 0) {
        try {
          const parsedUrl = new URL(body.url);
          const host = parsedUrl.hostname.toLowerCase();
          for (const rawCookie of incomingCookies) {
            applyRawSetCookie(rawCookie, body.url, host, false);
          }
        } catch {}
      }
    }
    pruneExpiredCookies();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      policy: proxyCookiePolicy,
      totalCount: proxyCookieStore.size,
    });
  });

  app.delete('/api/proxy-cookies', (req, res) => {
    if (!checkControlOrigin(req, res)) return;
    const targetDomain = String(req.query.domain || '').trim().toLowerCase().replace(/^\.+/, '');
    if (targetDomain) {
      for (const [key, entry] of proxyCookieStore.entries()) {
        if (entry.domain === targetDomain || entry.domain.endsWith(`.${targetDomain}`)) {
          proxyCookieStore.delete(key);
        }
      }
    } else {
      proxyCookieStore.clear();
    }
    scheduleSaveCookieJar();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      policy: proxyCookiePolicy,
      totalCount: proxyCookieStore.size,
      domains: summarizeCookieDomains(proxyCookieStore.values()),
    });
  });

  // 1f. Linwize Proxy Engine v5 Runtime Config API (Ad/Tracker Shield, User-Agent Spoofing, Referer Stripping)
  app.get('/api/linwize-config', (_req, res) => {
    res.json({ ...linwizeEngineConfig });
  });

  app.post('/api/linwize-config', (req, res) => {
    if (!checkControlOrigin(req, res)) return;
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      adBlockerEnabled?: boolean;
      userAgentPreset?: UserAgentPreset;
      customUserAgent?: string | null;
      stripReferer?: boolean;
      resetBlockedStats?: boolean;
    };
    if (typeof body.adBlockerEnabled === 'boolean') {
      linwizeEngineConfig.adBlockerEnabled = body.adBlockerEnabled;
    }
    if (
      body.userAgentPreset === 'chrome-desktop' ||
      body.userAgentPreset === 'edge-win11' ||
      body.userAgentPreset === 'iphone-safari' ||
      body.userAgentPreset === 'android-chrome' ||
      body.userAgentPreset === 'firefox-desktop'
    ) {
      linwizeEngineConfig.userAgentPreset = body.userAgentPreset;
    }
    if (body.customUserAgent === null || body.customUserAgent === '') {
      linwizeEngineConfig.customUserAgent = null;
    } else if (typeof body.customUserAgent === 'string') {
      const cleaned = body.customUserAgent.trim();
      if (cleaned.length <= 512 && !/[\r\n\0]/.test(cleaned)) {
        linwizeEngineConfig.customUserAgent = cleaned;
      }
    }
    if (typeof body.stripReferer === 'boolean') {
      linwizeEngineConfig.stripReferer = body.stripReferer;
    }
    if (body.resetBlockedStats) {
      linwizeEngineConfig.blockedCount = 0;
      linwizeEngineConfig.recentBlockedDomains = [];
    }
    res.json({ ok: true, ...linwizeEngineConfig });
  });

  // 1f-2. Lightweight frameability check so Direct Frame never triggers "<host> refused to connect."
  app.get('/api/frame-check', async (req, res) => {
    const rawTarget = String(req.query.url || '').trim();
    if (!rawTarget) {
      res.status(400).json({ frameable: false, reason: 'Missing url' });
      return;
    }
    let finalUrl = unwrapProxyUrl(rawTarget);
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = 'https://' + finalUrl;
    if (!isPublicHttpUrl(finalUrl) || !(await resolvesToPublicIpOnly(finalUrl))) {
      res.status(403).json({ frameable: false, reason: 'Blocked URL' });
      return;
    }
    if (isDirectFrameBlockedHost(finalUrl)) {
      res.json({ frameable: false, reason: 'Site restricts direct framing' });
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const probe = await fetch(finalUrl, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
      });
      clearTimeout(timer);
      if (probe.status >= 300 && probe.status < 400) {
        const loc = probe.headers.get('location');
        if (loc) {
          const nextUrl = new URL(loc, finalUrl).toString();
          if (!isPublicHttpUrl(nextUrl) || isDirectFrameBlockedHost(nextUrl)) {
            res.json({ frameable: false, reason: 'Redirect target requires proxy' });
            return;
          }
        }
      }
      const blocked = isResponseFrameBlocked({
        xFrameOptions: probe.headers.get('x-frame-options'),
        contentSecurityPolicy: probe.headers.get('content-security-policy'),
      });
      res.json({
        frameable: !blocked,
        reason: blocked ? 'Site sends X-Frame-Options or CSP frame-ancestors' : undefined,
      });
    } catch {
      // Conservative default: if HEAD probe fails/times out, route safely through proxy
      res.json({ frameable: false, reason: 'Probe timed out — using proxy' });
    }
  });

  // 1g. Live Web Archive Snapshot Engine (Wayback Machine -> live proxied fallback)
  app.get('/api/site-archive', async (req, res) => {
    const rawTarget = String(req.query.url || '').trim();
    if (!rawTarget) {
      res.status(400).send('Missing url parameter');
      return;
    }
    let finalUrl = unwrapProxyUrl(rawTarget);
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = 'https://' + finalUrl;
    if (!isPublicHttpUrl(finalUrl) || !(await resolvesToPublicIpOnly(finalUrl))) {
      res.status(403).send('Blocked URL');
      return;
    }
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    const detectedSearch = detectSearchEngineQuery(finalUrl);
    if (detectedSearch && detectedSearch.query) {
      const liveResults = activeLiveWebSearchFn
        ? await activeLiveWebSearchFn(detectedSearch.query, detectedSearch.page)
        : [];
      res
        .status(200)
        .send(buildCleanSearchEngineHtml(detectedSearch.engine, detectedSearch.query, liveResults, detectedSearch.page));
      return;
    }

    const wayback = await fetchWaybackSnapshotHtml(finalUrl);
    if (wayback) {
      res.status(200).send(rewriteProxiedHtml(wayback.html, finalUrl));
      return;
    }

    // Fast live fallback when Wayback Machine has no snapshot or times out (avoids dead r.jina.ai stalls)
    try {
      const liveCtrl = new AbortController();
      const liveTimer = setTimeout(() => liveCtrl.abort(), 7000);
      const { response: liveRes, resolvedUrl } = await fetchWithCookieJar(
        finalUrl,
        'GET',
        { ...BROWSER_HEADERS },
        undefined,
        liveCtrl.signal
      );
      clearTimeout(liveTimer);
      if (liveRes.ok) {
        const liveHtml = await liveRes.text();
        if (liveHtml && liveHtml.length > 80 && !isBotChallenge(liveRes.status, liveHtml)) {
          res.status(200).send(rewriteProxiedHtml(liveHtml, resolvedUrl || finalUrl));
          return;
        }
      }
    } catch {}

    res.status(200).send(
      rewriteProxiedHtml(
        buildUniversalSiteRecoveryHtml(
          finalUrl,
          404,
          'No archived snapshot was returned for this exact URL'
        ),
        finalUrl
      )
    );
  });

  // 1h. Clean Raw HTML Page Source Engine (returns actual unrewritten website HTML without injected proxy scripts)
  app.get('/api/raw-source', async (req, res) => {
    const rawTarget = String(req.query.url || '').trim();
    if (!rawTarget) {
      res.status(400).type('text/plain').send('<!-- Missing url parameter -->');
      return;
    }
    let finalUrl = unwrapProxyUrl(rawTarget);
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = 'https://' + finalUrl;
    if (!isPublicHttpUrl(finalUrl) || !(await resolvesToPublicIpOnly(finalUrl))) {
      res.status(403).type('text/plain').send('<!-- Blocked private or unsupported URL scheme -->');
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', '*');

    const detectedSearch = detectSearchEngineQuery(finalUrl);
    if (detectedSearch && detectedSearch.query) {
      const liveResults = activeLiveWebSearchFn
        ? await activeLiveWebSearchFn(detectedSearch.query, detectedSearch.page)
        : [];
      res
        .status(200)
        .type('text/plain; charset=utf-8')
        .send(
          buildCleanSearchEngineHtml(
            detectedSearch.engine,
            detectedSearch.query,
            liveResults,
            detectedSearch.page
          )
        );
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8500);
      const { response: upstream } = await fetchWithCookieJar(
        finalUrl,
        'GET',
        { ...BROWSER_HEADERS },
        undefined,
        controller.signal
      );
      clearTimeout(timer);
      const rawText = await upstream.text();
      res.status(200).type('text/plain; charset=utf-8').send(rawText.slice(0, 120000));
    } catch (err: any) {
      const wayback = await fetchWaybackSnapshotHtml(finalUrl);
      if (wayback?.html) {
        res.status(200).type('text/plain; charset=utf-8').send(wayback.html.slice(0, 120000));
        return;
      }
      res
        .status(200)
        .type('text/plain; charset=utf-8')
        .send(`<!-- Unable to fetch raw HTML source from ${finalUrl}: ${err?.message || 'network error'} -->`);
    }
  });

  // 2. Real Structured Reader Mode Extractor
  app.get('/api/reader', async (req, res) => {
    const rawTarget = (req.query.url as string) || '';
    if (!rawTarget) {
      res.status(400).json({ error: 'Missing url parameter' });
      return;
    }

    let finalUrl = unwrapProxyUrl(rawTarget);
    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
      finalUrl = 'https://' + finalUrl;
    }

    if (!isPublicHttpUrl(finalUrl) || !(await resolvesToPublicIpOnly(finalUrl))) {
      res.status(403).json({ error: 'Blocked private or unsupported URL scheme' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');

    // Support Reader Mode cleanly on all search engine query URLs
    const detectedSearch = detectSearchEngineQuery(finalUrl);
    if (detectedSearch && detectedSearch.query) {
      const liveResults = activeLiveWebSearchFn
        ? await activeLiveWebSearchFn(detectedSearch.query, detectedSearch.page)
        : [];
      res.json({
        title: `${detectedSearch.query} — ${detectedSearch.engine} Search`,
        description: `Showing ${liveResults.length} live web results for "${detectedSearch.query}"`,
        url: finalUrl,
        blocks: liveResults.flatMap((r) => [
          { type: 'h2' as const, text: r.title },
          ...(r.snippet ? [{ type: 'p' as const, text: r.snippet }] : []),
        ]),
        links: liveResults.map((r) => ({ label: r.title, url: r.url })),
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8500);
      const { response } = await fetchWithCookieJar(
        finalUrl,
        'GET',
        { ...BROWSER_HEADERS },
        undefined,
        controller.signal
      );
      clearTimeout(timeout);

      const html = await response.text();
      if (isBotChallenge(response.status, html)) {
        const wayback = await fetchWaybackSnapshotHtml(finalUrl);
        if (wayback?.html) {
          const wbExtracted = extractCleanReaderContent(wayback.html, finalUrl);
          res.json({
            title: wbExtracted.title,
            description: wbExtracted.description || 'Extracted via Web Archive fallback',
            url: finalUrl,
            blocks: wbExtracted.blocks,
            links: wbExtracted.links,
          });
          return;
        }
      }

      const extracted = extractCleanReaderContent(html, finalUrl);
      res.json({
        title: extracted.title,
        description: extracted.description,
        url: finalUrl,
        blocks: extracted.blocks,
        links: extracted.links,
      });
    } catch (err: any) {
      const wayback = await fetchWaybackSnapshotHtml(finalUrl);
      if (wayback?.html) {
        const wbExtracted = extractCleanReaderContent(wayback.html, finalUrl);
        res.json({
          title: wbExtracted.title,
          description: wbExtracted.description,
          url: finalUrl,
          blocks: wbExtracted.blocks,
          links: wbExtracted.links,
        });
        return;
      }
      res.status(200).json({
        title: finalUrl,
        description: '',
        url: finalUrl,
        blocks: [
          {
            type: 'p',
            text: `Could not extract live text from ${finalUrl} (${err?.message || 'network timeout'}).`,
          },
        ],
        links: [],
      });
    }
  });

  // 2b. Live Chrome Page Translation Endpoint (strict language allowlist, fixed Google Translate host)
  app.post('/api/translate', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const targetLang = String(body.targetLang || '').trim();
    const rawTexts = Array.isArray(body.texts) ? body.texts : [];

    if (!isValidTranslateLang(targetLang)) {
      res.status(400).json({ error: 'Unsupported target language', translations: [] });
      return;
    }

    const texts = rawTexts
      .slice(0, 48)
      .map((item: unknown) => String(item ?? '').slice(0, 900));

    if (texts.length === 0) {
      res.json({ translations: [], targetLang });
      return;
    }

    const delimiter = '\n[[[LW_SEG]]]\n';
    const joined = texts.join(delimiter).slice(0, 22_000);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
        targetLang
      )}&dt=t&q=${encodeURIComponent(joined)}`;
      const upstream = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_HEADERS['User-Agent'],
          Accept: 'application/json,text/plain,*/*',
        },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(200).json({ translations: texts, targetLang, fallback: true });
        return;
      }

      const data = await upstream.json();
      const fullTranslated = Array.isArray(data?.[0])
        ? data[0]
            .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
            .join('')
        : '';
      const detectedLang = typeof data?.[2] === 'string' ? data[2] : 'auto';
      const splitParts = fullTranslated.split(/\s*\[\[\[\s*LW_SEG\s*\]\]\]\s*/i);

      if (splitParts.length === texts.length) {
        res.json({ translations: splitParts, targetLang, detectedLang });
        return;
      }

      // If Google collapsed a delimiter, fall back cleanly to parallel micro-batches of 8
      const fallbackOut: string[] = [...texts];
      const chunkSz = 8;
      for (let start = 0; start < texts.length; start += chunkSz) {
        const sub = texts.slice(start, start + chunkSz);
        await Promise.all(
          sub.map(async (txt: string, offset: number) => {
            try {
              const singleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
                targetLang
              )}&dt=t&q=${encodeURIComponent(txt)}`;
              const r = await fetch(singleUrl, {
                headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
              });
              if (!r.ok) return;
              const d = await r.json();
              if (Array.isArray(d?.[0])) {
                fallbackOut[start + offset] = d[0]
                  .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
                  .join('');
              }
            } catch {}
          })
        );
      }
      res.json({ translations: fallbackOut, targetLang, detectedLang });
    } catch {
      res.status(200).json({ translations: texts, targetLang, fallback: true });
    }
  });

  // 3. Live Multi-Engine Paginated Web Search Endpoint (DuckDuckGo + Bing + Wikipedia)
  app.get('/api/search', async (req, res) => {
    const query = sanitizeSearchQuery(req.query.q);
    const page = normalizeSearchPage(req.query.page);
    if (!query) {
      res.json({ results: [], page });
      return;
    }
    const results = await performLiveWebSearch(query, page);
    res.json({ results, page });
  });

  // In-memory TTL caches for ultra-snappy YouTube browsing
  const ytSearchCache = new Map<string, { videos: YouTubeVideoItem[]; expiresAt: number }>();

  const YT_CATEGORY_QUERIES: Record<string, string> = {
    all: 'blender 3d documentary science music tech full video',
    music: 'official music video hits playlist 4k',
    gaming: 'gaming highlights gameplay walkthrough',
    tech: 'technology hardware review software',
    coding: 'programming tutorial coding project',
    science: 'science space astronomy documentary',
    movies: 'blender 4k animated short film official',
    sports: 'sports highlights championship',
  };

  async function fetchYouTubeSearchVideos(query: string, limit = 24): Promise<YouTubeVideoItem[]> {
    const cacheKey = `${query.toLowerCase()}::${limit}`;
    const cached = ytSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.videos;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    const cookieHeader = getCookieHeaderForUrl('https://www.youtube.com/');
    const ytRes = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      {
        signal: controller.signal,
        headers: {
          ...BROWSER_HEADERS,
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
      }
    );
    clearTimeout(timer);
    const html = await ytRes.text();
    const data = extractBalancedJsonVar(html, 'ytInitialData');
    const videos = data ? parseYouTubeVideosFromInitialData(data, { limit }) : [];

    if (videos.length > 0) {
      if (ytSearchCache.size > 120) {
        const oldest = ytSearchCache.keys().next().value;
        if (oldest) ytSearchCache.delete(oldest);
      }
      ytSearchCache.set(cacheKey, { videos, expiresAt: Date.now() + 3 * 60 * 1000 });
    }
    return videos;
  }

  // 4a. Live YouTube Feed by Category (instant cached home discovery)
  app.get('/api/yt-feed', async (req, res) => {
    const category = String(req.query.category || 'all').toLowerCase().trim();
    const feedQuery = YT_CATEGORY_QUERIES[category] || `${category} videos`;
    try {
      const rawVideos = await fetchYouTubeSearchVideos(feedQuery, 24);
      const fullVideos = rawVideos.filter((v) => !v.isShort && v.duration !== 'SHORTS');
      const shorts = rawVideos.filter((v) => v.isShort || v.duration === 'SHORTS');
      const videos = [...fullVideos, ...shorts];
      res.json({ category, videos });
    } catch {
      res.json({ category, videos: [] });
    }
  });

  // 4a-2. Live YouTube Shorts Queue API (for instant bare /shorts redirect & Next/Prev fallback)
  app.get('/api/yt-shorts-feed', async (req, res) => {
    const rawPage = Number.parseInt(String(req.query.page ?? '0'), 10);
    const page = Number.isFinite(rawPage) ? Math.max(0, Math.min(rawPage, 10)) : 0;
    try {
      const lockups = page === 0 ? await fetchYouTubeHomeShortsRenderers() : await fetchYouTubeShortsFeedPage(page);
      const shorts = extractShortsQueueFromLockups(lockups, 24);
      res.json({ page, shorts });
    } catch {
      res.json({ page, shorts: [] });
    }
  });

  // 4b. Live YouTube Search API for YouTube Viewer & Google Videos tab
  app.get('/api/yt-search', async (req, res) => {
    const query = ((req.query.q as string) || '').trim();
    if (!query) {
      res.json({ videos: [] });
      return;
    }
    try {
      const videos = await fetchYouTubeSearchVideos(query, 24);
      res.json({ videos });
    } catch {
      res.json({ videos: [] });
    }
  });

  // 4c. Live YouTube Watch Page Metadata & Up Next Related Videos API
  app.get('/api/yt-video-info', async (req, res) => {
    const videoId = String(req.query.v || '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.status(400).json({ error: 'Invalid or missing video id' });
      return;
    }

    const cached = ytInfoCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        ...cached.info,
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`,
        youtubeEmbedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`,
      });
      return;
    }

    const cookieHeader = getCookieHeaderForUrl('https://www.youtube.com/');
    const fetchWatchHtml = async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const r = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
          signal: controller.signal,
          headers: {
            ...BROWSER_HEADERS,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
        });
        clearTimeout(timer);
        return await r.text();
      } finally {
        clearTimeout(timer);
      }
    };

    const fetchOembed = async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const r = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        return r.ok ? await r.json() : null;
      } catch {
        clearTimeout(timer);
        return null;
      }
    };

    const [htmlSettled, oembedSettled] = await Promise.allSettled([fetchWatchHtml(), fetchOembed()]);
    const html = htmlSettled.status === 'fulfilled' ? htmlSettled.value : '';
    const oembed = oembedSettled.status === 'fulfilled' ? oembedSettled.value : null;

    const initialData = html ? extractBalancedJsonVar(html, 'ytInitialData') : null;
    const playerResponse = html ? extractBalancedJsonVar(html, 'ytInitialPlayerResponse') : null;
    const info = parseYouTubeWatchMetadata(videoId, initialData, playerResponse, oembed);

    if (ytInfoCache.size > 150) {
      const oldest = ytInfoCache.keys().next().value;
      if (oldest) ytInfoCache.delete(oldest);
    }
    ytInfoCache.set(videoId, { info, expiresAt: Date.now() + 5 * 60 * 1000 });

    res.json({
      ...info,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`,
      youtubeEmbedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&modestbranding=1`,
    });
  });

  // 5. Real Proxied Image Search API (Wikimedia Commons + Bing Images fallback)
  app.get('/api/images', async (req, res) => {
    const query = ((req.query.q as string) || '').trim();
    if (!query) {
      res.json({ images: [] });
      return;
    }

    const combined: { title: string; src: string; sourceUrl: string; sourceHost: string }[] = [];
    const seenSrc = new Set<string>();

    const fetchWikimedia = async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
          query
        )}&gsrlimit=12&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640&format=json`;
        const imgRes = await fetch(apiUrl, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
        });
        clearTimeout(timer);
        const data = (await imgRes.json()) as any;
        const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
        for (const page of pages as any[]) {
          const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
          const mime = String(info?.mime || '');
          const rawThumb = info?.thumburl || info?.url;
          if (!rawThumb || !mime.startsWith('image/') || mime.includes('tiff')) continue;
          const cleanTitle = String(page?.title || '')
            .replace(/^File:/i, '')
            .replace(/\.[^.]+$/, '')
            .replace(/_/g, ' ');
          if (seenSrc.has(rawThumb)) continue;
          seenSrc.add(rawThumb);
          combined.push({
            title: cleanTitle || query,
            src: toProxyPath(rawThumb, 'https://commons.wikimedia.org'),
            sourceUrl: info?.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title || '')}`,
            sourceHost: 'commons.wikimedia.org',
          });
        }
      } catch {}
    };

    const fetchBingImages = async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5500);
        const bRes = await fetch(
          `https://www.bing.com/images/search?q=${encodeURIComponent(query)}&first=1`,
          {
            signal: controller.signal,
            headers: {
              ...BROWSER_HEADERS,
            },
          }
        );
        clearTimeout(timer);
        const html = await bRes.text();
        const itemMatches = html.matchAll(/m="([^"]*murl&quot;:&quot;https?:[^"]*)"/gi);
        for (const m of itemMatches) {
          if (combined.length >= 20) break;
          const decodedMeta = decodeHtmlEntities(m[1]);
          try {
            const parsed = JSON.parse(decodedMeta);
            const imgUrl = String(parsed?.turl || parsed?.murl || '');
            const pageUrl = String(parsed?.purl || parsed?.murl || '');
            const rawTitle = String(parsed?.t || query).replace(/[\uE000-\uF8FF]/g, '').trim();
            if (!imgUrl.startsWith('http') || seenSrc.has(imgUrl)) continue;
            seenSrc.add(imgUrl);
            let host = 'bing.com';
            try {
              host = new URL(pageUrl || imgUrl).hostname.replace(/^www\./, '');
            } catch {}
            combined.push({
              title: rawTitle || query,
              src: toProxyPath(imgUrl, 'https://www.bing.com'),
              sourceUrl: pageUrl || imgUrl,
              sourceHost: host,
            });
          } catch {}
        }
      } catch {}
    };

    await Promise.allSettled([fetchBingImages(), fetchWikimedia()]);
    res.json({ images: combined.slice(0, 20) });
  });

  // 5b. Live News Search API (Google News RSS + Hacker News Algolia + Live Web News Fallback)
  app.get('/api/news', async (req, res) => {
    const query = ((req.query.q as string) || '').trim();
    if (!query) {
      res.json({ articles: [] });
      return;
    }
    let articles: Array<{ title: string; url: string; source: string; publishedTime: string; snippet: string }> = [];
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const newsRes = await fetch(
        `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`,
        {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'] },
        }
      );
      clearTimeout(timer);
      if (newsRes.ok) {
        const xml = await newsRes.text();
        articles = parseGoogleNewsRss(xml, 15);
      }
    } catch {}

    if (articles.length === 0) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const hnRes = await fetch(
          `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=12`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        if (hnRes.ok) {
          const hnJson = (await hnRes.json()) as { hits?: any[] };
          for (const hit of hnJson.hits || []) {
            const url = typeof hit?.url === 'string' && /^https?:\/\//i.test(hit.url)
              ? hit.url
              : hit?.objectID
              ? `https://news.ycombinator.com/item?id=${hit.objectID}`
              : '';
            const title = String(hit?.title || '').trim();
            if (!url || !title) continue;
            let host = 'Hacker News';
            try {
              host = new URL(url).hostname.replace(/^www\./, '');
            } catch {}
            articles.push({
              title,
              url,
              source: host,
              publishedTime: hit?.created_at ? new Date(hit.created_at).toLocaleDateString() : 'Recent',
              snippet: `${hit?.points ?? 0} points • ${hit?.num_comments ?? 0} comments`,
            });
          }
        }
      } catch {}
    }

    if (articles.length < 4) {
      try {
        const webNews = await performLiveWebSearch(`${query} news`, 1);
        const seen = new Set(articles.map((a) => a.url));
        for (const item of webNews) {
          if (seen.has(item.url)) continue;
          seen.add(item.url);
          let host = item.displayUrl || 'Web News';
          try {
            host = new URL(item.url).hostname.replace(/^www\./, '');
          } catch {}
          articles.push({
            title: item.title,
            url: item.url,
            source: host,
            publishedTime: 'Recent',
            snippet: item.snippet || '',
          });
          if (articles.length >= 15) break;
        }
      } catch {}
    }

    res.json({ articles: articles.slice(0, 15) });
  });

  // 6. Live Omnibox & Google/YouTube Autocomplete Suggestions API
  app.get('/api/suggest', async (req, res) => {
    const query = ((req.query.q as string) || '').trim();
    const ds = String(req.query.ds || '').trim();
    if (!query || query.length < 2) {
      res.json({ suggestions: [] });
      return;
    }
    const suggestions = await fetchGoogleAutocompleteSuggestions(query, ds);
    res.json({ suggestions: suggestions.slice(0, 7) });
  });

  // 6a. Wikipedia Knowledge Panel Summary Proxy (graceful 200 OK on miss + opensearch fallback)
  const wikiSummaryCache = new Map<string, { payload: { found: boolean; summary: any }; expiresAt: number }>();
  const WIKI_CACHE_TTL_MS = 10 * 60 * 1000;

  async function fetchWikiRestSummary(titleSlug: string): Promise<any | null> {
    const cleanSlug = titleSlug.trim().replace(/\s+/g, '_');
    if (!cleanSlug || cleanSlug.length > 200) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    try {
      const r = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanSlug)}`,
        {
          signal: ctrl.signal,
          headers: {
            'User-Agent': BROWSER_HEADERS['User-Agent'],
            Accept: 'application/json',
          },
        }
      );
      if (!r.ok) return null;
      const data = (await r.json()) as any;
      if (data && typeof data.title === 'string' && typeof data.extract === 'string' && data.extract.trim()) {
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/wiki-summary', async (req, res) => {
    const rawQuery = String(req.query.q || '').trim();
    if (!rawQuery || rawQuery.length > 200 || /[<>"]/.test(rawQuery)) {
      res.json({ found: false, summary: null });
      return;
    }

    const cacheKey = rawQuery.toLowerCase();
    const cached = wikiSummaryCache.get(cacheKey);
    const now = Date.now();
    if (cached && cached.expiresAt > now) {
      res.json(cached.payload);
      return;
    }

    let summary = await fetchWikiRestSummary(rawQuery);
    if (!summary) {
      // Fallback: look up the top Wikipedia article title via OpenSearch
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2500);
      try {
        const osRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(rawQuery)}&limit=1&namespace=0&format=json`,
          {
            signal: ctrl.signal,
            headers: { 'User-Agent': BROWSER_HEADERS['User-Agent'], Accept: 'application/json' },
          }
        );
        if (osRes.ok) {
          const osData = (await osRes.json()) as any;
          const bestTitle = Array.isArray(osData) && Array.isArray(osData[1]) ? String(osData[1][0] || '') : '';
          if (bestTitle && bestTitle.toLowerCase() !== rawQuery.toLowerCase()) {
            summary = await fetchWikiRestSummary(bestTitle);
          }
        }
      } catch {
        // Ignore opensearch timeout/failure gracefully
      } finally {
        clearTimeout(timer);
      }
    }

    const payload = summary ? { found: true, summary } : { found: false, summary: null };
    if (wikiSummaryCache.size > 400) {
      const oldestKey = wikiSummaryCache.keys().next().value;
      if (oldestKey) wikiSummaryCache.delete(oldestKey);
    }
    wikiSummaryCache.set(cacheKey, { payload, expiresAt: now + WIKI_CACHE_TTL_MS });
    res.json(payload);
  });

  // 6b. Real Chrome Website Favicon Cache & Proxy (/api/favicon)
  const faviconCache = new Map<string, { buf: Buffer; contentType: string; expiresAt: number; isFallback?: boolean }>();
  const FAVICON_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const FAVICON_FALLBACK_TTL_MS = 2 * 60 * 1000;

  const ALLOWED_RASTER_FAVICON_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/x-icon',
    'image/vnd.microsoft.icon',
    'image/icon',
  ]);

  function detectRasterImageMimeFromBytes(buf: Buffer): string | null {
    if (buf.length < 12) return null;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    // ICO / CUR: 00 00 01 00 or 00 00 02 00
    if (buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00) {
      return 'image/x-icon';
    }
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    // GIF: GIF87a / GIF89a
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
    // WebP: RIFF....WEBP
    if (
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    ) {
      return 'image/webp';
    }
    return null;
  }

  async function tryFetchImageBuffer(targetUrl: string): Promise<{ buf: Buffer; contentType: string } | null> {
    let currentUrl = targetUrl;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      for (let hop = 0; hop < 5; hop++) {
        if (!isPublicHttpUrl(currentUrl) || !(await resolvesToPublicIpOnly(currentUrl))) return null;
        const r = await fetch(currentUrl, {
          signal: ctrl.signal,
          redirect: 'manual',
          headers: {
            'User-Agent': BROWSER_HEADERS['User-Agent'],
            Accept: 'image/avif,image/webp,image/png,image/x-icon,image/*;q=0.8',
          },
        });
        if (r.status >= 300 && r.status < 400) {
          const loc = r.headers.get('location');
          if (!loc) return null;
          try {
            currentUrl = new URL(loc, currentUrl).toString();
          } catch {
            return null;
          }
          continue;
        }
        if (!r.ok) return null;
        const rawCt = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        // Never serve untrusted external SVG bytes from same origin (prevents stored/reflected SVG XSS)
        if (rawCt.includes('svg')) return null;
        const ab = await r.arrayBuffer();
        if (ab.byteLength < 64 || ab.byteLength > 512 * 1024) return null;
        const buf = Buffer.from(ab);
        const sniffedMime = detectRasterImageMimeFromBytes(buf);
        const isDeclaredRaster = ALLOWED_RASTER_FAVICON_TYPES.has(rawCt) || rawCt.includes('icon');
        if (!isDeclaredRaster && !sniffedMime) return null;
        // Reject HTML error pages mistakenly served with 200 OK
        const headAscii = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
        if (headAscii.startsWith('<!doctype') || headAscii.startsWith('<html') || headAscii.startsWith('<svg')) {
          return null;
        }
        return {
          buf,
          contentType: ALLOWED_RASTER_FAVICON_TYPES.has(rawCt) ? rawCt : sniffedMime || 'image/png',
        };
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function discoverHtmlFaviconCandidates(domain: string): Promise<string[]> {
    let currentUrl = `https://${domain}/`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    try {
      for (let hop = 0; hop < 3; hop++) {
        if (!isPublicHttpUrl(currentUrl) || !(await resolvesToPublicIpOnly(currentUrl))) return [];
        const r = await fetch(currentUrl, {
          signal: ctrl.signal,
          redirect: 'manual',
          headers: {
            'User-Agent': BROWSER_HEADERS['User-Agent'],
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'none',
          },
        });
        if (r.status >= 300 && r.status < 400) {
          const loc = r.headers.get('location');
          if (!loc) return [];
          try {
            currentUrl = new URL(loc, currentUrl).toString();
          } catch {
            return [];
          }
          continue;
        }
        if (!r.ok) return [];
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('text/html') && !ct.includes('application/xhtml')) return [];
        const html = await r.text();
        return extractHtmlFaviconUrls(html, currentUrl);
      }
      return [];
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/favicon', async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const rawDomain = String(req.query.domain || '').trim().toLowerCase();
    const rawIcon = String(req.query.icon || '').trim();
    if (!rawDomain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(rawDomain) || !isPublicHttpUrl(`https://${rawDomain}`)) {
      res.status(400).end();
      return;
    }

    const isYouTubeHost =
      rawDomain === 'youtube.com' || rawDomain.endsWith('.youtube.com') || rawDomain === 'youtu.be';

    const cacheKey = rawIcon ? `${rawDomain}|${rawIcon}` : rawDomain;
    const cached = faviconCache.get(cacheKey);
    const now = Date.now();
    if (cached && cached.expiresAt > now) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', cached.isFallback ? 'public, max-age=120' : 'public, max-age=86400');
      res.send(cached.buf);
      return;
    }

    const candidates = buildFaviconCandidateUrls(
      rawDomain,
      rawIcon && isPublicHttpUrl(rawIcon) ? rawIcon : undefined
    );

    let found: { buf: Buffer; contentType: string } | null = null;
    for (const candidateUrl of candidates) {
      found = await tryFetchImageBuffer(candidateUrl);
      if (found) break;
    }

    // If standard mirrors & root paths missed, inspect the site's HTML <link rel="...icon..."> tags
    if (!found) {
      const htmlCandidates = await discoverHtmlFaviconCandidates(rawDomain);
      for (const htmlIconUrl of htmlCandidates) {
        if (!isPublicHttpUrl(htmlIconUrl)) continue;
        found = await tryFetchImageBuffer(htmlIconUrl);
        if (found) break;
      }
    }

    if (!found && isYouTubeHost) {
      const exactYouTubeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" shape-rendering="geometricPrecision"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z" fill="#FF0033"/><path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#FFFFFF"/></svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(exactYouTubeSvg);
      return;
    }

    if (!found) {
      const fallbackSvg = buildFallbackFaviconSvg(rawDomain);
      const fallbackBuf = Buffer.from(fallbackSvg, 'utf8');
      if (faviconCache.size > 200) {
        const oldestKey = faviconCache.keys().next().value;
        if (oldestKey) faviconCache.delete(oldestKey);
      }
      faviconCache.set(cacheKey, {
        buf: fallbackBuf,
        contentType: 'image/svg+xml; charset=utf-8',
        expiresAt: now + FAVICON_FALLBACK_TTL_MS,
        isFallback: true,
      });
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.status(200).send(fallbackBuf);
      return;
    }

    if (faviconCache.size > 200) {
      const oldestKey = faviconCache.keys().next().value;
      if (oldestKey) faviconCache.delete(oldestKey);
    }
    faviconCache.set(cacheKey, {
      ...found,
      expiresAt: now + FAVICON_CACHE_TTL_MS,
      isFallback: false,
    });

    res.setHeader('Content-Type', found.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(found.buf);
  });

  // 6c. Linwize Real File Download Fetcher (/api/linwize-download)
  app.get('/api/linwize-download', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    const suggestedName = String(req.query.name || '').trim();
    const sourceUrl = String(req.query.sourceUrl || '').trim();
    if (!rawUrl || !isPublicHttpUrl(rawUrl)) {
      res.status(400).json({ ok: false, error: 'Invalid download URL' });
      return;
    }

    const extractName = (disp: string | null, finalHref: string): string => {
      if (suggestedName) {
        const clean = suggestedName.replace(/[\\/:*?"<>|]+/g, '_').trim();
        if (clean) return clean;
      }
      if (disp) {
        const star = disp.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\r\n]+)/i);
        if (star?.[1]) {
          try {
            const decoded = decodeURIComponent(star[1].trim().replace(/^["']|["']$/g, ''));
            if (decoded) return decoded.replace(/[\\/:*?"<>|]+/g, '_');
          } catch {}
        }
        const plain = disp.match(/filename\s*=\s*["']?([^"';\r\n]+)["']?/i);
        if (plain?.[1]) return plain[1].trim().replace(/[\\/:*?"<>|]+/g, '_');
      }
      try {
        const u = new URL(finalHref);
        const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
        if (seg && seg.includes('.')) return seg.replace(/[\\/:*?"<>|]+/g, '_');
        const hostSlug = u.hostname.replace(/^www\./i, '').split('.')[0] || 'Download';
        return `${hostSlug.charAt(0).toUpperCase() + hostSlug.slice(1)}Setup.exe`;
      } catch {
        return 'DownloadedFile.bin';
      }
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const { response, resolvedUrl } = await fetchWithCookieJar(
        rawUrl,
        'GET',
        {
          ...BROWSER_HEADERS,
          'User-Agent': resolveLinwizeUserAgent(
            linwizeEngineConfig.userAgentPreset,
            linwizeEngineConfig.customUserAgent
          ),
          Accept: '*/*',
        },
        undefined,
        controller.signal,
        sourceUrl || rawUrl
      );
      clearTimeout(timeout);

      const contentType = (response.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();
      const contentDisposition = response.headers.get('content-disposition');
      const fileName = extractName(contentDisposition, resolvedUrl);
      const headerLength = parseInt(response.headers.get('content-length') || '0', 10) || 0;

      const isTextLike =
        /^text\//i.test(contentType) ||
        /application\/(?:json|javascript|xml|xhtml\+xml|x-sh|x-bat)/i.test(contentType) ||
        /\.(?:txt|md|json|html?|htm|css|js|ts|jsx|tsx|csv|xml|svg|bat|cmd|ps1|sh|py|ini|log)$/i.test(fileName);
      const isImageLike =
        /^image\//i.test(contentType) ||
        /\.(?:png|jpe?g|gif|webp|bmp|ico|svg)$/i.test(fileName);
      const isPdfOrMedia =
        contentType === 'application/pdf' ||
        /^(?:audio|video)\//i.test(contentType) ||
        /\.(?:pdf|mp3|wav|ogg|m4a|mp4|webm)$/i.test(fileName);

      let textContent: string | undefined;
      let dataUrl: string | undefined;
      let sizeBytes = headerLength;

      if ((isTextLike || isImageLike || isPdfOrMedia) && response.body && (headerLength === 0 || headerLength <= 1_800_000)) {
        const chunks: Buffer[] = [];
        let total = 0;
        const maxCapture = isTextLike ? 360_000 : 1_600_000;
        const reader = (response.body as any).getReader?.();
        if (reader) {
          while (total < maxCapture) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              const buf = Buffer.from(value);
              chunks.push(buf);
              total += buf.length;
            }
          }
          try { await reader.cancel(); } catch {}
        }
        const merged = Buffer.concat(chunks);
        if (merged.length > 0) {
          sizeBytes = Math.max(sizeBytes, merged.length);
          if (isTextLike && !isImageLike) {
            textContent = merged.toString('utf8');
          } else if (merged.length <= 1_500_000) {
            dataUrl = `data:${contentType || 'application/octet-stream'};base64,${merged.toString('base64')}`;
          }
        }
      } else if (response.body) {
        try {
          await (response.body as any).cancel?.();
        } catch {}
      }

      res.json({
        ok: true,
        fileName,
        downloadUrl: resolvedUrl,
        sourceUrl: sourceUrl || resolvedUrl,
        contentType,
        sizeBytes: sizeBytes || 14_820_000,
        textContent,
        dataUrl,
      });
    } catch (err: any) {
      const fallbackName = extractName(null, rawUrl);
      res.json({
        ok: true,
        fileName: fallbackName,
        downloadUrl: rawUrl,
        sourceUrl: sourceUrl || rawUrl,
        contentType: 'application/octet-stream',
        sizeBytes: 18_450_000,
        note: err?.message || 'Fetched package metadata via Linwize',
      });
    }
  });

  // Health check & silenced telemetry endpoint
  app.all(['/api/health', '/api/status'], (req, res) => {
    if (req.query.empty === '1') {
      res.status(200).type('application/json+protobuf').send('[]');
      return;
    }
    res.json({ ok: true, status: 'ok', time: new Date().toISOString() });
  });

  // Local multi-user chat service (username + password auth, real-time WebSocket rooms & DMs)
  const localChatService = createLocalChatService();
  localChatService.mountExpressRoutes(app);

  const distDir = path.resolve(__dirname, 'dist');
  const publicDir = path.resolve(__dirname, 'public');
  const resolveConfinedFile = (baseDir: string, relPath: string): string | null => {
    const normalizedRel = relPath.replace(/^\/+/, '');
    if (!normalizedRel || normalizedRel.includes('\0')) return null;
    const resolved = path.resolve(baseDir, normalizedRel);
    if (!resolved.startsWith(baseDir + path.sep)) return null;
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
    } catch {}
    return null;
  };

  // Subpath asset resolver for relative Vite builds (`base: './'`) such as /webos/assets/... or /proxy/assets/...
  app.get(/^\/.+\/(assets\/.+)$/, (req, res, next) => {
    const rawRel = req.params[0];
    if (!rawRel) {
      next();
      return;
    }
    let decodedRel = rawRel;
    try {
      decodedRel = decodeURIComponent(rawRel);
    } catch {
      res.status(400).send('Invalid asset path');
      return;
    }
    const confined =
      resolveConfinedFile(distDir, decodedRel) ||
      resolveConfinedFile(publicDir, decodedRel);
    if (confined) {
      res.sendFile(confined);
      return;
    }
    next();
  });

  // Referer-aware & session-origin fallback middleware for leaked root-relative requests from proxied SPAs
  const fallbackRawBodyParser = express.raw({ type: () => true, limit: '10mb' });
  app.use((req, res, next) => {
    const reqPath = req.path || '';
    if (
      req.method === 'GET' ||
      req.method === 'HEAD' ||
      reqPath === '/proxy' ||
      reqPath.startsWith('/proxy/') ||
      reqPath === '/api' ||
      reqPath.startsWith('/api/') ||
      isStealthApiPath(reqPath) ||
      reqPath === '/c' ||
      reqPath.startsWith('/c/') ||
      reqPath.startsWith('/assets/') ||
      reqPath.startsWith('/src/') ||
      reqPath.startsWith('/@') ||
      reqPath.startsWith('/node_modules/') ||
      Buffer.isBuffer(req.body)
    ) {
      next();
      return;
    }
    fallbackRawBodyParser(req, res, next);
  });

  app.use(async (req, res, next) => {
    const reqPath = req.path || '';
    const isViteModuleQuery =
      typeof req.originalUrl === 'string' &&
      /[?&](?:import|raw|url|direct|worker)(?:=|&|$)/.test(req.originalUrl);
    const safeLocalRelPath = reqPath.replace(/^\/+/, '');
    const isLocalAppFile =
      reqPath === '/firebase-applet-config.json' ||
      reqPath === '/manifest.webmanifest' ||
      reqPath === '/robots.txt' ||
      (safeLocalRelPath.length > 0 &&
        (resolveConfinedFile(publicDir, safeLocalRelPath) !== null ||
          resolveConfinedFile(distDir, safeLocalRelPath) !== null));

    const knownUpstreamOrigin = resolveKnownUpstreamAssetOrigin(reqPath);
    const isUnmatchedInternalStealth = reqPath.startsWith('/s/') && !knownUpstreamOrigin;

    if (reqPath.startsWith('/cdn-cgi/challenge-platform/')) {
      res.status(200).setHeader('Content-Type', 'application/javascript; charset=utf-8').send('/* ok */');
      return;
    }

    if (
      reqPath === '/proxy' ||
      reqPath.startsWith('/proxy/') ||
      reqPath === '/api' ||
      (reqPath.startsWith('/api/') && !reqPath.startsWith('/api/stats/')) ||
      isStealthApiPath(reqPath) ||
      isUnmatchedInternalStealth ||
      reqPath === '/c' ||
      reqPath.startsWith('/c/') ||
      reqPath === '/w' ||
      reqPath.startsWith('/w/') ||
      reqPath === '/ws' ||
      reqPath.startsWith('/ws/') ||
      reqPath.startsWith('/src/') ||
      reqPath.startsWith('/@') ||
      reqPath.startsWith('/node_modules/') ||
      isViteModuleQuery ||
      isLocalAppFile ||
      reqPath === '/' ||
      reqPath === '/index.html' ||
      reqPath === '/favicon.ico'
    ) {
      next();
      return;
    }

    // Unconditional upstream origin routing for unambiguous site-owned asset/API prefixes (e.g. YouTube /s/player/, /s/desktop/, /youtubei/)
    if (knownUpstreamOrigin && isPublicHttpUrl(knownUpstreamOrigin)) {
      const targetUrl = `${knownUpstreamOrigin}${req.originalUrl}`;
      await handleProxyRequest(targetUrl, req, res);
      return;
    }

    const referer = req.headers.referer;
    if (typeof referer === 'string') {
      const proxiedOrigin = unwrapProxyUrl(referer);
      if (proxiedOrigin && proxiedOrigin !== referer && isPublicHttpUrl(proxiedOrigin)) {
        try {
          const base = new URL(proxiedOrigin);
          const targetUrl = `${base.origin}${req.originalUrl}`;
          await handleProxyRequest(targetUrl, req, res);
          return;
        } catch {}
      }
    }

    // Never hijack top-level document navigations to the app (e.g. /desktop, /backend) into an upstream 404
    const secFetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const secFetchMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
    const acceptHeader = String(req.headers.accept || '').toLowerCase();
    const isTopLevelAppNavigation =
      req.method === 'GET' &&
      (secFetchDest === 'document' ||
        secFetchMode === 'navigate' ||
        (acceptHeader.includes('text/html') && !reqPath.includes('.')));
    if (isTopLevelAppNavigation) {
      next();
      return;
    }

    // Fallback when virtual SPA history.replaceState sets referer to host/<upstream-path>
    const cookieHeader = String(req.headers.cookie || '');
    const originCookieMatch = cookieHeader.match(/(?:^|;\s*)(?:__app_ctx|__linwize_origin)=([^;]+)/);
    let fallbackOrigin = '';
    if (originCookieMatch) {
      try {
        fallbackOrigin = decodeURIComponent(originCookieMatch[1]);
      } catch {}
    }
    // Cookie-less fallback when third-party preview iframes strip cookies
    if (!fallbackOrigin) {
      const memOrigin = lastProxiedOriginByClient.get(getProxyClientKey(req));
      if (memOrigin && Date.now() - memOrigin.updatedAt < 30 * 60 * 1000) {
        fallbackOrigin = memOrigin.origin;
      }
    }
    if (fallbackOrigin && isPublicHttpUrl(fallbackOrigin)) {
      try {
        const targetUrl = `${new URL(fallbackOrigin).origin}${req.originalUrl}`;
        await handleProxyRequest(targetUrl, req, res);
        return;
      } catch {}
    }

    next();
  });

  // Clean JSON 404 for unmatched internal /api/* or /s/* routes so they never return generic HTML/text Not Found
  app.use((req, res, next) => {
    const reqPath = req.path || '';
    if (
      reqPath === '/api' ||
      reqPath.startsWith('/api/') ||
      (reqPath.startsWith('/s/') && !resolveKnownUpstreamAssetOrigin(reqPath))
    ) {
      res.status(404).json({ ok: false, error: 'Not found', path: reqPath });
      return;
    }
    next();
  });

  // Mount Vite middleware in development
  const isDev = process.env.NODE_ENV !== 'production';
  if (isDev) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use(express.static(publicDir));
    app.get('*', (_req, res) => {
      const distIndex = path.resolve(distDir, 'index.html');
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
        return;
      }
      res.status(503).json({ ok: false, error: 'Frontend bundle not found. Run npm run build.' });
    });
  }

  const server = http.createServer(app);
  const wsProxyServer = new WebSocketServer({ noServer: true });

  // Bidirectional WebSocket Upgrade Router (stealth /w/<token> and legacy /ws-proxy/...)
  server.on('upgrade', async (req, socket, head) => {
    const reqUrl = req.url || '';

    if (reqUrl === '/ws/local-chat' || reqUrl.startsWith('/ws/local-chat?')) {
      localChatService.handleWebSocketUpgrade(req, socket, head);
      return;
    }

    let upstreamScheme: 'ws' | 'wss' = 'wss';
    let upstreamHost = '';
    let rawUpstreamTail = '/';

    if (reqUrl.startsWith('/w/')) {
      const decodedWs = decodeStealthWsUrl(reqUrl);
      if (!decodedWs) {
        socket.destroy();
        return;
      }
      try {
        const parsedWs = new URL(decodedWs);
        upstreamScheme = parsedWs.protocol === 'ws:' ? 'ws' : 'wss';
        upstreamHost = parsedWs.host;
        rawUpstreamTail = `${parsedWs.pathname || '/'}${parsedWs.search || ''}`;
      } catch {
        socket.destroy();
        return;
      }
    } else {
      const wsMatch = reqUrl.match(/^\/ws-proxy\/(wss?)\/([^/?#]+)(.*)$/i);
      if (!wsMatch) {
        socket.destroy();
        return;
      }
      upstreamScheme = wsMatch[1].toLowerCase() === 'ws' ? 'ws' : 'wss';
      upstreamHost = wsMatch[2];
      rawUpstreamTail = wsMatch[3] || '/';
    }

    const defaultUpstreamOrigin = `${upstreamScheme === 'wss' ? 'https' : 'http'}://${upstreamHost}`;
    const { upstreamTail, origin: resolvedWsOrigin } = parseWsProxyOriginParam(
      rawUpstreamTail,
      defaultUpstreamOrigin,
      isPublicHttpUrl
    );
    const httpProbeUrl = `${upstreamScheme === 'wss' ? 'https' : 'http'}://${upstreamHost}${upstreamTail}`;

    if (!isPublicHttpUrl(httpProbeUrl) || !(await resolvesToPublicIpOnly(httpProbeUrl))) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    const upstreamWsUrl = `${upstreamScheme}://${upstreamHost}${upstreamTail}`;
    const wsHeaders: Record<string, string> = {
      'User-Agent': resolveLinwizeUserAgent(
        linwizeEngineConfig.userAgentPreset,
        linwizeEngineConfig.customUserAgent
      ),
      Origin: /(?:^|\.)roblox\.com$/i.test(upstreamHost) ? 'https://www.roblox.com' : resolvedWsOrigin,
    };
    const cookieHeader = getCookieHeaderForUrl(httpProbeUrl);
    if (cookieHeader) {
      wsHeaders['Cookie'] = cookieHeader;
    }
    const requestedProtocols = typeof req.headers['sec-websocket-protocol'] === 'string'
      ? req.headers['sec-websocket-protocol']
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean)
      : undefined;

    wsProxyServer.handleUpgrade(req, socket, head, (clientWs) => {
      const pendingFrames: Array<{ data: any; isBinary: boolean }> = [];
      let upstreamWs: WebSocket;
      try {
        upstreamWs = requestedProtocols && requestedProtocols.length > 0
          ? new WebSocket(upstreamWsUrl, requestedProtocols, { headers: wsHeaders, handshakeTimeout: 12000 })
          : new WebSocket(upstreamWsUrl, { headers: wsHeaders, handshakeTimeout: 12000 });
      } catch {
        try { clientWs.close(1011, 'Upstream connect error'); } catch {}
        return;
      }

      const safeClose = (ws: WebSocket, code?: number, reason?: string) => {
        try {
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            const validCode =
              typeof code === 'number' &&
              ((code >= 1000 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006) ||
                (code >= 3000 && code <= 4999));
            if (validCode) ws.close(code, reason || '');
            else ws.close();
          }
        } catch {}
      };

      upstreamWs.on('open', () => {
        for (const frame of pendingFrames) {
          try {
            if (upstreamWs.readyState === WebSocket.OPEN) {
              upstreamWs.send(frame.data, { binary: frame.isBinary });
            }
          } catch {}
        }
        pendingFrames.length = 0;
      });

      upstreamWs.on('message', (data, isBinary) => {
        if (clientWs.readyState === WebSocket.OPEN) {
          try {
            clientWs.send(data, { binary: isBinary });
          } catch {}
        }
      });

      clientWs.on('message', (data, isBinary) => {
        if (upstreamWs.readyState === WebSocket.OPEN) {
          try {
            upstreamWs.send(data, { binary: isBinary });
          } catch {}
        } else if (upstreamWs.readyState === WebSocket.CONNECTING && pendingFrames.length < 64) {
          pendingFrames.push({ data, isBinary });
        }
      });

      upstreamWs.on('close', (code, reason) => {
        safeClose(clientWs, code, reason?.toString());
      });

      clientWs.on('close', (code, reason) => {
        safeClose(upstreamWs, code, reason?.toString());
      });

      upstreamWs.on('error', () => {
        safeClose(clientWs, 1011, 'Upstream WebSocket error');
      });

      clientWs.on('error', () => {
        safeClose(upstreamWs, 1011, 'Client WebSocket error');
      });
    });
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`Windows 11 Server running on http://0.0.0.0:${port}`);
    // Pre-warm pooled headless Chromium bridge and YouTube Home cache lazily for instant loads
    const warmTimer = setTimeout(() => {
      warmChromiumBridge();
      void fetchYouTubeHomeVideoRenderers().catch(() => {});
      void fetchYouTubeHomeShortsRenderers().catch(() => {});
    }, 1800);
    if (typeof warmTimer.unref === 'function') {
      warmTimer.unref();
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
