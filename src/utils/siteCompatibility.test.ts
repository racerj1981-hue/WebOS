/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRenderEngineUrl,
  rewriteMetaRefreshTags,
  stripCrossoriginAttribute,
  extractWaybackSnapshotUrl,
  isLikelyBinaryOrGameAssetPath,
  normalizeProxiedContentType,
  sanitizeNestedIframeTag,
  buildWorkerProxyBootstrap,
  parseDuckDuckGoLiteResults,
  buildFallbackFaviconSvg,
  sanitizeProxyQueryOriginLeak,
  rewriteJsModuleImports,
  buildIsolatedStoragePrefix,
  filterForwardableProxyHeaders,
  resolveUpstreamOriginHeader,
  isCacheableStaticAsset,
  buildOriginCookieHeader,
  isAudioMediaPath,
  computeEffectiveMediaVolume,
  isDirectFrameBlockedHost,
  resolveSafeRenderEngine,
  isResponseFrameBlocked,
  shouldInterceptProxyNavigation,
  prioritizeOfficialSearchResults,
  extractHtmlBaseUrl,
  isGoogleImaSdkUrl,
  buildGoogleImaCompatShim,
  isPokiGameHost,
  patchGameSdkJavaScript,
  neutralizeFrameBusterJavaScript,
  parseWsProxyOriginParam,
  resolveProxiedClickAction,
  mergeFormQueryParams,
  sanitizeContextMenuPayload,
  TRANSPARENT_1X1_GIF_BASE64,
  isLikelyImageRequest,
  recoverUpstreamReferer,
  getProxyRequestTimeoutMs,
  isRawPrecompressedResponse,
  looksLikeBinaryPayload,
  resolveGoogleSorrySearchFallback,
  normalizeEmbeddedProxyPath,
  shouldPreserveProxyResponseUrl,
  normalizeGitHubAssetUrl,
  resolveCloakedRelativeAssetUrl,
  selectCloakedAssetBaseUrl,
  resolveKnownUpstreamAssetOrigin,
  rewriteImportMapJson,
  unwrapSearchRedirectUrl,
  isRealSearchPageBlocked,
  neutralizeBingClientReloadScript,
  shouldInterceptVirtualPathReload,
  isBingBackgroundWidgetUrl,
  decodeHtmlAttrEntities,
  buildDocumentNavigationFetchMetadata,
  buildFaviconCandidateUrls,
  extractHtmlFaviconUrls,
} from './siteCompatibility';
import { isBlockedAdOrTrackerUrl } from './linwizeFeatures';

test('buildRenderEngineUrl routes proxy, direct, mobile, and archive modes accurately', () => {
  assert.equal(
    buildRenderEngineUrl('https://example.com/page', 'proxy'),
    '/proxy/https/example.com/page'
  );
  assert.equal(
    buildRenderEngineUrl('https://example.com/page', 'direct'),
    'https://example.com/page'
  );
  assert.equal(
    buildRenderEngineUrl('https://example.com/page', 'mobile'),
    '/proxy/https/example.com/page?__lw_mobile=1'
  );
  assert.equal(
    buildRenderEngineUrl('https://example.com/page?a=1', 'mobile'),
    '/proxy/https/example.com/page?a=1&__lw_mobile=1'
  );
  assert.equal(
    buildRenderEngineUrl('https://example.com/page', 'archive'),
    '/api/site-archive?url=https%3A%2F%2Fexample.com%2Fpage'
  );
});

test('rewriteMetaRefreshTags keeps meta refresh redirects inside the proxy', () => {
  const html = '<meta http-equiv="refresh" content="0;url=https://news.example.com/home">';
  const rewritten = rewriteMetaRefreshTags(html, 'https://example.com/', (raw) =>
    `/proxy/https/${raw.replace(/^https?:\/\//, '')}`
  );
  assert.equal(
    rewritten,
    '<meta http-equiv="refresh" content="0;url=/proxy/https/news.example.com/home">'
  );
});

test('stripCrossoriginAttribute removes boolean and valued crossorigin attributes safely', () => {
  assert.equal(
    stripCrossoriginAttribute('<script src="/a.js" crossorigin="anonymous" defer>'),
    '<script src="/a.js" defer>'
  );
  assert.equal(
    stripCrossoriginAttribute('<link rel="stylesheet" href="/a.css" crossorigin>'),
    '<link rel="stylesheet" href="/a.css">'
  );
});

test('extractWaybackSnapshotUrl upgrades http archive URLs and ignores unavailable responses', () => {
  assert.equal(
    extractWaybackSnapshotUrl({
      archived_snapshots: {
        closest: {
          available: true,
          url: 'http://web.archive.org/web/20250101000000/https://example.com/',
        },
      },
    }),
    'https://web.archive.org/web/20250101000000/https://example.com/'
  );
  assert.equal(extractWaybackSnapshotUrl({ archived_snapshots: {} }), null);
});

test('isLikelyBinaryOrGameAssetPath recognizes WebAssembly, Unity, Godot, 3D, and audio assets', () => {
  assert.equal(isLikelyBinaryOrGameAssetPath('/build/game.wasm'), true);
  assert.equal(isLikelyBinaryOrGameAssetPath('/build/game.wasm.br'), true);
  assert.equal(isLikelyBinaryOrGameAssetPath('/build/game.data.gz'), true);
  assert.equal(isLikelyBinaryOrGameAssetPath('/build/app.unityweb'), true);
  assert.equal(isLikelyBinaryOrGameAssetPath('/assets/hero.glb'), true);
  assert.equal(isLikelyBinaryOrGameAssetPath('/audio/sfx.ogg'), true);
  assert.equal(isLikelyBinaryOrGameAssetPath('/play/slope'), false);
  assert.equal(isLikelyBinaryOrGameAssetPath('/'), false);
});

test('normalizeProxiedContentType guarantees application/wasm and fixes generic CDN MIME types', () => {
  assert.equal(
    normalizeProxiedContentType('/build/engine.wasm', 'application/octet-stream'),
    'application/wasm'
  );
  assert.equal(
    normalizeProxiedContentType('/build/engine.wasm.br', 'binary/octet-stream'),
    'application/wasm'
  );
  assert.equal(
    normalizeProxiedContentType('/build/game.framework.js.gz', 'application/octet-stream'),
    'application/javascript; charset=utf-8'
  );
  assert.equal(
    normalizeProxiedContentType('/assets/model.glb', 'application/octet-stream'),
    'model/gltf-binary'
  );
  assert.equal(
    normalizeProxiedContentType('/index.html', 'text/html; charset=utf-8'),
    'text/html; charset=utf-8'
  );
});

test('sanitizeNestedIframeTag unlocks sandbox/csp and grants interactive game permissions', () => {
  const input =
    '<iframe src="/proxy/https/games.cdn.example/run/index.html" sandbox="allow-scripts" csp="default-src none" credentialless referrerpolicy="no-referrer">';
  const out = sanitizeNestedIframeTag(input, 'https://portal.example/');
  assert.equal(/\bsandbox\b/i.test(out), false);
  assert.equal(/\bcsp\b/i.test(out), false);
  assert.equal(/\bcredentialless\b/i.test(out), false);
  assert.equal(out.includes('gamepad'), true);
  assert.equal(out.includes('fullscreen'), true);
  assert.equal(out.includes('autoplay'), true);
  assert.equal(/\ballowfullscreen\b/i.test(out), false);

  // Non-iframe tags and internal embed frames stay untouched
  assert.equal(sanitizeNestedIframeTag('<div sandbox="x">', 'https://portal.example/'), '<div sandbox="x">');
  const ytEmbed = '<iframe data-linwize-embed="true" src="/proxy/https/youtube-nocookie.com/embed/abc">';
  assert.equal(sanitizeNestedIframeTag(ytEmbed, 'https://youtube.com/'), ytEmbed);
});

test('buildWorkerProxyBootstrap includes importScripts for classic workers and omits it for module workers', () => {
  const classic = buildWorkerProxyBootstrap('https://cdn.games.example/worker.js', false);
  assert.equal(classic.includes('self.importScripts'), true);
  assert.equal(classic.includes('instantiateStreaming'), true);
  assert.equal(classic.includes('https://cdn.games.example/worker.js'), true);

  const mod = buildWorkerProxyBootstrap('https://cdn.games.example/worker.mjs', true);
  assert.equal(mod.includes('self.importScripts'), false);
  assert.equal(mod.includes('self.fetch'), true);
});

