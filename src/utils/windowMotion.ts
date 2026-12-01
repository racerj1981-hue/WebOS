/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type WindowMinimizePhase =
  | 'idle'
  | 'minimizing'
  | 'minimized'
  | 'restore-priming'
  | 'restoring';

export interface WindowRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MinimizeTrajectory {
  dx: number;
  dy: number;
  scale: number;
}

/**
 * Computes the GPU transform delta (translate3d + scale) from a window's center
 * toward its Taskbar icon so minimizing and restoring match Windows 11 DWM motion.
 */
export function computeWindowMinimizeTrajectory(
  winRect: WindowRectLike,
  taskbarIconRect: WindowRectLike | null,
  viewportHeight: number
): MinimizeTrajectory {
  const winCx = winRect.left + winRect.width / 2;
  const winCy = winRect.top + winRect.height / 2;

  if (taskbarIconRect && taskbarIconRect.width > 0 && taskbarIconRect.height > 0) {
    const targetCx = taskbarIconRect.left + taskbarIconRect.width / 2;
    const targetCy = taskbarIconRect.top + taskbarIconRect.height / 2;
    const rawDx = (targetCx - winCx) * 0.72;
    const rawDy = Math.max(64, (targetCy - winCy) * 0.78);
    return {
      dx: Math.round(Math.max(-620, Math.min(620, rawDx))),
      dy: Math.round(Math.min(Math.max(64, viewportHeight * 0.85), rawDy)),
      scale: 0.42,
    };
  }

  return {
    dx: 0,
    dy: Math.round(Math.max(88, (viewportHeight - winCy) * 0.68)),
    scale: 0.44,
  };
}

/**
 * Determines the next minimize animation phase when `isMinimized` changes.
 * Restoring uses a 1-frame `'restore-priming'` phase so the GPU layer is rasterized
 * at the taskbar origin before launching the 60fps spring-up animation.
 */
export function resolveNextMinimizePhase(
  wasMinimized: boolean,
  isMinimized: boolean,
  animationsEnabled: boolean
): WindowMinimizePhase | null {
  if (!wasMinimized && isMinimized) {
    return animationsEnabled ? 'minimizing' : 'minimized';
  }
  if (wasMinimized && !isMinimized) {
    return animationsEnabled ? 'restore-priming' : 'idle';
  }
  return null;
}

/**
 * Keeps heavy tab/iframe content alive during the minimize flight so the window
 * never flashes blank while shrinking into the taskbar.
 */
export function isWindowFullyMinimizedForSuspension(
  isMinimized: boolean,
  phase: WindowMinimizePhase
): boolean {
  return isMinimized && phase === 'minimized';
}

export interface WindowOpenCloseMotionSpec {
  openScale: number;
  openTranslateY: number;
  closeScale: number;
  closeTranslateY: number;
  transformOrigin: string;
  openDurationMs: number;
  closeDurationMs: number;
  openFallbackMs: number;
  closeFallbackMs: number;
}

/**
 * Returns authentic Windows 11 DWM / Fluent 2 open & close motion metrics.
 * Non-maximized windows bloom gently upward from a lower-center pivot (50% 56%)
 * with Fluent Decelerate on open and Fluent Accelerate on close; maximized windows
 * use a subtler scale/travel so full-screen edges stay composed.
 */
export function computeWindowOpenCloseMotion(
  isMaximized: boolean
): WindowOpenCloseMotionSpec {
  if (isMaximized) {
    return {
      openScale: 0.978,
      openTranslateY: 6,
      closeScale: 0.978,
      closeTranslateY: 5,
      transformOrigin: '50% 54%',
      openDurationMs: 220,
      closeDurationMs: 165,
      openFallbackMs: 300,
      closeFallbackMs: 240,
    };
  }
  return {
    openScale: 0.935,
    openTranslateY: 10,
    closeScale: 0.935,
    closeTranslateY: 8,
    transformOrigin: '50% 56%',
    openDurationMs: 240,
    closeDurationMs: 175,
    openFallbackMs: 320,
    closeFallbackMs: 250,
  };
}

/**
 * Determines whether closing a window should play the DWM exit animation.
 * Closing an already-minimized window (e.g. from a Taskbar preview) must skip
 * the exit animation so it never flashes visible on screen before unmounting.
 */
export function shouldAnimateWindowClose(
  isMinimized: boolean,
  animationsEnabled: boolean,
  fpsBoost: boolean
): boolean {
  if (isMinimized) return false;
  return animationsEnabled && !fpsBoost;
}

