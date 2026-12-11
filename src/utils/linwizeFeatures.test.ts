/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DESKTOP_CHROME_UA,
  getClientHintHeadersForUserAgent,
  isBlockedAdOrTrackerUrl,
  resolveLinwizeUserAgent,
  evaluateOmniboxBangOrMath,
  safeEvaluateMathExpression,
  computeLiveTabIdsToKeepMounted,
  toLinwizeWsProxyUrl,
} from './linwizeFeatures';

test('isBlockedAdOrTrackerUrl blocks ad and tracker networks cleanly', () => {
  assert.equal(isBlockedAdOrTrackerUrl('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://stats.g.doubleclick.net/g/collect'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://www.google-analytics.com/g/collect?v=2'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://cdn.taboola.com/libtrc/impl.js'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://connect.facebook.net/en_US/fbevents.js'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://scripts.simpleanalyticscdn.com/latest.js'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://secure-us.imrworldwide.com/cgi-bin/m?ci=bbc'), true);
  assert.equal(isBlockedAdOrTrackerUrl('https://ads.example.com/banner.js'), true);
});

test('isBlockedAdOrTrackerUrl never blocks YouTube media, Roblox/gaming CDNs, fonts, or legitimate sites', () => {
  assert.equal(isBlockedAdOrTrackerUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://rr3---sn-a5mekn6z.googlevideo.com/videoplayback?id=1'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://www.roblox.com/home'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://metrics.roblox.com/v1/report'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://js.rbxcdn.com/bundle.js'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://gateway.discord.gg/?v=10'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://github.com/facebook/react'), false);
  assert.equal(isBlockedAdOrTrackerUrl('https://fonts.gstatic.com/s/roboto/v30/font.woff2'), false);
});

test('resolveLinwizeUserAgent returns distinct real User-Agent strings for each preset', () => {
  const desktop = resolveLinwizeUserAgent('chrome-desktop');
  const edge = resolveLinwizeUserAgent('edge-win11');
  const iphone = resolveLinwizeUserAgent('iphone-safari');
  const android = resolveLinwizeUserAgent('android-chrome');
  const firefox = resolveLinwizeUserAgent('firefox-desktop');

  assert.equal(desktop, DEFAULT_DESKTOP_CHROME_UA);
  assert.ok(desktop.includes('Windows NT 10.0') && desktop.includes('Chrome/134'));
  assert.ok(edge.includes('Windows NT 10.0') && edge.includes('Edg/134'));
  assert.ok(iphone.includes('iPhone') && iphone.includes('Safari/604.1'));
  assert.ok(android.includes('Android 14') && android.includes('Mobile'));
  assert.ok(firefox.includes('Firefox/132'));
  assert.equal(resolveLinwizeUserAgent('unknown-preset'), desktop);

  const chromeHints = getClientHintHeadersForUserAgent(desktop);
  assert.equal(chromeHints['Sec-CH-UA'], '"Chromium";v="134", "Not:A-Brand";v="24", "Google Chrome";v="134"');
  assert.equal(chromeHints['Sec-CH-UA-Mobile'], '?0');
  assert.equal(chromeHints['Sec-CH-UA-Platform'], '"Windows"');

  const edgeHints = getClientHintHeadersForUserAgent(edge);
  assert.ok(edgeHints['Sec-CH-UA'].includes('Microsoft Edge'));

  const androidHints = getClientHintHeadersForUserAgent(android);
  assert.equal(androidHints['Sec-CH-UA-Mobile'], '?1');
  assert.equal(androidHints['Sec-CH-UA-Platform'], '"Android"');

  assert.deepEqual(getClientHintHeadersForUserAgent(firefox), {});
  assert.deepEqual(getClientHintHeadersForUserAgent(iphone), {});
});

test('evaluateOmniboxBangOrMath resolves !yt, !w, !gh, !r, r/sub, and safe inline math', () => {
  const yt = evaluateOmniboxBangOrMath('!yt lofi hip hop');
  assert.equal(yt?.kind, 'bang');
  assert.equal(yt?.kind === 'bang' ? yt.url : '', 'https://www.youtube.com/results?search_query=lofi%20hip%20hop');

  const wiki = evaluateOmniboxBangOrMath('!w Quantum computing');
  assert.equal(wiki?.kind, 'bang');
  assert.equal(wiki?.kind === 'bang' ? wiki.url : '', 'https://en.wikipedia.org/wiki/Quantum_computing');

  const gh = evaluateOmniboxBangOrMath('!gh vite react');
  assert.equal(gh?.kind, 'bang');
  assert.equal(gh?.kind === 'bang' ? gh.url : '', 'https://github.com/search?q=vite%20react');

  const sub = evaluateOmniboxBangOrMath('r/Minecraft');
  assert.equal(sub?.kind, 'bang');
  assert.equal(sub?.kind === 'bang' ? sub.url : '', 'https://www.reddit.com/r/Minecraft/');

  const math1 = evaluateOmniboxBangOrMath('128 * 64');
  assert.equal(math1?.kind, 'math');
  assert.equal(math1?.kind === 'math' ? math1.formatted : '', '8,192');

  const math2 = evaluateOmniboxBangOrMath('(10 + 5) * 2^3');
  assert.equal(math2?.kind, 'math');
  assert.equal(math2?.kind === 'math' ? math2.value : 0, 120);

  const math3 = evaluateOmniboxBangOrMath('15% of 240');
  assert.equal(math3?.kind, 'math');
  assert.equal(math3?.kind === 'math' ? math3.value : 0, 36);

  assert.equal(safeEvaluateMathExpression('sqrt(144) + 8'), 20);
  assert.equal(safeEvaluateMathExpression('2048'), null); // plain number should not hijack omnibox
  assert.equal(safeEvaluateMathExpression('10 / 0'), null); // division by zero guarded
});

test('computeLiveTabIdsToKeepMounted preserves active, split, pinned, and MRU tabs within memory budget', () => {
  const tabs = [
    { id: 't1', type: 'web', isPinned: true },
    { id: 't2', type: 'web' },
    { id: 't3', type: 'web' },
    { id: 't4', type: 'web' },
    { id: 't5', type: 'home' },
    { id: 't6', type: 'web' },
  ];
  const sleeping = new Set<string>(['t3']);
  const live = computeLiveTabIdsToKeepMounted(tabs, 't6', 't2', ['t6', 't4', 't3', 't2'], sleeping, 4);

  assert.equal(live.has('t6'), true); // active
  assert.equal(live.has('t2'), true); // split
  assert.equal(live.has('t1'), true); // pinned
  assert.equal(live.has('t4'), true); // MRU
  assert.equal(live.has('t3'), false); // explicitly sleeping
  assert.equal(live.has('t5'), false); // not a web tab
  assert.equal(live.size, 4);
});

test('toLinwizeWsProxyUrl and !rbx/!tw bangs route WebSockets and gaming queries cleanly', () => {
  assert.equal(
    toLinwizeWsProxyUrl('wss://realtime-signalr.roblox.com/userhub?id=1', 'https://www.roblox.com/home', 'http://localhost:3000'),
    'ws://localhost:3000/ws-proxy/wss/realtime-signalr.roblox.com/userhub?id=1'
  );
  assert.equal(
    toLinwizeWsProxyUrl('/socket?v=10', 'https://discord.com/channels/@me', 'https://example.run.app'),
    'wss://example.run.app/ws-proxy/wss/discord.com/socket?v=10'
  );
  assert.equal(
    toLinwizeWsProxyUrl('ws://localhost:3000/ws-proxy/wss/gateway.discord.gg/', 'https://discord.com', 'http://localhost:3000'),
    'ws://localhost:3000/ws-proxy/wss/gateway.discord.gg/'
  );

  const rbx = evaluateOmniboxBangOrMath('!rbx brookhaven');
  assert.equal(rbx?.kind, 'bang');
  assert.equal(rbx?.kind === 'bang' ? rbx.url : '', 'https://www.roblox.com/discover/?Keyword=brookhaven');

  const tw = evaluateOmniboxBangOrMath('!tw minecraft');
  assert.equal(tw?.kind, 'bang');
  assert.equal(tw?.kind === 'bang' ? tw.url : '', 'https://www.twitch.tv/search?term=minecraft');
});
