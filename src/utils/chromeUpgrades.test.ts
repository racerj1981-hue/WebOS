/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractOriginKey,
  getZoomForUrl,
  setZoomForUrl,
  stepZoomForUrl,
  resetZoomForUrl,
  getSitePermissions,
  updateSitePermissions,
  resetSitePermissions,
  sanitizePersistedProfile,
  generateStrongPassword,
  buildPrintableDocumentHtml,
  DEFAULT_PRINT_OPTIONS,
  encodeQrMatrix,
  buildQrSvgString,
  extractCleanReaderContent,
} from './chromeUpgrades';
import { resolveBrowserDestination } from './browserNavigation';

test('per-origin zoom isolates websites independently and clamps bounds', () => {
  let zoomMap: Record<string, number> = {};
  assert.equal(getZoomForUrl(zoomMap, 'https://en.wikipedia.org/wiki/Chrome'), 100);

  const stepped = stepZoomForUrl(zoomMap, 'https://en.wikipedia.org/wiki/Chrome', 1);
  zoomMap = stepped.nextMap;
  assert.equal(stepped.nextZoom, 110);
  assert.equal(getZoomForUrl(zoomMap, 'https://en.wikipedia.org/wiki/Firefox'), 110);
  assert.equal(getZoomForUrl(zoomMap, 'https://www.google.com'), 100);

  zoomMap = setZoomForUrl(zoomMap, 'https://github.com/openai', 260);
  assert.equal(getZoomForUrl(zoomMap, 'https://github.com/openai'), 200);

  zoomMap = resetZoomForUrl(zoomMap, 'https://en.wikipedia.org/wiki/Chrome');
  assert.equal(getZoomForUrl(zoomMap, 'https://en.wikipedia.org/wiki/Chrome'), 100);
  assert.equal(zoomMap['en.wikipedia.org'], undefined);
});

test('per-site permissions store overrides and clean up defaults', () => {
  let perms = {};
  assert.deepEqual(getSitePermissions(perms, 'https://poki.com'), {
    sound: 'allow',
    popups: 'block',
    shield: 'on',
    forceDark: 'default',
  });

  perms = updateSitePermissions(perms, 'https://www.poki.com/en/g/subway', {
    sound: 'mute',
    forceDark: 'on',
  });
  assert.equal(extractOriginKey('https://www.poki.com/en/g/subway'), 'poki.com');
  assert.equal(getSitePermissions(perms, 'https://poki.com').sound, 'mute');
  assert.equal(getSitePermissions(perms, 'https://poki.com').forceDark, 'on');

  perms = resetSitePermissions(perms, 'https://poki.com');
  assert.equal(getSitePermissions(perms, 'https://poki.com').sound, 'allow');
});

test('sanitizePersistedProfile filters malformed storage safely', () => {
  const clean = sanitizePersistedProfile({
    startupMode: 'continue',
    searchEngine: 'DuckDuckGo',
    showBookmarksBar: false,
    zoomByOrigin: { 'github.com': 125, 'bad.com': 100, 'oops': 'nan' },
    sitePermissions: { 'poki.com': { sound: 'mute', popups: 'invalid', shield: 'off', forceDark: 'on' } },
    historyLog: [
      { id: '1', title: 'Wiki', url: 'https://en.wikipedia.org', time: '10:00 AM' },
      { invalid: true },
    ],
    flags: { 'smooth-scrolling': 'Disabled', 'bogus': 'Hacked' },
  });

  assert.equal(clean.startupMode, 'continue');
  assert.equal(clean.searchEngine, 'DuckDuckGo');
  assert.equal(clean.showBookmarksBar, false);
  assert.deepEqual(clean.zoomByOrigin, { 'github.com': 125 });
  assert.equal(clean.sitePermissions?.['poki.com'].popups, 'block');
  assert.equal(clean.sitePermissions?.['poki.com'].sound, 'mute');
  assert.equal(clean.historyLog?.length, 1);
  assert.equal(clean.flags?.['smooth-scrolling'], 'Disabled');
  assert.equal(clean.flags?.['bogus'], undefined);
});

