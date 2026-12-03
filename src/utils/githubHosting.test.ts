/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolvePublicAssetUrl,
  normalizeBackendBaseUrl,
  isStaticHostingHostname,
  isStaticHostingWithoutBackend,
  isTrustedProxyMessageOrigin,
  resolveBackendUrl,
  extractYouTubeVideoId,
  resolveStaticBrowserTarget,
  resolveFaviconUrl,
  markRuntimeBackendUnavailable,
  resetRuntimeBackendUnavailable,
} from './githubHosting';
import { resolveBrowserDestination } from './browserNavigation';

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

test('isTrustedProxyMessageOrigin rejects empty and untrusted third-party origins', () => {
  assert.equal(isTrustedProxyMessageOrigin(''), false);
  assert.equal(isTrustedProxyMessageOrigin('https://evil.example'), false);
});

test('isStaticHostingHostname and isStaticHostingWithoutBackend detect GitHub Pages vs local/backend setups', () => {
  assert.equal(isStaticHostingHostname('racerj.github.io'), true);
  assert.equal(isStaticHostingHostname('my-app.pages.dev'), true);
  assert.equal(isStaticHostingHostname('localhost'), false);
  assert.equal(isStaticHostingHostname('ais-dev-abc.run.app'), false);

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

test('resolveBrowserDestination routes searches and Wikipedia to built-in CORS viewers in static GitHub Pages mode', () => {
  try {
    markRuntimeBackendUnavailable();
    const searchDest = resolveBrowserDestination('Windows 11');
    assert.ok(searchDest);
    assert.equal(searchDest.type, 'search');
    assert.equal(searchDest.searchQuery, 'Windows 11');

    const wikiDest = resolveBrowserDestination('https://en.wikipedia.org/wiki/Windows_11');
    assert.ok(wikiDest);
    assert.equal(wikiDest.type, 'wiki');
  } finally {
    resetRuntimeBackendUnavailable();
  }
  assert.equal(resolveBrowserDestination('Windows 11')?.type, 'web');
});