test('parseDuckDuckGoLiteResults extracts clean target URLs and snippets', () => {
  const sample = `
    <table>
      <tr><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fpoki.com%2F&amp;rut=1" class="result-link">Poki - Free Online Games</a></td></tr>
      <tr><td class="result-snippet">Play free online games instantly in your browser.</td></tr>
    </table>
  `;
  const parsed = parseDuckDuckGoLiteResults(sample);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].url, 'https://poki.com/');
  assert.equal(parsed[0].title, 'Poki - Free Online Games');
  assert.equal(parsed[0].snippet, 'Play free online games instantly in your browser.');
});

test('stripCrossoriginAttribute preserves crossorigin on font preload link tags', () => {
  const fontPreload = '<link rel="preload" href="/proxy/https/play2048.co/Rubik.woff2" as="font" type="font/woff2" crossorigin="anonymous">';
  assert.equal(stripCrossoriginAttribute(fontPreload), fontPreload);
});

test('buildFallbackFaviconSvg produces deterministic XSS-safe SVG icons', () => {
  const svg = buildFallbackFaviconSvg('example.com');
  assert.equal(svg.startsWith('<svg '), true);
  assert.equal(svg.includes('>E</text>'), true);
  const evil = buildFallbackFaviconSvg('<script>alert(1)</script>.com');
  assert.equal(evil.includes('<script>'), false);
  assert.equal(evil.includes('alert'), false);
});

test('sanitizeProxyQueryOriginLeak replaces localhost leaks in query params with upstream URL', () => {
  const leaked = 'https://api.partner.example/v1?pageUrl=http%3A%2F%2Flocalhost%3A3000%2F&origin=http%3A%2F%2Flocalhost%3A3000&keep=ok';
  const cleaned = sanitizeProxyQueryOriginLeak(leaked, 'http://localhost:3000', 'https://play2048.co/game');
  const parsed = new URL(cleaned);
  assert.equal(parsed.searchParams.get('pageUrl'), 'https://play2048.co/game');
  assert.equal(parsed.searchParams.get('origin'), 'https://play2048.co');
  assert.equal(parsed.searchParams.get('keep'), 'ok');

  const nestedProxyLeak = 'https://api.partner.example/v1?ref=http%3A%2F%2Flocalhost%3A3000%2Fproxy%2Fhttps%2Fgithub.com%2Ftorvalds%2Flinux';
  const cleanedNested = sanitizeProxyQueryOriginLeak(nestedProxyLeak, 'http://localhost:3000', 'https://github.com/torvalds/linux');
  assert.equal(new URL(cleanedNested).searchParams.get('ref'), 'https://github.com/torvalds/linux');
});

test('rewriteJsModuleImports rewrites static, bare, and dynamic absolute ES module URLs cleanly', () => {
  const src = `
import React from "https://esm.sh/react@19";
export { render } from 'https://esm.sh/react-dom@19';
import "https://cdn.example.com/polyfill.mjs";
const mod = await import("https://cdn.example.com/chunk.js");
const text = "not an import https://example.com/keep";
`;
  const rewritten = rewriteJsModuleImports(src, 'https://app.example.com/main.js', (raw) =>
    `/proxy/https/${raw.replace(/^https?:\/\//, '')}`
  );
  assert.equal(rewritten.includes('from "/proxy/https/esm.sh/react@19"'), true);
  assert.equal(rewritten.includes("from '/proxy/https/esm.sh/react-dom@19'"), true);
  assert.equal(rewritten.includes('import "/proxy/https/cdn.example.com/polyfill.mjs"'), true);
  assert.equal(rewritten.includes('import("/proxy/https/cdn.example.com/chunk.js")'), true);
  assert.equal(rewritten.includes('const text = "not an import https://example.com/keep"'), true);
});

test('buildIsolatedStoragePrefix scopes localStorage and sessionStorage by upstream origin', () => {
  assert.equal(
    buildIsolatedStoragePrefix('https://play2048.co/game?level=2', 'local'),
    '__lw_ls__https://play2048.co__'
  );
  assert.equal(
    buildIsolatedStoragePrefix('https://GITHUB.COM/torvalds/linux', 'session'),
    '__lw_ss__https://github.com__'
  );
  assert.notEqual(
    buildIsolatedStoragePrefix('https://site-a.example', 'local'),
    buildIsolatedStoragePrefix('https://site-b.example', 'local')
  );
});

