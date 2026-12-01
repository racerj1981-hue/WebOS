/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatExplorerBytes,
  computeRecycleBinSummary,
  filterFolderItems,
  computeShiftSelectionRange,
  createExplorerTab,
  navigateExplorerTab,
  stepExplorerTabHistory,
  closeExplorerTab,
  saveRecycleBinSettings,
  loadRecycleBinSettings,
  computeGridNavigationIndex,
  collectRecentExplorerFiles,
  isGalleryItem,
} from './explorerLogic';
import { extractYouTubeVideoId, buildDownloadFilename } from './browserNavigation';
import { VirtualFileSystem, INITIAL_FS_ITEMS } from './fileSystem';

test('Explorer multi-tab navigation, history stepping, and tab closing', () => {
  let tab1 = createExplorerTab('desktop', 'tab-1');
  assert.equal(tab1.folderId, 'desktop');
  assert.equal(tab1.historyIdx, 0);

  tab1 = navigateExplorerTab(tab1, 'documents');
  tab1 = navigateExplorerTab(tab1, 'recyclebin');
  assert.deepEqual(tab1.history, ['desktop', 'documents', 'recyclebin']);
  assert.equal(tab1.historyIdx, 2);

  tab1 = stepExplorerTabHistory(tab1, -1);
  assert.equal(tab1.folderId, 'documents');
  assert.equal(tab1.historyIdx, 1);

  tab1 = stepExplorerTabHistory(tab1, 1);
  assert.equal(tab1.folderId, 'recyclebin');

  const tab2 = createExplorerTab('downloads', 'tab-2');
  const closed = closeExplorerTab([tab1, tab2], 'tab-2', 'tab-2');
  assert.equal(closed.tabs.length, 1);
  assert.equal(closed.activeId, 'tab-1');

  // Last remaining tab stays open
  const keepLast = closeExplorerTab(closed.tabs, 'tab-1', 'tab-1');
  assert.equal(keepLast.tabs.length, 1);
});

test('Recycle Bin scoped search, size summary, settings clamp, and Shift+Click range selection', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const binItems = fs.getChildren('recyclebin');
  assert.ok(binItems.length >= 2);

  const summary = computeRecycleBinSummary(binItems, [binItems[0].id]);
  assert.equal(summary.totalCount, binItems.length);
  assert.equal(summary.selectedCount, 1);
  assert.equal(summary.selectedBytes, binItems[0].size || 0);
  assert.ok(summary.totalBytes > summary.selectedBytes);
  assert.equal(formatExplorerBytes(2048), '2 KB');
  assert.equal(formatExplorerBytes(5 * 1024 * 1024), '5.0 MB');

  // Filter scoped inside Recycle Bin matches by name or original path
  const matchName = filterFolderItems(binItems, 'Sprint');
  assert.equal(matchName.length, 1);
  assert.equal(matchName[0].id, 'rb-old-notes');

  const matchOrigPath = filterFolderItems(binItems, 'Users\\User\\Desktop');
  assert.equal(matchOrigPath.some((i) => i.id === 'rb-temp-config'), true);

  // Range selection
  const range = computeShiftSelectionRange(['a', 'b', 'c', 'd'], 'd', 'b');
  assert.deepEqual(range, ['b', 'c', 'd']);

  // Settings sanitization clamps out-of-range sizes safely
  const clamped = saveRecycleBinSettings({
    confirmOnDelete: false,
    recycleMaxMb: 10,
    bypassRecycleBin: true,
  });
  assert.equal(clamped.confirmOnDelete, false);
  assert.equal(clamped.recycleMaxMb, 4096);
  assert.equal(clamped.bypassRecycleBin, true);
  assert.equal(loadRecycleBinSettings().confirmOnDelete, true); // Node env without window falls back safely
});

test('Browser YouTube ID extraction and download filename formatting', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=jfKfPfyJRdk'), 'jfKfPfyJRdk');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/abcDEF_123'), 'abcDEF_123');
  assert.equal(extractYouTubeVideoId('https://example.com/page'), null);

  assert.equal(buildDownloadFilename('https://en.wikipedia.org/wiki/Windows_11', 'html'), 'en.wikipedia.org_wiki_Windows_11.html');
  assert.equal(buildDownloadFilename('Page Report.pdf', 'pdf'), 'Page_Report.pdf');
});

test('Explorer keyboard grid navigation, recent files collector, and Gallery item filter', () => {
  assert.equal(computeGridNavigationIndex(-1, 'ArrowRight', 6, 3), 0);
  assert.equal(computeGridNavigationIndex(0, 'ArrowRight', 6, 3), 1);
  assert.equal(computeGridNavigationIndex(1, 'ArrowDown', 6, 3), 4);
  assert.equal(computeGridNavigationIndex(4, 'ArrowUp', 6, 3), 1);
  assert.equal(computeGridNavigationIndex(2, 'End', 6, 3), 5);
  assert.equal(computeGridNavigationIndex(5, 'Home', 6, 3), 0);
  assert.equal(computeGridNavigationIndex(0, 'ArrowLeft', 6, 3), 0);
  assert.equal(computeGridNavigationIndex(0, 'ArrowRight', 0, 3), -1);

  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const snip = fs.createFile('pictures', 'Snip_20261116_120000.png', 'Capture notes');
  const doc = fs.createFile('documents', 'Recent_Spec.txt', 'Spec');
  const all = Object.values(fs.getItems());

  const recent = collectRecentExplorerFiles(all, 5);
  assert.ok(recent.some((f) => f.id === snip.id || f.id === doc.id));
  assert.equal(recent.some((f) => f.parentId === 'recyclebin'), false);

  assert.equal(isGalleryItem(snip), true);
  assert.equal(isGalleryItem(doc), false);
});

