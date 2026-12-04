/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppWindow, SnapMode } from '../types';
import { VirtualDesktop } from './win11Features';

/**
 * Returns the complementary Snap Assist zone when a window snaps to one half/side.
 * Returns null for full maximize or center-third where Snap Assist does not prompt.
 */
export function getComplementarySnapZone(zone: SnapMode): SnapMode | null {
  switch (zone) {
    case 'left':
      return 'right';
    case 'right':
      return 'left';
    case 'left-wide':
      return 'right-narrow';
    case 'right-narrow':
      return 'left-wide';
    case 'left-third':
      return 'center-third';
    case 'right-third':
      return 'center-third';
    case 'top-left':
      return 'top-right';
    case 'top-right':
      return 'top-left';
    case 'bottom-left':
      return 'bottom-right';
    case 'bottom-right':
      return 'bottom-left';
    case 'max':
    case 'center-third':
    default:
      return null;
  }
}

export type KeyboardSnapDirection = 'left' | 'right' | 'up' | 'down';

export type KeyboardSnapAction =
  | { type: 'snap'; zone: SnapMode }
  | { type: 'maximize' }
  | { type: 'restore' }
  | { type: 'minimize' }
  | { type: 'noop' };

/**
 * Authentic Windows 11 Win+Arrow keyboard snap state machine.
 */
export function computeKeyboardSnapTransition(
  win: Pick<AppWindow, 'isMaximized' | 'isMinimized' | 'snapZone'>,
  direction: KeyboardSnapDirection
): KeyboardSnapAction {
  if (win.isMinimized) return { type: 'noop' };

  if (direction === 'up') {
    if (win.snapZone === 'bottom-left') return { type: 'snap', zone: 'left' };
    if (win.snapZone === 'bottom-right') return { type: 'snap', zone: 'right' };
    if (win.snapZone === 'left') return { type: 'snap', zone: 'top-left' };
    if (win.snapZone === 'right') return { type: 'snap', zone: 'top-right' };
    if (win.isMaximized) return { type: 'noop' };
    return { type: 'maximize' };
  }

  if (direction === 'down') {
    if (win.isMaximized) return { type: 'restore' };
    if (win.snapZone === 'top-left') return { type: 'snap', zone: 'left' };
    if (win.snapZone === 'top-right') return { type: 'snap', zone: 'right' };
    if (win.snapZone === 'left') return { type: 'snap', zone: 'bottom-left' };
    if (win.snapZone === 'right') return { type: 'snap', zone: 'bottom-right' };
    if (win.snapZone) return { type: 'restore' };
    return { type: 'minimize' };
  }

  if (direction === 'left') {
    if (win.snapZone === 'right' || win.snapZone === 'right-narrow' || win.snapZone === 'right-third') {
      return { type: 'restore' };
    }
    if (win.snapZone === 'top-right') return { type: 'snap', zone: 'top-left' };
    if (win.snapZone === 'bottom-right') return { type: 'snap', zone: 'bottom-left' };
    return { type: 'snap', zone: 'left' };
  }

  // direction === 'right'
  if (win.snapZone === 'left' || win.snapZone === 'left-wide' || win.snapZone === 'left-third') {
    return { type: 'restore' };
  }
  if (win.snapZone === 'top-left') return { type: 'snap', zone: 'top-right' };
  if (win.snapZone === 'bottom-left') return { type: 'snap', zone: 'bottom-right' };
  return { type: 'snap', zone: 'right' };
}

export interface ShakeSample {
  x: number;
  t: number;
}

/**
 * Pure Windows 11 Title Bar Window Shake (Aero Shake) gesture detector.
 * Triggers when pointer performs >= 3 brisk horizontal direction reversals (>= 26px per stroke)
 * inside a rolling 680ms window.
 */
export function detectAeroShakeGesture(samples: ShakeSample[], nowMs: number): boolean {
  const recent = samples.filter((s) => nowMs - s.t <= 680);
  if (recent.length < 4) return false;

  let lastDir: -1 | 0 | 1 = 0;
  let anchorX = recent[0].x;
  let reversals = 0;

  for (let i = 1; i < recent.length; i++) {
    const dx = recent[i].x - anchorX;
    if (Math.abs(dx) < 26) continue;
    const dir: -1 | 1 = dx > 0 ? 1 : -1;
    if (lastDir !== 0 && dir !== lastDir) {
      reversals += 1;
    }
    lastDir = dir;
    anchorX = recent[i].x;
  }

  return reversals >= 3;
}

/**
 * Renames a Virtual Desktop while keeping non-empty trimmed labels up to 32 chars.
 */
export function renameVirtualDesktop(
  desktops: VirtualDesktop[],
  desktopId: string,
  draftName: string
): VirtualDesktop[] {
  const clean = draftName.trim().slice(0, 32);
  if (!clean) return desktops;
  return desktops.map((d) => (d.id === desktopId ? { ...d, name: clean } : d));
}

/**
 * Moves a window to a target Virtual Desktop ID if the target desktop exists.
 */
