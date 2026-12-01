/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Authentic Windows 11 (WinUI 3 RepositionThemeTransition) motion constants
 * for Taskbar and Start Menu pinned app reordering.
 */
export const WIN11_PIN_SWAP_MOTION = {
  dragThresholdPx: 5,
  repositionDurationMs: 250,
  repositionEasing: 'cubic-bezier(0.1, 0.9, 0.2, 1)',
  settleDurationMs: 220,
  settleEasing: 'cubic-bezier(0.1, 0.9, 0.2, 1)',
  runningPillHideDurationMs: 210,
  runningPillShowDurationMs: 240,
  runningPillEasing: 'cubic-bezier(0.1, 0.9, 0.2, 1)',
  taskbarDragScale: 1,
  taskbarPressScale: 0.92,
  taskbarEdgeOvershootPx: 14,
  startTileDragScale: 1.04,
  startTilePressScale: 0.95,
  startGridEdgeOvershootPx: 20,
} as const;

/**
 * Applies soft Windows 11 rubber-band resistance when dragging a pinned icon
 * past the start or end of its rail / container bounds.
 */
export function applyRubberBandClamp(
  value: number,
  min: number,
  max: number,
  maxOvershootPx = 14
): number {
  if (min > max) return value;
  const limit = Math.max(0, maxOvershootPx);
  if (value >= min && value <= max) return value;
  if (limit === 0) return Math.max(min, Math.min(max, value));

  if (value < min) {
    const over = min - value;
    const damped = limit * (1 - Math.exp(-over / (limit * 2.2)));
    return min - damped;
  }

  const over = value - max;
  const damped = limit * (1 - Math.exp(-over / (limit * 2.2)));
  return max + damped;
}

/**
 * Authentic 1D Windows 11 Taskbar slot-crossing math.
 * Advances when the dragged icon center crosses the midpoint between adjacent slots
 * plus directional hysteresis so boundary jitter never causes rapid back-and-forth swaps,
 * while fast flicks across multiple icons resolve cleanly in a single frame.
 */
export function computeTaskbarSwapTargetIndex(
  dragCenterX: number,
  slotCenters: number[],
  currentIdx: number,
  hysteresisPx = 7
): number {
  const n = slotCenters.length;
  if (n <= 1) return 0;
  const safeCurrent = Math.max(0, Math.min(n - 1, currentIdx));
  const deadband = Math.max(0, hysteresisPx);

  let target = safeCurrent;

  // Moving right: cross midpoint into next slot + deadband
  while (target < n - 1) {
    const midpoint = (slotCenters[target] + slotCenters[target + 1]) / 2;
    if (dragCenterX > midpoint + deadband) {
      target += 1;
    } else {
      break;
    }
  }

  // Moving left: cross midpoint into previous slot - deadband
  if (target === safeCurrent) {
    while (target > 0) {
      const midpoint = (slotCenters[target] + slotCenters[target - 1]) / 2;
      if (dragCenterX < midpoint - deadband) {
        target -= 1;
      } else {
        break;
      }
    }
  }

  return target;
}

/**
 * Authentic 2D Windows 11 Start Menu pinned grid slot resolver.
 * Uses directional hysteresis against the current slot and slightly favors staying on the
 * current row when moving horizontally so row-sliding feels composed and predictable,
 * while still snapping smoothly to the trailing slot when dragged into open bottom-right space.
 */
export function computeStartGridSwapTargetIndex(
  point: { x: number; y: number },
  slots: { x: number; y: number }[],
  currentIdx: number,
  tileHeight = 76,
  hysteresisPx = 9
): number {
  const n = slots.length;
  if (n <= 1) return 0;
  const safeCurrent = Math.max(0, Math.min(n - 1, currentIdx));
  const currentSlot = slots[safeCurrent];
  const rowThresholdY = Math.max(24, tileHeight * 0.45);
  const deadband = Math.max(0, hysteresisPx);

  // If cursor is clearly below the last slot's row or past the last slot horizontally on the last row,
  // smoothly target the trailing slot just like Windows 11 Start Menu.
  const lastSlot = slots[n - 1];
  if (
    point.y > lastSlot.y + rowThresholdY ||
    (Math.abs(point.y - lastSlot.y) <= rowThresholdY && point.x > lastSlot.x + deadband)
  ) {
    return n - 1;
  }

  const distTo = (slot: { x: number; y: number }) => {
    const dx = point.x - slot.x;
    const dy = point.y - slot.y;
    // Slight vertical bias (1.12x) makes horizontal glides along a row feel rock-steady
    return Math.hypot(dx, dy * 1.12);
  };

  const currentDist = distTo(currentSlot);
  let bestIdx = safeCurrent;
  let bestDist = Infinity;

  for (let i = 0; i < n; i++) {
    const d = distTo(slots[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }

  if (bestIdx === safeCurrent) return safeCurrent;
  if (bestDist + deadband < currentDist) {
    return bestIdx;
  }
  return safeCurrent;
}

export interface TaskbarPinVisualStateInput {
  isOpen: boolean;
  isActive: boolean;
  isDragging: boolean;
  isSettling: boolean;
  isPressing: boolean;
}

export interface TaskbarPinVisualState {
  showRunningPill: boolean;
  showActivePlate: boolean;
  suppressHighlight: boolean;
  pressScaleActive: boolean;
}

/**
 * Replicates Windows 11 TaskListButton visual state while grabbing/reordering a pinned app:
 * - While an app is grabbed/dragged or settling into its new slot, its bottom running indicator
 *   ("blue pill") and active glass plate collapse away so only the clean icon glides along the rail.
 * - Other open/active apps keep their running pill and active plate intact while sliding aside.
 */
export function resolveTaskbarPinVisualState(
  input: TaskbarPinVisualStateInput
): TaskbarPinVisualState {
  const inMotion = input.isDragging || input.isSettling;
  return {
    showRunningPill: input.isOpen && !inMotion,
    showActivePlate: input.isActive && !inMotion,
    suppressHighlight: inMotion,
    pressScaleActive: input.isPressing && !input.isDragging,
  };
}

