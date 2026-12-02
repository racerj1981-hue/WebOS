/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFluentRevealPoint, formatSnapZoneLabel } from './fluentHover';

test('computeFluentRevealPoint computes accurate local coordinates and percentages', () => {
  const pt = computeFluentRevealPoint(150, 75, { left: 100, top: 50, width: 200, height: 100 });
  assert.deepEqual(pt, { x: 50, y: 25, xPct: 25, yPct: 25 });
});

test('computeFluentRevealPoint clamps out-of-bounds pointer positions cleanly', () => {
  const topLeft = computeFluentRevealPoint(10, 5, { left: 100, top: 50, width: 80, height: 40 });
  assert.deepEqual(topLeft, { x: 0, y: 0, xPct: 0, yPct: 0 });

  const bottomRight = computeFluentRevealPoint(999, 999, { left: 100, top: 50, width: 80, height: 40 });
  assert.deepEqual(bottomRight, { x: 80, y: 40, xPct: 100, yPct: 100 });
});

test('computeFluentRevealPoint handles zero-sized rects without NaN or Infinity', () => {
  const pt = computeFluentRevealPoint(20, 20, { left: 20, top: 20, width: 0, height: 0 });
  assert.equal(Number.isFinite(pt.xPct), true);
  assert.equal(Number.isFinite(pt.yPct), true);
});

test('formatSnapZoneLabel returns clear Windows 11 snap layout labels', () => {
  assert.equal(formatSnapZoneLabel('left'), 'Snap left half');
  assert.equal(formatSnapZoneLabel('left-wide'), 'Snap left (67%)');
  assert.equal(formatSnapZoneLabel('center-third'), 'Snap center third');
  assert.equal(formatSnapZoneLabel('bottom-right'), 'Snap bottom-right quarter');
  assert.equal(formatSnapZoneLabel(null), 'Choose a snap layout');
});
