/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkspaceFromTabs,
  upsertPageNote,
  clampMediaPlaybackRate,
  filterCommandPaletteItems,
  type ChromeCommandItem,
} from './chromePowerSuite';
import type { BrowserTabState } from './browserNavigation';

test('buildWorkspaceFromTabs snapshots open tabs safely and validates color hex', () => {
  const sampleTabs: BrowserTabState[] = [
    {
      id: 't1',
      title: 'YouTube',
      url: 'https://www.youtube.com/',
      type: 'web',
      historyStack: ['https://www.youtube.com/'],
      historyIndex: 0,
      isPinned: true,
    },
    {
      id: 't2',
      title: 'GitHub',
      url: 'https://github.com/',
      type: 'web',
      historyStack: ['https://github.com/'],
      historyIndex: 0,
    },
  ];
  const ws = buildWorkspaceFromTabs('  Media & Dev  ', 'not-a-color', sampleTabs, 'ws-fixed');
  assert.equal(ws.id, 'ws-fixed');
  assert.equal(ws.name, 'Media & Dev');
  assert.equal(ws.colorHex, '#1a73e8');
  assert.equal(ws.tabs.length, 2);
  assert.equal(ws.tabs[0].pinned, true);
  assert.equal(ws.tabs[1].url, 'https://github.com/');
});

test('upsertPageNote inserts, updates, and deletes notes cleanly by URL', () => {
  const added = upsertPageNote([], 'https://www.youtube.com/watch?v=abc12345678', 'Cool Video', 'Watch at 2:15');
  assert.equal(added.length, 1);
  assert.equal(added[0].host, 'youtube.com');
  assert.equal(added[0].body, 'Watch at 2:15');

  const updated = upsertPageNote(
    added,
    'https://www.youtube.com/watch?v=abc12345678',
    'Cool Video',
    'Updated note'
  );
  assert.equal(updated.length, 1);
  assert.equal(updated[0].body, 'Updated note');

  const removed = upsertPageNote(updated, 'https://www.youtube.com/watch?v=abc12345678', 'Cool Video', '   ');
  assert.equal(removed.length, 0);
});

test('clampMediaPlaybackRate and filterCommandPaletteItems behave predictably', () => {
  assert.equal(clampMediaPlaybackRate(0.1), 0.25);
  assert.equal(clampMediaPlaybackRate(2.5), 2.5);
  assert.equal(clampMediaPlaybackRate(10), 4);
  assert.equal(clampMediaPlaybackRate(Number.NaN), 1);

  const items: ChromeCommandItem[] = [
    { id: '1', label: 'Toggle Vertical Tabs', category: 'Action', subtitle: 'Switch tab layout' },
    { id: '2', label: 'YouTube', category: 'Tab', subtitle: 'https://www.youtube.com' },
    { id: '3', label: 'Open Chrome DevTools', category: 'Action', subtitle: 'Inspect elements & network' },
  ];
  const filtered = filterCommandPaletteItems(items, 'vertical');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, '1');

  const ytFiltered = filterCommandPaletteItems(items, 'youtube');
  assert.equal(ytFiltered.length, 1);
  assert.equal(ytFiltered[0].id, '2');
});
