/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDesktopDragThresholdPx,
  getDesktopDragAppearance,
  getShortcutCellDimensions,
  resolveDesktopDropPositions,
  resolveShortcutCollisions,
  reconcileSavedShortcutPositions,
} from './desktopLayout';
import type { DesktopShortcut } from '../types';
import { canDropExplorerItemsIntoTarget } from './explorerLogic';
import type { FSItem } from './fileSystem';

test('getDesktopDragThresholdPx uses snappy 6px threshold normally and 16px guard on rapid second click', () => {
  assert.equal(getDesktopDragThresholdPx(false), 6);
  assert.equal(getDesktopDragThresholdPx(true), 16);
});

test('getDesktopDragAppearance keeps stationary icon visible at spot with translucent ghost and zero outlines', () => {
  const appearance = getDesktopDragAppearance();
  assert.equal(appearance.stationaryOpacity, 1);
  assert.equal(appearance.ghostOpacity, 0.45);
  assert.equal(appearance.showOutline, false);
});

test('resolveDesktopDropPositions snaps dropped icon into open grid cell without overlapping others', () => {
  const current = {
    'sc-recycle': { x: 12, y: 12 },
    'sc-explorer': { x: 12, y: 112 },
  };
  const moved = {
    'sc-explorer': { x: 204, y: 112 },
  };
  const next = resolveDesktopDropPositions(
    current,
    moved,
    ['sc-recycle', 'sc-explorer'],
    1440,
    900,
    'medium',
    true
  );
  assert.deepEqual(next['sc-recycle'], { x: 12, y: 12 });
  assert.equal(next['sc-explorer'].x, 204);
  assert.equal(next['sc-explorer'].y, 112);
});

test('resolveShortcutCollisions separates piled icons after viewport shrink or icon-size change with zero overlaps', () => {
  const shortcuts: DesktopShortcut[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `sc-${idx}`,
    name: `App ${idx}`,
    appId: 'browser',
    iconName: 'browser',
  }));
  // Simulate 4 icons stuck on the exact same coordinates after a viewport shrink / corrupted localStorage
  const collided: Record<string, { x: number; y: number }> = {
    'sc-0': { x: 12, y: 12 },
    'sc-1': { x: 12, y: 420 },
    'sc-2': { x: 12, y: 420 },
    'sc-3': { x: 12, y: 420 },
    'sc-4': { x: 12, y: 420 },
    'sc-5': { x: 12, y: 712 },
    'sc-6': { x: 12, y: 812 },
  };

  for (const size of ['small', 'medium', 'large'] as const) {
    const { width, height } = getShortcutCellDimensions(size);
    const resolved = resolveShortcutCollisions(shortcuts, collided, 900, 520, size, true);
    const coords = shortcuts.map((sc) => resolved[sc.id]);
    for (let i = 0; i < coords.length; i++) {
      assert.ok(coords[i], `Shortcut ${i} must have a position`);
      for (let j = i + 1; j < coords.length; j++) {
        const overlapsX = Math.abs(coords[i].x - coords[j].x) < width * 0.8;
        const overlapsY = Math.abs(coords[i].y - coords[j].y) < height * 0.8;
        assert.equal(
          overlapsX && overlapsY,
          false,
          `Shortcuts ${i} and ${j} must not stick onto each other for ${size} icons`
        );
      }
    }
  }
});

test('reconcileSavedShortcutPositions deduplicates stuck saved positions on reload', () => {
  const shortcuts: DesktopShortcut[] = [
    { id: 'sc-recycle', name: 'Recycle Bin', appId: 'explorer', iconName: 'recycle' },
    { id: 'sc-browser', name: 'Chrome', appId: 'browser', iconName: 'browser' },
    { id: 'sc-store', name: 'Store', appId: 'store', iconName: 'store' },
  ];
  const saved = {
    'sc-recycle': { x: 12, y: 12 },
    'sc-browser': { x: 12, y: 12 },
    'sc-store': { x: 12, y: 12 },
  };
  const reconciled = reconcileSavedShortcutPositions(shortcuts, saved, 900, 'medium', 1440, true);
  const uniqueKeys = new Set(shortcuts.map((s) => `${reconciled[s.id].x},${reconciled[s.id].y}`));
  assert.equal(uniqueKeys.size, 3);
});

test('resolveDesktopDropPositions prevents direct stacking even when alignToGrid is false', () => {
  const current = {
    'sc-recycle': { x: 12, y: 12 },
    'sc-browser': { x: 200, y: 200 },
  };
  const next = resolveDesktopDropPositions(
    current,
    { 'sc-browser': { x: 14, y: 14 } },
    ['sc-recycle', 'sc-browser'],
    1440,
    900,
    'medium',
    false
  );
  const overlapsX = Math.abs(next['sc-recycle'].x - next['sc-browser'].x) < 84 * 0.8;
  const overlapsY = Math.abs(next['sc-recycle'].y - next['sc-browser'].y) < 88 * 0.8;
  assert.equal(overlapsX && overlapsY, false);
});

test('canDropExplorerItemsIntoTarget allows valid folder and Recycle Bin drops and blocks invalid targets', () => {
  const items: Record<string, FSItem> = {
    documents: { id: 'documents', name: 'Documents', type: 'folder', parentId: 'root', updatedAt: '2026-11-10' },
    pictures: { id: 'pictures', name: 'Pictures', type: 'folder', parentId: 'root', updatedAt: '2026-11-10' },
    recyclebin: { id: 'recyclebin', name: 'Recycle Bin', type: 'folder', parentId: null, updatedAt: '2026-11-10' },
    subFolder: { id: 'subFolder', name: 'Projects', type: 'folder', parentId: 'documents', updatedAt: '2026-11-10' },
    childFolder: { id: 'childFolder', name: 'Nested', type: 'folder', parentId: 'subFolder', updatedAt: '2026-11-10' },
    noteFile: { id: 'noteFile', name: 'notes.txt', type: 'file', parentId: 'documents', updatedAt: '2026-11-10' },
    sysFile: { id: 'sysFile', name: 'system.dll', type: 'file', parentId: 'documents', updatedAt: '2026-11-10', systemProtected: true },
  };

  assert.equal(canDropExplorerItemsIntoTarget(['noteFile'], 'pictures', items), true);
  assert.equal(canDropExplorerItemsIntoTarget(['noteFile'], 'recyclebin', items), true);
  assert.equal(canDropExplorerItemsIntoTarget(['noteFile'], 'subFolder', items), true);

  // Block same parent, self drop, ancestor-into-descendant cycle, virtual views, and protected items
  assert.equal(canDropExplorerItemsIntoTarget(['noteFile'], 'documents', items), false);
  assert.equal(canDropExplorerItemsIntoTarget(['subFolder'], 'subFolder', items), false);
  assert.equal(canDropExplorerItemsIntoTarget(['subFolder'], 'childFolder', items), false);
  assert.equal(canDropExplorerItemsIntoTarget(['noteFile'], 'home', items), false);
  assert.equal(canDropExplorerItemsIntoTarget(['noteFile'], 'thispc', items), false);
  assert.equal(canDropExplorerItemsIntoTarget(['sysFile'], 'pictures', items), false);
  assert.equal(canDropExplorerItemsIntoTarget(['sysFile'], 'recyclebin', items), false);
});

