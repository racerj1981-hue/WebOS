/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateOrReservedHost,
  isSafeBridgeTargetUrl,
  isDomainMatchForCookie,
  shouldEscalateToChromiumBridge,
  shouldBlockBridgeSubresource,
  isGoogleSearchUrl,
  unwrapGoogleSearchResultUrl,
  cleanHydratedGoogleSearchHtml,
  isChallengeProbeActive,
  shouldCacheBridgeResult,
  shouldEscalateSubresourceToChromiumBridge,
} from './linwizeChromiumBridge';

test('isSafeBridgeTargetUrl allows public HTTP(S) websites and blocks loopback, private, metadata, and non-HTTP schemes', () => {
  assert.equal(isSafeBridgeTargetUrl('https://www.bing.com/search?q=minecraft'), true);
  assert.equal(isSafeBridgeTargetUrl('https://poki.com/en/g/subway-surfers'), true);
  assert.equal(isSafeBridgeTargetUrl('http://example.com/'), true);

  assert.equal(isSafeBridgeTargetUrl('http://127.0.0.1:3000/'), false);
  assert.equal(isSafeBridgeTargetUrl('http://localhost:3000/api/health'), false);
  assert.equal(isSafeBridgeTargetUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeBridgeTargetUrl('http://10.0.0.5/'), false);
  assert.equal(isSafeBridgeTargetUrl('http://192.168.1.1/admin'), false);
  assert.equal(isSafeBridgeTargetUrl('http://172.16.4.2/'), false);
  assert.equal(isSafeBridgeTargetUrl('http://[::1]:3000/'), false);
  assert.equal(isSafeBridgeTargetUrl('file:///etc/passwd'), false);
  assert.equal(isSafeBridgeTargetUrl('javascript:alert(1)'), false);
  assert.equal(isSafeBridgeTargetUrl('chrome://settings'), false);
});

