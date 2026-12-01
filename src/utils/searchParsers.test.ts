/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAdOrTrackerSearchUrl,
  isBotChallengePage,
  parseBingSearchResults,
} from './searchParsers';

test('isAdOrTrackerSearchUrl rejects DuckDuckGo y.js and Bing aclick ad redirects', () => {
  assert.equal(
    isAdOrTrackerSearchUrl(
      'https://duckduckgo.com/y.js?ad_domain=playgama.com&ad_provider=bingv7aa&u3=https%3A%2F%2Fwww.bing.com%2Faclick'
    ),
    true
  );
  assert.equal(
    isAdOrTrackerSearchUrl('https://www.bing.com/aclick?ld=abc123&u=https%3A%2F%2Fexample.com'),
    true
  );
  assert.equal(
    isAdOrTrackerSearchUrl('https://www.googleadservices.com/pagead/aclk?sa=L'),
    true
  );
  assert.equal(
    isAdOrTrackerSearchUrl('https://ad.doubleclick.net/ddm/clk/12345'),
    true
  );
  assert.equal(isAdOrTrackerSearchUrl(''), true);
});

test('isAdOrTrackerSearchUrl allows real organic website URLs', () => {
  assert.equal(isAdOrTrackerSearchUrl('https://www.roblox.com/'), false);
  assert.equal(isAdOrTrackerSearchUrl('https://www.minecraft.net/en-us'), false);
  assert.equal(isAdOrTrackerSearchUrl('https://www.espn.com/nba/'), false);
  assert.equal(isAdOrTrackerSearchUrl('https://www.reddit.com/r/Minecraft/'), false);
  assert.equal(isAdOrTrackerSearchUrl('https://en.wikipedia.org/wiki/Roblox'), false);
});

test('isBotChallengePage detects ESPN HTTP 202 AWS WAF, Reddit 403 security block, and Cloudflare challenges', () => {
  // ESPN HTTP 202 AWS WAF tiny HTML challenge
  assert.equal(
    isBotChallengePage(
      202,
      '<!DOCTYPE html><html lang="en"><head><script>window.gokuProps={};</script></head><body></body></html>'
    ),
    true
  );
  // Reddit 190KB CSS + network security block message
  assert.equal(
    isBotChallengePage(
      403,
      '<body class=theme-beta><style>' +
        'a{color:red}'.repeat(15000) +
        "</style><div>You've been blocked by network security. To continue, log in to your Reddit account</div></body>"
    ),
    true
  );
  // Cloudflare challenge
  assert.equal(
    isBotChallengePage(403, '<html><head><title>Just a moment...</title></head><body>__cf_chl_opt</body></html>'),
    true
  );
  // Normal 200 OK full website HTML should NOT trigger bot challenge
  assert.equal(
    isBotChallengePage(200, '<!DOCTYPE html><html><body><main><h1>Welcome to Roblox</h1><p>Millions of games.</p></main></body></html>'),
    false
  );
});

test('parseBingSearchResults skips ad redirects and keeps organic results', () => {
  const sampleHtml = `
    <li class="b_algo">
      <h2><a href="https://www.bing.com/aclick?ld=xyz">Sponsored Ad</a></h2>
      <div class="b_caption"><p>Ad text</p></div>
    </li>
    <li class="b_algo">
      <h2><a href="https://www.roblox.com/">Roblox</a></h2>
      <div class="b_caption"><p>Play free online games on Roblox.</p></div>
    </li>
  `;
  const parsed = parseBingSearchResults(sampleHtml, 10);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].url, 'https://www.roblox.com/');
  assert.equal(parsed[0].title, 'Roblox');
});
