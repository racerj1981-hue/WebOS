/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DesktopShortcut, SnapMode } from '../types';

export const TASKBAR_HEIGHT = 48;

export interface ShortcutPosition {
  x: number;
  y: number;
}

export function getShortcutCellDimensions(iconSize: 'small' | 'medium' | 'large') {
  if (iconSize === 'small') {
    return { width: 76, height: 78, gapX: 12, gapY: 10 };
  }
  if (iconSize === 'large') {
    return { width: 98, height: 102, gapX: 14, gapY: 12 };
  }
  return { width: 84, height: 88, gapX: 12, gapY: 12 };
}

export function computeDefaultShortcutPositions(
  shortcuts: DesktopShortcut[],
  viewportHeight: number,
  iconSize: 'small' | 'medium' | 'large' = 'medium'
): Record<string, ShortcutPosition> {
  const { width, height, gapX, gapY } = getShortcutCellDimensions(iconSize);
  const startX = 12;
  const startY = 12;
  const usableHeight = Math.max(height + startY, viewportHeight - TASKBAR_HEIGHT - 16);
  const stepY = height + gapY;
  const stepX = width + gapX;
  const maxRows = Math.max(1, Math.floor((usableHeight - startY) / stepY));

  const positions: Record<string, ShortcutPosition> = {};
  shortcuts.forEach((sc, index) => {
    const col = Math.floor(index / maxRows);
    const row = index % maxRows;
    positions[sc.id] = {
      x: startX + col * stepX,
      y: startY + row * stepY,
    };
  });

  return positions;
}

/**
 * Merges saved desktop shortcut positions with the active shortcut list while ensuring
 * newly added shortcuts (such as InvisiProxy LTS on returning sessions) are placed into
 * unoccupied grid cells instead of colliding with existing saved icons.
 */
export function reconcileSavedShortcutPositions(
  shortcuts: DesktopShortcut[],
  savedPositions: Record<string, ShortcutPosition> | null | undefined,
  viewportHeight: number,
  iconSize: 'small' | 'medium' | 'large' = 'medium'
): Record<string, ShortcutPosition> {
  const defaults = computeDefaultShortcutPositions(shortcuts, viewportHeight, iconSize);
  if (!savedPositions || typeof savedPositions !== 'object') {
    return defaults;
  }

  const { width, height, gapX, gapY } = getShortcutCellDimensions(iconSize);
  const stepX = width + gapX;
  const stepY = height + gapY;
  const usableHeight = Math.max(height + 12, viewportHeight - TASKBAR_HEIGHT - 16);
  const maxRows = Math.max(1, Math.floor((usableHeight - 12) / stepY));

  const next: Record<string, ShortcutPosition> = {};
  const occupied: ShortcutPosition[] = [];
  const missing: DesktopShortcut[] = [];

  for (const sc of shortcuts) {
    const pos = savedPositions[sc.id];
    if (pos && typeof pos.x === 'number' && typeof pos.y === 'number' && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
      next[sc.id] = { x: pos.x, y: pos.y };
      occupied.push(next[sc.id]);
    } else {
      missing.push(sc);
    }
  }

  const isTaken = (cx: number, cy: number) =>
    occupied.some(
      (p) => Math.abs(p.x - cx) < stepX * 0.6 && Math.abs(p.y - cy) < stepY * 0.6
    );

  for (const sc of missing) {
    const preferred = defaults[sc.id];
    if (preferred && !isTaken(preferred.x, preferred.y)) {
      next[sc.id] = preferred;
      occupied.push(preferred);
      continue;
    }

    let placed: ShortcutPosition | null = null;
    for (let col = 0; col < 16 && !placed; col++) {
      for (let row = 0; row < maxRows; row++) {
        const cx = 12 + col * stepX;
        const cy = 12 + row * stepY;
        if (!isTaken(cx, cy)) {
          placed = { x: cx, y: cy };
          occupied.push(placed);
          break;
        }
      }
    }
    next[sc.id] = placed || preferred || { x: 12, y: 12 };
  }

  return next;
}

export function clampShortcutPosition(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
  itemWidth = 84,
  itemHeight = 88
): ShortcutPosition {
  const minX = 4;
  const minY = 4;
  const maxX = Math.max(minX, viewportWidth - itemWidth - 4);
  const maxY = Math.max(minY, viewportHeight - TASKBAR_HEIGHT - itemHeight - 4);

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, x))),
    y: Math.round(Math.max(minY, Math.min(maxY, y))),
  };
}

export function snapPositionToGrid(
  pos: ShortcutPosition,
  iconSize: 'small' | 'medium' | 'large' = 'medium'
): ShortcutPosition {
  const { width, height, gapX, gapY } = getShortcutCellDimensions(iconSize);
  const stepX = width + gapX;
  const stepY = height + gapY;
  const col = Math.max(0, Math.round((pos.x - 12) / stepX));
  const row = Math.max(0, Math.round((pos.y - 12) / stepY));
  return {
    x: 12 + col * stepX,
    y: 12 + row * stepY,
  };
}

