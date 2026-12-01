/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSetCookieHeader,
  shouldAcceptCookieForPolicy,
  matchCookiesForUrl,
  formatCookieHeader,
  summarizeCookieDomains,
  StoredCookieEntry,
} from './browserCookies';

test('parseSetCookieHeader parses attributes, SameSite, HttpOnly, and Max-Age expiration', () => {
  const now = 1_700_000_000_000;
  const parsed = parseSetCookieHeader(
    'session_id=abc123; Domain=.youtube.com; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    now
  );
  assert.equal(parsed.action, 'set');
  assert.ok(parsed.entry);
  assert.equal(parsed.entry.name, 'session_id');
  assert.equal(parsed.entry.value, 'abc123');
  assert.equal(parsed.entry.domain, 'youtube.com');
  assert.equal(parsed.entry.path, '/');
  assert.equal(parsed.entry.httpOnly, true);
  assert.equal(parsed.entry.secure, true);
  assert.equal(parsed.entry.sameSite, 'lax');
  assert.equal(parsed.entry.expiresAt, now + 3600 * 1000);
});

test('parseSetCookieHeader marks Max-Age=0 and past Expires for deletion', () => {
  const now = 1_700_000_000_000;
  const delMaxAge = parseSetCookieHeader('PREF=dead; Max-Age=0; Path=/', 'https://www.youtube.com/', now);
  assert.equal(delMaxAge.action, 'delete');

  const delExpired = parseSetCookieHeader(
    'SID=old; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/',
    'https://www.youtube.com/',
    now
  );
  assert.equal(delExpired.action, 'delete');
});

test('shouldAcceptCookieForPolicy honors all, block-third-party, and block-all', () => {
  assert.equal(shouldAcceptCookieForPolicy('all', 'doubleclick.net', 'www.youtube.com', true), true);
  assert.equal(shouldAcceptCookieForPolicy('block-all', 'youtube.com', 'www.youtube.com', false), false);
  assert.equal(shouldAcceptCookieForPolicy('block-third-party', 'youtube.com', 'www.youtube.com', false), true);
  assert.equal(shouldAcceptCookieForPolicy('block-third-party', 'doubleclick.net', 'www.youtube.com', true), false);
  assert.equal(shouldAcceptCookieForPolicy('block-third-party', 'other.org', 'www.youtube.com', false), false);
});

test('matchCookiesForUrl scopes domain, path, and excludes HttpOnly when document.cookie reads', () => {
  const now = 1_700_000_000_000;
  const jar: StoredCookieEntry[] = [
    { name: 'PREF', value: 'hl=en', domain: 'youtube.com', path: '/', httpOnly: false, secure: true, sameSite: 'lax' },
    { name: 'HSID', value: 'secret', domain: 'youtube.com', path: '/', httpOnly: true, secure: true, sameSite: 'lax' },
    { name: 'WATCH_ONLY', value: '1', domain: 'www.youtube.com', path: '/watch', httpOnly: false, secure: false, sameSite: 'lax' },
    { name: 'EXPIRED', value: 'x', domain: 'youtube.com', path: '/', httpOnly: false, secure: false, sameSite: 'lax', expiresAt: now - 10 },
  ];

  const serverWatch = matchCookiesForUrl(jar, 'https://www.youtube.com/watch?v=abc', true, now);
  assert.equal(serverWatch.length, 3);
  assert.equal(formatCookieHeader(serverWatch), 'PREF=hl=en; HSID=secret; WATCH_ONLY=1');

  const docRoot = matchCookiesForUrl(jar, 'https://www.youtube.com/', false, now);
  assert.equal(docRoot.length, 1);
  assert.equal(formatCookieHeader(docRoot), 'PREF=hl=en');
});

test('summarizeCookieDomains groups active cookies cleanly', () => {
  const jar: StoredCookieEntry[] = [
    { name: 'PREF', value: '1', domain: 'youtube.com', path: '/', httpOnly: false, secure: true, sameSite: 'lax' },
    { name: 'SOCS', value: '2', domain: 'youtube.com', path: '/', httpOnly: false, secure: true, sameSite: 'lax' },
    { name: 'octocat', value: '3', domain: 'github.com', path: '/', httpOnly: true, secure: true, sameSite: 'lax' },
  ];
  const summary = summarizeCookieDomains(jar);
  assert.equal(summary.length, 2);
  assert.equal(summary[0].domain, 'github.com');
  assert.equal(summary[0].count, 1);
  assert.equal(summary[1].domain, 'youtube.com');
  assert.equal(summary[1].count, 2);
});
