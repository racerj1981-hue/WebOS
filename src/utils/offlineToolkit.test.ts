/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatJsonText,
  encodeBase64Utf8,
  decodeBase64Utf8,
  generateSecurePassword,
  computeSha256Hex,
  calculateCompressionSavings,
  sanitizeDownloadBaseName,
  parseSafeMarkdownBlocks,
  countTextStats,
} from './offlineToolkit';

test('formatJsonText formats valid JSON and reports syntax errors cleanly', () => {
  const pretty = formatJsonText('{"app":"chrome","free":true}', 2);
  assert.equal(pretty.ok, true);
  assert.match(pretty.output, /"app": "chrome"/);

  const minified = formatJsonText('{\n  "a": 1\n}', 0);
  assert.equal(minified.ok, true);
  assert.equal(minified.output, '{"a":1}');

  const invalid = formatJsonText('{bad json}');
  assert.equal(invalid.ok, false);
  assert.ok(invalid.error && invalid.error.length > 0);
});

test('Base64 UTF-8 encode and decode round-trips accurately', () => {
  const sample = 'Windows 11 WebOS — 100% Free 🚀';
  const encoded = encodeBase64Utf8(sample);
  const decoded = decodeBase64Utf8(encoded);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.output, sample);

  const bad = decodeBase64Utf8('!!!not-base64!!!');
  assert.equal(bad.ok, false);
});

test('generateSecurePassword respects requested length and character sets', () => {
  const pw = generateSecurePassword({
    length: 20,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
  });
  assert.equal(pw.length, 20);
  assert.match(pw, /[A-Z]/);
  assert.match(pw, /[a-z]/);
  assert.match(pw, /[0-9]/);
  assert.match(pw, /[!@#$%^&*_\-+=?]/);
});

test('computeSha256Hex returns standard 64-char hex digest', async () => {
  const hash = await computeSha256Hex('hello');
  assert.equal(
    hash,
    '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'
  );
});

test('calculateCompressionSavings and sanitizeDownloadBaseName handle edge cases', () => {
  assert.deepEqual(calculateCompressionSavings(1000, 250), {
    savedBytes: 750,
    savedPercent: 75,
  });
  assert.deepEqual(calculateCompressionSavings(0, 0), {
    savedBytes: 0,
    savedPercent: 0,
  });
  assert.equal(sanitizeDownloadBaseName('My Photo (Final)!.png'), 'My-Photo-Final');
  assert.equal(sanitizeDownloadBaseName('....png'), 'image');
});

test('parseSafeMarkdownBlocks parses headings, lists, quotes, code blocks safely', () => {
  const md = [
    '# Title',
    '## Subhead',
    '- First item',
    '- Second item',
    '> Helpful note',
    '```js',
    'const x = 1;',
    '```',
    'Plain paragraph line.',
  ].join('\n');

  const blocks = parseSafeMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'h1');
  assert.equal(blocks[1].type, 'h2');
  assert.equal(blocks[2].type, 'bullet');
  if (blocks[2].type === 'bullet') {
    assert.deepEqual(blocks[2].items, ['First item', 'Second item']);
  }
  assert.equal(blocks[3].type, 'quote');
  assert.equal(blocks[4].type, 'code');
  assert.equal(blocks[5].type, 'paragraph');

  assert.deepEqual(countTextStats('one two three four'), {
    words: 4,
    chars: 18,
    readMinutes: 1,
  });
});