export function getGridBounds(
  viewportWidth: number,
  viewportHeight: number,
  iconSize: 'small' | 'medium' | 'large' = 'medium'
) {
  const { width, height, gapX, gapY } = getShortcutCellDimensions(iconSize);
  const stepX = width + gapX;
  const stepY = height + gapY;
  const maxCol = Math.max(0, Math.floor((viewportWidth - 12 - width) / stepX));
  const maxRow = Math.max(0, Math.floor((viewportHeight - TASKBAR_HEIGHT - 12 - height) / stepY));
  return { stepX, stepY, maxCol, maxRow, width, height };
}

export function positionToGridCell(
  pos: ShortcutPosition,
  viewportWidth: number,
  viewportHeight: number,
  iconSize: 'small' | 'medium' | 'large' = 'medium'
): { col: number; row: number } {
  const { stepX, stepY, maxCol, maxRow } = getGridBounds(viewportWidth, viewportHeight, iconSize);
  const col = Math.max(0, Math.min(maxCol, Math.round((pos.x - 12) / stepX)));
  const row = Math.max(0, Math.min(maxRow, Math.round((pos.y - 12) / stepY)));
  return { col, row };
}

export function gridCellToPosition(
  col: number,
  row: number,
  iconSize: 'small' | 'medium' | 'large' = 'medium'
): ShortcutPosition {
  const { width, height, gapX, gapY } = getShortcutCellDimensions(iconSize);
  const stepX = width + gapX;
  const stepY = height + gapY;
  return {
    x: 12 + col * stepX,
    y: 12 + row * stepY,
  };
}

/**
 * Resolves final desktop positions on drop using authentic Windows 11 grid-cell snapping
 * with collision avoidance so dropped icons never overlap stationary ones.
 */
export function resolveDesktopDropPositions(
  currentPositions: Record<string, ShortcutPosition>,
  movedPositions: Record<string, ShortcutPosition>,
  allIds: string[],
  viewportWidth: number,
  viewportHeight: number,
  iconSize: 'small' | 'medium' | 'large' = 'medium',
  alignToGrid = true
): Record<string, ShortcutPosition> {
  const { maxCol, maxRow, width, height } = getGridBounds(viewportWidth, viewportHeight, iconSize);
  const movedIds = Object.keys(movedPositions);

  if (!alignToGrid) {
    const next = { ...currentPositions };
    for (const id of movedIds) {
      const target = movedPositions[id];
      next[id] = clampShortcutPosition(target.x, target.y, viewportWidth, viewportHeight, width, height);
    }
    return next;
  }

  const movedSet = new Set(movedIds);
  const occupied = new Set<string>();
  const next: Record<string, ShortcutPosition> = { ...currentPositions };

  // Reserve cells of stationary shortcuts first
  for (const id of allIds) {
    if (movedSet.has(id)) continue;
    const pos = currentPositions[id] || { x: 12, y: 12 };
    const cell = positionToGridCell(pos, viewportWidth, viewportHeight, iconSize);
    occupied.add(`${cell.col},${cell.row}`);
  }

  const findNearestFreeCell = (targetCol: number, targetRow: number): { col: number; row: number } => {
    const key = `${targetCol},${targetRow}`;
    if (!occupied.has(key)) return { col: targetCol, row: targetRow };

    const maxRadius = Math.max(maxCol, maxRow) + 2;
    for (let radius = 1; radius <= maxRadius; radius++) {
      let best: { col: number; row: number; dist: number } | null = null;
      for (let dc = -radius; dc <= radius; dc++) {
        for (let dr = -radius; dr <= radius; dr++) {
          if (Math.abs(dc) !== radius && Math.abs(dr) !== radius) continue;
          const c = targetCol + dc;
          const r = targetRow + dr;
          if (c < 0 || c > maxCol || r < 0 || r > maxRow) continue;
          if (occupied.has(`${c},${r}`)) continue;
          const dist = dc * dc + dr * dr;
          if (!best || dist < best.dist) {
            best = { col: c, row: r, dist };
          }
        }
      }
      if (best) return { col: best.col, row: best.row };
    }
    return { col: targetCol, row: targetRow };
  };

  for (const id of movedIds) {
    const desired = movedPositions[id];
    const desiredCell = positionToGridCell(desired, viewportWidth, viewportHeight, iconSize);
    const freeCell = findNearestFreeCell(desiredCell.col, desiredCell.row);
    occupied.add(`${freeCell.col},${freeCell.row}`);
    next[id] = gridCellToPosition(freeCell.col, freeCell.row, iconSize);
  }

  return next;
}

export function reorderArrayItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

/**
 * Finds the nearest slot index to a dragged center point while applying hysteresis
 * against `currentIdx` so boundary micro-jitter does not rapidly swap neighbors.
 */
