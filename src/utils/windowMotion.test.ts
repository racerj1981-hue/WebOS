/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWindowMinimizeTrajectory,
  resolveNextMinimizePhase,
  isWindowFullyMinimizedForSuspension,
  computeWindowOpenCloseMotion,
  shouldAnimateWindowClose,
} from './windowMotion';

test('computeWindowMinimizeTrajectory glides cleanly toward the taskbar icon rect', () => {
  const trajectory = computeWindowMinimizeTrajectory(
    { left: 100, top: 80, width: 900, height: 600 },
    { left: 700, top: 856, width: 40, height: 40 },
    900
  );
  // Window center is (550, 380), taskbar icon center is (720, 876)
  assert.ok(trajectory.dx > 100 && trajectory.dx < 160, `Expected rightward dx toward taskbar, got ${trajectory.dx}`);
  assert.ok(trajectory.dy > 300 && trajectory.dy < 460, `Expected downward dy toward taskbar, got ${trajectory.dy}`);
  assert.equal(trajectory.scale, 0.42);
});

test('computeWindowMinimizeTrajectory falls back gracefully when taskbar icon rect is absent', () => {
  const trajectory = computeWindowMinimizeTrajectory(
    { left: 200, top: 100, width: 640, height: 480 },
    null,
    900
  );
  assert.equal(trajectory.dx, 0);
  assert.ok(trajectory.dy >= 88);
  assert.equal(trajectory.scale, 0.44);
});

test('resolveNextMinimizePhase primes restore by 1 frame when animations are enabled', () => {
  assert.equal(resolveNextMinimizePhase(false, true, true), 'minimizing');
  assert.equal(resolveNextMinimizePhase(false, true, false), 'minimized');
  assert.equal(resolveNextMinimizePhase(true, false, true), 'restore-priming');
  assert.equal(resolveNextMinimizePhase(true, false, false), 'idle');
  assert.equal(resolveNextMinimizePhase(false, false, true), null);
});

test('isWindowFullyMinimizedForSuspension delays suspension until minimize animation finishes', () => {
  assert.equal(isWindowFullyMinimizedForSuspension(true, 'minimizing'), false);
  assert.equal(isWindowFullyMinimizedForSuspension(true, 'minimized'), true);
  assert.equal(isWindowFullyMinimizedForSuspension(false, 'restoring'), false);
  assert.equal(isWindowFullyMinimizedForSuspension(false, 'idle'), false);
});

test('computeWindowOpenCloseMotion returns authentic Windows 11 DWM curves for normal vs maximized windows', () => {
  const normal = computeWindowOpenCloseMotion(false);
  const maximized = computeWindowOpenCloseMotion(true);
  assert.equal(normal.openScale, 0.935);
  assert.equal(normal.openTranslateY, 10);
  assert.equal(normal.closeScale, 0.935);
  assert.equal(normal.closeTranslateY, 8);
  assert.equal(normal.transformOrigin, '50% 56%');
  assert.ok(normal.openDurationMs > normal.closeDurationMs);
  assert.ok(normal.closeFallbackMs > normal.closeDurationMs);

  assert.ok(maximized.openScale > normal.openScale, 'Maximized open scale should be subtler than normal');
  assert.ok(maximized.openTranslateY < normal.openTranslateY);
  assert.ok(maximized.closeFallbackMs > maximized.closeDurationMs);
});

test('shouldAnimateWindowClose skips exit animation when already minimized or animations disabled', () => {
  assert.equal(shouldAnimateWindowClose(false, true, false), true);
  assert.equal(shouldAnimateWindowClose(true, true, false), false);
  assert.equal(shouldAnimateWindowClose(false, false, false), false);
  assert.equal(shouldAnimateWindowClose(false, true, true), false);
});