test('isBlockedAdOrTrackerUrl blocks mediavine, CMP wrappers, and Sentry ingest without blocking core game CDNs', () => {
  assert.equal(isBlockedAdOrTrackerUrl('https://keywords.mediavine.com/keyword?pageUrl=https://play2048.co/'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://scripts.mediavine.com/tags/game.js'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://cdn.privacy-mgmt.com/unified/wrapper.js'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://o293668.ingest.us.sentry.io/api/123/envelope/'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://play2048.co/app.js'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://poki-gdn.com/game/bundle.wasm'), false);
});

test('filterForwardableProxyHeaders forwards Twitch/API custom headers and strips hop-by-hop/host headers', () => {
  const out = filterForwardableProxyHeaders(
    {
      host: 'localhost:3000',
      cookie: '__linwize_origin=https%3A%2F%2Fwww.twitch.tv',
      'x-forwarded-for': '1.2.3.4',
      'sec-fetch-site': 'same-origin',
      'client-id': 'kimne78kx3ncx6brgo4mv6wki5h1ko',
      'client-version': '1.2.3',
      'x-device-id': 'abc123',
      authorization: 'OAuth token',
      origin: 'http://localhost:3000',
    },
    'https://gql.twitch.tv/gql',
    'https://www.twitch.tv/'
  );
  assert.equal(out['client-id'], 'kimne78kx3ncx6brgo4mv6wki5h1ko');
  assert.equal(out['client-version'], '1.2.3');
  assert.equal(out['x-device-id'], 'abc123');
  assert.equal(out['authorization'], 'OAuth token');
  assert.equal(out['Origin'], 'https://www.twitch.tv');
  assert.equal(out['host'], undefined);
  assert.equal(out['cookie'], undefined);
  assert.equal(out['x-forwarded-for'], undefined);
  assert.equal(out['sec-fetch-site'], undefined);
});

test('resolveUpstreamOriginHeader preserves page origin for same-site subdomain APIs', () => {
  assert.equal(
    resolveUpstreamOriginHeader('https://gql.twitch.tv/gql', 'https://www.twitch.tv/directory'),
    'https://www.twitch.tv'
  );
  assert.equal(
    resolveUpstreamOriginHeader('https://apis.roblox.com/v1/users', 'https://www.roblox.com/home'),
    'https://www.roblox.com'
  );
  assert.equal(
    resolveUpstreamOriginHeader('https://api.external.org/v1', 'https://www.twitch.tv/'),
    'https://api.external.org'
  );
  assert.equal(
    resolveUpstreamOriginHeader(
      'https://rr1---sn-qja5mc-5w.googlevideo.com/videoplayback?sabr=1',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    ),
    'https://www.youtube.com'
  );
  assert.equal(
    resolveUpstreamOriginHeader(
      'https://jnn-pa.googleapis.com/$rpc/google.internal.waa.v1.Waa/GenerateIT',
      'http://localhost:3000/watch?v=dQw4w9WgXcQ'
    ),
    'https://www.youtube.com'
  );
});

test('isCacheableStaticAsset caches public static assets and skips HTML, private, or cookie-setting responses', () => {
  assert.equal(isCacheableStaticAsset('https://scratch.mit.edu/common.css', 'text/css; charset=utf-8', 'public, max-age=3600', false), true);
  assert.equal(isCacheableStaticAsset('https://cdn.example/app.wasm', 'application/wasm', '', false), true);
  assert.equal(isCacheableStaticAsset('https://scratch.mit.edu/common.css', 'text/css', 'private', false), false);
  assert.equal(isCacheableStaticAsset('https://scratch.mit.edu/common.css', 'text/css', 'public', true), false);
  assert.equal(isCacheableStaticAsset('https://scratch.mit.edu/', 'text/html; charset=utf-8', 'public', false), false);
});

test('buildOriginCookieHeader uses SameSite=None; Secure; Partitioned on HTTPS and SameSite=Lax on local HTTP', () => {
  const httpsCookie = buildOriginCookieHeader('https://www.twitch.tv', true);
  assert.equal(httpsCookie.includes('SameSite=None'), true);
  assert.equal(httpsCookie.includes('Secure'), true);
  assert.equal(httpsCookie.includes('Partitioned'), true);
  assert.equal(httpsCookie.includes('HttpOnly'), true);

  const httpCookie = buildOriginCookieHeader('https://www.twitch.tv', false);
  assert.equal(httpCookie.includes('SameSite=Lax'), true);
  assert.equal(httpCookie.includes('Secure'), false);
  assert.equal(httpCookie.includes('HttpOnly'), true);
});

test('rewriteJsModuleImports finishes in linear time (<100ms) on a 2MB single-line minified JS bundle', () => {
  const repeatedChunk = 'var a={import:1,export:2,u:"https://cdn.example/x"};function f(){return "export x"}';
  const bigMinified = repeatedChunk.repeat(24000) + ';import m from "https://esm.sh/pkg@1";';
  const t0 = Date.now();
  const out = rewriteJsModuleImports(bigMinified, 'https://app.example/bundle.js', (raw) =>
    `/proxy/https/${raw.replace(/^https?:\/\//, '')}`
  );
  const elapsed = Date.now() - t0;
  assert.equal(elapsed < 100, true, `Expected linear-time rewrite (<100ms), got ${elapsed}ms`);
  assert.equal(out.includes('from "/proxy/https/esm.sh/pkg@1"'), true);
});

test('normalizeProxiedContentType and isAudioMediaPath recognize modern web game audio formats', () => {
  assert.equal(normalizeProxiedContentType('/sfx/jump.m4a', 'application/octet-stream'), 'audio/mp4');
  assert.equal(normalizeProxiedContentType('/sfx/theme.opus', 'application/octet-stream'), 'audio/opus');
  assert.equal(normalizeProxiedContentType('/sfx/chime.aac', 'text/plain'), 'audio/aac');
  assert.equal(normalizeProxiedContentType('/sfx/bgm.flac', 'application/octet-stream'), 'audio/flac');
  assert.equal(normalizeProxiedContentType('/sfx/voice.weba', 'application/octet-stream'), 'audio/webm');
  assert.equal(normalizeProxiedContentType('/sfx/track.mid', 'application/octet-stream'), 'audio/midi');
  assert.equal(isAudioMediaPath('/assets/sounds/coin.mp3?v=2'), true);
  assert.equal(isAudioMediaPath('/assets/sounds/bgm.opus.gz'), true);
  assert.equal(isAudioMediaPath('/assets/app.js'), false);
});

test('computeEffectiveMediaVolume preserves site relative volume and respects tab mute and system volume', () => {
  assert.deepEqual(computeEffectiveMediaVolume(0.5, 80, false, false), { volume: 0.4, muted: false });
  assert.deepEqual(computeEffectiveMediaVolume(1, 65, false, false), { volume: 0.65, muted: false });
  assert.deepEqual(computeEffectiveMediaVolume(0.8, 100, true, false), { volume: 0, muted: true });
  assert.deepEqual(computeEffectiveMediaVolume(0.8, 100, false, true), { volume: 0, muted: true });
  assert.deepEqual(computeEffectiveMediaVolume(0.8, 0, false, false), { volume: 0, muted: true });
  assert.deepEqual(computeEffectiveMediaVolume(Number.NaN, 50, false, false), { volume: 0.5, muted: false });
});

test('isDirectFrameBlockedHost and buildRenderEngineUrl prevent Poki and CrazyGames from loading in raw Direct Frame', () => {
  assert.equal(isDirectFrameBlockedHost('https://poki.com/en/g/subway-surfers'), true);
  assert.equal(isDirectFrameBlockedHost('https://www.crazygames.com/game/smash-karts'), true);
  assert.equal(isDirectFrameBlockedHost('https://games.poki.com/458768/index.html'), true);
  assert.equal(isDirectFrameBlockedHost('https://example.com/embed'), false);

  assert.deepEqual(resolveSafeRenderEngine('https://poki.com', 'direct'), {
    effectiveEngine: 'proxy',
    blockedDirect: true,
  });
  assert.deepEqual(resolveSafeRenderEngine('https://www.crazygames.com', 'direct'), {
    effectiveEngine: 'proxy',
    blockedDirect: true,
  });
  assert.deepEqual(resolveSafeRenderEngine('https://example.com', 'direct'), {
    effectiveEngine: 'direct',
    blockedDirect: false,
  });

  // Even if 'direct' is requested, poki.com and crazygames.com stay routed through /proxy/
  assert.equal(buildRenderEngineUrl('https://poki.com/', 'direct'), '/proxy/https/poki.com/');
  assert.equal(
    buildRenderEngineUrl('https://www.crazygames.com/game/smash-karts', 'direct'),
    '/proxy/https/www.crazygames.com/game/smash-karts'
  );
});

test('isResponseFrameBlocked detects X-Frame-Options and restrictive CSP frame-ancestors', () => {
  assert.equal(isResponseFrameBlocked({ xFrameOptions: 'SAMEORIGIN' }), true);
  assert.equal(isResponseFrameBlocked({ xFrameOptions: 'DENY' }), true);
  assert.equal(
    isResponseFrameBlocked({
      contentSecurityPolicy: 'frame-ancestors https://*.poki.io http://localhost:1234',
    }),
    true
  );
  assert.equal(isResponseFrameBlocked({ contentSecurityPolicy: "default-src 'self'; frame-ancestors *" }), false);
  assert.equal(isResponseFrameBlocked({ contentSecurityPolicy: "default-src 'self'" }), false);
  assert.equal(isResponseFrameBlocked({}), false);
});

test('shouldInterceptProxyNavigation catches cross-origin sitelock redirects including location.replace', () => {
  // Cross-origin location.replace('https://poki.com/...') MUST be intercepted even though navigationType is 'replace'
  assert.deepEqual(
    shouldInterceptProxyNavigation({
      destUrl: 'https://poki.com/en/g/subway-surfers',
      localOrigin: 'https://ais-dev-example.run.app',
      currentProxyUrl: 'https://games.poki.com/458768/index.html',
      navigationType: 'replace',
      isInsideHistoryHook: false,
      cancelable: true,
      hashChange: false,
      downloadRequest: false,
    }),
    { intercept: true, isCrossOriginEscape: true }
  );

  // Cross-origin location.href = 'https://www.crazygames.com/game/smash-karts' MUST be intercepted
  assert.deepEqual(
    shouldInterceptProxyNavigation({
      destUrl: 'https://www.crazygames.com/game/smash-karts',
      localOrigin: 'http://localhost:3000',
      currentProxyUrl: 'https://www.crazygames.com/',
      navigationType: 'push',
      isInsideHistoryHook: false,
      cancelable: true,
      hashChange: false,
      downloadRequest: false,
    }),
    { intercept: true, isCrossOriginEscape: true }
  );

  // Already-proxied navigation on localOrigin should proceed naturally
  assert.deepEqual(
    shouldInterceptProxyNavigation({
      destUrl: 'http://localhost:3000/proxy/https/poki.com/en/g/drive-mad',
      localOrigin: 'http://localhost:3000',
      currentProxyUrl: 'https://poki.com/',
      navigationType: 'push',
      isInsideHistoryHook: false,
      cancelable: true,
      hashChange: false,
      downloadRequest: false,
    }),
    { intercept: false, isCrossOriginEscape: false }
  );

  // Same-origin non-proxy path replace (e.g. location.replace('/en/g/drive-mad')) MUST be intercepted
  assert.deepEqual(
    shouldInterceptProxyNavigation({
      destUrl: 'http://localhost:3000/en/g/drive-mad',
      localOrigin: 'http://localhost:3000',
      currentProxyUrl: 'https://poki.com/',
      navigationType: 'replace',
      isInsideHistoryHook: false,
      cancelable: true,
      hashChange: false,
      downloadRequest: false,
    }),
    { intercept: true, isCrossOriginEscape: false }
  );
});

test('prioritizeOfficialSearchResults promotes official poki.com and crazygames.com above third-party mirrors', () => {
  const pokiMirrors = [
    { title: 'Poki Mirror', url: 'https://poki.to', displayUrl: 'poki.to', snippet: 'Mirror' },
    { title: 'Poki UK', url: 'https://poki.uk.com', displayUrl: 'poki.uk.com', snippet: 'Mirror 2' },
  ];
  const topicCards = [
    { title: 'Poki — Free Online Games', url: 'https://poki.com', displayUrl: 'poki.com', snippet: 'Official' },
    { title: 'CrazyGames — Free Online Games', url: 'https://www.crazygames.com', displayUrl: 'crazygames.com', snippet: 'Official' },
  ];

  const pokiOut = prioritizeOfficialSearchResults('poki', pokiMirrors, topicCards);
  assert.equal(pokiOut.results[0].url, 'https://poki.com');
  assert.equal(pokiOut.officialUrl, 'https://poki.com');

  const cgOut = prioritizeOfficialSearchResults(
    'crazy games',
    [{ title: 'CG Mirror', url: 'https://crazygames.game', displayUrl: 'crazygames.game', snippet: 'Mirror' }],
    topicCards
  );
  assert.equal(cgOut.results[0].url, 'https://www.crazygames.com');
  assert.equal(cgOut.officialUrl, 'https://www.crazygames.com');
});

test('extractHtmlBaseUrl resolves protocol-relative, relative, and ignores commented or unsafe <base> tags', () => {
  const coolmathHtml = `<!DOCTYPE html><html><head><base href='//www.coolmathgames.com/sites/default/files/public_games/47685/' /><script src="assets/lib/phaser.min.js"></script></head></html>`;
  assert.equal(
    extractHtmlBaseUrl(coolmathHtml, 'https://www.coolmathgames.com/0-moto-x3m/play'),
    'https://www.coolmathgames.com/sites/default/files/public_games/47685/'
  );

  const relativeBaseHtml = `<html><head><base href="build/v2/"></head></html>`;
  assert.equal(
    extractHtmlBaseUrl(relativeBaseHtml, 'https://games.example.com/arcade/index.html'),
    'https://games.example.com/arcade/build/v2/'
  );

  const commentedAndScriptHtml = `<html><head><!-- <base href="https://evil.example/"> --><script>var s = "<base href='https://wrong.example/'>";</script></head></html>`;
  assert.equal(
    extractHtmlBaseUrl(commentedAndScriptHtml, 'https://games.example.com/play'),
    'https://games.example.com/play'
  );

  const unsafeBaseHtml = `<html><head><base href="javascript:alert(1)"></head></html>`;
  assert.equal(
    extractHtmlBaseUrl(unsafeBaseHtml, 'https://games.example.com/play'),
    'https://games.example.com/play'
  );
});

test('isGoogleImaSdkUrl and buildGoogleImaCompatShim provide a syntactically valid, working IMA shim', async () => {
  assert.equal(isGoogleImaSdkUrl('https://imasdk.googleapis.com/js/sdkloader/ima3.js'), true);
  assert.equal(isGoogleImaSdkUrl('https://imasdk.googleapis.com/js/sdkloader/ima3_debug.js?v=1'), true);
  assert.equal(isGoogleImaSdkUrl('https://imasdk.googleapis.com/other/script.js'), false);
  assert.equal(isGoogleImaSdkUrl('https://cdn.example.com/ima3.js'), false);

  const shimCode = buildGoogleImaCompatShim();
  const fakeWindow: Record<string, any> = {};
  const runner = new Function('window', shimCode);
  runner(fakeWindow);

  assert.equal(typeof fakeWindow.google?.ima?.AdsLoader, 'function');
  assert.equal(typeof fakeWindow.google?.ima?.AdDisplayContainer, 'function');
  assert.equal(typeof fakeWindow.google?.ima?.AdsRequest, 'function');

  const loader = new fakeWindow.google.ima.AdsLoader(new fakeWindow.google.ima.AdDisplayContainer());
  const adErrorEvent: any = await new Promise((resolve) => {
    loader.addEventListener(fakeWindow.google.ima.AdErrorEvent.Type.AD_ERROR, resolve);
    loader.requestAds(new fakeWindow.google.ima.AdsRequest(), { tag: 'pre-roll' });
  });
  assert.equal(adErrorEvent.getError().getErrorCode(), 1009);
  assert.deepEqual(adErrorEvent.getUserRequestContext(), { tag: 'pre-roll' });
});

test('isPokiGameHost matches Poki portal and game CDN domains only', () => {
  assert.equal(isPokiGameHost('https://poki.com/en/g/drive-mad'), true);
  assert.equal(isPokiGameHost('https://games.poki.com/458768/index.html'), true);
  assert.equal(isPokiGameHost('https://b93c620a.poki-gdn.com/index.html'), true);
  assert.equal(isPokiGameHost('https://www.coolmathgames.com/0-moto-x3m'), false);
  assert.equal(isPokiGameHost('https://notpoki.com/'), false);
});

test('patchGameSdkJavaScript disables CrazyGames SDK localhost mock banner mode without altering unrelated JS', () => {
  const cgSdkSnippet = `const isLocal = ["localhost","127.0.0.1","preview.construct.net"].includes(window.location.hostname);`;
  const patched = patchGameSdkJavaScript(
    cgSdkSnippet,
    'https://sdk.crazygames.com/crazygames-sdk-v3.js'
  );
  assert.equal(patched.includes('["__linwize_never_local__"].includes(window.location.hostname)'), true);
  assert.equal(patched.includes('"localhost"'), false);

  // Unrelated scripts must remain untouched
  assert.equal(
    patchGameSdkJavaScript(cgSdkSnippet, 'https://cdn.example.com/game.js'),
    cgSdkSnippet
  );
});

test('parseWsProxyOriginParam strips __lw_origin cleanly and validates public HTTP origins', () => {
  assert.deepEqual(
    parseWsProxyOriginParam(
      '/socket?room=42&__lw_origin=https%3A%2F%2Fbloxd.io&token=abc',
      'https://gs-1.bloxd.io'
    ),
    {
      upstreamTail: '/socket?room=42&token=abc',
      origin: 'https://bloxd.io',
    }
  );

  // Single param case strips trailing ?
  assert.deepEqual(
    parseWsProxyOriginParam('/?__lw_origin=https%3A%2F%2Fwww.crazygames.com%2Fgame%2Fbloxd', 'https://ws.example.com'),
    {
      upstreamTail: '/',
      origin: 'https://www.crazygames.com',
    }
  );

  // Rejects private/localhost/non-HTTP origins and falls back safely while still stripping __lw_origin
  assert.deepEqual(
    parseWsProxyOriginParam('/ws?__lw_origin=http%3A%2F%2F127.0.0.1%3A3000&v=1', 'https://ws.example.com'),
    {
      upstreamTail: '/ws?v=1',
      origin: 'https://ws.example.com',
    }
  );
  assert.deepEqual(
    parseWsProxyOriginParam('/ws?__lw_origin=javascript%3Aalert(1)', 'https://ws.example.com'),
    {
      upstreamTail: '/ws',
      origin: 'https://ws.example.com',
    }
  );
});

test('resolveProxiedClickAction supports SPA defaultPrevented, Ctrl/middle-click background tabs, and target=_blank', () => {
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/a', defaultPrevented: true }), 'ignore');
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/a', defaultPrevented: false }), 'navigate');
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/a', ctrlKey: true }), 'open-tab-background');
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/a', metaKey: true }), 'open-tab-background');
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/a', button: 1 }), 'open-tab-background');
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/a', target: '_blank' }), 'open-tab-foreground');
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/a', shiftKey: true }), 'open-tab-foreground');
  assert.equal(resolveProxiedClickAction({ href: 'https://example.com/app.zip', isLikelyDownload: true }), 'download');
  assert.equal(resolveProxiedClickAction({ href: 'roblox-player:1', isCustomProtocol: true }), 'protocol');
  assert.equal(resolveProxiedClickAction({ href: '#section' }), 'ignore');
  assert.equal(resolveProxiedClickAction({ href: 'javascript:void(0)' }), 'ignore');
});

test('mergeFormQueryParams builds clean upstream GET form URLs including submitter parameters', () => {
  assert.equal(
    mergeFormQueryParams('/w/index.php', 'https://en.wikipedia.org/wiki/Main_Page', [
      ['search', 'Windows 11'],
      ['go', 'Go'],
    ]),
    'https://en.wikipedia.org/w/index.php?search=Windows+11&go=Go'
  );
  assert.equal(
    mergeFormQueryParams('https://duckduckgo.com/', 'https://duckduckgo.com/', [['q', 'linwize proxy']]),
    'https://duckduckgo.com/?q=linwize+proxy'
  );
});

test('sanitizeContextMenuPayload clamps coordinates to viewport and strips unsafe non-HTTP URLs', () => {
  const safe = sanitizeContextMenuPayload(
    {
      clientX: 1380,
      clientY: 850,
      linkUrl: 'https://github.com/torvalds/linux',
      imageUrl: 'javascript:alert(1)',
      selectionText: '  Linux   kernel  ',
      pageUrl: 'https://github.com/',
    },
    { left: 20, top: 80 },
    { width: 1440, height: 900 }
  );
  assert.equal(safe.x <= 1440 - 236 - 8, true);
  assert.equal(safe.y <= 900 - 320 - 8, true);
  assert.equal(safe.linkUrl, 'https://github.com/torvalds/linux');
  assert.equal(safe.imageUrl, '');
  assert.equal(safe.selectionText, 'Linux kernel');
  assert.equal(safe.pageUrl, 'https://github.com/');
});

test('isLikelyImageRequest detects image URLs, Cloudflare image resizers, and image headers', () => {
  assert.equal(
    isLikelyImageRequest('https://ads.poki-cdn.com/cdn-cgi/image/width=300/banner.png', '*/*', ''),
    true
  );
  assert.equal(
    isLikelyImageRequest('https://example.com/pixel?id=1', 'image/avif,image/webp,*/*', 'image'),
    true
  );
  assert.equal(
    isLikelyImageRequest('https://example.com/app.js', '*/*', 'script'),
    false
  );
  const gifBuf = Buffer.from(TRANSPARENT_1X1_GIF_BASE64, 'base64');
  assert.equal(gifBuf.subarray(0, 6).toString('ascii'), 'GIF89a');
});

test('recoverUpstreamReferer reconstructs upstream page URL after history.replaceState virtualization', () => {
  const unwrap = (raw: string) => {
    const m = raw.match(/\/proxy\/(https?)\/(.+)$/i);
    return m ? `${m[1]}://${m[2]}` : raw;
  };
  assert.equal(
    recoverUpstreamReferer('http://localhost:3000/en/g/subway-surfers', 'https://poki.com', unwrap),
    'https://poki.com/en/g/subway-surfers'
  );
  assert.equal(
    recoverUpstreamReferer('http://localhost:3000/proxy/https/www.crazygames.com/game/smash-karts', 'https://poki.com', unwrap),
    'https://www.crazygames.com/game/smash-karts'
  );
  assert.equal(
    recoverUpstreamReferer('', 'https://en.wikipedia.org', unwrap),
    'https://en.wikipedia.org/'
  );
});

test('isRawPrecompressedResponse and looksLikeBinaryPayload protect raw Unity .br/.gz/.unityweb assets from JS text corruption', () => {
  assert.equal(isRawPrecompressedResponse('/Build/game.framework.js.br', null), true);
  assert.equal(isRawPrecompressedResponse('/Build/game.framework.js.br', 'br'), false);
  assert.equal(isRawPrecompressedResponse('/Build/game.wasm.gz', ''), true);
  assert.equal(isRawPrecompressedResponse('/Build/game.wasm.gz', 'gzip'), false);
  assert.equal(
    normalizeProxiedContentType('/Build/game.framework.js.br', 'application/octet-stream', null),
    'application/octet-stream'
  );
  assert.equal(
    normalizeProxiedContentType('/Build/game.framework.js.br', 'application/octet-stream', 'br'),
    'application/javascript; charset=utf-8'
  );

  assert.equal(looksLikeBinaryPayload(Buffer.from([0x1f, 0x8b, 0x08, 0x00])), true);
  assert.equal(looksLikeBinaryPayload(Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00])), true);
  assert.equal(looksLikeBinaryPayload(Buffer.from('export function bootGame() { return 42; }', 'utf8')), false);
});