export function computeClosestSlotIndex(
  point: { x: number; y: number },
  slots: { x: number; y: number }[],
  currentIdx: number,
  hysteresisPx = 8
): number {
  if (slots.length === 0) return currentIdx;
  const safeCurrent = Math.max(0, Math.min(slots.length - 1, currentIdx));
  const currentSlot = slots[safeCurrent];
  const currentDist = Math.hypot(point.x - currentSlot.x, point.y - currentSlot.y);

  let bestIdx = safeCurrent;
  let bestDist = Infinity;
  for (let i = 0; i < slots.length; i++) {
    const d = Math.hypot(point.x - slots[i].x, point.y - slots[i].y);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }

  if (bestIdx === safeCurrent) return safeCurrent;
  if (bestDist + Math.max(0, hysteresisPx) < currentDist) {
    return bestIdx;
  }
  return safeCurrent;
}

export function detectEdgeSnapZone(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number
): SnapMode | null {
  const usableBottom = viewportHeight - TASKBAR_HEIGHT;
  const cornerThresh = 28;
  const edgeThresh = 12;

  if (clientX <= cornerThresh && clientY <= cornerThresh) return 'top-left';
  if (clientX >= viewportWidth - cornerThresh && clientY <= cornerThresh) return 'top-right';
  if (clientX <= cornerThresh && clientY >= usableBottom - cornerThresh) return 'bottom-left';
  if (clientX >= viewportWidth - cornerThresh && clientY >= usableBottom - cornerThresh) return 'bottom-right';

  if (clientX <= edgeThresh) return 'left';
  if (clientX >= viewportWidth - edgeThresh) return 'right';
  if (clientY <= 8) return 'max';

  return null;
}

export function getSnapBounds(
  snapMode: SnapMode,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number; width: number; height: number } {
  const sw = viewportWidth;
  const sh = Math.max(240, viewportHeight - TASKBAR_HEIGHT);
  const halfW = Math.floor(sw / 2);
  const halfH = Math.floor(sh / 2);
  const wideW = Math.floor(sw * 0.67);
  const thirdW = Math.floor(sw / 3);

  switch (snapMode) {
    case 'max':
      return { x: 0, y: 0, width: sw, height: sh };
    case 'left':
      return { x: 0, y: 0, width: halfW, height: sh };
    case 'right':
      return { x: halfW, y: 0, width: sw - halfW, height: sh };
    case 'left-wide':
      return { x: 0, y: 0, width: wideW, height: sh };
    case 'right-narrow':
      return { x: wideW, y: 0, width: sw - wideW, height: sh };
    case 'left-third':
      return { x: 0, y: 0, width: thirdW, height: sh };
    case 'center-third':
      return { x: thirdW, y: 0, width: thirdW, height: sh };
    case 'right-third':
      return { x: thirdW * 2, y: 0, width: sw - thirdW * 2, height: sh };
    case 'top-left':
      return { x: 0, y: 0, width: halfW, height: halfH };
    case 'top-right':
      return { x: halfW, y: 0, width: sw - halfW, height: halfH };
    case 'bottom-left':
      return { x: 0, y: halfH, width: halfW, height: sh - halfH };
    case 'bottom-right':
      return { x: halfW, y: halfH, width: sw - halfW, height: sh - halfH };
  }
}

export interface TargetRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function isPointerOverTargetRect(
  clientX: number,
  clientY: number,
  rect: TargetRect | null | undefined,
  paddingPx = 6
): boolean {
  if (!rect) return false;
  return (
    clientX >= rect.left - paddingPx &&
    clientX <= rect.right + paddingPx &&
    clientY >= rect.top - paddingPx &&
    clientY <= rect.bottom + paddingPx
  );
}

export function getDeletableShortcutIds(
  shortcutIds: string[],
  canDeleteFn: (shortcutId: string) => boolean
): string[] {
  return shortcutIds.filter((id) => id !== 'sc-recycle' && canDeleteFn(id));
}

/**
 * Authentic Windows 11 Explorer drag initiation threshold (SM_CXDRAG / SM_CYDRAG).
 * Normal drags engage briskly at 6px; rapid second clicks use a higher 16px guard so
 * double-click jitter never initiates a drag while immediate click-then-drag still works.
 */
export function getDesktopDragThresholdPx(isRapidSecondClick: boolean): number {
  return isRapidSecondClick ? 16 : 6;
}

export interface DesktopDragAppearance {
  stationaryOpacity: number;
  ghostOpacity: number;
  showOutline: boolean;
}

/**
 * Windows 11 Desktop Explorer drag visual contract:
 * - Stationary original icon stays fully visible at its starting slot (opacity 1)
 * - Floating preview under the cursor is semi-transparent (~0.45)
 * - No rectangular border/outline over either icon
 */
export function getDesktopDragAppearance(): DesktopDragAppearance {
  return {
    stationaryOpacity: 1,
    ghostOpacity: 0.45,
    showOutline: false,
  };
}

