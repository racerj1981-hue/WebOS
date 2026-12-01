import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isInvisiProxyPath,
  shouldRedirectInvisiProxyRoot,
  buildUpstreamHttpHeaders,
  buildDownstreamResponseHeaders,
  buildRawUpgradeRequest,
} from './invisiproxyBridge.ts';
import { migrateTaskbarPinsWithInvisiProxy } from './taskbarPins.ts';
import { migrateStartPinsWithInvisiProxy } from './startMenuPins.ts';
import { reconcileSavedShortcutPositions } from './desktopLayout.ts';
import { DEFAULT_DESKTOP_SHORTCUTS } from './constants.ts';
import {
  isScramjetErrorSignals,
  parseOpenHashUrl,
  toServerRelayProxyUrl,
  unwrapServerRelayProxyUrl,
} from '../../invisiproxy-lts/src/browser/frame-url.ts';

test('isInvisiProxyPath matches /invisiproxy mount and subpaths only', () => {
  assert.equal(isInvisiProxyPath('/invisiproxy'), true);
  assert.equal(isInvisiProxyPath('/invisiproxy/'), true);
  assert.equal(isInvisiProxyPath('/invisiproxy/wisp/'), true);
  assert.equal(isInvisiProxyPath('/invisiproxy/scram/scramjet.all.js?v=1'), true);
  assert.equal(isInvisiProxyPath('/invisiproxy?tab=1'), true);

  assert.equal(isInvisiProxyPath('/'), false);
  assert.equal(isInvisiProxyPath('/proxy/https/youtube.com/'), false);
  assert.equal(isInvisiProxyPath('/invisiproxy-other/foo'), false);
  assert.equal(isInvisiProxyPath('/assets/invisiproxy-icon.png'), false);
  assert.equal(isInvisiProxyPath(''), false);
});

test('shouldRedirectInvisiProxyRoot redirects bare /invisiproxy to trailing slash', () => {
  assert.equal(shouldRedirectInvisiProxyRoot('/invisiproxy'), '/invisiproxy/');
  assert.equal(shouldRedirectInvisiProxyRoot('/invisiproxy?x=1'), '/invisiproxy/?x=1');
  assert.equal(shouldRedirectInvisiProxyRoot('/invisiproxy/'), null);
  assert.equal(shouldRedirectInvisiProxyRoot('/invisiproxy/apps'), null);
  assert.equal(shouldRedirectInvisiProxyRoot('/'), null);
});

test('buildUpstreamHttpHeaders preserves Host, Origin, and Cookie while stripping hop-by-hop connection headers', () => {
  const headers = buildUpstreamHttpHeaders({
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    cookie: 'session=abc',
    connection: 'keep-alive',
    'keep-alive': 'timeout=5',
    'accept-encoding': 'gzip, br',
  });

  assert.equal(headers.host, 'localhost:3000');
  assert.equal(headers.origin, 'http://localhost:3000');
  assert.equal(headers.cookie, 'session=abc');
  assert.equal(headers['accept-encoding'], 'gzip, br');
  assert.equal('connection' in headers, false);
  assert.equal('keep-alive' in headers, false);
});

test('buildRawUpgradeRequest preserves verbatim HTTP/1.1 WebSocket headers and normalizes Host from X-Forwarded-Host', () => {
  const raw = buildRawUpgradeRequest('GET', '/invisiproxy/wisp/', [
    'Host',
    '127.0.0.1:3000',
    'X-Forwarded-Host',
    'example-preview.run.app, proxy.internal',
    'Origin',
    'https://example-preview.run.app',
    'Upgrade',
    'websocket',
    'Connection',
    'Upgrade',
    'Sec-WebSocket-Key',
    'dGhlIHNhbXBsZSBub25jZQ==',
    'Sec-WebSocket-Version',
    '13',
  ]);

  assert.ok(raw.startsWith('GET /invisiproxy/wisp/ HTTP/1.1\r\n'));
  assert.ok(raw.includes('Host: example-preview.run.app\r\n'));
  assert.ok(raw.includes('Origin: https://example-preview.run.app\r\n'));
  assert.ok(raw.includes('Upgrade: websocket\r\n'));
  assert.ok(raw.endsWith('\r\n\r\n'));
});

test('buildRawUpgradeRequest normalizes Host from RFC 7239 Forwarded header', () => {
  const raw = buildRawUpgradeRequest('GET', '/invisiproxy/wisp/', [
    'Host',
    '127.0.0.1:3000',
    'Forwarded',
    'for=10.0.0.1;host="ais-dev-abc.us-west2.run.app";proto=https',
    'Origin',
    'https://ais-dev-abc.us-west2.run.app',
    'Upgrade',
    'websocket',
  ]);
  assert.ok(raw.includes('Host: ais-dev-abc.us-west2.run.app\r\n'));
});

