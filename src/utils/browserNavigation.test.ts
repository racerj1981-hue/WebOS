/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOmniboxDisplayParts,
  formatOmniboxFullDisplayParts,
  getCanonicalOmniboxUrl,
  unwrapLinwizeProxyUrl,
  resolveBrowserDestination,
  detectSearchEngineQuery,
  isSearchEngineHomeUrl,
  TAB_GROUP_COLORS,
  TabGroupColor,
} from './browserNavigation';
import { getWifiVisualState } from './win11Features';

test('formatOmniboxDisplayParts parses HTTPS, HTTP, chrome://, and empty URLs accurately', () => {
  assert.deepEqual(formatOmniboxDisplayParts('https://www.youtube.com/watch?v=abc'), {
    scheme: '',
    host: 'youtube.com',
    rest: '/watch?v=abc',
    isSecure: true,
    isInternal: false,
  });

  assert.deepEqual(formatOmniboxDisplayParts('http://example.com/path'), {
    scheme: 'http://',
    host: 'example.com',
    rest: '/path',
    isSecure: false,
    isInternal: false,
  });

  assert.deepEqual(formatOmniboxDisplayParts('https://example.com/'), {
    scheme: '',
    host: 'example.com',
    rest: '',
    isSecure: true,
    isInternal: false,
  });

  assert.deepEqual(formatOmniboxDisplayParts('chrome://settings/help'), {
    scheme: 'chrome://',
    host: 'settings',
    rest: '/help',
    isSecure: true,
    isInternal: true,
  });

  assert.deepEqual(formatOmniboxDisplayParts('chrome://history'), {
    scheme: 'chrome://',
    host: 'history',
    rest: '',
    isSecure: true,
    isInternal: true,
  });

  assert.deepEqual(formatOmniboxDisplayParts(''), {
    scheme: '',
    host: '',
    rest: '',
    isSecure: false,
    isInternal: false,
  });
});

