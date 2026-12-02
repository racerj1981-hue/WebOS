/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';

export interface FluentRevealPoint {
  x: number;
  y: number;
  xPct: number;
  yPct: number;
}

/**
 * Computes clamped local pointer coordinates inside a surface bounding rect
 * for Windows 11 Fluent Reveal specular hover highlights.
 */
export function computeFluentRevealPoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number }
): FluentRevealPoint {
  const safeWidth = rect.width > 0 ? rect.width : 1;
  const safeHeight = rect.height > 0 ? rect.height : 1;
  const rawX = clientX - rect.left;
  const rawY = clientY - rect.top;
  const x = Math.max(0, Math.min(safeWidth, rawX));
  const y = Math.max(0, Math.min(safeHeight, rawY));
  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    xPct: Math.round((x / safeWidth) * 1000) / 10,
    yPct: Math.round((y / safeHeight) * 1000) / 10,
  };
}

/**
 * Maps a Windows 11 Snap Layout zone identifier to a concise human-readable label
 * displayed in the Maximize button Snap Layouts hover flyout.
 */
export function formatSnapZoneLabel(zone: string | null): string {
  switch (zone) {
    case 'left':
      return 'Snap left half';
    case 'right':
      return 'Snap right half';
    case 'left-wide':
      return 'Snap left (67%)';
    case 'right-narrow':
      return 'Snap right (33%)';
    case 'left-third':
      return 'Snap left third';
    case 'center-third':
      return 'Snap center third';
    case 'right-third':
      return 'Snap right third';
    case 'top-left':
      return 'Snap top-left quarter';
    case 'top-right':
      return 'Snap top-right quarter';
    case 'bottom-left':
      return 'Snap bottom-left quarter';
    case 'bottom-right':
      return 'Snap bottom-right quarter';
    case 'max':
      return 'Maximize window';
    default:
      return 'Choose a snap layout';
  }
}

/**
 * Lightweight pointer-move handler that updates CSS variables `--win-hx` and `--win-hy`
 * directly on the target element without triggering React re-renders.
 */
export function handleFluentRevealMove(e: React.PointerEvent<HTMLElement> | React.MouseEvent<HTMLElement>): void {
  const el = e.currentTarget;
  if (!el) return;
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  if (
    docEl?.dataset.fpsBoost === 'true' ||
    docEl?.dataset.reduceAnimations === 'true'
  ) {
    return;
  }
  const rect = el.getBoundingClientRect();
  const pt = computeFluentRevealPoint(e.clientX, e.clientY, rect);
  el.style.setProperty('--win-hx', `${pt.x}px`);
  el.style.setProperty('--win-hy', `${pt.y}px`);
}