test('isPrivateOrReservedHost detects IPv4 private ranges, IPv6 local addresses, and internal hostnames', () => {
  assert.equal(isPrivateOrReservedHost('metadata.google.internal'), true);
  assert.equal(isPrivateOrReservedHost('mybox.local'), true);
  assert.equal(isPrivateOrReservedHost('fe80::1'), true);
  assert.equal(isPrivateOrReservedHost('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedHost('duckduckgo.com'), false);
  assert.equal(isPrivateOrReservedHost('8.8.8.8'), false);
});

test('isDomainMatchForCookie enforces strict domain scoping for harvested cookies', () => {
  assert.equal(isDomainMatchForCookie('.bing.com', 'www.bing.com'), true);
  assert.equal(isDomainMatchForCookie('bing.com', 'www.bing.com'), true);
  assert.equal(isDomainMatchForCookie('www.bing.com', 'www.bing.com'), true);
  assert.equal(isDomainMatchForCookie('evilbing.com', 'www.bing.com'), false);
  assert.equal(isDomainMatchForCookie('.google.com', 'www.bing.com'), false);
});

test('shouldEscalateToChromiumBridge triggers on Turnstile/WAF/JS gates and skips healthy HTML pages', () => {
  assert.equal(
    shouldEscalateToChromiumBridge(
      'https://www.bing.com/search?q=minecraft',
      200,
      '<html><head><title>minecraft - Search</title></head><body><script src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script></body></html>'
    ),
    true
  );

  assert.equal(
    shouldEscalateToChromiumBridge(
      'https://www.google.com/search?q=minecraft',
      200,
      '<html><body><noscript><meta http-equiv="refresh" content="0;url=/httpservice/retry/enablejs"></noscript></body></html>'
    ),
    true
  );

  assert.equal(
    shouldEscalateToChromiumBridge(
      'https://www.bing.com/search?q=minecraft',
      200,
      '<!DOCTYPE html><html><head><title>minecraft - Search</title></head><body><ol id="b_results"><li><a href="https://www.minecraft.net">Minecraft</a></li></ol></body></html>'
    ),
    false
  );

  assert.equal(
    shouldEscalateToChromiumBridge(
      'https://en.wikipedia.org/wiki/Google_Chrome',
      200,
      '<!DOCTYPE html><html><head><title>Google Chrome - Wikipedia</title></head><body><main><h1>Google Chrome</h1><p>Real article content.</p></main></body></html>'
    ),
    false
  );

  assert.equal(
    shouldEscalateToChromiumBridge(
      'https://scratch.mit.edu/',
      429,
      '<html><head><title>429 Too many requests</title></head><body><h1>Error 429 Too many requests</h1></body></html>'
    ),
    true
  );

  // Never escalate private or loopback URLs
  assert.equal(
    shouldEscalateToChromiumBridge('http://127.0.0.1:3000/', 403, '<title>Just a moment...</title>'),
    false
  );
});

test('shouldBlockBridgeSubresource blocks private hosts, media, and ad/telemetry beacons while allowing real page assets', () => {
  assert.equal(shouldBlockBridgeSubresource('http://127.0.0.1:3000/api/health', 'XHR'), true);
  assert.equal(shouldBlockBridgeSubresource('https://www.google.com/gen_204?atyp=i', 'Ping'), true);
  assert.equal(shouldBlockBridgeSubresource('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', 'Script'), true);
  assert.equal(shouldBlockBridgeSubresource('https://example.com/video.mp4', 'Media'), true);
  assert.equal(shouldBlockBridgeSubresource('https://www.google.com/search?q=windows+11', 'Document'), false);
  assert.equal(shouldBlockBridgeSubresource('https://www.gstatic.com/images/branding/googlelogo.png', 'Image'), false);
});

test('isGoogleSearchUrl and unwrapGoogleSearchResultUrl handle Google SRP URLs and safely unwrap public targets', () => {
  assert.equal(isGoogleSearchUrl('https://www.google.com/search?q=windows+11'), true);
  assert.equal(isGoogleSearchUrl('https://www.google.co.uk/search?q=chrome'), true);
  assert.equal(isGoogleSearchUrl('https://www.google.com/'), false);
  assert.equal(isGoogleSearchUrl('https://example.com/search?q=test'), false);

  assert.equal(
    unwrapGoogleSearchResultUrl('/url?q=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FWindows_11&sa=U'),
    'https://en.wikipedia.org/wiki/Windows_11'
  );
  // Never unwrap unsafe schemes or private hosts inside /url?q=
  assert.equal(unwrapGoogleSearchResultUrl('/url?q=javascript%3Aalert(1)'), '/url?q=javascript%3Aalert(1)');
  assert.equal(unwrapGoogleSearchResultUrl('/url?q=http%3A%2F%2F127.0.0.1%3A3000%2F'), '/url?q=http%3A%2F%2F127.0.0.1%3A3000%2F');
});

test('cleanHydratedGoogleSearchHtml strips duplicate xjs runtime scripts, unwraps result links, and injects interactive search helper', () => {
  const sampleHtml = `<!doctype html><html><head>
    <script src="/xjs/_/js/k=xjs.s.en.123"></script>
    <script>(function(){window.google={};})();</script>
  </head><body>
    <form action="/search"><textarea name="q">windows 11</textarea></form>
    <div id="rso"><a href="/url?q=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FWindows_11&amp;sa=U"><h3>Windows 11 - Wikipedia</h3></a></div>
  </body></html>`;
  const cleaned = cleanHydratedGoogleSearchHtml(sampleHtml, 'https://www.google.com/search?q=windows+11');
  assert.equal(cleaned.includes('/xjs/_/js/'), false);
  assert.equal(cleaned.includes('window.google={}'), false);
  assert.equal(cleaned.includes('href="https://en.wikipedia.org/wiki/Windows_11"'), true);
  assert.equal(cleaned.includes('data-linwize-google-srp="true"'), true);
});

test('isChallengeProbeActive, shouldCacheBridgeResult, and AWS WAF escalation detect gokuProps and 202 shells', () => {
  const awsWafShell =
    '<!DOCTYPE html><html><head><script>window.gokuProps={key:"abc"};window.awsWafCookieDomainList=["espn.com"];</script><script src="https://token.awswaf.com/challenge.js"></script></head><body></body></html>';

  assert.equal(shouldEscalateToChromiumBridge('https://www.espn.com/', 202, awsWafShell), true);
  assert.equal(shouldEscalateToChromiumBridge('https://www.espn.com/', 200, awsWafShell), true);
  assert.equal(shouldCacheBridgeResult(202, awsWafShell), false);
  assert.equal(shouldCacheBridgeResult(200, awsWafShell), false);

  const realPage =
    '<!DOCTYPE html><html><head><title>ESPN - Serving Sports Fans</title></head><body><main><h1>Top Headlines</h1>' +
    '<p>Live scores and breaking sports news.</p>'.repeat(25) +
    '</main></body></html>';
  assert.equal(shouldCacheBridgeResult(200, realPage), true);

  assert.equal(
    isChallengeProbeActive(
      {
        finalUrl: 'https://www.espn.com/',
        title: '',
        textLen: 0,
        htmlLen: 2100,
        hasSearchResults: false,
        hasChallengeMarker: false,
      },
      202
    ),
    true
  );
  assert.equal(
    isChallengeProbeActive(
      {
        finalUrl: 'https://www.espn.com/',
        title: 'ESPN',
        textLen: 1850,
        htmlLen: 95000,
        hasSearchResults: false,
        hasChallengeMarker: false,
      },
      200
    ),
    false
  );

  // Real 200 OK Cloudflare-proxied pages (e.g. Stack Overflow) include passive /cdn-cgi/challenge-platform/scripts/jsd/
  const realCloudflareProxiedPage =
    '<!DOCTYPE html><html><head><title>Newest Questions - Stack Overflow</title></head><body><main><h1>Newest Questions</h1>' +
    '<article class="s-post-summary">Question content and answers.</article>'.repeat(800) +
    '<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script></main></body></html>';
  assert.equal(shouldEscalateToChromiumBridge('https://stackoverflow.com/questions', 200, realCloudflareProxiedPage), false);
  assert.equal(shouldCacheBridgeResult(200, realCloudflareProxiedPage), true);
});

test('shouldEscalateSubresourceToChromiumBridge escalates 403/429/503 public CSS/JS/font/image CDNs while blocking private hosts and document requests', () => {
  assert.equal(
    shouldEscalateSubresourceToChromiumBridge('https://cdn.sstatic.net/Shared/stacks.css', 403, 'text/html', 'style'),
    true
  );
  assert.equal(
    shouldEscalateSubresourceToChromiumBridge('https://cdn.sstatic.net/Js/stub.en.js', 403, 'text/html', 'script'),
    true
  );
  assert.equal(
    shouldEscalateSubresourceToChromiumBridge('https://www.chess.com/r2/assets-chess/vite/vendors/vue.js', 403, 'text/html', ''),
    true
  );
  assert.equal(
    shouldEscalateSubresourceToChromiumBridge('https://cdn.sstatic.net/Shared/stacks.css', 200, 'text/css', 'style'),
    false
  );
  assert.equal(
    shouldEscalateSubresourceToChromiumBridge('https://stackoverflow.com/questions', 403, 'text/html', 'document'),
    false
  );
  // Strict SSRF check on private/loopback URLs
  assert.equal(
    shouldEscalateSubresourceToChromiumBridge('http://127.0.0.1:3000/app.css', 403, 'text/html', 'style'),
    false
  );
  assert.equal(
    shouldEscalateSubresourceToChromiumBridge('http://169.254.169.254/latest/meta-data/app.js', 403, 'text/html', 'script'),
    false
  );
});

