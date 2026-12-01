/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pushPaintHistory,
  floodFillImageData,
  isImageFileName,
  normalizePhotoRotation,
  buildPhotoFilterCss,
  extractImageSrcFromContent,
  formatStopwatchMs,
  formatCountdownSeconds,
  computeLapSummary,
  formatCityClock,
  filterStickyNotes,
  toggleChecklistLine,
  resolveRunCommand,
  computeTaskManagerTotals,
  getHeatmapTier,
  computeFocusSessionBreaks,
} from './win11AppsLogic';

test('Paint history push truncates redo branch and respects max length', () => {
  let state = pushPaintHistory<string>({ stack: [], index: -1 }, 's1', 3);
  state = pushPaintHistory(state, 's2', 3);
  state = pushPaintHistory(state, 's3', 3);
  state = { ...state, index: 1 };
  state = pushPaintHistory(state, 's4', 3);
  assert.deepEqual(state.stack, ['s1', 's2', 's4']);
  assert.equal(state.index, 2);
});

test('floodFillImageData fills connected region accurately', () => {
  const data = new Uint8ClampedArray(3 * 3 * 4).fill(255);
  const changed = floodFillImageData(data, 3, 3, 1, 1, '#0078D4');
  assert.equal(changed, 9);
  assert.equal(data[0], 0);
  assert.equal(data[1], 120);
  assert.equal(data[2], 212);
});

test('Photos helpers validate image filenames, rotation, CSS filters, and src extraction', () => {
  assert.equal(isImageFileName('photo.PNG'), true);
  assert.equal(isImageFileName('notes.txt'), false);
  assert.equal(normalizePhotoRotation(450), 90);
  assert.equal(normalizePhotoRotation(-90), 270);
  assert.equal(
    buildPhotoFilterCss({ brightness: 110, contrast: 100, saturate: 120, sepia: 10, grayscale: 0 }),
    'brightness(110%) contrast(100%) saturate(120%) sepia(10%) grayscale(0%)'
  );
  assert.equal(extractImageSrcFromContent('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  assert.equal(extractImageSrcFromContent('plain text'), null);
});

test('Clock helpers format stopwatch, countdown, laps, and city clocks', () => {
  assert.equal(formatStopwatchMs(3661250), '01:01:01.25');
  assert.equal(formatCountdownSeconds(125), '02:05');
  assert.equal(formatCountdownSeconds(3665), '01:01:05');
  const summary = computeLapSummary([1000, 1800, 3500]);
  assert.equal(summary.entries.length, 3);
  assert.equal(summary.fastestIndex, 1);
  assert.equal(summary.slowestIndex, 2);
  const city = formatCityClock(new Date('2026-06-15T15:00:00Z'), 'America/New_York');
  assert.ok(city.time.includes(':'));
});

test('Sticky Notes helpers sort pinned notes first and toggle checklist items', () => {
  const notes = [
    { id: '1', title: 'Alpha', content: 'hello', color: 'yellow' as const, pinned: false, updatedAt: 'Now' },
    { id: '2', title: 'Beta', content: 'world', color: 'blue' as const, pinned: true, updatedAt: 'Now' },
  ];
  const sorted = filterStickyNotes(notes, '');
  assert.equal(sorted[0].id, '2');
  assert.equal(filterStickyNotes(notes, 'alpha').length, 1);

  assert.equal(toggleChecklistLine('[ ] Buy milk\n[x] Done', 0), '[x] Buy milk\n[x] Done');
  assert.equal(toggleChecklistLine('[ ] Buy milk\n[x] Done', 1), '[ ] Buy milk\n[ ] Done');
});

test('resolveRunCommand routes winver, snipping, and built-in apps accurately', () => {
  assert.deepEqual(resolveRunCommand('winver'), { kind: 'winver' });
  assert.deepEqual(resolveRunCommand('snippingtool'), { kind: 'snipping' });
  assert.deepEqual(resolveRunCommand('mspaint'), { kind: 'app', appId: 'paint' });
  assert.deepEqual(resolveRunCommand('calc'), { kind: 'app', appId: 'calc' });
  assert.deepEqual(resolveRunCommand('powershell'), {
    kind: 'app',
    appId: 'cmd',
    params: { initialShell: 'powershell' },
  });
});

test('computeTaskManagerTotals aggregates resource metrics and clamps percentages', () => {
  const totals = computeTaskManagerTotals([
    { cpu: 12.4, memoryMb: 1024, diskMb: 3.5, networkMbps: 2.0 },
    { cpu: 6.2, memoryMb: 512, diskMb: 1.5, networkMbps: 0.4 },
  ], 16384);

  assert.equal(totals.cpuPercent, 19);
  assert.ok(totals.memoryPercent >= 25 && totals.memoryPercent <= 99);
  assert.equal(totals.diskPercent, 7);
  assert.equal(totals.networkPercent, 6);
});

test('getHeatmapTier classifies resource intensity into 4 Windows 11 heatmap tiers', () => {
  assert.equal(getHeatmapTier(0, 8, 20), 0);
  assert.equal(getHeatmapTier(3.2, 8, 20), 1);
  assert.equal(getHeatmapTier(8, 8, 20), 2);
  assert.equal(getHeatmapTier(24, 8, 20), 3);
});

test('computeFocusSessionBreaks matches Windows 11 Clock break schedule', () => {
  assert.deepEqual(computeFocusSessionBreaks(25), {
    breakCount: 0,
    summaryText: "You'll have no breaks.",
  });
  assert.deepEqual(computeFocusSessionBreaks(45), {
    breakCount: 1,
    summaryText: "You'll have 1 break.",
  });
});