test('getProxyRequestTimeoutMs extends timeout for large game/WASM/media payloads', () => {
  assert.equal(
    getProxyRequestTimeoutMs('https://smashkartsgc.b-cdn.net/Build2020New/game.data.br'),
    90_000
  );
  assert.equal(
    getProxyRequestTimeoutMs('https://example.com/build/engine.wasm'),
    90_000
  );
  assert.equal(
    getProxyRequestTimeoutMs('https://en.wikipedia.org/wiki/Cat'),
    30_000
  );
});

test('resolveGoogleSorrySearchFallback routes blocked Google Web/Images CAPTCHAs and JS gates to real Bing Images / DuckDuckGo', () => {
  assert.equal(
    resolveGoogleSorrySearchFallback(
      'https://www.google.com/sorry/index?continue=https%3A%2F%2Fwww.google.com%2Fsearch%3Fq%3Dcats%26udm%3D2'
    ),
    'https://www.bing.com/images/search?q=cats'
  );
  assert.equal(
    resolveGoogleSorrySearchFallback(
      'https://www.google.com/search?q=puppies&udm=2',
      '<html><body><noscript><meta http-equiv="refresh" content="0;url=/httpservice/retry/enablejs"></noscript></body></html>'
    ),
    'https://www.bing.com/images/search?q=puppies'
  );
  assert.equal(
    resolveGoogleSorrySearchFallback(
      'https://www.google.com/sorry/index?continue=https%3A%2F%2Fwww.google.com%2Fsearch%3Fq%3Dminecraft'
    ),
    'https://duckduckgo.com/?q=minecraft'
  );
  assert.equal(
    resolveGoogleSorrySearchFallback('https://www.google.com/search?q=cats', '<html><body><div id="search">Real results</div></body></html>'),
    null
  );
});

