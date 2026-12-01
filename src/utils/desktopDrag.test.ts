/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDesktopDragThresholdPx,
  getDesktopDragAppearance,
  resolveDesktopDropPositions,
} from './desktopLayout';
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

