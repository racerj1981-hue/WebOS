/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolvePublicAssetUrl,
  normalizeBackendBaseUrl,
  DEFAULT_STATIC_HOST_BACKEND_URL,
  canUseProxyBackend,
  getConfiguredBackendBaseUrl,
  isStaticHostingHostname,
  isStaticHostingWithoutBackend,
  isTrustedProxyMessageOrigin,
  resolveBackendUrl,
  extractYouTubeVideoId,
  resolveStaticBrowserTarget,
  resolveFaviconUrl,
  markRuntimeBackendUnavailable,
  resetRuntimeBackendUnavailable,
  isManualDirectMode,
  markManualDirectMode,
  clearManualDirectMode,
  shouldShowProxyRecoveryOverlay,
  resolveStaticHostFrameStrategy,
  isYouTubeHost,
  isGitHubHost,
  parseGitHubRepoPath,
  resolveStaticSiteAppMode,
  decideBackendProbeTransition,
  getBackendConnectionState,
  getProxyFrameTargetOrigin,
  setBackendConnectionState,
  shouldAutoReloadOnBackendWake,
  shouldTriggerProxyHandshakeFallback,
  subscribeBackendAvailability,
} from './githubHosting';
import {
  canUseSameOriginStealthReader,
  extractTopicFromUrl,
  mapServerReaderPayloadToWebPage,
} from './serverlessWeb';
import {
  resolveBrowserDestination,
  sanitizeWikipediaHtml,
  upgradeFallbackTabsForLiveProxy,
  downgradeWebTabsForClientFallback,
  type BrowserTabState,
} from './browserNavigation';
import { isDirectFrameBlockedHost } from './siteCompatibility';
import { isAllowedSameOriginControlRequest } from './securityGuards';

test('resolvePublicAssetUrl resolves root-relative assets cleanly under ./ and GitHub Pages subpaths', () => {
  assert.equal(resolvePublicAssetUrl('/assets/bloom_light.jpg', './'), './assets/bloom_light.jpg');
  assert.equal(
    resolvePublicAssetUrl('/assets/aistudio/images__39_-Photoroom__1__76a1560d.png', '/win11-web/'),
    '/win11-web/assets/aistudio/images__39_-Photoroom__1__76a1560d.png'
  );
  assert.equal(
    resolvePublicAssetUrl('assets/bloom_dark.jpg', '/'),
    '/assets/bloom_dark.jpg'
  );
  assert.equal(
    resolvePublicAssetUrl('https://example.com/bg.jpg', './'),
    'https://example.com/bg.jpg'
  );
  assert.equal(
    resolvePublicAssetUrl('data:image/png;base64,abc', './'),
    'data:image/png;base64,abc'
  );
});

test('normalizeBackendBaseUrl accepts valid origins/bare hostnames, strips pasted subpaths, and rejects unsafe schemes', () => {
  assert.equal(normalizeBackendBaseUrl('https://my-proxy.onrender.com/'), 'https://my-proxy.onrender.com');
  assert.equal(normalizeBackendBaseUrl('https://webos-v4ud.onrender.com/proxy'), 'https://webos-v4ud.onrender.com');
  assert.equal(normalizeBackendBaseUrl('https://webos-v4ud.onrender.com/api/health'), 'https://webos-v4ud.onrender.com');
  assert.equal(normalizeBackendBaseUrl('https://webos-v4ud.onrender.com/s/cfg'), 'https://webos-v4ud.onrender.com');
  assert.equal(normalizeBackendBaseUrl('webos-v4ud.onrender.com'), 'https://webos-v4ud.onrender.com');
  assert.equal(normalizeBackendBaseUrl('webos-v4ud.onrender.com/proxy/https/example.com'), 'https://webos-v4ud.onrender.com');
  assert.equal(normalizeBackendBaseUrl('http://localhost:3000///'), 'http://localhost:3000');
  assert.equal(normalizeBackendBaseUrl('localhost:3000/proxy'), 'http://localhost:3000');
  assert.equal(normalizeBackendBaseUrl('javascript:alert(1)'), '');
  assert.equal(normalizeBackendBaseUrl('data:text/html,hi'), '');
  assert.equal(normalizeBackendBaseUrl('ftp://example.com'), '');
  assert.equal(normalizeBackendBaseUrl('not-a-url'), '');
  assert.equal(normalizeBackendBaseUrl(''), '');
});