test('normalizeEmbeddedProxyPath recovers local /proxy/ paths accidentally prefixed with foreign origins by HLS loaders', () => {
  assert.equal(
    normalizeEmbeddedProxyPath(
      'https://manifest.googlevideo.com/proxy/https/manifest.googlevideo.com/api/manifest/hls_playlist/index.m3u8?__lw_hls=1'
    ),
    '/proxy/https/manifest.googlevideo.com/api/manifest/hls_playlist/index.m3u8?__lw_hls=1'
  );
  assert.equal(normalizeEmbeddedProxyPath('/proxy/https/example.com/a'), null);
  assert.equal(normalizeEmbeddedProxyPath('https://example.com/normal/path'), null);
});

test('shouldPreserveProxyResponseUrl keeps /proxy/ responseURL for HLS manifests so hls.js resolves segments same-origin', () => {
  assert.equal(
    shouldPreserveProxyResponseUrl(
      'http://localhost:3000/proxy/https/manifest.googlevideo.com/api/manifest/hls_variant/index.m3u8'
    ),
    true
  );
  assert.equal(
    shouldPreserveProxyResponseUrl('http://localhost:3000/proxy/https/cdn.example.com/stream.m3u8?__lw_hls=1'),
    true
  );
  assert.equal(
    shouldPreserveProxyResponseUrl('http://localhost:3000/proxy/https/en.wikipedia.org/wiki/Chrome'),
    false
  );
});

test('rewriteJsModuleImports rewrites relative and root-relative ES module specifiers while skipping already-proxied paths and string literals', () => {
  const src = `
import{a as b}from"./wp-runtime-d3fffc1c0e1303a7.js";
function init(){}import*as core from"../shared/core.mjs";
export{Button}from'/assets/primer-react-a8793df31d3bf19f.js';
import"./side-effect.js";
const lazy=()=>import("./landing-pages-fc5cdbf2bdcf9ae2.js");
import already from "/c/already-encoded";
export const msg = "sent from '/docs/guide'";
obj.import("./ignore-method.js");
`;
  const rewritten = rewriteJsModuleImports(
    src,
    'https://github.githubassets.com/assets/app-runtime-fe654b95a55f1f96.js',
    (raw, base) => `/proxy/https/${new URL(raw, base).toString().replace(/^https?:\/\//, '')}`
  );
  assert.equal(
    rewritten.includes('from "/proxy/https/github.githubassets.com/assets/wp-runtime-d3fffc1c0e1303a7.js"'),
    true
  );
  assert.equal(
    rewritten.includes('from "/proxy/https/github.githubassets.com/shared/core.mjs"'),
    true
  );
  assert.equal(
    rewritten.includes("from '/proxy/https/github.githubassets.com/assets/primer-react-a8793df31d3bf19f.js'"),
    true
  );
  assert.equal(
    rewritten.includes('import"/proxy/https/github.githubassets.com/assets/side-effect.js"'),
    true
  );
  assert.equal(
    rewritten.includes('import("/proxy/https/github.githubassets.com/assets/landing-pages-fc5cdbf2bdcf9ae2.js")'),
    true
  );
  assert.equal(rewritten.includes('from "/c/already-encoded"'), true);
  assert.equal(rewritten.includes('export const msg = "sent from \'/docs/guide\'"'), true);
  assert.equal(rewritten.includes('obj.import("./ignore-method.js")'), true);
});