test('resolveBrowserDestination resolves all chrome:// internal routes and built-in games', () => {
  assert.deepEqual(resolveBrowserDestination('chrome://settings'), {
    url: 'chrome://settings',
    title: 'Settings',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://settings/help'), {
    url: 'chrome://settings/help',
    title: 'Settings',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://settings/proxy'), {
    url: 'chrome://settings/proxy',
    title: 'Settings',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://version'), {
    url: 'chrome://version',
    title: 'About Version',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://about'), {
    url: 'chrome://settings/help',
    title: 'About Chrome',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://history'), {
    url: 'chrome://history',
    title: 'History',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://downloads'), {
    url: 'chrome://downloads',
    title: 'Downloads',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://bookmarks'), {
    url: 'chrome://bookmarks',
    title: 'Bookmarks',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://extensions'), {
    url: 'chrome://extensions',
    title: 'Extensions',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://flags'), {
    url: 'chrome://flags',
    title: 'Experiments',
    type: 'internal',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://dino'), {
    url: 'chrome://games/dino',
    title: 'T-Rex Dino Runner',
    type: 'game',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('chrome://2048'), {
    url: 'chrome://games/2048',
    title: '2048 Unblocked',
    type: 'game',
    searchQuery: undefined,
  });

  // Real websites and search engines ALWAYS route through live Linwize proxy ('web') — never remade clones
  assert.deepEqual(resolveBrowserDestination('chrome://newtab'), {
    url: 'chrome://newtab',
    title: 'New Tab',
    type: 'home',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('https://www.google.com'), {
    url: 'https://www.google.com/',
    title: 'Google',
    type: 'web',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('https://www.google.com/search?q=minecraft'), {
    url: 'https://www.google.com/search?q=minecraft',
    title: 'minecraft - Google Search',
    type: 'web',
    searchQuery: 'minecraft',
  });

  assert.deepEqual(resolveBrowserDestination('https://en.wikipedia.org/wiki/Web_browser'), {
    url: 'https://en.wikipedia.org/wiki/Web_browser',
    title: 'Web browser - Wikipedia',
    type: 'web',
    searchQuery: undefined,
  });

  assert.deepEqual(resolveBrowserDestination('open source games', undefined, 'DuckDuckGo'), {
    url: 'https://duckduckgo.com/?q=open%20source%20games',
    title: 'open source games - DuckDuckGo',
    type: 'web',
    searchQuery: 'open source games',
  });

  assert.deepEqual(resolveBrowserDestination('minecraft', undefined, 'Bing'), {
    url: 'https://www.bing.com/search?q=minecraft',
    title: 'minecraft - Bing',
    type: 'web',
    searchQuery: 'minecraft',
  });

  // Default search engine is Google
  assert.deepEqual(resolveBrowserDestination('windows 11 features'), {
    url: 'https://www.google.com/search?q=windows%2011%20features',
    title: 'windows 11 features - Google Search',
    type: 'web',
    searchQuery: 'windows 11 features',
  });

  assert.deepEqual(resolveBrowserDestination('chrome://net-internals'), {
    url: 'chrome://version',
    title: 'Network Internals',
    type: 'internal',
    searchQuery: undefined,
  });
});

test('TAB_GROUP_COLORS defines all 8 Chrome tab group colors with valid hex metadata', () => {
  const expectedColors: TabGroupColor[] = [
    'blue',
    'red',
    'yellow',
    'green',
    'pink',
    'purple',
    'cyan',
    'grey',
  ];
  assert.deepEqual(Object.keys(TAB_GROUP_COLORS).sort(), [...expectedColors].sort());
  for (const key of expectedColors) {
    const entry = TAB_GROUP_COLORS[key];
    assert.ok(entry.label.length > 0);
    assert.match(entry.hex, /^#[0-9a-f]{6}$/i);
    assert.match(entry.pillBgLight, /^#[0-9a-f]{6}$/i);
    assert.match(entry.pillBgDark, /^#[0-9a-f]{6}$/i);
  }
});

test('getWifiVisualState prioritizes airplane mode and maps wifi enabled flag cleanly', () => {
  assert.equal(getWifiVisualState(true, false), 'connected');
  assert.equal(getWifiVisualState(false, false), 'disconnected');
  assert.equal(getWifiVisualState(true, true), 'airplane');
  assert.equal(getWifiVisualState(false, true), 'airplane');
});

test('unwrapLinwizeProxyUrl & getCanonicalOmniboxUrl unwrap Linwize proxy routes cleanly', () => {
  assert.equal(
    unwrapLinwizeProxyUrl('/proxy/https/www.youtube.com/watch?v=aqz-KE-bpKQ'),
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ'
  );
  assert.equal(
    unwrapLinwizeProxyUrl('http://localhost:3000/proxy/https/example.com/docs/intro?tab=1#top'),
    'https://example.com/docs/intro?tab=1#top'
  );
  assert.equal(
    unwrapLinwizeProxyUrl('/api/proxy?url=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FChrome'),
    'https://en.wikipedia.org/wiki/Chrome'
  );
  assert.equal(
    unwrapLinwizeProxyUrl('https://www.youtube.com/?linwize_feed=1'),
    'https://www.youtube.com/'
  );
  assert.equal(getCanonicalOmniboxUrl('chrome://newtab', 'home'), '');
  assert.equal(
    getCanonicalOmniboxUrl('/proxy/https/github.com/openai', 'web'),
    'https://github.com/openai'
  );
  assert.equal(
    resolveBrowserDestination('/proxy/https/example.com/hello')?.url,
    'https://example.com/hello'
  );
});

test('formatOmniboxFullDisplayParts matches canonical URL character-for-character so highlighting never shifts', () => {
  const urls = [
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    'https://example.com/',
    'http://neverssl.com/test?a=1#hash',
    'chrome://settings/help',
    'chrome://history',
  ];
  for (const url of urls) {
    const parts = formatOmniboxFullDisplayParts(url);
    assert.equal(
      `${parts.scheme}${parts.host}${parts.rest}`,
      url,
      `Overlay text must match input URL 1:1 for ${url}`
    );
  }
  const proxiedParts = formatOmniboxFullDisplayParts(
    'http://localhost:3000/proxy/https/www.youtube.com/shorts/abc123'
  );
  assert.equal(
    `${proxiedParts.scheme}${proxiedParts.host}${proxiedParts.rest}`,
    'https://www.youtube.com/shorts/abc123'
  );
});

test('detectSearchEngineQuery extracts engine, query, and page across all supported search engines', () => {
  assert.deepEqual(detectSearchEngineQuery('https://www.google.com/search?q=minecraft&start=20'), {
    engine: 'Google',
    query: 'minecraft',
    page: 3,
  });

  assert.deepEqual(
    detectSearchEngineQuery(
      'https://www.google.com/sorry/index?continue=https%3A%2F%2Fwww.google.com%2Fsearch%3Fq%3Dwindows%2B11%26start%3D10'
    ),
    {
      engine: 'Google',
      query: 'windows 11',
      page: 2,
    }
  );

  assert.deepEqual(detectSearchEngineQuery('https://duckduckgo.com/?q=open+source&s=10'), {
    engine: 'DuckDuckGo',
    query: 'open source',
    page: 2,
  });

  assert.deepEqual(detectSearchEngineQuery('https://www.bing.com/search?q=weather&first=11'), {
    engine: 'Bing',
    query: 'weather',
    page: 2,
  });

  assert.deepEqual(detectSearchEngineQuery('https://search.brave.com/search?q=chess&offset=1'), {
    engine: 'Brave',
    query: 'chess',
    page: 2,
  });

  assert.deepEqual(detectSearchEngineQuery('https://search.yahoo.com/search?p=nasa&b=21'), {
    engine: 'Yahoo',
    query: 'nasa',
    page: 3,
  });

  // Non-search URLs and Bing image sub-verticals should return null
  assert.equal(detectSearchEngineQuery('https://en.wikipedia.org/wiki/Minecraft'), null);
  assert.equal(detectSearchEngineQuery('https://www.bing.com/images/search?q=minecraft'), null);
  assert.equal(detectSearchEngineQuery('https://www.google.com/'), null);
});

test('isSearchEngineHomeUrl recognizes search engine homepages without queries', () => {
  assert.equal(isSearchEngineHomeUrl('https://www.google.com/'), 'Google');
  assert.equal(isSearchEngineHomeUrl('duckduckgo.com'), 'DuckDuckGo');
  assert.equal(isSearchEngineHomeUrl('https://www.bing.com'), 'Bing');
  assert.equal(isSearchEngineHomeUrl('https://search.brave.com/'), 'Brave');
  assert.equal(isSearchEngineHomeUrl('https://www.google.com/search?q=test'), null);
  assert.equal(isSearchEngineHomeUrl('https://example.com'), null);
});

test('plain keywords like code, 2048, and dino route to real web search rather than simulated internal pages', () => {
  assert.equal(resolveBrowserDestination('code')?.type, 'web');
  assert.equal(resolveBrowserDestination('2048')?.type, 'web');
  assert.equal(resolveBrowserDestination('dino')?.type, 'web');
  assert.equal(resolveBrowserDestination('https://vscode.dev')?.type, 'web');
});


test('plain keywords like code, 2048, and dino route to real web search rather than simulated internal pages', () => {
  assert.equal(resolveBrowserDestination('code')?.type, 'web');
  assert.equal(resolveBrowserDestination('2048')?.type, 'web');
  assert.equal(resolveBrowserDestination('dino')?.type, 'web');
  assert.equal(resolveBrowserDestination('https://vscode.dev')?.type, 'web');
});


