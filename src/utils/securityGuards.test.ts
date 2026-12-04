/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateOrReservedIp,
  isSafePublicHttpUrl,
  sanitizeHtmlFragment,
  containsSensitivePersonalInfo,
  isAllowedSameOriginControlRequest,
} from './securityGuards';

test('isPrivateOrReservedIp blocks IPv4/IPv6 loopback, private, metadata, and IPv4-mapped IPv6 addresses', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('100.64.0.1'), true);
  assert.equal(isPrivateOrReservedIp('0.0.0.0'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
  assert.equal(isPrivateOrReservedIp('fd12:3456::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:7f00:1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:a9fe:a9fe'), true);

  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
  assert.equal(isPrivateOrReservedIp('2606:4700:4700::1111'), false);
});

test('isSafePublicHttpUrl rejects SSRF bypasses (metadata, octal/hex/int IPs, IPv6-mapped, credentials)', () => {
  assert.equal(isSafePublicHttpUrl('https://example.com/page'), true);
  assert.equal(isSafePublicHttpUrl('https://en.wikipedia.org/wiki/Windows_11'), true);

  assert.equal(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafePublicHttpUrl('http://metadata.google.internal/computeMetadata/v1/'), false);
  assert.equal(isSafePublicHttpUrl('http://localhost:3000/api/health'), false);
  assert.equal(isSafePublicHttpUrl('http://[::1]:3000/'), false);
  assert.equal(isSafePublicHttpUrl('http://[::ffff:127.0.0.1]/'), false);
  assert.equal(isSafePublicHttpUrl('http://[::ffff:169.254.169.254]/'), false);
  assert.equal(isSafePublicHttpUrl('http://2130706433/'), false);
  assert.equal(isSafePublicHttpUrl('http://0x7f000001/'), false);
  assert.equal(isSafePublicHttpUrl('http://0177.0.0.1/'), false);
  assert.equal(isSafePublicHttpUrl('https://user:pass@example.com/'), false);
  assert.equal(isSafePublicHttpUrl('file:///etc/passwd'), false);
  assert.equal(isSafePublicHttpUrl('javascript:alert(1)'), false);
});

test('sanitizeHtmlFragment strips scripts, iframes, SVGs, event handlers, and javascript: URIs while keeping safe content', () => {
  const malicious =
    '<p>Hello <b>World</b></p><script>alert(1)</script><img src="https://upload.wikimedia.org/a.png" onerror="alert(2)" /><a href="javascript:alert(3)">click</a><svg onload="alert(4)"></svg><iframe src="https://evil.test"></iframe>';
  const clean = sanitizeHtmlFragment(malicious);
  assert.ok(clean.includes('<p>Hello <b>World</b></p>'));
  assert.ok(clean.includes('https://upload.wikimedia.org/a.png'));
  assert.ok(!/<script/i.test(clean));
  assert.ok(!/onerror/i.test(clean));
  assert.ok(!/javascript:/i.test(clean));
  assert.ok(!/<svg/i.test(clean));
  assert.ok(!/<iframe/i.test(clean));
});

test('containsSensitivePersonalInfo blocks SSNs, emails, phone numbers, and Luhn payment cards while allowing normal messages', () => {
  assert.equal(containsSensitivePersonalInfo('Hey everyone, want to play a game?').matched, false);
  assert.equal(containsSensitivePersonalInfo('My score was 12345 points!').matched, false);

  assert.equal(containsSensitivePersonalInfo('My email is test.user@example.com').matched, true);
  assert.equal(containsSensitivePersonalInfo('Call me at (555) 234-5678').matched, true);
  assert.equal(containsSensitivePersonalInfo('SSN 123-45-6789').matched, true);
  assert.equal(containsSensitivePersonalInfo('Card 4532 0151 1283 0366').matched, true);
});

test('isAllowedSameOriginControlRequest blocks cross-site requests and allows same-origin requests', () => {
  assert.equal(
    isAllowedSameOriginControlRequest({ origin: 'http://localhost:3000', host: 'localhost:3000' }),
    true
  );
  assert.equal(
    isAllowedSameOriginControlRequest({ origin: 'https://racerj1981-hue.github.io', host: 'webos.onrender.com' }),
    true
  );
  assert.equal(
    isAllowedSameOriginControlRequest({ origin: 'https://evil-attacker.example', host: 'localhost:3000' }),
    false
  );
  assert.equal(
    isAllowedSameOriginControlRequest({ secFetchSite: 'cross-site', host: 'localhost:3000' }),
    false
  );
});