test('resolveCloakedRelativeAssetUrl maps GitHub Webpack chunks to github.githubassets.com/assets and keeps normal relative assets intact', () => {
  assert.equal(
    resolveCloakedRelativeAssetUrl('wp-runtime-d3fffc1c0e1303a7.js', '', 'https://github.com/'),
    'https://github.githubassets.com/assets/wp-runtime-d3fffc1c0e1303a7.js'
  );
  assert.equal(
    resolveCloakedRelativeAssetUrl('primer-react-a8793df31d3bf19f.css', '?v=1', 'https://github.com/torvalds/linux'),
    'https://github.githubassets.com/assets/primer-react-a8793df31d3bf19f.css?v=1'
  );
  assert.equal(
    resolveCloakedRelativeAssetUrl('assets/core-a3ad6a92e74b0b61.js', '', 'https://github.com/'),
    'https://github.githubassets.com/assets/core-a3ad6a92e74b0b61.js'
  );
  assert.equal(
    resolveCloakedRelativeAssetUrl('index.wasm', '', 'https://games.example.com/play/index.html'),
    'https://games.example.com/play/index.wasm'
  );
  assert.equal(
    normalizeGitHubAssetUrl('https://github.com/fallback-monahead-black-fd759ce513af8057.webp'),
    'https://github.githubassets.com/assets/fallback-monahead-black-fd759ce513af8057.webp'
  );
  assert.equal(
    normalizeGitHubAssetUrl('https://github.com/mona-smile-ed98645af5c751ba.glb'),
    'https://github.githubassets.com/assets/mona-smile-ed98645af5c751ba.glb'
  );
  assert.equal(
    normalizeGitHubAssetUrl('https://github.com/react-core.10107776413acc8b.module.css'),
    'https://github.githubassets.com/assets/react-core.10107776413acc8b.module.css'
  );
  assert.equal(
    normalizeGitHubAssetUrl('https://github.com/react/38963.fbb08df8fa516c61.module.css'),
    'https://github.githubassets.com/assets/38963.fbb08df8fa516c61.module.css'
  );
  assert.equal(normalizeGitHubAssetUrl('https://github.com/favicon.ico'), 'https://github.com/favicon.ico');
  assert.equal(normalizeGitHubAssetUrl('https://github.com/torvalds/linux'), 'https://github.com/torvalds/linux');
  assert.equal(
    normalizeGitHubAssetUrl('https://github.com/facebook/react/blob/main/index-a1b2c3d4e5f6.js'),
    'https://github.com/facebook/react/blob/main/index-a1b2c3d4e5f6.js'
  );
});

test('patchGameSdkJavaScript resolves CrazyGames domainData host lookup cleanly for Render/custom proxy domains', () => {
  const sampleBundle =
    'function r(e){let t=[{host:"www.crazygames.com",locale:"en-US"},{host:"www.crazygames.nl",locale:"nl-NL"}];if("localhost"===e)return t.find(x=>"en-US"===x.locale);let n=t.find(x=>x.host===e);return n||(console.error(`[domainData] missing host config ${e}`),t.find(x=>"en-US"===x.locale))}';
  const patched = patchGameSdkJavaScript(
    sampleBundle,
    'https://builds.crazygames.com/portal-web/_next/static/chunks/pages/_app-31ab777189c2ab3d.js'
  );
  assert.notEqual(patched, sampleBundle);
  const errors: string[] = [];
  const lookup = new Function(
    'console',
    `${patched}; return r;`
  )({
    error: (...args: unknown[]) => errors.push(args.join(' ')),
  }) as (host: string) => { host: string; locale: string };

  assert.deepEqual(lookup('webos-v4ud.onrender.com'), {
    host: 'www.crazygames.com',
    locale: 'en-US',
  });
  assert.deepEqual(lookup('www.crazygames.nl'), {
    host: 'www.crazygames.nl',
    locale: 'nl-NL',
  });
  assert.equal(errors.length, 0);
});

test('resolveKnownUpstreamAssetOrigin routes YouTube asset/API paths unambiguously regardless of prior site', () => {
  assert.equal(
    resolveKnownUpstreamAssetOrigin('/s/player/05692067/www-player.css'),
    'https://www.youtube.com'
  );
  assert.equal(
    resolveKnownUpstreamAssetOrigin('/s/desktop/bf021a32/jsbin/desktop_polymer.vflset/desktop_polymer.js'),
    'https://www.youtube.com'
  );
  assert.equal(resolveKnownUpstreamAssetOrigin('/youtubei/v1/browse'), 'https://www.youtube.com');
  assert.equal(resolveKnownUpstreamAssetOrigin('/yts/jsbin/player.js'), 'https://www.youtube.com');
  assert.equal(resolveKnownUpstreamAssetOrigin('/api/stats/playback'), 'https://www.youtube.com');
  assert.equal(resolveKnownUpstreamAssetOrigin('/s/cfg'), null);
  assert.equal(resolveKnownUpstreamAssetOrigin('/assets/bloom_light.jpg'), null);
  assert.equal(resolveKnownUpstreamAssetOrigin('/index.html'), null);
});

test('rewriteImportMapJson rewrites absolute and relative ES module importmap URLs while skipping non-HTTP schemes', () => {
  const input = JSON.stringify({
    imports: {
      three: 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
      './local.js': '/scripts/local.js',
      inline: 'data:text/javascript,export default 1',
      bare: 'react',
    },
    scopes: {
      '/app/': {
        lodash: 'https://esm.sh/lodash-es',
      },
    },
  });
  const rewritten = rewriteImportMapJson(input, 'https://demo.example.com/app/index.html', (abs) =>
    `/c/proxied?u=${encodeURIComponent(abs)}`
  );
  const parsed = JSON.parse(rewritten) as {
    imports: Record<string, string>;
    scopes: Record<string, Record<string, string>>;
  };
  assert.equal(
    parsed.imports.three,
    '/c/proxied?u=https%3A%2F%2Fcdn.jsdelivr.net%2Fnpm%2Fthree%400.170.0%2Fbuild%2Fthree.module.js'
  );
  assert.equal(parsed.imports['./local.js'], '/c/proxied?u=https%3A%2F%2Fdemo.example.com%2Fscripts%2Flocal.js');
  assert.equal(parsed.imports.inline, 'data:text/javascript,export default 1');
  assert.equal(parsed.imports.bare, 'react');
  const rewrittenScope = parsed.scopes['/c/proxied?u=https%3A%2F%2Fdemo.example.com%2Fapp%2F'];
  assert.ok(rewrittenScope);
  assert.equal(rewrittenScope.lodash, '/c/proxied?u=https%3A%2F%2Fesm.sh%2Flodash-es');
  assert.equal(rewriteImportMapJson('not-json', 'https://demo.example.com/', (u) => u), 'not-json');
});