export function moveWindowToDesktop(
  windows: AppWindow[],
  windowId: string,
  targetDesktopId: string,
  desktops: VirtualDesktop[]
): AppWindow[] {
  if (!desktops.some((d) => d.id === targetDesktopId)) return windows;
  return windows.map((w) =>
    w.id === windowId ? { ...w, desktopId: targetDesktopId } : w
  );
}

/**
 * Steps between Virtual Desktops for Ctrl+Win+Left / Ctrl+Win+Right shortcuts.
 */
export function stepVirtualDesktopId(
  desktops: VirtualDesktop[],
  activeDesktopId: string,
  delta: -1 | 1
): { nextId: string; changed: boolean; direction: 'left' | 'right' } {
  const direction = delta > 0 ? 'right' : 'left';
  if (desktops.length <= 1) {
    return { nextId: activeDesktopId, changed: false, direction };
  }
  const idx = desktops.findIndex((d) => d.id === activeDesktopId);
  if (idx === -1) {
    return { nextId: desktops[0].id, changed: desktops[0].id !== activeDesktopId, direction };
  }
  const nextIdx = Math.max(0, Math.min(desktops.length - 1, idx + delta));
  const nextId = desktops[nextIdx].id;
  return { nextId, changed: nextId !== activeDesktopId, direction };
}

export type ProjectDisplayMode = 'pc-only' | 'duplicate' | 'extend' | 'second-only';

export const PROJECT_DISPLAY_MODES: {
  id: ProjectDisplayMode;
  title: string;
  description: string;
}[] = [
  {
    id: 'pc-only',
    title: 'PC screen only',
    description: 'Use only your primary Windows 11 display',
  },
  {
    id: 'duplicate',
    title: 'Duplicate',
    description: 'Mirror your desktop across both connected displays',
  },
  {
    id: 'extend',
    title: 'Extend',
    description: 'Spread your workspace across two side-by-side displays',
  },
  {
    id: 'second-only',
    title: 'Second screen only',
    description: 'Show everything on the external display only',
  },
];

export type TopSnapBarPhase = 'none' | 'peek' | 'expanded';

/**
 * Brings a target window to the top of the z-order while keeping all z-index values
 * tightly compacted in [1..windows.length] so windows never leak above shell flyouts/taskbar.
 * Returns the original array reference unchanged when the window is already active on top.
 */
export function bringWindowToFront<T extends { id: string; zIndex: number; isMinimized: boolean }>(
  windows: T[],
  targetId: string
): T[] {
  const target = windows.find((w) => w.id === targetId);
  if (!target) return windows;

  const count = windows.length;
  const allBounded = windows.every((w) => w.zIndex >= 1 && w.zIndex <= count);
  const alreadyStrictlyOnTop =
    !target.isMinimized &&
    allBounded &&
    windows.every((w) => w.id === targetId || w.zIndex < target.zIndex);

  if (alreadyStrictlyOnTop) {
    return windows;
  }

  const othersSorted = windows
    .filter((w) => w.id !== targetId)
    .sort((a, b) => a.zIndex - b.zIndex);

  const zMap = new Map<string, number>();
  othersSorted.forEach((w, idx) => {
    zMap.set(w.id, idx + 1);
  });
  zMap.set(targetId, count);

  return windows.map((w) => {
    const nextZ = zMap.get(w.id) ?? 1;
    if (w.id === targetId) {
      if (w.zIndex === nextZ && !w.isMinimized) return w;
      return { ...w, zIndex: nextZ, isMinimized: false };
    }
    return w.zIndex === nextZ ? w : { ...w, zIndex: nextZ };
  });
}

/**
 * Compacts existing window z-index values into [1..windows.length] and returns the next
 * sequential zIndex (windows.length + 1) for a newly launched window.
 */
export function assignNextWindowZIndex<T extends { zIndex: number }>(
  windows: T[]
): { normalized: T[]; nextZ: number } {
  if (windows.length === 0) {
    return { normalized: windows, nextZ: 1 };
  }
  const indexed = windows.map((w, index) => ({ w, index }));
  indexed.sort((a, b) => a.w.zIndex - b.w.zIndex || a.index - b.index);

  const zByIndex = new Map<number, number>();
  indexed.forEach((entry, rank) => {
    zByIndex.set(entry.index, rank + 1);
  });

  let changed = false;
  const normalized = windows.map((w, index) => {
    const nextZ = zByIndex.get(index) ?? index + 1;
    if (w.zIndex !== nextZ) {
      changed = true;
      return { ...w, zIndex: nextZ };
    }
    return w;
  });

  return {
    normalized: changed ? normalized : windows,
    nextZ: windows.length + 1,
  };
}

/**
 * Computes the Windows 11 Top-Center Snap Bar phase with hysteresis so nudging a window
 * slightly upward never unexpectedly expands the snap bar underneath the cursor.
 */
export function computeTopSnapBarPhase(
  clientY: number,
  wasExpanded: boolean,
  hasHoveredZone: boolean
): TopSnapBarPhase {
  if (hasHoveredZone) return 'expanded';
  if (wasExpanded && clientY <= 60) return 'expanded';
  if (clientY <= 14) return 'expanded';
  if (clientY <= 48) return 'peek';
  return 'none';
}

