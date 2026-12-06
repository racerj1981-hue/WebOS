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
  resolveStaticHostFrameStrategy,
  isYouTubeHost,
  isGitHubHost,
  parseGitHubRepoPath,
  resolveStaticSiteAppMode,
  getBackendConnectionState,
  getProxyFrameTargetOrigin,
  setBackendConnectionState,
  subscribeBackendAvailability,
} from './githubHosting';
import { resolveBrowserDestination, sanitizeWikipediaHtml } from './browserNavigation';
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

test('normalizeBackendBaseUrl accepts only valid http/https origins and strips trailing slashes', () => {
  assert.equal(normalizeBackendBaseUrl('https://my-proxy.onrender.com/'), 'https://my-proxy.onrender.com');
  assert.equal(normalizeBackendBaseUrl('http://localhost:3000///'), 'http://localhost:3000');
  assert.equal(normalizeBackendBaseUrl('javascript:alert(1)'), '');
  assert.equal(normalizeBackendBaseUrl('data:text/html,hi'), '');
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
  assert.ok(proxiedOut.includes('/proxy/https/upload.wikimedia.org/'));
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