test('unwrapSearchRedirectUrl cleanly unwraps Google /url and Bing /ck/a redirects and rejects javascript: schemes', () => {
  assert.equal(
    unwrapSearchRedirectUrl('https://www.google.com/url?q=https%3A%2F%2Fwww.microsoft.com%2Fwindows%2F&sa=U'),
    'https://www.microsoft.com/windows/'
  );
  const b64Target = Buffer.from('https://en.wikipedia.org/wiki/Windows_11', 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  assert.equal(
    unwrapSearchRedirectUrl(`https://www.bing.com/ck/a?p=1&u=a1${b64Target}&ntb=1`),
    'https://en.wikipedia.org/wiki/Windows_11'
  );
  const evilB64 = Buffer.from('javascript:alert(1)', 'utf8').toString('base64');
  const evilBing = `https://www.bing.com/ck/a?u=a1${evilB64}`;
  assert.equal(unwrapSearchRedirectUrl(evilBing), evilBing);
  assert.equal(unwrapSearchRedirectUrl('https://github.com/facebook/react'), 'https://github.com/facebook/react');
});

test('isRealSearchPageBlocked distinguishes genuine search HTML from Google JS gate, /sorry/, and HTTP 429/403', () => {
  const realBingHtml =
    '<!doctype html><html><head><title>windows 11 - Search</title></head><body><ol id="b_results">' +
    '<li class="b_algo">Microsoft Windows 11</li>'.repeat(12) +
    '</ol></body></html>';
  assert.equal(isRealSearchPageBlocked('https://www.bing.com/search?q=windows+11', 200, realBingHtml), false);

  const googleJsGate =
    '<html><head><noscript><meta http-equiv="refresh" content="0;url=/httpservice/retry/enablejs?sei=abc"></noscript></head><body>Please click <a href="/httpservice/retry/enablejs">here</a> if you are not redirected within a few seconds.' +
    ' '.repeat(300) +
    '</body></html>';
  assert.equal(isRealSearchPageBlocked('https://www.google.com/search?q=windows+11', 200, googleJsGate), true);
  assert.equal(
    isRealSearchPageBlocked('https://www.google.com/sorry/index?continue=https://www.google.com/search?q=test', 200, realBingHtml),
    true
  );
  assert.equal(isRealSearchPageBlocked('https://www.bing.com/search?q=test', 429, realBingHtml), true);
});

test('rewriteJsModuleImports rewrites Vite/Webpack new URL(..., import.meta.url) relative assets to location.origin proxy paths', () => {
  const source = `
    const workerUrl = new URL("./worker-abc.js", import.meta.url);
    const wasmUrl = new URL("../wasm/engine.wasm", import.meta.url);
    const dynamicMod = import("./init.6086ecc1.chunk.js");
  `;
  const scriptUrl = 'https://www.chess.com/r2/assets-chess/vite/entry.js';
  const rewritten = rewriteJsModuleImports(source, scriptUrl, (spec, base) => {
    const abs = new URL(spec, base).toString();
    return `/proxy/${abs.replace('://', '/')}`;
  });
  assert.equal(
    rewritten.includes('new URL("/proxy/https/www.chess.com/r2/assets-chess/vite/worker-abc.js", location.origin)'),
    true
  );
  assert.equal(
    rewritten.includes('new URL("/proxy/https/www.chess.com/r2/assets-chess/wasm/engine.wasm", location.origin)'),
    true
  );
  assert.equal(
    rewritten.includes('import("/proxy/https/www.chess.com/r2/assets-chess/vite/init.6086ecc1.chunk.js")'),
    true
  );
});

test('selectCloakedAssetBaseUrl prefers same-site JS asset base directory over page-root referer for bare bundled chunks', () => {
  // Chess.com Vite dynamic chunk requested under /c/init.6086ecc1.chunk.js with Referer: https://www.chess.com/
  assert.equal(
    selectCloakedAssetBaseUrl({
      pathPart: 'init.6086ecc1.C_jCs6C0kI.chunk.js',
      refererBase: 'https://www.chess.com/',
      recentAssetBase: 'https://www.chess.com/r2/assets-chess/vite/',
      recentOrigin: 'https://www.chess.com',
    }),
    'https://www.chess.com/r2/assets-chess/vite/'
  );

  // Preserve GitHub's dedicated githubassets mapping when referer is github.com
  assert.equal(
    selectCloakedAssetBaseUrl({
      pathPart: 'wp-runtime-d3fffc1c0e1303a7.js',
      refererBase: 'https://github.com/facebook/react',
      recentAssetBase: 'https://www.chess.com/r2/assets-chess/vite/',
      recentOrigin: 'https://github.com',
    }),
    'https://github.com/facebook/react'
  );

  // Non-chunk relative paths (like game subdirectories or images) keep page referer
  assert.equal(
    selectCloakedAssetBaseUrl({
      pathPart: 'Build/game.data',
      refererBase: 'https://cdn.example.com/games/runner/index.html',
      recentAssetBase: 'https://cdn.example.com/other/js/',
      recentOrigin: 'https://cdn.example.com',
    }),
    'https://cdn.example.com/games/runner/index.html'
  );
});

test('neutralizeFrameBusterJavaScript bypasses Stack Overflow frame-buster while leaving normal iframe checks untouched', () => {
  const soStub =
    'if(top!==self&&0!==window.location.pathname.toLowerCase().indexOf("/integrations/embedded"))throw top.location.replace(document.location),n()(function(){n()("body").empty().text("For security reasons, framing is not allowed.")}),new Error;StackExchange.init=function(){};';
  const cleaned = neutralizeFrameBusterJavaScript(soStub);
  assert.equal(cleaned.includes('if(false&&0!==window.location.pathname'), true);
  assert.equal(cleaned.includes('top.location.replace'), false);
  assert.equal(cleaned.includes('StackExchange.init=function(){}'), true);

  // Normal postMessage iframe check without frame-busting must remain unchanged
  const benign = 'if(window.top!==window.self){window.parent.postMessage({ready:true},"*");}';
  assert.equal(neutralizeFrameBusterJavaScript(benign), benign);
});

test('neutralizeBingClientReloadScript disables Bing dmreloadlight, ajaxserp, and b_content visibility hiding while leaving normal code untouched', () => {
  const bingDmScript =
    'u("dmreloadlight"+t),sb_st(function(){var n=new URLSearchParams(_w.location.search);n.set(h,"1");_w.location.replace("?"+n)},1);';
  const cleanedDm = neutralizeBingClientReloadScript(bingDmScript);
  assert.equal(cleanedDm.includes('_w.location.replace'), false);
  assert.equal(cleanedDm.includes('void 0'), true);

  const bingAjaxScript =
    'function u(){var n=location.href;n.indexOf("ajaxserp=0")==-1&&r(n)!==r(i)&&location.replace(n+"&ajf=100")}';
  const cleanedAjax = neutralizeBingClientReloadScript(bingAjaxScript);
  assert.equal(cleanedAjax.includes('location.replace'), false);
  assert.equal(cleanedAjax.includes('void 0'), true);

  const bingVisScript =
    'var t=document.getElementById("b_content");t&&(t.style.visibility="hidden");';
  const cleanedVis = neutralizeBingClientReloadScript(bingVisScript);
  assert.equal(cleanedVis.includes('visibility="visible"'), true);
  assert.equal(cleanedVis.includes('visibility="hidden"'), false);

  const bingRdrScript =
    'var u="/search?q=minecraft&rdr=1&rdrig=ABC999";if(u)window.location.replace(u);';
  const cleanedRdr = neutralizeBingClientReloadScript(bingRdrScript);
  assert.equal(cleanedRdr.includes('location.replace'), false);
  assert.equal(cleanedRdr.includes('void 0'), true);

  const normalScript = 'console.log("hello world");';
  assert.equal(neutralizeBingClientReloadScript(normalScript), normalScript);
});

test('shouldInterceptVirtualPathReload intercepts spoofed virtual paths while allowing real proxy endpoints', () => {
  assert.equal(shouldInterceptVirtualPathReload('/'), true);
  assert.equal(shouldInterceptVirtualPathReload('/search'), true);
  assert.equal(shouldInterceptVirtualPathReload('/wiki/Windows_11'), true);
  assert.equal(shouldInterceptVirtualPathReload('/c/MkcFbx8XZFgt'), false);
  assert.equal(shouldInterceptVirtualPathReload('/proxy/https/example.com/'), false);
  assert.equal(shouldInterceptVirtualPathReload('/api/proxy'), false);
});

test('isBingBackgroundWidgetUrl ignores Bing rewardsapp, images/sbi, fd/ls, and geolocation widget URLs while keeping search URLs', () => {
  assert.equal(isBingBackgroundWidgetUrl('https://www.bing.com/rewardsapp/ncheader'), true);
  assert.equal(isBingBackgroundWidgetUrl('https://www.bing.com/images/sbi?mmasync=1&ig=123'), true);
  assert.equal(isBingBackgroundWidgetUrl('https://www.bing.com/fd/ls/l?IG=abc'), true);
  assert.equal(
    isBingBackgroundWidgetUrl('https://www.bing.com/geolocation/write?isBlocked=true&ajaxreq=1'),
    true
  );
  assert.equal(isBingBackgroundWidgetUrl('https://www.bing.com/search?q=windows+11'), false);
  assert.equal(isBingBackgroundWidgetUrl('https://www.bing.com/images/search?q=cats'), false);
});

test('decodeHtmlAttrEntities decodes named, decimal, and hex entities in URL attributes', () => {
  assert.equal(
    decodeHtmlAttrEntities(
      'https://assets.twitch.tv/eppo/api/flag-config/v1/config?sdkName&#x3D;js-sdk-client&amp;sdkVersion&#61;3.4.0'
    ),
    'https://assets.twitch.tv/eppo/api/flag-config/v1/config?sdkName=js-sdk-client&sdkVersion=3.4.0'
  );
  assert.equal(decodeHtmlAttrEntities('https://example.com/a&#x2F;b&#39;c&quot;d'), "https://example.com/a/b'c\"d");
  // Preserves invalid or control character references unchanged
  assert.equal(decodeHtmlAttrEntities('test&#0;ok&#x1F;end'), 'test&#0;ok&#x1F;end');
});

test('normalizeProxiedContentType normalizes misconfigured application/json on .js scripts', () => {
  assert.equal(
    normalizeProxiedContentType('/rewardsapp/widgetassets/prod/medallion/1.9.25/js/widget.js', 'application/json', null, 'script'),
    'application/javascript; charset=utf-8'
  );
  assert.equal(
    normalizeProxiedContentType('/api/data.json', 'application/json', null, 'empty'),
    'application/json'
  );
});

test('buildDocumentNavigationFetchMetadata synthesizes authentic top-level document Fetch Metadata headers', () => {
  const igInitial = buildDocumentNavigationFetchMetadata(
    'GET',
    'https://www.instagram.com/',
    undefined,
    'iframe',
    'text/html,application/xhtml+xml,*/*;q=0.8'
  );
  assert.equal(igInitial.isDocumentNavigation, true);
  assert.equal(igInitial.omitDefaultReferer, true);
  assert.equal(igInitial.headers['Sec-Fetch-Dest'], 'document');
  assert.equal(igInitial.headers['Sec-Fetch-Mode'], 'navigate');
  assert.equal(igInitial.headers['Sec-Fetch-Site'], 'none');
  assert.equal(igInitial.headers['Sec-Fetch-User'], '?1');
  assert.equal(igInitial.headers['Upgrade-Insecure-Requests'], '1');

  const sameOriginNav = buildDocumentNavigationFetchMetadata(
    'GET',
    'https://www.instagram.com/explore/',
    'https://www.instagram.com/',
    'iframe',
    'text/html'
  );
  assert.equal(sameOriginNav.isDocumentNavigation, true);
  assert.equal(sameOriginNav.omitDefaultReferer, false);
  assert.equal(sameOriginNav.headers['Sec-Fetch-Site'], 'same-origin');

  const scriptReq = buildDocumentNavigationFetchMetadata(
    'GET',
    'https://static.cdninstagram.com/rsrc.php/v4/app.js',
    'https://www.instagram.com/',
    'script',
    '*/*'
  );
  assert.equal(scriptReq.isDocumentNavigation, false);
});

test('buildFaviconCandidateUrls builds prioritized, deduplicated public raster icon candidates and rejects invalid domains', () => {
  const cg = buildFaviconCandidateUrls('www.crazygames.com');
  assert.equal(cg.length > 4, true);
  assert.equal(cg[0].startsWith('https://t1.gstatic.com/faviconV2?'), true);
  assert.equal(cg.includes('https://www.google.com/s2/favicons?domain=www.crazygames.com&sz=128'), true);
  assert.equal(cg.includes('https://www.google.com/s2/favicons?domain=crazygames.com&sz=128'), true);
  assert.equal(cg.includes('https://icons.duckduckgo.com/ip3/www.crazygames.com.ico'), true);
  assert.equal(cg.includes('https://www.crazygames.com/apple-touch-icon.png'), true);
  assert.equal(cg.includes('https://www.crazygames.com/favicon.ico'), true);
  assert.equal(new Set(cg).size, cg.length);

  const withExplicit = buildFaviconCandidateUrls('discord.com', 'https://cdn.discordapp.com/icon.png');
  assert.equal(withExplicit[0], 'https://cdn.discordapp.com/icon.png');
  assert.equal(withExplicit.includes('https://discord.com/favicon.ico'), true);

  const vscode = buildFaviconCandidateUrls('vscode.dev');
  assert.equal(vscode[0], 'https://code.visualstudio.com/favicon.ico');

  assert.deepEqual(buildFaviconCandidateUrls('localhost'), []);
  assert.deepEqual(buildFaviconCandidateUrls(''), []);
  assert.deepEqual(buildFaviconCandidateUrls('<script>alert(1)</script>'), []);
});

test('extractHtmlFaviconUrls extracts and ranks public raster link icons while skipping SVGs and unsafe schemes', () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <link rel="icon" type="image/svg+xml" href="/logo.svg">
        <link rel="icon" href="data:image/png;base64,AAA=">
        <link rel="icon" href="javascript:alert(1)">
        <link rel="shortcut icon" href="/favicon.ico?v=1&amp;fmt=ico">
        <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png">
        <link rel="apple-touch-icon" sizes="180x180" href="https://cdn.example.com/apple-touch-icon.png">
        <link rel="icon" href="https://cdn.example.com/vector.svg?v=2">
      </head>
    </html>
  `;
  const urls = extractHtmlFaviconUrls(html, 'https://example.com/app/');
  assert.deepEqual(urls, [
    'https://cdn.example.com/apple-touch-icon.png',
    'https://example.com/icons/icon-32.png',
    'https://example.com/favicon.ico?v=1&fmt=ico',
  ]);
  assert.equal(extractHtmlFaviconUrls('', 'https://example.com/').length, 0);
});

test('school-network stealth hardening: worker bootstrap uses /c/ and /w/ with zero cleartext /proxy/ or /ws-proxy/', () => {
  const classic = buildWorkerProxyBootstrap('https://cdn.games.example/worker.js', false);
  assert.equal(classic.includes("'/c/'"), true);
  assert.equal(classic.includes("'/w/'"), true);
  assert.equal(classic.includes('/proxy/'), false);
  assert.equal(classic.includes('/ws-proxy/'), false);

  const mod = buildWorkerProxyBootstrap('https://cdn.games.example/worker.mjs', true);
  assert.equal(mod.includes("'/c/'"), true);
  assert.equal(mod.includes('/proxy/'), false);
  assert.equal(mod.includes('/ws-proxy/'), false);
});

test('school-network stealth hardening: buildOriginCookieHeader emits neutral __app_ctx cookie without linwize signature', () => {
  const httpsCookie = buildOriginCookieHeader('https://en.wikipedia.org', true);
  assert.equal(httpsCookie.startsWith('__app_ctx='), true);
  assert.equal(httpsCookie.toLowerCase().includes('linwize'), false);
  assert.equal(httpsCookie.includes('HttpOnly'), true);
  assert.equal(httpsCookie.includes('Secure'), true);
  assert.equal(httpsCookie.includes('SameSite=None'), true);
  assert.equal(httpsCookie.includes('Partitioned'), true);
});

test('school-network stealth hardening: shouldInterceptProxyNavigation allows /c/ and /s/ paths without re-intercepting', () => {
  assert.deepEqual(
    shouldInterceptProxyNavigation({
      destUrl: 'https://ais-pre-example.run.app/c/opaqueToken123',
      localOrigin: 'https://ais-pre-example.run.app',
      currentProxyUrl: 'https://en.wikipedia.org/wiki/Windows_11',
      navigationType: 'push',
      isInsideHistoryHook: false,
      cancelable: true,
      hashChange: false,
      downloadRequest: false,
    }),
    { intercept: false, isCrossOriginEscape: false }
  );
  assert.deepEqual(
    shouldInterceptProxyNavigation({
      destUrl: 'https://ais-pre-example.run.app/s/q?t=abc',
      localOrigin: 'https://ais-pre-example.run.app',
      currentProxyUrl: 'https://www.google.com/',
      navigationType: 'push',
      isInsideHistoryHook: false,
      cancelable: true,
      hashChange: false,
      downloadRequest: false,
    }),
    { intercept: false, isCrossOriginEscape: false }
  );
});

test('isRealSearchPageBlocked catches Bing empty rdr=1 JS-redirect stubs and DuckDuckGo anomaly walls', () => {
  const bingRdrStub =
    '<!doctype html><html><head><title></title><script>var u="/search?q=windows+11&rdr=1&rdrig=ABC123";window.location.replace(u);</script></head><body></body></html>';
  assert.equal(
    isRealSearchPageBlocked('https://www.bing.com/search?q=windows+11', 200, bingRdrStub),
    true
  );

  const bingNoResultsShell =
    '<!doctype html><html><head><title>Search</title></head><body><script>' +
    'x'.repeat(2500) +
    '</script></body></html>';
  assert.equal(
    isRealSearchPageBlocked('https://www.bing.com/search?q=windows+11', 200, bingNoResultsShell),
    true
  );

  const ddgAnomaly =
    '<!doctype html><html><body><div class="anomaly-modal">Unfortunately, bots use DuckDuckGo too.</div>' +
    ' '.repeat(500) +
    '</body></html>';
  assert.equal(
    isRealSearchPageBlocked('https://duckduckgo.com/?q=windows+11', 200, ddgAnomaly),
    true
  );
});

