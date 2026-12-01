/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCursorLineCol,
  findTextMatches,
  replaceAllOccurrences,
  formatNotepadTimestamp,
  getLineStartOffset,
  clampNotepadZoom,
} from './notepadLogic';

test('computeCursorLineCol accurately tracks Ln and Col across newlines', () => {
  const sample = 'Hello\nWindows 11\nNotepad';
  assert.deepEqual(computeCursorLineCol(sample, 0), { line: 1, col: 1 });
  assert.deepEqual(computeCursorLineCol(sample, 5), { line: 1, col: 6 });
  assert.deepEqual(computeCursorLineCol(sample, 6), { line: 2, col: 1 });
  assert.deepEqual(computeCursorLineCol(sample, 13), { line: 2, col: 8 });
  assert.deepEqual(computeCursorLineCol(sample, sample.length), { line: 3, col: 8 });
});

test('findTextMatches and replaceAllOccurrences handle case sensitivity', () => {
  const doc = 'Alpha alpha ALPHA beta';
  const insensitive = findTextMatches(doc, 'alpha', false);
  assert.equal(insensitive.length, 3);
  assert.deepEqual(insensitive[0], { start: 0, end: 5 });

  const sensitive = findTextMatches(doc, 'ALPHA', true);
  assert.equal(sensitive.length, 1);
  assert.deepEqual(sensitive[0], { start: 12, end: 17 });

  const replaced = replaceAllOccurrences(doc, 'alpha', 'Win11', false);
  assert.equal(replaced.count, 3);
  assert.equal(replaced.nextText, 'Win11 Win11 Win11 beta');
});

test('getLineStartOffset, timestamp, and zoom clamping behave as expected', () => {
  const doc = 'first\nsecond\nthird';
  assert.equal(getLineStartOffset(doc, 1), 0);
  assert.equal(getLineStartOffset(doc, 2), 6);
  assert.equal(getLineStartOffset(doc, 3), 13);
  assert.equal(getLineStartOffset(doc, 99), doc.length);

  const stamp = formatNotepadTimestamp(new Date(2026, 10, 13, 16, 45));
  assert.ok(stamp.includes('11/13/2026'));

  assert.equal(clampNotepadZoom(20), 50);
  assert.equal(clampNotepadZoom(500), 300);
  assert.equal(clampNotepadZoom(110), 110);
});
