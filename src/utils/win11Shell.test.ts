import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getComplementarySnapZone,
  computeKeyboardSnapTransition,
  detectAeroShakeGesture,
  renameVirtualDesktop,
  moveWindowToDesktop,
  stepVirtualDesktopId,
  bringWindowToFront,
  assignNextWindowZIndex,
  computeTopSnapBarPhase,
  getNextActiveWindowIdAfterClose,
  formatWin11LockScreenClock,
  resolveStartButtonInteraction,
  computeWinXAnchorLeft,
  shouldToggleStartOnMetaKeyUp,
  resolveTaskbarBounceSpec,
} from './win11Shell';
import type { AppWindow } from '../types';

test('getComplementarySnapZone returns matching opposite zones for Snap Assist', () => {
  assert.equal(getComplementarySnapZone('left'), 'right');
  assert.equal(getComplementarySnapZone('right'), 'left');
  assert.equal(getComplementarySnapZone('left-wide'), 'right-narrow');
  assert.equal(getComplementarySnapZone('right-narrow'), 'left-wide');
  assert.equal(getComplementarySnapZone('top-left'), 'top-right');
  assert.equal(getComplementarySnapZone('bottom-right'), 'bottom-left');
  assert.equal(getComplementarySnapZone('max'), null);
  assert.equal(getComplementarySnapZone('center-third'), null);
});

test('computeKeyboardSnapTransition handles Win+Arrow snap, quadrant, maximize, restore, and minimize', () => {
  const normal = { isMaximized: false, isMinimized: false, snapZone: null };
  assert.deepEqual(computeKeyboardSnapTransition(normal, 'left'), { type: 'snap', zone: 'left' });
  assert.deepEqual(computeKeyboardSnapTransition(normal, 'right'), { type: 'snap', zone: 'right' });
  assert.deepEqual(computeKeyboardSnapTransition(normal, 'up'), { type: 'maximize' });
  assert.deepEqual(computeKeyboardSnapTransition(normal, 'down'), { type: 'minimize' });

  const snappedLeft = { isMaximized: false, isMinimized: false, snapZone: 'left' as const };
  assert.deepEqual(computeKeyboardSnapTransition(snappedLeft, 'right'), { type: 'restore' });
  assert.deepEqual(computeKeyboardSnapTransition(snappedLeft, 'up'), { type: 'snap', zone: 'top-left' });
  assert.deepEqual(computeKeyboardSnapTransition(snappedLeft, 'down'), { type: 'snap', zone: 'bottom-left' });

  const maxed = { isMaximized: true, isMinimized: false, snapZone: 'max' as const };
  assert.deepEqual(computeKeyboardSnapTransition(maxed, 'down'), { type: 'restore' });
  assert.deepEqual(computeKeyboardSnapTransition(maxed, 'up'), { type: 'noop' });
});

test('detectAeroShakeGesture detects rapid horizontal reversals and ignores normal drags', () => {
  const steadyDrag = [
    { x: 100, t: 100 },
    { x: 150, t: 160 },
    { x: 210, t: 220 },
    { x: 290, t: 280 },
    { x: 360, t: 340 },
  ];
  assert.equal(detectAeroShakeGesture(steadyDrag, 350), false);

  const briskShake = [
    { x: 200, t: 100 },
    { x: 270, t: 180 },
    { x: 195, t: 260 },
    { x: 268, t: 340 },
    { x: 190, t: 430 },
  ];
  assert.equal(detectAeroShakeGesture(briskShake, 460), true);

  // Stale samples outside 680ms window should not trigger
  assert.equal(detectAeroShakeGesture(briskShake, 1400), false);
});

test('renameVirtualDesktop trims, caps length, and ignores blank names', () => {
  const list = [
    { id: 'desktop-1', name: 'Desktop 1' },
    { id: 'desktop-2', name: 'Desktop 2' },
  ];
  const renamed = renameVirtualDesktop(list, 'desktop-2', '  Gaming & Media  ');
  assert.equal(renamed[1].name, 'Gaming & Media');
  assert.equal(renamed[0].name, 'Desktop 1');

  const blank = renameVirtualDesktop(list, 'desktop-1', '   ');
  assert.equal(blank, list);
});