test('isTrustedProxyMessageOrigin accepts Render backend on GitHub Pages and rejects untrusted origins', () => {
  assert.equal(isTrustedProxyMessageOrigin(''), false);
  assert.equal(isTrustedProxyMessageOrigin('https://evil.example'), false);
  assert.equal(
    isTrustedProxyMessageOrigin(DEFAULT_STATIC_HOST_BACKEND_URL, 'racerj.github.io'),
    true
  );
  assert.equal(isTrustedProxyMessageOrigin('https://evil.example', 'racerj.github.io'), false);
});

test('isStaticHostingHostname and getConfiguredBackendBaseUrl auto-connect GitHub Pages to Render backend', () => {
  assert.equal(isStaticHostingHostname('racerj.github.io'), true);
  assert.equal(isStaticHostingHostname('my-app.pages.dev'), true);
  assert.equal(isStaticHostingHostname('localhost'), false);
  assert.equal(isStaticHostingHostname('webos-v4ud.onrender.com'), false);
  assert.equal(isStaticHostingHostname('ais-dev-abc.run.app'), false);

  assert.equal(getConfiguredBackendBaseUrl('racerj.github.io'), DEFAULT_STATIC_HOST_BACKEND_URL);
  assert.equal(getConfiguredBackendBaseUrl('webos-v4ud.onrender.com'), '');
  assert.equal(getConfiguredBackendBaseUrl('localhost'), '');

  // GitHub Pages auto-connects to Render so isStaticHostingWithoutBackend is false by default
  assert.equal(isStaticHostingWithoutBackend('racerj.github.io'), false);
  assert.equal(isStaticHostingWithoutBackend('racerj.github.io', ''), true);
  assert.equal(
    isStaticHostingWithoutBackend('racerj.github.io', 'https://my-backend.onrender.com'),
    false
  );
  assert.equal(isStaticHostingWithoutBackend('localhost', ''), false);
});

test('resolveBackendUrl prefixes companion backend only when configured', () => {
  assert.equal(resolveBackendUrl('/api/search?q=win11', ''), '/api/search?q=win11');
  assert.equal(
    resolveBackendUrl('/api/search?q=win11', 'https://my-backend.onrender.com/'),
    'https://my-backend.onrender.com/api/search?q=win11'
  );
});

test('extractYouTubeVideoId and resolveStaticBrowserTarget convert watch/shorts URLs to playable embeds on GitHub Pages', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/V0bVpS9KOSQ'), 'V0bVpS9KOSQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://evil.com/shorts/V0bVpS9KOSQ'), null);
  assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);

  const ytTarget = resolveStaticBrowserTarget('https://www.youtube.com/shorts/V0bVpS9KOSQ');
  assert.equal(ytTarget.kind, 'youtube-embed');
  assert.equal(
    ytTarget.url,
    'https://www.youtube.com/embed/V0bVpS9KOSQ?autoplay=1&controls=1&rel=0&playsinline=1&fs=1&modestbranding=1'
  );

  const directTarget = resolveStaticBrowserTarget('https://play2048.co/');
  assert.deepEqual(directTarget, { kind: 'direct', url: 'https://play2048.co/' });
});

test('resolveFaviconUrl uses Google S2 favicons on static GitHub Pages and backend proxy when backend exists', () => {
  assert.equal(
    resolveFaviconUrl('en.wikipedia.org', 'racerj.github.io', ''),
    'https://www.google.com/s2/favicons?domain=en.wikipedia.org&sz=32'
  );
  assert.equal(
    resolveFaviconUrl('en.wikipedia.org', 'localhost', ''),
    '/api/favicon?domain=en.wikipedia.org'
  );
  assert.equal(
    resolveFaviconUrl('en.wikipedia.org', 'racerj.github.io', 'https://my-backend.onrender.com/'),
    'https://my-backend.onrender.com/api/favicon?domain=en.wikipedia.org'
  );
});

