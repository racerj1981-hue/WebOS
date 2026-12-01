/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createChromeProfile,
  getProfileStorageKey,
  isValidTranslateLang,
  parseOmniboxScope,
  evaluateUnitConversion,
  parseOmniboxColorPreview,
  exportBookmarksToNetscapeHtml,
  importBookmarksFromNetscapeHtml,
  isSafeBookmarkUrl,
  estimateTabMemoryMb,
} from './chromeAdvanced';

test('Chrome profiles create safe storage keys and metadata', () => {
  const prof = createChromeProfile('School Projects', 'emerald');
  assert.equal(prof.name, 'School Projects');
  assert.equal(prof.initial, 'S');
  assert.equal(prof.themeId, 'emerald');
  assert.equal(getProfileStorageKey('default'), 'win11_chrome_profile_v2');
  assert.equal(getProfileStorageKey('work'), 'win11_chrome_profile_v2_work');
  assert.equal(getProfileStorageKey('../evil!!'), 'win11_chrome_profile_v2_evil');
});

test('Translate language validation allows supported ISO codes and blocks arbitrary values', () => {
  assert.equal(isValidTranslateLang('es'), true);
  assert.equal(isValidTranslateLang('ja'), true);
  assert.equal(isValidTranslateLang('zh-CN'), true);
  assert.equal(isValidTranslateLang('xx-fake'), false);
  assert.equal(isValidTranslateLang('en&sl=auto'), false);
});

test('parseOmniboxScope recognizes @tabs, @bookmarks, and @history scopes', () => {
  assert.deepEqual(parseOmniboxScope('@tabs wiki'), {
    scope: 'tabs',
    label: 'Search Tabs',
    query: 'wiki',
  });
  assert.deepEqual(parseOmniboxScope('@bookmarks'), {
    scope: 'bookmarks',
    label: 'Search Bookmarks',
    query: '',
  });
  assert.deepEqual(parseOmniboxScope('@history youtube music'), {
    scope: 'history',
    label: 'Search History',
    query: 'youtube music',
  });
  assert.equal(parseOmniboxScope('hello world'), null);
});

test('evaluateUnitConversion converts length, temperature, mass, data, and speed accurately', () => {
  const kmToMi = evaluateUnitConversion('100 km to miles');
  assert.equal(kmToMi?.formatted, '62.14 miles');

  const fToC = evaluateUnitConversion('68 f to c');
  assert.equal(fToC?.formatted, '20 °C');

  const gbToMb = evaluateUnitConversion('2 gb in mb');
  assert.equal(gbToMb?.formatted, '2048 MB');

  const kgToLb = evaluateUnitConversion('10 kg to lb');
  assert.equal(kgToLb?.formatted, '22.05 lb');

  assert.equal(evaluateUnitConversion('hello world'), null);
});

test('parseOmniboxColorPreview parses 3-digit and 6-digit hex colors', () => {
  assert.deepEqual(parseOmniboxColorPreview('#1a73e8'), {
    hex: '#1a73e8',
    rgb: 'rgb(26, 115, 232)',
  });
  assert.deepEqual(parseOmniboxColorPreview('#f0a'), {
    hex: '#ff00aa',
    rgb: 'rgb(255, 0, 170)',
  });
  assert.equal(parseOmniboxColorPreview('#zzzzzz'), null);
});

test('Netscape bookmark HTML export and import round-trip safely and reject javascript: URLs', () => {
  const html = exportBookmarksToNetscapeHtml([
    { id: '1', name: 'Wikipedia & Docs', url: 'https://en.wikipedia.org', icon: '' },
    { id: '2', name: 'Bad XSS', url: 'javascript:alert(1)', icon: '' },
    { id: '3', name: 'Chrome Settings', url: 'chrome://settings', icon: '' },
  ]);

  assert.ok(html.includes('NETSCAPE-Bookmark-file-1'));
  assert.ok(!html.includes('javascript:alert(1)'));
  assert.ok(html.includes('Wikipedia &amp; Docs'));

  const reimported = importBookmarksFromNetscapeHtml(
    html + '<DT><A HREF="javascript:evil()">Evil</A><DT><A HREF="https://github.com">GitHub</A>'
  );
  assert.equal(reimported.length, 3);
  assert.equal(reimported[0].name, 'Wikipedia & Docs');
  assert.equal(reimported[0].url, 'https://en.wikipedia.org');
  assert.equal(reimported[1].url, 'chrome://settings');
  assert.equal(reimported[2].url, 'https://github.com');
  assert.equal(isSafeBookmarkUrl('data:text/html,<script>'), false);
});

test('estimateTabMemoryMb returns 0 for sleeping tabs and realistic values for active tabs', () => {
  assert.equal(estimateTabMemoryMb({ url: 'https://youtube.com', type: 'web', isAudible: true }, true), 0);
  assert.ok(estimateTabMemoryMb({ url: 'https://youtube.com', type: 'web', isAudible: true }, false) > 120);
  assert.equal(estimateTabMemoryMb({ url: 'https://www.google.com', type: 'home' }, false), 38);
});
