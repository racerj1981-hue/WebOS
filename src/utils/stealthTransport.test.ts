/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStealthApiUrl,
  encodeStealthProxyUrl,
  decodeStealthProxyUrl,
  decodeStealthQueryToken,
  encodeStealthWsUrl,
  decodeStealthWsUrl,
  isStealthProxyUrl,
  isStealthApiPath,
  mapApiPathToStealthPath,
  mergeStealthExtraQuery,
  rewriteYouTubeMediaCdnUrls,
  STEALTH_API_ROUTE_MAP,
} from './stealthTransport';
import { unwrapLinwizeProxyUrl } from './browserNavigation';
import { resolveStealthBackendUrl, toStealthFaviconUrl } from './githubHosting';

test('encodeStealthProxyUrl cloaks destination hosts and filter keywords and round-trips cleanly', () => {
  const urls = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://poki.com/en/g/subway-surfers',
    'https://www.google.com/search?q=windows+11+features',
    'http://example.com/test?a=1&b=2#section',
  ];

  for (const url of urls) {
    const encoded = encodeStealthProxyUrl(url);
    assert.ok(encoded.startsWith('/c/'), `Expected /c/ prefix for ${encoded}`);
    assert.equal(encoded.toLowerCase().includes('youtube'), false);
    assert.equal(encoded.toLowerCase().includes('poki'), false);
    assert.equal(encoded.toLowerCase().includes('proxy'), false);
    assert.equal(encoded.toLowerCase().includes('google'), false);
    assert.equal(isStealthProxyUrl(encoded), true);
    assert.equal(decodeStealthProxyUrl(encoded), url);
    assert.equal(unwrapLinwizeProxyUrl(encoded), url);
    assert.equal(unwrapLinwizeProxyUrl(`https://my-app.run.app${encoded}`), url);
  }
});

test('decodeStealthProxyUrl rejects invalid tokens and non-http/https schemes', () => {
  assert.equal(decodeStealthProxyUrl(''), null);
  assert.equal(decodeStealthProxyUrl('/proxy/https/example.com'), null);
  assert.equal(decodeStealthProxyUrl('/c/!!!invalid!!!'), null);
  assert.equal(encodeStealthProxyUrl('javascript:alert(1)').includes('alert'), false);
});

test('mapApiPathToStealthPath rewrites /api routes to neutral /s aliases and preserves queries', () => {
  assert.equal(mapApiPathToStealthPath('/api/search?q=win11&page=1'), '/s/q?q=win11&page=1');
  assert.equal(mapApiPathToStealthPath('/api/yt-stream?v=dQw4w9WgXcQ'), '/s/vinfo?v=dQw4w9WgXcQ');
  assert.equal(mapApiPathToStealthPath('/api/yt-video?v=dQw4w9WgXcQ'), '/s/vplay?v=dQw4w9WgXcQ');
  assert.equal(mapApiPathToStealthPath('/api/yt-video-info?v=dQw4w9WgXcQ'), '/s/vmeta?v=dQw4w9WgXcQ');
  assert.equal(mapApiPathToStealthPath('/api/yt-shorts-feed?page=0'), '/s/yts?page=0');
  assert.equal(mapApiPathToStealthPath('/api/linwize-config'), '/s/cfg');
  assert.equal(mapApiPathToStealthPath('/api/favicon?domain=youtube.com'), '/s/icon?domain=youtube.com');

  for (const [stealthPath, apiPath] of Object.entries(STEALTH_API_ROUTE_MAP)) {
    assert.equal(mapApiPathToStealthPath(apiPath), stealthPath);
  }
});

test('rewriteYouTubeMediaCdnUrls preserves JSON \\u0026 query signatures and stops cleanly at quote boundaries', () => {
  const jsonPayload =
    '{"url":"https://i.ytimg.com/vi/abc12345678/hq720.jpg?sqp=-oaymwEnCNAFEJQDSFryq4qpAxkIARUAAIhCGAHYAQHiAQoIGBACGAY4AUAB\\u0026rs=AOn4CLAbcDef123"}';
  const rewritten = rewriteYouTubeMediaCdnUrls(jsonPayload);
  const parsed = JSON.parse(rewritten) as { url: string };
  assert.ok(parsed.url.startsWith('/c/'), `Expected /c/ path, got ${parsed.url}`);
  assert.equal(parsed.url.includes('&rs='), false, 'Query signature must be inside stealth token, not dangling');
  assert.equal(
    decodeStealthProxyUrl(parsed.url),
    'https://i.ytimg.com/vi/abc12345678/hq720.jpg?sqp=-oaymwEnCNAFEJQDSFryq4qpAxkIARUAAIhCGAHYAQHiAQoIGBACGAY4AUAB&rs=AOn4CLAbcDef123'
  );

  // Escaped slashes in JS/JSON strings
  const escapedSlash =
    '{"thumb":"https:\\/\\/i.ytimg.com\\/vi\\/xyz98765432\\/hqdefault.jpg?sqp=1\\u0026rs=2"}';
  const rewrittenEscaped = rewriteYouTubeMediaCdnUrls(escapedSlash);
  const parsedEscaped = JSON.parse(rewrittenEscaped) as { thumb: string };
  assert.equal(
    decodeStealthProxyUrl(parsedEscaped.thumb),
    'https://i.ytimg.com/vi/xyz98765432/hqdefault.jpg?sqp=1&rs=2'
  );

  // Double-escaped JSON string stops cleanly before \"
  const doubleEscaped = '\\"https://yt3.ggpht.com/avatar123=s68-c-k-c0x00ffffff-no-rj\\"';
  const rewrittenDouble = rewriteYouTubeMediaCdnUrls(doubleEscaped);
  assert.ok(rewrittenDouble.startsWith('\\"') && rewrittenDouble.endsWith('\\"'));
  const innerToken = rewrittenDouble.slice(2, -2);
  assert.equal(
    decodeStealthProxyUrl(innerToken),
    'https://yt3.ggpht.com/avatar123=s68-c-k-c0x00ffffff-no-rj'
  );

  // Unicode-escaped quote \u0022 boundary
  const unicodeQuote = '\\u0022https://i.ytimg.com/vi/abc12345678/0.jpg\\u0022';
  const rewrittenUnicode = rewriteYouTubeMediaCdnUrls(unicodeQuote);
  assert.ok(rewrittenUnicode.startsWith('\\u0022/c/') && rewrittenUnicode.endsWith('\\u0022'));
  assert.equal(
    decodeStealthProxyUrl(rewrittenUnicode.slice(6, -6)),
    'https://i.ytimg.com/vi/abc12345678/0.jpg'
  );
});