test('resolveBrowserDestination routes searches, Google home, and Wikipedia cleanly in static GitHub Pages mode', () => {
  try {
    markRuntimeBackendUnavailable();
    const searchDest = resolveBrowserDestination('Windows 11');
    assert.ok(searchDest);
    assert.equal(searchDest.type, 'search');
    assert.equal(searchDest.searchQuery, 'Windows 11');

    const googleDest = resolveBrowserDestination('https://www.google.com/');
    assert.ok(googleDest);
    assert.equal(googleDest.type, 'home');
    assert.equal(googleDest.url, 'chrome://newtab');

    const wikiRootDest = resolveBrowserDestination('wikipedia.org');
    assert.ok(wikiRootDest);
    assert.equal(wikiRootDest.type, 'wiki');
    assert.equal(wikiRootDest.url, 'https://en.wikipedia.org/wiki/Wikipedia');

    const wikiDest = resolveBrowserDestination('https://en.wikipedia.org/wiki/Windows_11');
    assert.ok(wikiDest);
    assert.equal(wikiDest.type, 'wiki');
  } finally {
    resetRuntimeBackendUnavailable();
  }
  assert.equal(resolveBrowserDestination('Windows 11')?.type, 'web');
  assert.equal(resolveBrowserDestination('https://www.google.com/')?.type, 'web');
});