test('generateStrongPassword always includes all character classes', () => {
  const pw = generateStrongPassword(18);
  assert.equal(pw.length, 18);
  assert.match(pw, /[A-Z]/);
  assert.match(pw, /[a-z]/);
  assert.match(pw, /[0-9]/);
  assert.match(pw, /[!@#$%&*?_-]/);
});

test('buildPrintableDocumentHtml escapes HTML and applies print options', () => {
  const html = buildPrintableDocumentHtml(
    {
      title: 'Test <script>alert(1)</script>',
      url: 'https://example.com/?a=1&b=2',
      bodyText: 'Hello <b>world</b>',
    },
    {
      ...DEFAULT_PRINT_OPTIONS,
      layout: 'landscape',
      color: 'bw',
      scale: 120,
      headersFooters: true,
    }
  );
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('size: A4 landscape'));
  assert.ok(html.includes('grayscale(100%)'));
  assert.ok(html.includes('zoom: 120%'));
});

test('encodeQrMatrix creates a valid square QR matrix with finder patterns', () => {
  const matrix = encodeQrMatrix('https://example.com');
  assert.equal(matrix.length, 25); // Version 2 (25x25) for 19-byte URL + header
  assert.equal(matrix[0].length, 25);
  // Top-left 7x7 finder corners must be dark
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[0][6], true);
  assert.equal(matrix[6][0], true);
  assert.equal(matrix[3][3], true);
  // Separator ring outside finder must be light
  assert.equal(matrix[0][7], false);
  assert.equal(matrix[7][0], false);

  const svg = buildQrSvgString('https://example.com');
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<rect '));
});

test('resolveBrowserDestination handles new chrome:// internal URLs', () => {
  const pw = resolveBrowserDestination('chrome://passwords');
  assert.equal(pw?.url, 'chrome://passwords');
  assert.equal(pw?.type, 'internal');

  const ver = resolveBrowserDestination('chrome://version');
  assert.equal(ver?.url, 'chrome://version');
  assert.equal(ver?.type, 'internal');

  const urls = resolveBrowserDestination('chrome://urls');
  assert.equal(urls?.url, 'chrome://urls');
  assert.equal(urls?.type, 'internal');

  const src = resolveBrowserDestination('view-source:https://example.com');
  assert.equal(src?.url, 'view-source:https://example.com');
  assert.equal(src?.type, 'web');
});

test('extractCleanReaderContent strips Wikipedia navbars/infoboxes and extracts clean article prose', () => {
  const sampleWiki = `<!DOCTYPE html><html><head><title>Google Chrome - Wikipedia</title></head><body>
    <header><nav><ul><li>Jump to content</li><li>Current events</li><li>Random article</li></ul></nav></header>
    <div id="mw-content-text">
      <table class="infobox"><tr><td><table><tr><td>Nested infobox noise</td></tr></table></td></tr></table>
      <ul><li>Short nav</li></ul>
      <p><b>Google Chrome</b> is a cross-platform web browser developed by Google.<sup>[1]</sup> It was first released in 2008 for Microsoft Windows.</p>
      <h2>History<span class="mw-editsection">[edit]</span></h2>
      <p>Google CEO Eric Schmidt initially opposed the development of an independent web browser for six years before approving the Chromium project.</p>
      <a href="/wiki/Chromium_(web_browser)">Chromium</a>
    </div>
    <div id="catlinks"><p>Categories footer noise that should not appear in article body.</p></div>
  </body></html>`;

  const res = extractCleanReaderContent(sampleWiki, 'https://en.wikipedia.org/wiki/Google_Chrome');
  assert.equal(res.title, 'Google Chrome - Wikipedia');
  assert.ok(res.blocks.length >= 3);
  assert.equal(res.blocks[0].type, 'p');
  assert.match(res.blocks[0].text, /^Google Chrome is a cross-platform web browser/);
  assert.ok(!res.blocks[0].text.includes('[1]'));
  assert.equal(res.blocks[1].type, 'h2');
  assert.equal(res.blocks[1].text, 'History');
  assert.ok(!res.blocks.some((b) => b.text.includes('Jump to content') || b.text.includes('Current events') || b.text.includes('Nested infobox')));
  assert.ok(!res.blocks.some((b) => b.text.includes('Categories footer noise')));
  assert.equal(res.links[0].url, 'https://en.wikipedia.org/wiki/Chromium_(web_browser)');
});
