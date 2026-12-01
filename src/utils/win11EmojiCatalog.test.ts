/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMOJI_CATALOG,
  KAOMOJI_CATALOG,
  SYMBOLS_CATALOG,
  filterPickerCatalog,
  recordRecentPickerValue,
} from './win11EmojiCatalog';

test('filterPickerCatalog matches emoji keywords and categories cleanly', () => {
  const rocketMatches = filterPickerCatalog(EMOJI_CATALOG, 'rocket');
  assert.ok(rocketMatches.some((item) => item.value === '🚀'));

  const heartsOnly = filterPickerCatalog(EMOJI_CATALOG, '', 'Hearts');
  assert.ok(heartsOnly.length > 0);
  assert.ok(heartsOnly.every((item) => item.category === 'Hearts'));
});

test('kaomoji and symbols catalogs provide searchable Windows 11 entries', () => {
  const allKaomoji = filterPickerCatalog(KAOMOJI_CATALOG, '', 'all');
  assert.equal(allKaomoji.length, KAOMOJI_CATALOG.length);

  const allSymbols = filterPickerCatalog(SYMBOLS_CATALOG, '', 'all');
  assert.equal(allSymbols.length, SYMBOLS_CATALOG.length);

  const shrug = filterPickerCatalog(KAOMOJI_CATALOG, 'shrug');
  assert.equal(shrug[0]?.value, '¯\\_(ツ)_/¯');

  const euro = filterPickerCatalog(SYMBOLS_CATALOG, 'euro');
  assert.equal(euro[0]?.value, '€');
});

test('recordRecentPickerValue deduplicates and bounds history', () => {
  const step1 = recordRecentPickerValue(['😀', '🚀'], '✨', 3);
  assert.deepEqual(step1, ['✨', '😀', '🚀']);
  const step2 = recordRecentPickerValue(step1, '🚀', 3);
  assert.deepEqual(step2, ['🚀', '✨', '😀']);
  const step3 = recordRecentPickerValue(step2, '🔥', 3);
  assert.deepEqual(step3, ['🔥', '🚀', '✨']);
});