test('buildRawUpgradeRequest normalizes loopback Host to trusted Cloud Run Origin when reverse proxy omits X-Forwarded-Host', () => {
  const raw = buildRawUpgradeRequest('GET', '/invisiproxy/wisp/', [
    'Host',
    '127.0.0.1:3000',
    'Origin',
    'https://ais-dev-ucjvapldbcsgocoxmg62i2-57183576837.us-west2.run.app',
    'Upgrade',
    'websocket',
  ]);
  assert.ok(
    raw.includes('Host: ais-dev-ucjvapldbcsgocoxmg62i2-57183576837.us-west2.run.app\r\n')
  );
});

test('buildRawUpgradeRequest does NOT normalize Host for untrusted external Origin', () => {
  const raw = buildRawUpgradeRequest('GET', '/invisiproxy/wisp/', [
    'Host',
    '127.0.0.1:3000',
    'Origin',
    'https://evil.example',
    'Upgrade',
    'websocket',
  ]);
  assert.ok(raw.includes('Host: 127.0.0.1:3000\r\n'));
  assert.equal(raw.includes('Host: evil.example\r\n'), false);
});

test('buildRawUpgradeRequest strips CRLF injection attempts from method, url, and header values', () => {
  const raw = buildRawUpgradeRequest('GET\r\nX-Injected: 1', '/invisiproxy/wisp/\r\nEvil: true', [
    'Host',
    '127.0.0.1:3000\r\nX-Smuggled: yes',
    'Bad Header Name',
    'ignored',
    'Upgrade',
    'websocket',
  ]);
  assert.equal(raw.includes('\r\nX-Injected:'), false);
  assert.equal(raw.includes('\r\nEvil:'), false);
  assert.equal(raw.includes('\r\nX-Smuggled:'), false);
  assert.equal(raw.includes('Bad Header Name'), false);
  assert.ok(raw.includes('Upgrade: websocket\r\n'));
});

test('buildDownstreamResponseHeaders strips iframe-blocking headers while preserving Service-Worker-Allowed and Set-Cookie', () => {
  const out = buildDownstreamResponseHeaders({
    'content-type': 'application/javascript',
    'service-worker-allowed': '/invisiproxy/',
    'set-cookie': ['a=1; Path=/invisiproxy/'],
    'x-frame-options': 'SAMEORIGIN',
    'cross-origin-resource-policy': 'same-origin',
    'cross-origin-opener-policy': 'same-origin',
    'origin-agent-cluster': '?1',
  });

  assert.equal(out['content-type'], 'application/javascript');
  assert.equal(out['service-worker-allowed'], '/invisiproxy/');
  assert.deepEqual(out['set-cookie'], ['a=1; Path=/invisiproxy/']);
  assert.equal('x-frame-options' in out, false);
  assert.equal('cross-origin-resource-policy' in out, false);
  assert.equal('cross-origin-opener-policy' in out, false);
  assert.equal('origin-agent-cluster' in out, false);
});

test('migrateTaskbarPinsWithInvisiProxy inserts invisiproxy once for returning users and respects later unpins', () => {
  const firstRun = migrateTaskbarPinsWithInvisiProxy(['browser', 'explorer', 'store'], false);
  assert.equal(firstRun.didMigrate, true);
  assert.deepEqual(firstRun.pins, ['browser', 'invisiproxy', 'explorer', 'store']);

  const afterUnpin = migrateTaskbarPinsWithInvisiProxy(['browser', 'explorer', 'store'], true);
  assert.equal(afterUnpin.didMigrate, false);
  assert.deepEqual(afterUnpin.pins, ['browser', 'explorer', 'store']);
});

test('migrateStartPinsWithInvisiProxy inserts InvisiProxy LTS once for returning users and respects later unpins', () => {
  const firstRun = migrateStartPinsWithInvisiProxy(['Google Chrome', 'File Explorer'], false);
  assert.equal(firstRun.didMigrate, true);
  assert.deepEqual(firstRun.names, ['Google Chrome', 'InvisiProxy LTS', 'File Explorer']);

  const afterUnpin = migrateStartPinsWithInvisiProxy(['Google Chrome', 'File Explorer'], true);
  assert.equal(afterUnpin.didMigrate, false);
  assert.deepEqual(afterUnpin.names, ['Google Chrome', 'File Explorer']);
});

test('reconcileSavedShortcutPositions places newly added sc-invisiproxy in a free slot with zero overlaps', () => {
  const legacySaved: Record<string, { x: number; y: number }> = {};
  const legacyShortcuts = DEFAULT_DESKTOP_SHORTCUTS.filter((sc) => sc.id !== 'sc-invisiproxy');
  legacyShortcuts.forEach((sc, idx) => {
    const col = Math.floor(idx / 6);
    const row = idx % 6;
    legacySaved[sc.id] = { x: 12 + col * 96, y: 12 + row * 100 };
  });

  const reconciled = reconcileSavedShortcutPositions(DEFAULT_DESKTOP_SHORTCUTS, legacySaved, 720, 'medium');
  assert.ok(reconciled['sc-invisiproxy'], 'sc-invisiproxy must receive a position');

  const seenCoords = new Set<string>();
  for (const sc of DEFAULT_DESKTOP_SHORTCUTS) {
    const pos = reconciled[sc.id];
    assert.ok(pos, `missing position for ${sc.id}`);
    const key = `${pos.x},${pos.y}`;
    assert.equal(seenCoords.has(key), false, `duplicate coordinate ${key} for ${sc.id}`);
    seenCoords.add(key);
  }
});

