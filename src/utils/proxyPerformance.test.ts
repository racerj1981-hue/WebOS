import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ByteBoundedAssetCache,
  compactInlineBridgeScript,
  isCompressibleContentType,
  selectResponseEncoding,
} from './proxyPerformance';

test('isCompressibleContentType identifies compressible text/code payloads and skips binary formats', () => {
  assert.equal(isCompressibleContentType('text/html; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('application/javascript; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('text/css; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('application/json'), true);
  assert.equal(isCompressibleContentType('image/svg+xml'), true);
  assert.equal(isCompressibleContentType('application/vnd.apple.mpegurl'), true);

  assert.equal(isCompressibleContentType('image/png'), false);
  assert.equal(isCompressibleContentType('image/webp'), false);
  assert.equal(isCompressibleContentType('font/woff2'), false);
  assert.equal(isCompressibleContentType('video/mp4'), false);
  assert.equal(isCompressibleContentType('audio/mpeg'), false);
  assert.equal(isCompressibleContentType('application/wasm'), false);
  assert.equal(isCompressibleContentType('application/octet-stream'), false);
});

test('selectResponseEncoding respects min size, Accept-Encoding, and q=0 rejections', () => {
  assert.equal(selectResponseEncoding('gzip, deflate, br', 'text/html; charset=utf-8', 500), null);
  assert.equal(selectResponseEncoding('gzip, deflate, br', 'text/html; charset=utf-8', 4096), 'gzip');
  assert.equal(selectResponseEncoding('br', 'text/css', 4096), 'br');
  assert.equal(selectResponseEncoding('gzip;q=0, br;q=1', 'application/javascript', 4096), 'br');
  assert.equal(selectResponseEncoding('gzip;q=0, br;q=0', 'text/html', 4096), null);
  assert.equal(selectResponseEncoding('gzip, br', 'image/png', 50_000), null);
});

test('compactInlineBridgeScript removes standalone comments and indentation while keeping valid JS & URLs', () => {
  const sample = `
    // Leading comment about https://example.com
    (function() {
      // Another comment
      var url = "https://www.google.com/search?q=test";
      var rx = /^https?:\\/\\//i;
      var tpl = \`line 1
        // keep comment-like text inside template
        line 2\`;
      function check(v) {
        return rx.test(v) && url.indexOf('//') !== -1 && tpl.length > 0;
      }
      return check(url);
    })();
  `;

  const compacted = compactInlineBridgeScript(sample);
  assert.ok(compacted.length < sample.length, 'compacted output should be smaller');
  assert.ok(!compacted.includes('// Leading comment'), 'standalone comments should be stripped');
  assert.ok(compacted.includes('"https://www.google.com/search?q=test"'), 'URL strings must remain intact');
  assert.ok(compacted.includes('// keep comment-like text inside template'), 'template literal body must stay intact');

  // Verify compacted JS parses and executes identically
  const result = new Function(`return ${compacted}`)();
  assert.equal(result, true);
});

test('ByteBoundedAssetCache enforces LRU eviction by maxTotalBytes, maxEntries, maxItemBytes, and TTL', () => {
  const cache = new ByteBoundedAssetCache({
    maxEntries: 3,
    maxItemBytes: 100,
    maxTotalBytes: 200,
  });

  const now = 10_000;
  // Reject oversized item
  assert.equal(
    cache.set('huge', {
      status: 200,
      contentType: 'application/javascript',
      cacheControl: 'public, max-age=60',
      body: Buffer.alloc(150, 1),
      expiresAt: now + 60_000,
    }),
    false
  );
  assert.equal(cache.size, 0);

  // Add two 80-byte entries (160 total)
  assert.equal(
    cache.set('a', {
      status: 200,
      contentType: 'text/css',
      cacheControl: 'public',
      body: Buffer.alloc(80, 1),
      expiresAt: now + 60_000,
    }),
    true
  );
  assert.equal(
    cache.set('b', {
      status: 200,
      contentType: 'text/css',
      cacheControl: 'public',
      body: Buffer.alloc(80, 2),
      expiresAt: now + 60_000,
    }),
    true
  );
  assert.equal(cache.totalBytes, 160);

  // Access 'a' so 'b' becomes LRU
  assert.ok(cache.get('a', now));

  // Add 'c' (80 bytes): total would be 240 > 200, so LRU 'b' must be evicted while 'a' stays
  assert.equal(
    cache.set('c', {
      status: 200,
      contentType: 'text/css',
      cacheControl: 'public',
      body: Buffer.alloc(80, 3),
      expiresAt: now + 60_000,
    }),
    true
  );
  assert.equal(cache.get('b', now), undefined);
  assert.ok(cache.get('a', now));
  assert.ok(cache.get('c', now));
  assert.equal(cache.totalBytes, 160);

  // Attach gzip buffer updates totalBytes accurately
  cache.attachGzipBuffer('a', Buffer.alloc(30, 9));
  assert.equal(cache.totalBytes, 190);

  // Expired entry is evicted on get
  assert.equal(cache.get('a', now + 65_000), undefined);
  assert.equal(cache.totalBytes, 80);
});