test('moveWindowToDesktop reassigns window desktopId only for valid targets', () => {
  const desktops = [
    { id: 'desktop-1', name: 'Desktop 1' },
    { id: 'desktop-2', name: 'Desktop 2' },
  ];
  const wins: AppWindow[] = [
    {
      id: 'w1',
      appId: 'calc',
      title: 'Calculator',
      iconName: 'calc',
      x: 100,
      y: 100,
      width: 340,
      height: 520,
      isMinimized: false,
      isMaximized: false,
      zIndex: 10,
      desktopId: 'desktop-1',
    },
  ];
  const moved = moveWindowToDesktop(wins, 'w1', 'desktop-2', desktops);
  assert.equal(moved[0].desktopId, 'desktop-2');

  const invalid = moveWindowToDesktop(wins, 'w1', 'nonexistent', desktops);
  assert.equal(invalid, wins);
});

test('stepVirtualDesktopId switches desktops cleanly within bounds', () => {
  const desktops = [
    { id: 'desktop-1', name: 'Desktop 1' },
    { id: 'desktop-2', name: 'Desktop 2' },
    { id: 'desktop-3', name: 'Desktop 3' },
  ];
  assert.deepEqual(stepVirtualDesktopId(desktops, 'desktop-1', 1), {
    nextId: 'desktop-2',
    changed: true,
    direction: 'right',
  });
  assert.deepEqual(stepVirtualDesktopId(desktops, 'desktop-1', -1), {
    nextId: 'desktop-1',
    changed: false,
    direction: 'left',
  });
  assert.deepEqual(stepVirtualDesktopId(desktops, 'desktop-3', 1), {
    nextId: 'desktop-3',
    changed: false,
    direction: 'right',
  });
});

test('bringWindowToFront compacts zIndex tightly and avoids unbounded growth over 100 clicks', () => {
  let wins = [
    { id: 'w1', zIndex: 1, isMinimized: false },
    { id: 'w2', zIndex: 2, isMinimized: false },
    { id: 'w3', zIndex: 3, isMinimized: true },
  ];

  // Repeatedly clicking an already-topmost window returns exact same reference & never increments zIndex
  const focusedW2 = bringWindowToFront(wins, 'w2');
  assert.equal(focusedW2.find((w) => w.id === 'w2')?.zIndex, 3);
  const repeated = bringWindowToFront(focusedW2, 'w2');
  assert.equal(repeated, focusedW2);

  // 100 alternating focus clicks never exceed windows.length
  let cur = focusedW2;
  for (let i = 0; i < 100; i++) {
    const id = i % 3 === 0 ? 'w1' : i % 3 === 1 ? 'w2' : 'w3';
    cur = bringWindowToFront(cur, id);
    const maxZ = Math.max(...cur.map((w) => w.zIndex));
    assert.ok(maxZ <= cur.length, `expected zIndex <= ${cur.length}, got ${maxZ}`);
  }
  assert.equal(cur.find((w) => w.id === 'w3')?.isMinimized, false);
});

test('assignNextWindowZIndex normalizes sparse z-indices and returns sequential nextZ', () => {
  const { normalized, nextZ } = assignNextWindowZIndex([
    { id: 'a', zIndex: 45 },
    { id: 'b', zIndex: 12 },
    { id: 'c', zIndex: 88 },
  ]);
  assert.equal(nextZ, 4);
  assert.deepEqual(
    normalized.map((w) => ({ id: w.id, zIndex: w.zIndex })),
    [
      { id: 'a', zIndex: 2 },
      { id: 'b', zIndex: 1 },
      { id: 'c', zIndex: 3 },
    ]
  );
});

test('computeTopSnapBarPhase prevents accidental snap bar drop on slight upward drags', () => {
  // Nudging a freshly opened window up to y=30 only shows the non-interactive peek pill
  assert.equal(computeTopSnapBarPhase(30, false, false), 'peek');
  assert.equal(computeTopSnapBarPhase(52, false, false), 'none');
  // Reaching the very top edge expands the full snap bar
  assert.equal(computeTopSnapBarPhase(10, false, false), 'expanded');
  // Once expanded, hysteresis keeps it open while selecting a layout down to y=60
  assert.equal(computeTopSnapBarPhase(44, true, false), 'expanded');
  assert.equal(computeTopSnapBarPhase(64, true, false), 'none');
  // Active zone hover always keeps it expanded
  assert.equal(computeTopSnapBarPhase(75, true, true), 'expanded');
});