/**
 * Picks the next topmost visible, non-closing window on the active virtual desktop
 * so closing a window smoothly hands focus to the window underneath without flashing null.
 */
export function getNextActiveWindowIdAfterClose<
  T extends { id: string; zIndex: number; isMinimized: boolean; desktopId?: string }
>(
  windows: T[],
  closingIds: ReadonlyArray<string>,
  activeDesktopId: string
): string | null {
  const closingSet = new Set(closingIds);
  let best: T | null = null;
  for (const w of windows) {
    if (closingSet.has(w.id)) continue;
    if (w.isMinimized) continue;
    if ((w.desktopId || 'desktop-1') !== activeDesktopId) continue;
    if (!best || w.zIndex > best.zIndex) {
      best = w;
    }
  }
  return best ? best.id : null;
}

/**
 * Formats the authentic Windows 11 24H2 Lock Screen clock without AM/PM suffix
 * (e.g. "9:05" or "12:30" in 12h mode, "09:05" or "14:30" in 24h mode)
 * alongside the full localized weekday + month + day string.
 */
export function formatWin11LockScreenClock(
  date: Date,
  use24Hour = false
): { time: string; date: string } {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const time = use24Hour
    ? `${String(hours).padStart(2, '0')}:${minutes}`
    : `${hours % 12 === 0 ? 12 : hours % 12}:${minutes}`;

  const dateLabel = date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return { time, date: dateLabel };
}

export interface StartButtonMenuState {
  isStartMenuOpen: boolean;
  isWinXOpen: boolean;
}

export interface StartButtonMenuTransition {
  nextStartOpen: boolean;
  nextWinXOpen: boolean;
}

/**
 * Deterministic Windows 11 Start button state machine ensuring Start Menu and
 * Win+X Quick Link menu are always mutually exclusive:
 * - Left-click while Win+X is open closes Win+X and opens Start Menu.
 * - Left-click while Start Menu is open closes Start Menu.
 * - Left-click while both are closed opens Start Menu.
 * - Right-click closes Start Menu and toggles Win+X.
 */
export function resolveStartButtonInteraction(
  action: 'left-click' | 'right-click',
  state: StartButtonMenuState
): StartButtonMenuTransition {
  if (action === 'right-click') {
    return {
      nextStartOpen: false,
      nextWinXOpen: !state.isWinXOpen,
    };
  }
  if (state.isWinXOpen) {
    return {
      nextStartOpen: true,
      nextWinXOpen: false,
    };
  }
  return {
    nextStartOpen: !state.isStartMenuOpen,
    nextWinXOpen: false,
  };
}

/**
 * Computes a clamped viewport-left pixel position for the Win+X Quick Link menu
 * anchored directly above the Start button across both centered and left-aligned taskbars.
 */
export function computeWinXAnchorLeft(
  buttonLeft: number | null,
  viewportWidth: number,
  isCenter: boolean,
  menuWidth = 256
): number {
  const margin = 12;
  const maxLeft = Math.max(margin, viewportWidth - menuWidth - margin);
  if (typeof buttonLeft === 'number' && Number.isFinite(buttonLeft)) {
    return Math.max(margin, Math.min(maxLeft, Math.round(buttonLeft)));
  }
  const fallback = isCenter ? Math.round(viewportWidth / 2 - 210) : margin;
  return Math.max(margin, Math.min(maxLeft, fallback));
}

/**
 * Returns true only when the user released a standalone Windows/Meta key tap
 * (no key-repeat, no shortcut chord such as Win+E / Cmd+C).
 */
export function shouldToggleStartOnMetaKeyUp(
  metaSoloDown: boolean,
  key: string
): boolean {
  return metaSoloDown && key === 'Meta';
}

export interface TaskbarBounceSpec {
  keyframes: Array<{ transform: string; offset?: number; easing?: string }>;
  durationMs: number;
}

/**
 * Returns GPU-composited transform-only WAAPI keyframes for taskbar icon bounce
 * (never toggles opacity or mounts/unmounts DOM nodes so image icons never flicker).
 */
export function resolveTaskbarBounceSpec(
  kind: 'launch' | 'minimize'
): TaskbarBounceSpec {
  if (kind === 'minimize') {
    return {
      durationMs: 210,
      keyframes: [
        { transform: 'translate3d(0, 0, 0) scale(0.9)', offset: 0, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { transform: 'translate3d(0, 2.5px, 0) scale(0.92)', offset: 0.45, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
        { transform: 'translate3d(0, 0, 0) scale(1)', offset: 1 },
      ],
    };
  }
  return {
    durationMs: 235,
    keyframes: [
      { transform: 'translate3d(0, 1px, 0) scale(0.88)', offset: 0, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      { transform: 'translate3d(0, -2.5px, 0) scale(1.03)', offset: 0.5, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
      { transform: 'translate3d(0, 0, 0) scale(1)', offset: 1 },
    ],
  };
}


