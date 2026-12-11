/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_START_PINNED_NAMES,
  START_PINS_PER_PAGE,
  normalizeStartPinnedNames,
  pinAppToStart,
  unpinAppFromStart,
  moveStartPinToTop,
  paginateStartPinnedApps,
  shouldShowDesktopShortcutArrow,
  toggleUserDesktopShortcutId,
} from './startMenuPins';

test('DEFAULT_START_PINNED_NAMES fills authentic Windows 11 6x3 Start grid cleanly', () => {
  assert.ok(DEFAULT_START_PINNED_NAMES.length >= START_PINS_PER_PAGE);
  assert.equal(DEFAULT_START_PINNED_NAMES[0], 'Google Chrome');
  assert.equal(DEFAULT_START_PINNED_NAMES[1], 'File Explorer');
  assert.equal(DEFAULT_START_PINNED_NAMES[2], 'Microsoft Store');
  assert.equal(new Set(DEFAULT_START_PINNED_NAMES).size, DEFAULT_START_PINNED_NAMES.length);
});

test('pinAppToStart, unpinAppFromStart, moveStartPinToTop, and normalizeStartPinnedNames work cleanly', () => {
  assert.deepEqual(normalizeStartPinnedNames(null), DEFAULT_START_PINNED_NAMES);
  assert.deepEqual(normalizeStartPinnedNames(['Paint', '', 'Photos', 'Paint']), ['Paint', 'Photos']);
  assert.deepEqual(normalizeStartPinnedNames(['DuckDuckGo', 'File Explorer']), ['Google Chrome', 'File Explorer']);

  const pinned = pinAppToStart(['Google Chrome', 'File Explorer'], 'Paint');
  assert.deepEqual(pinned, ['Google Chrome', 'File Explorer', 'Paint']);
  assert.deepEqual(pinAppToStart(pinned, 'Paint'), pinned);

  const movedTop = moveStartPinToTop(pinned, 'Paint');
  assert.deepEqual(movedTop, ['Paint', 'Google Chrome', 'File Explorer']);
  assert.deepEqual(moveStartPinToTop(movedTop, 'Paint'), movedTop);

  const unpinned = unpinAppFromStart(movedTop, 'Google Chrome');
  assert.deepEqual(unpinned, ['Paint', 'File Explorer']);
});

test('paginateStartPinnedApps slices 18 tiles per page and clamps out-of-range pages', () => {
  const items = Array.from({ length: 22 }, (_, i) => `App ${i + 1}`);
  const p0 = paginateStartPinnedApps(items, 0, 18);
  assert.equal(p0.pageCount, 2);
  assert.equal(p0.clampedPage, 0);
  assert.equal(p0.pageItems.length, 18);
  assert.equal(p0.pageItems[0], 'App 1');

  const p1 = paginateStartPinnedApps(items, 1, 18);
  assert.equal(p1.clampedPage, 1);
  assert.equal(p1.pageItems.length, 4);
  assert.equal(p1.pageItems[0], 'App 19');

  const clamped = paginateStartPinnedApps(items, 99, 18);
  assert.equal(clamped.clampedPage, 1);
});

test('shouldShowDesktopShortcutArrow distinguishes Windows shell icons and files from app shortcuts', () => {
  assert.equal(shouldShowDesktopShortcutArrow({ id: 'sc-recycle', targetFolderId: 'recyclebin' }), false);
  assert.equal(shouldShowDesktopShortcutArrow({ id: 'sc-welcome', targetFilePath: 'C:\\Users\\User\\Desktop\\Welcome.txt' }), false);
  assert.equal(shouldShowDesktopShortcutArrow({ id: 'sc-browser' }), true);
  assert.equal(shouldShowDesktopShortcutArrow({ id: 'sc-paint' }), true);
  assert.equal(shouldShowDesktopShortcutArrow({ id: 'sc-onedrive', targetFolderId: 'onedrive' }), true);
});

test('toggleUserDesktopShortcutId adds and removes desktop shortcuts cleanly', () => {
  const added = toggleUserDesktopShortcutId([], 'paint');
  assert.deepEqual(added, ['paint']);
  const addedTwo = toggleUserDesktopShortcutId(added, 'notepad');
  assert.deepEqual(addedTwo, ['paint', 'notepad']);
  const removed = toggleUserDesktopShortcutId(addedTwo, 'paint');
  assert.deepEqual(removed, ['notepad']);
});