test('getNextActiveWindowIdAfterClose promotes next topmost visible non-closing window on active desktop', () => {
  const wins = [
    { id: 'w1', zIndex: 1, isMinimized: false, desktopId: 'desktop-1' },
    { id: 'w2', zIndex: 3, isMinimized: false, desktopId: 'desktop-1' },
    { id: 'w3', zIndex: 4, isMinimized: true, desktopId: 'desktop-1' },
    { id: 'w4', zIndex: 5, isMinimized: false, desktopId: 'desktop-2' },
    { id: 'w5', zIndex: 2, isMinimized: false, desktopId: 'desktop-1' },
  ];

  // Closing topmost w2 on desktop-1 skips minimized w3 and desktop-2 w4, picks w5 (zIndex 2)
  assert.equal(getNextActiveWindowIdAfterClose(wins, ['w2'], 'desktop-1'), 'w5');
  // Closing both w2 and w5 falls back to w1
  assert.equal(getNextActiveWindowIdAfterClose(wins, ['w2', 'w5'], 'desktop-1'), 'w1');
  // Closing all visible windows on desktop-1 returns null
  assert.equal(getNextActiveWindowIdAfterClose(wins, ['w2', 'w5', 'w1'], 'desktop-1'), null);
});

test('formatWin11LockScreenClock omits AM/PM in 12h mode and supports 24h mode', () => {
  const midnight = new Date(2026, 11, 1, 0, 5); // Dec 1, 2026 00:05
  assert.equal(formatWin11LockScreenClock(midnight, false).time, '12:05');
  assert.equal(formatWin11LockScreenClock(midnight, true).time, '00:05');
  assert.equal(formatWin11LockScreenClock(midnight, false).date, 'Tuesday, December 1');

  const afternoon = new Date(2026, 11, 1, 15, 42); // 3:42 PM
  assert.equal(formatWin11LockScreenClock(afternoon, false).time, '3:42');
  assert.equal(formatWin11LockScreenClock(afternoon, true).time, '15:42');
  assert.ok(!formatWin11LockScreenClock(afternoon, false).time.includes('PM'));
});

test('resolveStartButtonInteraction keeps Start Menu and Win+X mutually exclusive and responsive', () => {
  // Left-click from idle opens Start
  assert.deepEqual(
    resolveStartButtonInteraction('left-click', { isStartMenuOpen: false, isWinXOpen: false }),
    { nextStartOpen: true, nextWinXOpen: false }
  );
  // Left-click while Start is open closes Start
  assert.deepEqual(
    resolveStartButtonInteraction('left-click', { isStartMenuOpen: true, isWinXOpen: false }),
    { nextStartOpen: false, nextWinXOpen: false }
  );
  // Right-click while Start is open closes Start and opens ONLY Win+X
  assert.deepEqual(
    resolveStartButtonInteraction('right-click', { isStartMenuOpen: true, isWinXOpen: false }),
    { nextStartOpen: false, nextWinXOpen: true }
  );
  // Left-click while Win+X is open closes Win+X and opens Start
  assert.deepEqual(
    resolveStartButtonInteraction('left-click', { isStartMenuOpen: false, isWinXOpen: true }),
    { nextStartOpen: true, nextWinXOpen: false }
  );
  // Second right-click closes Win+X cleanly
  assert.deepEqual(
    resolveStartButtonInteraction('right-click', { isStartMenuOpen: false, isWinXOpen: true }),
    { nextStartOpen: false, nextWinXOpen: false }
  );
});

test('computeWinXAnchorLeft anchors directly above Start button and clamps inside viewport', () => {
  assert.equal(computeWinXAnchorLeft(512.4, 1440, true, 256), 512);
  assert.equal(computeWinXAnchorLeft(4, 1440, false, 256), 12);
  assert.equal(computeWinXAnchorLeft(1380, 1440, true, 256), 1440 - 256 - 12);
  assert.equal(computeWinXAnchorLeft(null, 1440, false, 256), 12);
});

test('shouldToggleStartOnMetaKeyUp only fires on standalone Meta key release', () => {
  assert.equal(shouldToggleStartOnMetaKeyUp(true, 'Meta'), true);
  assert.equal(shouldToggleStartOnMetaKeyUp(false, 'Meta'), false);
  assert.equal(shouldToggleStartOnMetaKeyUp(true, 'e'), false);
});

test('resolveTaskbarBounceSpec uses transform-only keyframes ending at identity scale(1)', () => {
  const launch = resolveTaskbarBounceSpec('launch');
  const minimize = resolveTaskbarBounceSpec('minimize');
  assert.equal(launch.keyframes[launch.keyframes.length - 1].transform, 'translate3d(0, 0, 0) scale(1)');
  assert.equal(minimize.keyframes[minimize.keyframes.length - 1].transform, 'translate3d(0, 0, 0) scale(1)');
  // Ensure no opacity keyframe can ever hide an icon
  for (const frame of [...launch.keyframes, ...minimize.keyframes]) {
    assert.equal('opacity' in frame, false);
  }
});
