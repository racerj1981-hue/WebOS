/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSnapRipple,
  createWin11ParticleBurst,
  resolveDwmWindowChrome,
  shouldEnableWin11Effects,
  stepWin11Particle,
} from './win11Effects';

test('resolveDwmWindowChrome returns deeper multi-layer shadow for active windows and none when maximized', () => {
  const maxChrome = resolveDwmWindowChrome(true, false, true);
  assert.equal(maxChrome.boxShadow, 'none');
  assert.equal(maxChrome.borderColor, 'transparent');

  const activeLight = resolveDwmWindowChrome(true, false, false);
  const inactiveLight = resolveDwmWindowChrome(false, false, false);
  assert.notEqual(activeLight.boxShadow, inactiveLight.boxShadow);
  assert.ok(activeLight.boxShadow.includes('inset 0 1px 0'));
  assert.ok(activeLight.boxShadow.includes('30px 64px'));
  assert.ok(inactiveLight.boxShadow.includes('14px 28px'));

  const accentBorderDark = resolveDwmWindowChrome(true, true, false, '#0078d4', true);
  assert.equal(accentBorderDark.borderColor, '#0078d4');
});

test('shouldEnableWin11Effects respects prefersReducedMotion, reduceAnimations, and fpsBoost', () => {
  assert.equal(shouldEnableWin11Effects(undefined, false), true);
  assert.equal(shouldEnableWin11Effects(undefined, true), false);
  assert.equal(shouldEnableWin11Effects({ reduceAnimations: true }, false), false);
  assert.equal(shouldEnableWin11Effects({ fpsBoost: true }, false), false);
  assert.equal(shouldEnableWin11Effects({ reduceAnimations: false, fpsBoost: false }, false), true);
});

test('createWin11ParticleBurst generates deterministic particles for snap-lock, recycle, install-complete, and action-pulse', () => {
  const snapParticles = createWin11ParticleBurst('snap-lock', 400, 300, '#0067c0', {
    count: 12,
    seed: 42,
    bounds: { x: 0, y: 0, width: 720, height: 852 },
  });
  assert.equal(snapParticles.length, 12);
  // Every snap-lock particle should sit along the snapped window perimeter
  for (const p of snapParticles) {
    const onHorizontalEdge = p.y <= 3 || p.y >= 849;
    const onVerticalEdge = p.x <= 3 || p.x >= 717;
    assert.ok(onHorizontalEdge || onVerticalEdge);
  }

  const recycleParticles = createWin11ParticleBurst('recycle', 80, 120, '#0067c0', { count: 10, seed: 7 });
  assert.equal(recycleParticles.length, 10);
  assert.ok(recycleParticles.every((p) => p.gravity > 0));

  const installParticles = createWin11ParticleBurst('install-complete', 500, 400, '#0078d4', { count: 18, seed: 9 });
  assert.equal(installParticles.length, 18);
  assert.ok(installParticles.some((p) => p.shape === 'sparkle'));

  const pulseParticles = createWin11ParticleBurst('action-pulse', 200, 200, '#0078d4', { count: 5, seed: 11 });
  assert.equal(pulseParticles[0].shape, 'ring');
});

test('stepWin11Particle advances motion and expires cleanly at maxLife', () => {
  const [p] = createWin11ParticleBurst('recycle', 100, 100, '#0067c0', { count: 1, seed: 99 });
  let cur = p;
  let steps = 0;
  while (cur && steps < 200) {
    const next = stepWin11Particle(cur);
    steps++;
    if (!next) {
      cur = null as unknown as typeof p;
      break;
    }
    cur = next;
  }
  assert.equal(steps, p.maxLife);
  assert.equal(cur, null);
});

test('createSnapRipple clamps coordinates cleanly inside viewport bounds', () => {
  const ripple = createSnapRipple('left', -12, 450, 1440, 900, '#0067c0', 77);
  assert.equal(ripple.x, 8);
  assert.equal(ripple.y, 450);
  assert.equal(ripple.zone, 'left');
  assert.equal(ripple.id, 77);
});
