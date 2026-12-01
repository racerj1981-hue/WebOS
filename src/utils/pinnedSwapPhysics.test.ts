/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WIN11_PIN_SWAP_MOTION,
  applyRubberBandClamp,
  computeTaskbarSwapTargetIndex,
  computeStartGridSwapTargetIndex,
  resolveTaskbarPinVisualState,
} from './pinnedSwapPhysics';

test('applyRubberBandClamp tracks 1:1 inside bounds and smoothly damps overshoot outside bounds', () => {
  assert.equal(applyRubberBandClamp(250, 100, 400, 14), 250);
  assert.equal(applyRubberBandClamp(100, 100, 400, 14), 100);
  assert.equal(applyRubberBandClamp(400, 100, 400, 14), 400);

  const overRightSmall = applyRubberBandClamp(420, 100, 400, 14);
  const overRightHuge = applyRubberBandClamp(900, 100, 400, 14);
  assert.ok(overRightSmall > 400 && overRightSmall < 414);
  assert.ok(overRightHuge > overRightSmall && overRightHuge <= 414);

  const overLeft = applyRubberBandClamp(40, 100, 400, 14);
  assert.ok(overLeft < 100 && overLeft >= 86);
});

test('computeTaskbarSwapTargetIndex applies midpoint hysteresis and supports multi-slot fast flicks', () => {
  // 5 taskbar slots spaced 44px apart: centers at 100, 144, 188, 232, 276
  const slots = [100, 144, 188, 232, 276];

  // Midpoint between slot 1 (144) and slot 2 (188) is 166. With 7px deadband:
  // <= 173 stays at index 1, > 173 advances to index 2
  assert.equal(computeTaskbarSwapTargetIndex(165, slots, 1, 7), 1);
  assert.equal(computeTaskbarSwapTargetIndex(172, slots, 1, 7), 1);
  assert.equal(computeTaskbarSwapTargetIndex(174, slots, 1, 7), 2);

  // Moving left from slot 2 (midpoint 166): >= 159 stays at 2, < 159 moves to 1
  assert.equal(computeTaskbarSwapTargetIndex(160, slots, 2, 7), 2);
  assert.equal(computeTaskbarSwapTargetIndex(158, slots, 2, 7), 1);

  // Fast flick from slot 0 straight past slot 4 lands directly on index 4
  assert.equal(computeTaskbarSwapTargetIndex(270, slots, 0, 7), 4);
  // Fast flick from slot 4 straight to slot 0 lands directly on index 0
  assert.equal(computeTaskbarSwapTargetIndex(95, slots, 4, 7), 0);
});

test('computeStartGridSwapTargetIndex resolves 2D grid swaps cleanly and snaps bottom-right space to trailing slot', () => {
  // 6 columns x 2 rows (10 items total: 6 on row 0, 4 on row 1)
  const slots = [
    { x: 100, y: 100 }, { x: 190, y: 100 }, { x: 280, y: 100 }, { x: 370, y: 100 }, { x: 460, y: 100 }, { x: 550, y: 100 },
    { x: 100, y: 184 }, { x: 190, y: 184 }, { x: 280, y: 184 }, { x: 370, y: 184 },
  ];

  // Slight nudge near current slot 0 stays at 0
  assert.equal(computeStartGridSwapTargetIndex({ x: 138, y: 105 }, slots, 0, 76, 9), 0);
  // Clear horizontal drag into slot 1 swaps to 1
  assert.equal(computeStartGridSwapTargetIndex({ x: 185, y: 104 }, slots, 0, 76, 9), 1);
  // Vertical drag down to row 1 col 0 swaps to index 6
  assert.equal(computeStartGridSwapTargetIndex({ x: 104, y: 180 }, slots, 0, 76, 9), 6);
  // Dragging into open bottom-right space past the 4th item on row 1 snaps to trailing slot (index 9)
  assert.equal(computeStartGridSwapTargetIndex({ x: 520, y: 186 }, slots, 0, 76, 9), 9);
  assert.equal(computeStartGridSwapTargetIndex({ x: 250, y: 245 }, slots, 0, 76, 9), 9);
});

test('WIN11_PIN_SWAP_MOTION enforces authentic WinUI 3 timings and 1:1 taskbar drag scale', () => {
  assert.equal(WIN11_PIN_SWAP_MOTION.taskbarDragScale, 1);
  assert.equal(WIN11_PIN_SWAP_MOTION.repositionEasing, 'cubic-bezier(0.1, 0.9, 0.2, 1)');
  assert.ok(WIN11_PIN_SWAP_MOTION.repositionDurationMs >= 220 && WIN11_PIN_SWAP_MOTION.repositionDurationMs <= 280);
  assert.ok(WIN11_PIN_SWAP_MOTION.runningPillHideDurationMs >= 160 && WIN11_PIN_SWAP_MOTION.runningPillHideDurationMs <= 260);
  assert.ok(WIN11_PIN_SWAP_MOTION.runningPillShowDurationMs >= 180 && WIN11_PIN_SWAP_MOTION.runningPillShowDurationMs <= 280);
  assert.equal(WIN11_PIN_SWAP_MOTION.runningPillEasing, 'cubic-bezier(0.1, 0.9, 0.2, 1)');
});

test('resolveTaskbarPinVisualState hides running blue pill and active plate while dragging/settling but preserves neighbors', () => {
  // Open active app being dragged -> blue pill & active glass plate hidden cleanly
  const draggingOpen = resolveTaskbarPinVisualState({
    isOpen: true,
    isActive: true,
    isDragging: true,
    isSettling: false,
    isPressing: false,
  });
  assert.equal(draggingOpen.showRunningPill, false);
  assert.equal(draggingOpen.showActivePlate, false);
  assert.equal(draggingOpen.suppressHighlight, true);

  // Open active app settling into new slot -> stays clean until landed
  const settlingOpen = resolveTaskbarPinVisualState({
    isOpen: true,
    isActive: true,
    isDragging: false,
    isSettling: true,
    isPressing: false,
  });
  assert.equal(settlingOpen.showRunningPill, false);
  assert.equal(settlingOpen.showActivePlate, false);

  // Non-dragged open active app sliding aside -> keeps blue pill & active plate intact
  const idleNeighbor = resolveTaskbarPinVisualState({
    isOpen: true,
    isActive: true,
    isDragging: false,
    isSettling: false,
    isPressing: false,
  });
  assert.equal(idleNeighbor.showRunningPill, true);
  assert.equal(idleNeighbor.showActivePlate, true);
  assert.equal(idleNeighbor.suppressHighlight, false);
});