test('parseOpenHashUrl extracts valid web: http/https URLs from hash handoff and rejects unsafe inputs', () => {
  const searchUrl = 'http://localhost:3000/invisiproxy/search?engine=InvisiSearch&q=cats';
  const hash = `#open=${encodeURIComponent(`web:${searchUrl}`)}`;
  assert.equal(parseOpenHashUrl(hash), searchUrl);

  const wikiUrl = 'https://en.wikipedia.org/wiki/Cat#Behavior';
  assert.equal(parseOpenHashUrl(`#open=${encodeURIComponent(`web:${wikiUrl}`)}`), wikiUrl);

  assert.equal(parseOpenHashUrl(''), null);
  assert.equal(parseOpenHashUrl('#other=1'), null);
  assert.equal(parseOpenHashUrl(`#open=${encodeURIComponent('web:javascript:alert(1)')}`), null);
  assert.equal(parseOpenHashUrl(`#open=${encodeURIComponent('web:data:text/html,hi')}`), null);
  assert.equal(parseOpenHashUrl(`#open=${encodeURIComponent('https://example.com')}`), null);
  assert.equal(parseOpenHashUrl('#open=%E0%A4%A'), null);
});

test('toServerRelayProxyUrl converts public http/https URLs into same-origin /proxy relay paths', () => {
  assert.equal(
    toServerRelayProxyUrl('https://en.wikipedia.org/wiki/Cat?oldid=123#History'),
    '/proxy/https/en.wikipedia.org/wiki/Cat?oldid=123#History'
  );
  assert.equal(
    toServerRelayProxyUrl('http://example.com'),
    '/proxy/http/example.com/'
  );
  assert.equal(toServerRelayProxyUrl('javascript:alert(1)'), null);
  assert.equal(toServerRelayProxyUrl('data:text/html,<h1>x</h1>'), null);
  assert.equal(toServerRelayProxyUrl('not a url'), null);
  assert.equal(toServerRelayProxyUrl(null), null);
});

test('unwrapServerRelayProxyUrl recovers the original external URL from relay iframe URLs', () => {
  assert.equal(
    unwrapServerRelayProxyUrl('https://ais-dev-example.run.app/proxy/https/en.wikipedia.org/wiki/Cat?a=1'),
    'https://en.wikipedia.org/wiki/Cat?a=1'
  );
  assert.equal(
    unwrapServerRelayProxyUrl('/proxy/http/example.com/'),
    'http://example.com/'
  );
  assert.equal(unwrapServerRelayProxyUrl('https://ais-dev-example.run.app/invisiproxy/search?q=cats'), null);
  assert.equal(unwrapServerRelayProxyUrl('about:blank'), null);
});

test('isScramjetErrorSignals detects compiled scramjet-error.html and transport errors without false positives', () => {
  assert.equal(
    isScramjetErrorSignals({
      hasErrorElement: true,
      hasHttp404Meta: true,
      title: 'Scramjet',
      bodyText: 'Scramjet Network Error Failed to load: https://example.com/',
    }),
    true
  );
  assert.equal(
    isScramjetErrorSignals({
      hasErrorElement: false,
      hasHttp404Meta: false,
      title: 'Scramjet',
      bodyText: 'Refresh the network service | Scramjet v3',
    }),
    true
  );
  assert.equal(
    isScramjetErrorSignals({
      hasErrorElement: false,
      hasHttp404Meta: false,
      title: 'Cat - Wikipedia',
      bodyText: 'The cat (Felis catus) is a small domesticated carnivorous mammal.',
    }),
    false
  );
});

test('buildDownstreamResponseHeaders disables stale browser caching on HTML and JS while keeping static image caching', () => {
  const jsHeaders = buildDownstreamResponseHeaders({
    'content-type': 'application/javascript; charset=utf-8',
    'cache-control': 'public, max-age=3600',
  });
  assert.equal(jsHeaders['cache-control'], 'no-cache, no-store, must-revalidate');

  const htmlHeaders = buildDownstreamResponseHeaders({
    'content-type': 'text/html',
  });
  assert.equal(htmlHeaders['cache-control'], 'no-cache, no-store, must-revalidate');

  const imgHeaders = buildDownstreamResponseHeaders({
    'content-type': 'image/webp',
    'cache-control': 'public, max-age=3600',
  });
  assert.equal(imgHeaders['cache-control'], 'public, max-age=3600');
});