test('resolveStaticHostFrameStrategy distinguishes YouTube embeds, frame-blocked hosts, and embeddable sites', () => {
  assert.equal(
    resolveStaticHostFrameStrategy(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      isDirectFrameBlockedHost('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    ),
    'youtube-embed'
  );
  assert.equal(
    resolveStaticHostFrameStrategy(
      'https://github.com/openai',
      isDirectFrameBlockedHost('https://github.com/openai')
    ),
    'frame-blocked'
  );
  assert.equal(
    resolveStaticHostFrameStrategy(
      'https://www.youtube.com/',
      isDirectFrameBlockedHost('https://www.youtube.com/')
    ),
    'frame-blocked'
  );
  assert.equal(
    resolveStaticHostFrameStrategy(
      'https://example.com/',
      isDirectFrameBlockedHost('https://example.com/')
    ),
    'direct-iframe'
  );
});

test('sanitizeWikipediaHtml uses direct HTTPS Wikimedia URLs in static GitHub Pages mode', () => {
  const raw =
    '<img src="//upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Example.jpg/220px-Example.jpg" srcset="//upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg 2x" /><a href="/wiki/Windows_11">Win11</a>';
  const staticOut = sanitizeWikipediaHtml(raw, false);
  assert.ok(!staticOut.includes('/proxy/'), 'Static mode must not emit /proxy/ image URLs');
  assert.ok(
    staticOut.includes('src="https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Example.jpg/220px-Example.jpg"')
  );
  assert.ok(
    staticOut.includes('srcset="https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg 2x"')
  );
  assert.ok(staticOut.includes('data-wikilink="Windows_11"'));

  const proxiedOut = sanitizeWikipediaHtml(raw, true);
  assert.ok(!proxiedOut.includes('/proxy/'), 'Proxied Wikipedia HTML must use stealth /c/ instead of cleartext /proxy/');
  assert.ok(proxiedOut.includes('src="/c/'));
  assert.ok(proxiedOut.includes('srcset="/c/'));
});

test('resolveStaticSiteAppMode and GitHub repo parser route YouTube and GitHub to interactive static views', () => {
  assert.equal(isYouTubeHost('https://www.youtube.com/'), true);
  assert.equal(isYouTubeHost('https://youtu.be/jfKfPfyJRdk'), true);
  assert.equal(isYouTubeHost('https://example.com/youtube.com'), false);

  assert.equal(isGitHubHost('https://github.com/facebook/react'), true);
  assert.equal(isGitHubHost('https://www.github.com/'), true);
  assert.equal(isGitHubHost('https://evilgithub.com/'), false);

  assert.deepEqual(parseGitHubRepoPath('https://github.com/facebook/react'), {
    owner: 'facebook',
    repo: 'react',
  });
  assert.deepEqual(parseGitHubRepoPath('https://github.com/openai/whisper.git'), {
    owner: 'openai',
    repo: 'whisper',
  });
  assert.equal(parseGitHubRepoPath('https://github.com/explore'), null);
  assert.equal(parseGitHubRepoPath('https://github.com/search?q=windows'), null);
  assert.equal(parseGitHubRepoPath('https://github.com/'), null);

  assert.equal(resolveStaticSiteAppMode('https://www.youtube.com/'), 'youtube-app');
  assert.equal(resolveStaticSiteAppMode('https://www.youtube.com/results?search_query=lofi'), 'youtube-app');
  assert.equal(resolveStaticSiteAppMode('https://www.youtube.com/watch?v=jfKfPfyJRdk'), 'youtube-app');
  assert.equal(resolveStaticSiteAppMode('https://github.com/facebook/react'), 'github-app');
  assert.equal(resolveStaticSiteAppMode('https://news.ycombinator.com/'), 'hackernews-app');
  assert.equal(resolveStaticSiteAppMode('https://en.wikipedia.org/wiki/Windows_11'), 'wikipedia-app');
  assert.equal(resolveStaticSiteAppMode('https://www.google.com/'), 'search-home');
  assert.equal(resolveStaticSiteAppMode('https://poki.com/'), 'games-hub');
  assert.equal(resolveStaticSiteAppMode('https://www.bbc.com/news'), null);
});

test('reactive backend availability notifies listeners and enables Chromebook fallback when backend is blocked', () => {
  let notifications = 0;
  const unsub = subscribeBackendAvailability(() => {
    notifications += 1;
  });
  try {
    resetRuntimeBackendUnavailable();
    assert.equal(getBackendConnectionState(), 'ready');

    setBackendConnectionState('waking');
    assert.equal(getBackendConnectionState(), 'waking');
    assert.equal(isStaticHostingWithoutBackend(), false);

    markRuntimeBackendUnavailable();
    assert.equal(getBackendConnectionState(), 'unavailable');
    assert.equal(isStaticHostingWithoutBackend(), true);
    assert.ok(notifications >= 2);
  } finally {
    unsub();
    resetRuntimeBackendUnavailable();
  }
  assert.equal(getBackendConnectionState(), 'ready');
});

test('isAllowedSameOriginControlRequest allows static hosting companion origins and blocks arbitrary cross-site origins', () => {
  assert.equal(
    isAllowedSameOriginControlRequest({
      origin: 'https://racerj.github.io',
      host: 'webos-v4ud.onrender.com',
    }),
    true
  );
  assert.equal(
    isAllowedSameOriginControlRequest({
      origin: 'https://win11-preview.pages.dev',
      host: 'webos-v4ud.onrender.com',
    }),
    true
  );
  assert.equal(
    isAllowedSameOriginControlRequest({
      origin: 'https://evil.example',
      host: 'webos-v4ud.onrender.com',
    }),
    false
  );
});

test('getProxyFrameTargetOrigin returns companion backend origin on GitHub Pages hosts', () => {
  assert.equal(
    getProxyFrameTargetOrigin('racerj1981-hue.github.io'),
    new URL(DEFAULT_STATIC_HOST_BACKEND_URL).origin
  );
  assert.equal(getProxyFrameTargetOrigin('localhost'), '*');
});

test('decideBackendProbeTransition keeps GitHub Pages Chrome in real waking mode across Render cold starts', () => {
  // Cold start timeout on attempt 0 keeps waking (real proxy mode remains active)
  const cold0 = decideBackendProbeTransition({
    hasRemoteBackend: true,
    probe: { ok: false, blockedOrOffline: false, coldStartLikely: true },
    attemptIndex: 0,
    maxWakeAttempts: 4,
    consecutiveBlockedCount: 0,
  });
  assert.deepEqual(cold0, {
    nextState: 'waking',
    shouldContinueWaking: true,
    nextConsecutiveBlockedCount: 0,
  });

  // Single fast transient network error does not kill real proxy mode on first try
  const blockedOnce = decideBackendProbeTransition({
    hasRemoteBackend: true,
    probe: { ok: false, blockedOrOffline: true, coldStartLikely: false },
    attemptIndex: 0,
    maxWakeAttempts: 4,
    consecutiveBlockedCount: 0,
  });
  assert.deepEqual(blockedOnce, {
    nextState: 'waking',
    shouldContinueWaking: true,
    nextConsecutiveBlockedCount: 1,
  });

  // Two consecutive confirmed hard blocks (e.g. school Chromebook filter) cleanly switch to unavailable
  const blockedTwice = decideBackendProbeTransition({
    hasRemoteBackend: true,
    probe: { ok: false, blockedOrOffline: true, coldStartLikely: false },
    attemptIndex: 1,
    maxWakeAttempts: 4,
    consecutiveBlockedCount: 1,
  });
  assert.deepEqual(blockedTwice, {
    nextState: 'unavailable',
    shouldContinueWaking: false,
    nextConsecutiveBlockedCount: 2,
  });

  // Full wake exhaustion falls back safely
  const exhausted = decideBackendProbeTransition({
    hasRemoteBackend: true,
    probe: { ok: false, blockedOrOffline: false, coldStartLikely: true },
    attemptIndex: 3,
    maxWakeAttempts: 4,
    consecutiveBlockedCount: 0,
  });
  assert.deepEqual(exhausted, {
    nextState: 'unavailable',
    shouldContinueWaking: false,
    nextConsecutiveBlockedCount: 0,
  });

  // Probe success restores ready immediately
  const recovered = decideBackendProbeTransition({
    hasRemoteBackend: true,
    probe: { ok: true, blockedOrOffline: false, coldStartLikely: false },
    attemptIndex: 2,
    maxWakeAttempts: 4,
    consecutiveBlockedCount: 1,
  });
  assert.deepEqual(recovered, {
    nextState: 'ready',
    shouldContinueWaking: false,
    nextConsecutiveBlockedCount: 0,
  });

  // Same-origin backend with multiple attempts gets a retry before dropping Proxy Mode
  const localRetry = decideBackendProbeTransition({
    hasRemoteBackend: false,
    probe: { ok: false, blockedOrOffline: false, coldStartLikely: true },
    attemptIndex: 0,
    maxWakeAttempts: 2,
    consecutiveBlockedCount: 0,
  });
  assert.deepEqual(localRetry, {
    nextState: 'waking',
    shouldContinueWaking: true,
    nextConsecutiveBlockedCount: 0,
  });

  // Same-origin Node backend stays in real Proxy Mode across transient slow-Wi-Fi timeouts
  const localTimeoutExhausted = decideBackendProbeTransition({
    hasRemoteBackend: false,
    probe: { ok: false, blockedOrOffline: false, coldStartLikely: true },
    attemptIndex: 1,
    maxWakeAttempts: 2,
    consecutiveBlockedCount: 0,
  });
  assert.equal(localTimeoutExhausted.nextState, 'ready');
  assert.equal(localTimeoutExhausted.shouldContinueWaking, false);

  // Same-origin static host with confirmed consecutive hard blocks falls back cleanly
  const localHardBlock = decideBackendProbeTransition({
    hasRemoteBackend: false,
    probe: { ok: false, blockedOrOffline: true, coldStartLikely: false },
    attemptIndex: 1,
    maxWakeAttempts: 2,
    consecutiveBlockedCount: 1,
  });
  assert.equal(localHardBlock.nextState, 'unavailable');
  assert.equal(localHardBlock.shouldContinueWaking, false);
});

test('resolveBrowserDestination stays in real proxied web mode while Render companion backend is waking', () => {
  try {
    setBackendConnectionState('waking');
    assert.equal(isStaticHostingWithoutBackend('racerj1981-hue.github.io'), false);
    assert.equal(resolveBrowserDestination('windows 11')?.type, 'web');
    assert.equal(resolveBrowserDestination('https://www.google.com/')?.type, 'web');
    assert.equal(resolveBrowserDestination('https://www.youtube.com/')?.type, 'web');
    assert.equal(resolveBrowserDestination('https://github.com/')?.type, 'web');
    assert.equal(resolveBrowserDestination('https://en.wikipedia.org/wiki/Windows_11')?.type, 'web');
  } finally {
    resetRuntimeBackendUnavailable();
  }
});

test('upgradeFallbackTabsForLiveProxy upgrades fallback search and wiki tabs back to real web tabs on recovery', () => {
  const sampleTabs: BrowserTabState[] = [
    {
      id: 't1',
      title: 'New Tab',
      url: 'chrome://newtab',
      type: 'home',
      historyStack: ['chrome://newtab'],
      historyIndex: 0,
      navVersion: 0,
    },
    {
      id: 't2',
      title: 'windows 11 - Google Search',
      url: 'https://www.google.com/search?q=windows+11',
      type: 'search',
      searchQuery: 'windows 11',
      historyStack: ['https://www.google.com/search?q=windows+11'],
      historyIndex: 0,
      navVersion: 2,
    },
    {
      id: 't3',
      title: 'Windows 11 - Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Windows_11',
      type: 'wiki',
      historyStack: ['https://en.wikipedia.org/wiki/Windows_11'],
      historyIndex: 0,
      navVersion: 1,
    },
    {
      id: 't4',
      title: 'YouTube',
      url: 'https://www.youtube.com/',
      type: 'web',
      historyStack: ['https://www.youtube.com/'],
      historyIndex: 0,
      navVersion: 3,
    },
  ];

  const upgraded = upgradeFallbackTabsForLiveProxy(sampleTabs);
  assert.equal(upgraded.changed, true);
  assert.equal(upgraded.tabs[0].type, 'home');
  assert.equal(upgraded.tabs[1].type, 'web');
  assert.equal(upgraded.tabs[1].navVersion, 3);
  assert.equal(upgraded.tabs[2].type, 'web');
  assert.equal(upgraded.tabs[2].navVersion, 2);
  assert.equal(upgraded.tabs[3].type, 'web');
  assert.equal(upgraded.tabs[3].navVersion, 3);

  const idempotent = upgradeFallbackTabsForLiveProxy(upgraded.tabs);
  assert.equal(idempotent.changed, false);
});

test('shouldAutoReloadOnBackendWake reloads proxied tabs that loaded a cold-start 502 page without LINWIZE_PROXY_READY', () => {
  // Cold-start 502/503 page fired onLoad (hasProxyError=false) but bridgeReadyReceived=false -> MUST reload!
  assert.equal(
    shouldAutoReloadOnBackendWake({
      prevState: 'waking',
      nextState: 'ready',
      staticNoBackend: false,
      isProxyFrame: true,
      bridgeReadyReceived: false,
      hasProxyError: false,
    }),
    true
  );

  // Unavailable -> ready with proxyError -> MUST reload!
  assert.equal(
    shouldAutoReloadOnBackendWake({
      prevState: 'unavailable',
      nextState: 'ready',
      staticNoBackend: false,
      isProxyFrame: true,
      bridgeReadyReceived: false,
      hasProxyError: true,
    }),
    true
  );

  // Already received verified LINWIZE_PROXY_READY and no error -> do NOT cause a duplicate flash reload
  assert.equal(
    shouldAutoReloadOnBackendWake({
      prevState: 'waking',
      nextState: 'ready',
      staticNoBackend: false,
      isProxyFrame: true,
      bridgeReadyReceived: true,
      hasProxyError: false,
    }),
    false
  );

  // Still waking, already ready, static mode, or direct non-proxy frame -> do NOT reload
  assert.equal(
    shouldAutoReloadOnBackendWake({
      prevState: 'ready',
      nextState: 'ready',
      staticNoBackend: false,
      isProxyFrame: true,
      bridgeReadyReceived: false,
      hasProxyError: false,
    }),
    false
  );
  assert.equal(
    shouldAutoReloadOnBackendWake({
      prevState: 'waking',
      nextState: 'ready',
      staticNoBackend: true,
      isProxyFrame: true,
      bridgeReadyReceived: false,
      hasProxyError: true,
    }),
    false
  );
  assert.equal(
    shouldAutoReloadOnBackendWake({
      prevState: 'waking',
      nextState: 'ready',
      staticNoBackend: false,
      isProxyFrame: false,
      bridgeReadyReceived: false,
      hasProxyError: true,
    }),
    false
  );
});

test('resolveStaticSiteAppMode routes search query URLs to search-results instead of wiping to search-home', () => {
  assert.equal(resolveStaticSiteAppMode('https://www.google.com/'), 'search-home');
  assert.equal(resolveStaticSiteAppMode('https://duckduckgo.com/'), 'search-home');
  assert.equal(resolveStaticSiteAppMode('https://www.google.com/search?q=solar+system'), 'search-results');
  assert.equal(resolveStaticSiteAppMode('https://duckduckgo.com/?q=mitosis+diagram'), 'search-results');
  assert.equal(resolveStaticSiteAppMode('https://www.bing.com/search?q=world+history'), 'search-results');
  assert.equal(resolveStaticSiteAppMode('https://search.yahoo.com/search?p=periodic+table'), 'search-results');
});

test('downgradeWebTabsForClientFallback converts open search and Wikipedia web tabs into client views on backend loss', () => {
  const openTabs: BrowserTabState[] = [
    {
      id: 't1',
      title: 'New Tab',
      url: 'chrome://newtab',
      type: 'home',
      historyStack: ['chrome://newtab'],
      historyIndex: 0,
      navVersion: 0,
    },
    {
      id: 't2',
      title: 'solar system - Google Search',
      url: 'https://www.google.com/search?q=solar+system',
      type: 'web',
      historyStack: ['https://www.google.com/search?q=solar+system'],
      historyIndex: 0,
      navVersion: 1,
    },
    {
      id: 't3',
      title: 'Solar System - Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Solar_System',
      type: 'web',
      historyStack: ['https://en.wikipedia.org/wiki/Solar_System'],
      historyIndex: 0,
      navVersion: 2,
    },
    {
      id: 't4',
      title: 'Example',
      url: 'https://example.com/',
      type: 'web',
      historyStack: ['https://example.com/'],
      historyIndex: 0,
      navVersion: 1,
    },
  ];

  const downgraded = downgradeWebTabsForClientFallback(openTabs);
  assert.equal(downgraded.changed, true);
  assert.equal(downgraded.tabs[0].type, 'home');
  assert.equal(downgraded.tabs[1].type, 'search');
  assert.equal(downgraded.tabs[1].searchQuery, 'solar system');
  assert.equal(downgraded.tabs[1].navVersion, 2);
  assert.equal(downgraded.tabs[2].type, 'wiki');
  assert.equal(downgraded.tabs[2].navVersion, 3);
  assert.equal(downgraded.tabs[3].type, 'web');
  assert.equal(downgraded.tabs[3].navVersion, 1);

  const idempotent = downgradeWebTabsForClientFallback(downgraded.tabs);
  assert.equal(idempotent.changed, false);
});

test('shouldTriggerProxyHandshakeFallback flags proxied iframes that fired onLoad without LINWIZE_PROXY_READY', () => {
  // Proxied iframe loaded (e.g. school block page or network error page) with no bridge handshake -> true
  assert.equal(
    shouldTriggerProxyHandshakeFallback({
      staticNoBackend: false,
      isProxyFrame: true,
      iframeLoaded: true,
      bridgeReadyReceived: false,
      backendConnState: 'ready',
    }),
    true
  );

  // Handshake succeeded -> false
  assert.equal(
    shouldTriggerProxyHandshakeFallback({
      staticNoBackend: false,
      isProxyFrame: true,
      iframeLoaded: true,
      bridgeReadyReceived: true,
      backendConnState: 'ready',
    }),
    false
  );

  // Still loading -> false
  assert.equal(
    shouldTriggerProxyHandshakeFallback({
      staticNoBackend: false,
      isProxyFrame: true,
      iframeLoaded: false,
      bridgeReadyReceived: false,
      backendConnState: 'ready',
    }),
    false
  );

  // Already in static/direct mode or direct iframe -> false
  assert.equal(
    shouldTriggerProxyHandshakeFallback({
      staticNoBackend: true,
      isProxyFrame: true,
      iframeLoaded: true,
      bridgeReadyReceived: false,
      backendConnState: 'unavailable',
    }),
    false
  );
  assert.equal(
    shouldTriggerProxyHandshakeFallback({
      staticNoBackend: false,
      isProxyFrame: false,
      iframeLoaded: true,
      bridgeReadyReceived: false,
      backendConnState: 'ready',
    }),
    false
  );

  // While backend is waking up, never falsely hijack the iframe with a timeout error
  assert.equal(
    shouldTriggerProxyHandshakeFallback({
      staticNoBackend: false,
      isProxyFrame: true,
      iframeLoaded: true,
      bridgeReadyReceived: false,
      backendConnState: 'waking',
    }),
    false
  );
});

test('markManualDirectMode locks Direct Mode against background resets until clearManualDirectMode is called', () => {
  try {
    clearManualDirectMode();
    assert.equal(isManualDirectMode(), false);
    assert.equal(getBackendConnectionState(), 'ready');

    markManualDirectMode();
    assert.equal(isManualDirectMode(), true);
    assert.equal(isStaticHostingWithoutBackend(), true);
    assert.equal(getBackendConnectionState(), 'unavailable');

    // Background health pings must NOT kick the user back out of manual Direct Mode
    resetRuntimeBackendUnavailable();
    setBackendConnectionState('ready');
    assert.equal(isManualDirectMode(), true);
    assert.equal(isStaticHostingWithoutBackend(), true);
    assert.equal(getBackendConnectionState(), 'unavailable');

    // Explicit clear restores proxy mode cleanly
    clearManualDirectMode();
    assert.equal(isManualDirectMode(), false);
    assert.equal(getBackendConnectionState(), 'ready');
  } finally {
    clearManualDirectMode();
  }
});

test('shouldShowProxyRecoveryOverlay replaces blank proxied iframes only when proxyError occurred without handshake', () => {
  assert.equal(
    shouldShowProxyRecoveryOverlay({
      staticNoBackend: false,
      isProxyFrame: true,
      proxyError: true,
      bridgeReadyReceived: false,
    }),
    true
  );
  assert.equal(
    shouldShowProxyRecoveryOverlay({
      staticNoBackend: false,
      isProxyFrame: true,
      proxyError: false,
      bridgeReadyReceived: false,
    }),
    false
  );
  assert.equal(
    shouldShowProxyRecoveryOverlay({
      staticNoBackend: false,
      isProxyFrame: true,
      proxyError: true,
      bridgeReadyReceived: true,
    }),
    false
  );
  assert.equal(
    shouldShowProxyRecoveryOverlay({
      staticNoBackend: true,
      isProxyFrame: true,
      proxyError: true,
      bridgeReadyReceived: false,
    }),
    false
  );
  assert.equal(
    shouldShowProxyRecoveryOverlay({
      staticNoBackend: false,
      isProxyFrame: false,
      proxyError: true,
      bridgeReadyReceived: false,
    }),
    false
  );
});

test('extractTopicFromUrl builds clean Wikipedia fallback search topics from domain and path', () => {
  assert.equal(extractTopicFromUrl('https://www.nasa.gov/missions/artemis'), 'nasa missions artemis');
  assert.equal(extractTopicFromUrl('https://www.khanacademy.org/'), 'khanacademy');
  assert.equal(extractTopicFromUrl('https://m.bbc.com/news/world-12345'), 'bbc news world 12345');
  assert.equal(extractTopicFromUrl('https://example.org/index.html'), 'example');
  assert.equal(extractTopicFromUrl('not-a-valid-url'), '');
});

test('canUseProxyBackend returns true on localhost, Cloud Run, Render, and GitHub Pages with companion backend', () => {
  assert.equal(canUseProxyBackend('localhost'), true);
  assert.equal(canUseProxyBackend('ais-dev-xyz.run.app'), true);
  assert.equal(canUseProxyBackend('webos-v4ud.onrender.com'), true);
  assert.equal(canUseProxyBackend('racerj.github.io'), true);
});

test('canUseSameOriginStealthReader enables Tier 0 same-origin reader on Node hosts and disables on static hosts', () => {
  assert.equal(canUseSameOriginStealthReader('ais-pre-xyz.run.app'), true);
  assert.equal(canUseSameOriginStealthReader('localhost'), true);
  assert.equal(canUseSameOriginStealthReader('webos-v4ud.onrender.com'), true);
  assert.equal(canUseSameOriginStealthReader('racerj.github.io'), false);
  assert.equal(canUseSameOriginStealthReader('win11.pages.dev'), false);
});

test('mapServerReaderPayloadToWebPage maps server reader JSON cleanly and strips unsafe links', () => {
  const page = mapServerReaderPayloadToWebPage(
    {
      title: 'Example Domain',
      description: 'Official example page',
      url: 'https://example.com/',
      blocks: [
        { type: 'h1', text: 'Example Domain' },
        { type: 'p', text: 'This domain is for use in illustrative examples in documents.' },
        { type: 'li', text: 'Item one' },
      ],
      links: [
        { label: 'More information', url: 'https://www.iana.org/domains/example' },
        { label: 'Bad link', url: 'javascript:alert(1)' },
        { label: 'Local leak', url: 'http://127.0.0.1:3000/secret' },
      ],
    },
    'https://example.com/'
  );
  assert.ok(page);
  assert.equal(page.provider, 'server');
  assert.equal(page.title, 'Example Domain');
  assert.equal(page.blocks.length, 3);
  assert.deepEqual(page.links, [
    { label: 'More information', url: 'https://www.iana.org/domains/example' },
  ]);
  assert.equal(mapServerReaderPayloadToWebPage({ blocks: [] }, 'https://example.com/'), null);
});