test('isStealthApiPath matches only exact internal stealth endpoints and never YouTube /s/player or /s/desktop assets', () => {
  assert.equal(isStealthApiPath('/s/vplay?v=dQw4w9WgXcQ'), true);
  assert.equal(isStealthApiPath('/s/vinfo?v=abc'), true);
  assert.equal(isStealthApiPath('/s/cfg'), true);
  assert.equal(isStealthApiPath('https://webos-v4ud.onrender.com/s/icon?domain=github.com'), true);

  assert.equal(isStealthApiPath('/s/player/05692067/www-player.css'), false);
  assert.equal(isStealthApiPath('/s/player/05692067/player_es6_tcl.vflset/en_US/base.js'), false);
  assert.equal(isStealthApiPath('/s/desktop/bf021a32/jsbin/desktop_polymer.vflset/desktop_polymer.js'), false);
  assert.equal(isStealthApiPath('/s/search/results'), false);
  assert.equal(isStealthApiPath('https://www.youtube.com/s/player/05692067/www-player.css'), false);
});

test('mergeStealthExtraQuery forwards real website query parameters and maps internal stealth flags cleanly', () => {
  assert.equal(
    mergeStealthExtraQuery('https://www.bing.com/search', '?q=windows+11&first=11'),
    'https://www.bing.com/search?q=windows+11&first=11'
  );
  assert.equal(
    mergeStealthExtraQuery('https://example.com/api?existing=1', '?m=1&page=2&__lw_worker=1'),
    'https://example.com/api?existing=1&__lw_mobile=1&page=2&__lw_worker=1'
  );
  assert.equal(
    mergeStealthExtraQuery('https://example.com/page', ''),
    'https://example.com/page'
  );
});

test('encodeStealthWsUrl / decodeStealthWsUrl hides blocked WebSocket hosts and round-trips cleanly', () => {
  const wsTarget = 'wss://gateway.discord.gg/?v=9&encoding=json&__lw_origin=https%3A%2F%2Fdiscord.com';
  const encoded = encodeStealthWsUrl(wsTarget);
  assert.ok(encoded, 'expected stealth WebSocket path');
  assert.ok(encoded.startsWith('/w/'));
  assert.equal(encoded.toLowerCase().includes('discord'), false);
  assert.equal(encoded.toLowerCase().includes('ws-proxy'), false);
  assert.equal(decodeStealthWsUrl(encoded), wsTarget);
  assert.equal(decodeStealthWsUrl('/w/not-valid!!!'), null);
});

test('resolveStealthBackendUrl and toStealthFaviconUrl cloak queries and domains from Linewize', () => {
  const searchUrl = resolveStealthBackendUrl('/api/search?q=crazygames+unblocked', '');
  assert.ok(searchUrl.startsWith('/s/q?t='));
  assert.equal(searchUrl.toLowerCase().includes('crazygames'), false);
  assert.equal(searchUrl.toLowerCase().includes('unblocked'), false);
  const searchToken = new URLSearchParams(searchUrl.split('?')[1]).get('t') || '';
  assert.deepEqual(decodeStealthQueryToken(searchToken), { q: 'crazygames unblocked' });

  const iconUrl = toStealthFaviconUrl('/api/favicon?domain=www.crazygames.com');
  assert.ok(iconUrl.startsWith('/s/icon?t='));
  assert.equal(iconUrl.toLowerCase().includes('crazygames'), false);
  assert.equal(iconUrl.toLowerCase().includes('favicon'), false);
  const iconToken = new URLSearchParams(iconUrl.split('?')[1]).get('t') || '';
  assert.deepEqual(decodeStealthQueryToken(iconToken), { domain: 'www.crazygames.com', fv: '2' });

  const remoteIconUrl = toStealthFaviconUrl('https://backend.example.com/api/favicon?domain=discord.com');
  assert.ok(remoteIconUrl.startsWith('https://backend.example.com/s/icon?t='));
  assert.equal(remoteIconUrl.toLowerCase().includes('discord'), false);

  assert.equal(
    toStealthFaviconUrl('https://www.google.com/s2/favicons?domain=github.com&sz=64'),
    'https://www.google.com/s2/favicons?domain=github.com&sz=64'
  );
  assert.ok(buildStealthApiUrl('/api/linwize-config').startsWith('/s/cfg'));
});



