/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stepMagnifierZoom,
  toggleGameBarWidget,
  stepGameBarMetrics,
  detectActiveMediaSession,
  cycleSpotlightWallpaper,
} from './win11PowerFeatures';

test('stepMagnifierZoom clamps between 100% and 300% and resets cleanly', () => {
  assert.equal(stepMagnifierZoom(100, 'in'), 125);
  assert.equal(stepMagnifierZoom(125, 'in'), 150);
  assert.equal(stepMagnifierZoom(300, 'in'), 300);
  assert.equal(stepMagnifierZoom(100, 'out'), 100);
  assert.equal(stepMagnifierZoom(200, 'out'), 175);
  assert.equal(stepMagnifierZoom(225, 'reset'), 100);
});

test('toggleGameBarWidget flips only the requested widget state', () => {
  const initial = { capture: true, audio: true, performance: true, pinnedPerfHud: false };
  const next = toggleGameBarWidget(initial, 'pinnedPerfHud');
  assert.equal(next.pinnedPerfHud, true);
  assert.equal(next.capture, true);
  assert.equal(next.audio, true);
  assert.equal(next.performance, true);
});

test('stepGameBarMetrics produces bounded realistic telemetry values', () => {
  const sample = stepGameBarMetrics({ fps: 60, cpu: 18, gpu: 22, vram: 28, ram: 46 }, 4, 3);
  assert.ok(sample.fps >= 48 && sample.fps <= 60);
  assert.ok(sample.cpu >= 6 && sample.cpu <= 94);
  assert.ok(sample.gpu >= 5 && sample.gpu <= 96);
  assert.ok(sample.vram >= 12 && sample.vram <= 88);
  assert.ok(sample.ram >= 22 && sample.ram <= 92);
});

test('detectActiveMediaSession identifies YouTube and Google Chrome browser windows cleanly', () => {
  const yt = detectActiveMediaSession([
    { id: 'w1', appId: 'explorer', title: 'File Explorer' },
    { id: 'w2', appId: 'browser', title: 'Rick Astley - Never Gonna Give You Up - YouTube - Google Chrome' },
  ]);
  assert.ok(yt);
  assert.equal(yt.isYouTube, true);
  assert.equal(yt.title, 'Rick Astley - Never Gonna Give You Up');
  assert.equal(yt.sourceApp, 'Google Chrome · YouTube');

  const none = detectActiveMediaSession([{ id: 'w1', appId: 'notepad', title: 'Notepad' }]);
  assert.equal(none, null);
});

test('cycleSpotlightWallpaper wraps smoothly forwards and backwards', () => {
  const walls = [
    { id: 'a', url: '/a.jpg', name: 'A' },
    { id: 'b', url: '/b.jpg', name: 'B' },
    { id: 'c', url: '/c.jpg', name: 'C' },
  ];
  assert.equal(cycleSpotlightWallpaper(walls, '/a.jpg', 1)?.id, 'b');
  assert.equal(cycleSpotlightWallpaper(walls, '/c.jpg', 1)?.id, 'a');
  assert.equal(cycleSpotlightWallpaper(walls, '/a.jpg', -1)?.id, 'c');
});
