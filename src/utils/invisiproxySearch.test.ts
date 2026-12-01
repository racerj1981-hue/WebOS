/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  sanitizeSearchQuery,
  normalizeSearchPage,
  normalizeSearchEngine,
  isSafeSearchResultUrl,
  getExternalEngineUrl,
  rankAndDedupeSearchResults,
  renderInvisiSearchPage,
} from './invisiproxySearch';

test('sanitizeSearchQuery trims, collapses whitespace, removes control chars, and caps length', () => {
  assert.equal(sanitizeSearchQuery('  cats \n\t  dogs  '), 'cats dogs');
  assert.equal(sanitizeSearchQuery(null), '');
  assert.equal(sanitizeSearchQuery('a'.repeat(400)).length, 250);
});

test('normalizeSearchPage clamps invalid and out-of-range page numbers', () => {
  assert.equal(normalizeSearchPage(undefined), 1);
  assert.equal(normalizeSearchPage('-3'), 1);
  assert.equal(normalizeSearchPage('abc'), 1);
  assert.equal(normalizeSearchPage('3'), 3);
  assert.equal(normalizeSearchPage('99'), 10);
});

test('normalizeSearchEngine validates against known engines and falls back to InvisiSearch', () => {
  assert.equal(normalizeSearchEngine('bing'), 'Bing');
  assert.equal(normalizeSearchEngine('DuckDuckGo'), 'DuckDuckGo');
  assert.equal(normalizeSearchEngine('unknown-engine'), 'InvisiSearch');
  assert.equal(normalizeSearchEngine(undefined), 'InvisiSearch');
});

test('isSafeSearchResultUrl permits public http/https URLs and blocks unsafe schemes and private hosts', () => {
  assert.equal(isSafeSearchResultUrl('https://en.wikipedia.org/wiki/Cat'), true);
  assert.equal(isSafeSearchResultUrl('http://example.com/test?q=1'), true);

  // Blocked schemes
  assert.equal(isSafeSearchResultUrl('javascript:alert(1)'), false);
  assert.equal(isSafeSearchResultUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeSearchResultUrl('file:///etc/passwd'), false);

  // Blocked private / loopback / metadata hosts
  assert.equal(isSafeSearchResultUrl('http://localhost:3000/secret'), false);
  assert.equal(isSafeSearchResultUrl('http://127.0.0.1:8787/'), false);
  assert.equal(isSafeSearchResultUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeSearchResultUrl('http://10.0.0.1/admin'), false);
  assert.equal(isSafeSearchResultUrl('http://192.168.1.1/'), false);
  assert.equal(isSafeSearchResultUrl('http://172.16.0.5/'), false);
  assert.equal(isSafeSearchResultUrl('http://service.internal/api'), false);
  assert.equal(isSafeSearchResultUrl('https://user:pass@example.com/'), false);
});

test('rankAndDedupeSearchResults deduplicates, filters unsafe/ad URLs, and respects preferred engine', () => {
  const ranked = rankAndDedupeSearchResults(
    [
      {
        title: 'Cat - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Cat',
        displayUrl: 'en.wikipedia.org/wiki/Cat',
        snippet: 'Wiki summary',
        source: 'Wikipedia',
      },
      {
        title: 'XSS attempt',
        url: 'javascript:alert(1)',
        displayUrl: 'evil',
        snippet: 'bad',
        source: 'DuckDuckGo',
      },
      {
        title: 'Cat Britannica',
        url: 'https://www.britannica.com/animal/cat',
        displayUrl: 'britannica.com/animal/cat',
        snippet: 'Britannica entry',
        source: 'Bing',
      },
      {
        title: 'Duplicate Britannica',
        url: 'https://britannica.com/animal/cat/',
        displayUrl: 'britannica.com/animal/cat',
        snippet: 'Duplicate',
        source: 'DuckDuckGo',
      },
    ],
    'Bing',
    10
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].source, 'Bing');
  assert.equal(ranked[0].url, 'https://www.britannica.com/animal/cat');
  assert.equal(ranked[1].url, 'https://en.wikipedia.org/wiki/Cat');
});

test('renderInvisiSearchPage escapes untrusted query, titles, snippets, and strips unsafe links', () => {
  const html = renderInvisiSearchPage({
    query: 'cats"><script>alert(1)</script>',
    page: 1,
    engine: 'Bing',
    elapsedMs: 420,
    results: [
      {
        title: '<b>Cat</b> <img src=x onerror=alert(1)>',
        url: 'https://en.wikipedia.org/wiki/Cat?a=1&b=2',
        displayUrl: 'en.wikipedia.org/wiki/Cat',
        snippet: 'Snippet with "quotes" & <script>evil()</script>',
        source: 'Bing',
      },
      {
        title: 'Blocked link',
        url: 'javascript:alert(99)',
        displayUrl: 'evil',
        snippet: 'Should not appear',
        source: 'Bing',
      },
    ],
  });

  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.equal(html.includes('<img src=x onerror=alert(1)>'), false);
  assert.equal(html.includes('javascript:alert(99)'), false);
  assert.equal(html.includes('Blocked link'), false);
  assert.equal(html.includes(escapeHtml('<b>Cat</b> <img src=x onerror=alert(1)>')), true);
  assert.equal(html.includes('data-target-url="https://en.wikipedia.org/wiki/Cat?a=1&amp;b=2"'), true);
  assert.equal(html.includes('Open directly on Bing via Proxy'), true);
});

test('getExternalEngineUrl returns encoded engine URLs and null for InvisiSearch or empty query', () => {
  assert.equal(getExternalEngineUrl('InvisiSearch', 'cats'), null);
  assert.equal(getExternalEngineUrl('Bing', '   '), null);
  assert.deepEqual(getExternalEngineUrl('DuckDuckGo', 'solar system'), {
    label: 'DuckDuckGo',
    url: 'https://duckduckgo.com/?q=solar%20system',
  });
});
