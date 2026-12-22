/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SnapMode, SystemSettings } from '../types';
import { resolvePerformanceFlags } from './performanceProfile';

export type Win11ParticleKind = 'snap-lock' | 'recycle' | 'install-complete' | 'action-pulse';

export interface Win11Particle {
  id: number;
  kind: Win11ParticleKind;
  shape: 'circle' | 'sparkle' | 'shard' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  rotation: number;
  vr: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
}

export interface Win11SnapRipple {
  id: number;
  x: number;
  y: number;
  zone: SnapMode;
  accentColor: string;
  createdAt: number;
  durationMs: number;
}

export type Win11EffectEventDetail =
  | {
      type: 'particles';
      kind: Win11ParticleKind;
      x: number;
      y: number;
      accentColor?: string;
      count?: number;
      bounds?: { x: number; y: number; width: number; height: number };
    }
  | {
      type: 'snap-ripple';
      x: number;
      y: number;
      zone: SnapMode;
      accentColor?: string;
    };

export const WIN11_EFFECT_EVENT = 'win11-fx-event';

export interface DwmWindowChromeStyle {
  boxShadow: string;
  borderColor: string;
  innerHighlight: string;
}

/**
 * Computes authentic Windows 11 24H2 DWM window elevation shadow, hairline border,
 * and subtle top inner specular highlight. Preserves 100% solid opaque surfaces.
 */
export function resolveDwmWindowChrome(
  isActive: boolean,
  isDark: boolean,
  isMaximized: boolean,
  accentColor?: string,
  accentBorder = false
): DwmWindowChromeStyle {
  if (isMaximized) {
    return {
      boxShadow: 'none',
      borderColor: 'transparent',
      innerHighlight: 'none',
    };
  }

  const normalizedAccent = accentColor && /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#0067c0';

  if (isActive) {
    if (isDark) {
      return {
        borderColor: accentBorder ? normalizedAccent : 'rgba(255, 255, 255, 0.165)',
        innerHighlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.09), inset 0 0 0 1px rgba(255, 255, 255, 0.035)',
        boxShadow:
          '0 32px 68px -10px rgba(0, 0, 0, 0.86), 0 10px 24px -4px rgba(0, 0, 0, 0.60), 0 2px 6px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.09)',
      };
    }
    return {
      borderColor: accentBorder ? normalizedAccent : 'rgba(0, 0, 0, 0.21)',
      innerHighlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.78), inset 0 0 0 1px rgba(255, 255, 255, 0.28)',
      boxShadow:
        '0 30px 64px -10px rgba(0, 0, 0, 0.30), 0 10px 22px -4px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.78)',
    };
  }

  // Inactive Windows 11 DWM windows have noticeably softer, flatter ambient shadow
  if (isDark) {
    return {
      borderColor: 'rgba(255, 255, 255, 0.095)',
      innerHighlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.04)',
      boxShadow:
        '0 14px 30px -8px rgba(0, 0, 0, 0.56), 0 3px 10px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
    };
  }
  return {
    borderColor: 'rgba(0, 0, 0, 0.135)',
    innerHighlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.55)',
    boxShadow:
      '0 14px 28px -8px rgba(0, 0, 0, 0.16), 0 3px 9px rgba(0, 0, 0, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.55)',
  };
}

/**
 * Determines whether subtle Windows 11 Fluent motion particles & snap ripples should emit.
 */
export function shouldEnableWin11Effects(
  settings?: Partial<SystemSettings> | null,
  prefersReducedMotion = false
): boolean {
  if (prefersReducedMotion) return false;
  if (!settings) return true;
  if (settings.reduceAnimations === true) return false;
  const flags = resolvePerformanceFlags(settings as SystemSettings);
  return !flags.reduceAnimations;
}

/**
 * Generates refined, authentic Windows 11 Fluent 2 micro-particles for OS events.
 * Uses deterministic seeded distribution when `seed` is provided for unit testing.
 */
export function createWin11ParticleBurst(
  kind: Win11ParticleKind,
  originX: number,
  originY: number,
  accentColor = '#0067c0',
  options?: {
    count?: number;
    seed?: number;
    bounds?: { x: number; y: number; width: number; height: number };
  }
): Win11Particle[] {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#0067c0';
  let state = (options?.seed ?? Math.floor(originX * 31 + originY * 17 + 1337)) >>> 0;
  const nextRand = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  const particles: Win11Particle[] = [];

  if (kind === 'snap-lock') {
    const count = options?.count ?? 14;
    const b = options?.bounds;
    const palette = ['#ffffff', '#60cdff', safeAccent, '#bae6fd'];
    for (let i = 0; i < count; i++) {
      let px = originX;
      let py = originY;
      let vx = (nextRand() - 0.5) * 1.4;
      let vy = (nextRand() - 0.5) * 1.4;
      if (b) {
        // Distribute glints cleanly along the snapped window's perimeter edge
        const edge = i % 4;
        const t = nextRand();
        if (edge === 0) {
          px = b.x + b.width * t;
          py = b.y + 2;
          vy = -0.35 - nextRand() * 0.5;
        } else if (edge === 1) {
          px = b.x + b.width - 2;
          py = b.y + b.height * t;
          vx = 0.35 + nextRand() * 0.5;
        } else if (edge === 2) {
          px = b.x + b.width * t;
          py = b.y + b.height - 2;
          vy = 0.35 + nextRand() * 0.5;
        } else {
          px = b.x + 2;
          py = b.y + b.height * t;
          vx = -0.35 - nextRand() * 0.5;
        }
      } else {
        const angle = (Math.PI * 2 * i) / count + nextRand() * 0.35;
        const speed = 0.8 + nextRand() * 1.5;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed;
      }
      particles.push({
        id: i + 1,
        kind,
        shape: i % 3 === 0 ? 'sparkle' : 'circle',
        x: px,
        y: py,
        vx,
        vy,
        size: 2.2 + nextRand() * 2.6,
        color: palette[i % palette.length],
        alpha: 0.78,
        rotation: nextRand() * Math.PI,
        vr: (nextRand() - 0.5) * 0.08,
        life: 0,
        maxLife: 24 + Math.round(nextRand() * 14),
        gravity: 0,
        drag: 0.93,
      });
    }
    return particles;
  }

  if (kind === 'recycle') {
    const count = options?.count ?? 16;
    const palette = ['#ffffff', '#e2e8f0', '#cbd5e1', '#93c5fd', '#60cdff'];
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * 0.85 + nextRand() * Math.PI * 0.7;
      const speed = 1.2 + nextRand() * 2.6;
      particles.push({
        id: i + 1,
        kind,
        shape: i % 2 === 0 ? 'shard' : 'circle',
        x: originX + (nextRand() - 0.5) * 18,
        y: originY + (nextRand() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        size: 2.8 + nextRand() * 3.8,
        color: palette[i % palette.length],
        alpha: 0.88,
        rotation: nextRand() * Math.PI * 2,
        vr: (nextRand() - 0.5) * 0.2,
        life: 0,
        maxLife: 28 + Math.round(nextRand() * 16),
        gravity: 0.09,
        drag: 0.95,
      });
    }
    return particles;
  }

  if (kind === 'install-complete') {
    const count = options?.count ?? 22;
    const palette = [safeAccent, '#60cdff', '#38bdf8', '#ffffff', '#22d3ee', '#34d399'];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (nextRand() - 0.5) * 0.25;
      const speed = 1.6 + nextRand() * 3.1;
      particles.push({
        id: i + 1,
        kind,
        shape: i % 3 === 0 ? 'sparkle' : i % 3 === 1 ? 'circle' : 'shard',
        x: originX + (nextRand() - 0.5) * 10,
        y: originY + (nextRand() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.7,
        size: 2.6 + nextRand() * 3.4,
        color: palette[i % palette.length],
        alpha: 0.92,
        rotation: nextRand() * Math.PI * 2,
        vr: (nextRand() - 0.5) * 0.16,
        life: 0,
        maxLife: 34 + Math.round(nextRand() * 18),
        gravity: 0.055,
        drag: 0.955,
      });
    }
    return particles;
  }

  // action-pulse: ultra-clean subtle Fluent radial micro-ring + 6 fine glints
  const count = options?.count ?? 7;
  particles.push({
    id: 1,
    kind,
    shape: 'ring',
    x: originX,
    y: originY,
    vx: 0,
    vy: 0,
    size: 8,
    color: safeAccent,
    alpha: 0.45,
    rotation: 0,
    vr: 0,
    life: 0,
    maxLife: 18,
    gravity: 0,
    drag: 1,
  });
  for (let i = 1; i < count; i++) {
    const angle = (Math.PI * 2 * (i - 1)) / Math.max(1, count - 1);
    const speed = 0.9 + nextRand() * 1.1;
    particles.push({
      id: i + 1,
      kind,
      shape: 'circle',
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 1.8 + nextRand() * 1.5,
      color: i % 2 === 0 ? '#60cdff' : safeAccent,
      alpha: 0.72,
      rotation: 0,
      vr: 0,
      life: 0,
      maxLife: 18 + Math.round(nextRand() * 8),
      gravity: 0,
      drag: 0.92,
    });
  }
  return particles;
}

/**
 * Advances a particle one 60fps simulation tick, returning null when expired.
 */
export function stepWin11Particle(p: Win11Particle): Win11Particle | null {
  const nextLife = p.life + 1;
  if (nextLife >= p.maxLife) return null;
  const progress = nextLife / p.maxLife;
  const vx = p.vx * p.drag;
  const vy = (p.vy + p.gravity) * p.drag;
  return {
    ...p,
    x: p.x + vx,
    y: p.y + vy,
    vx,
    vy,
    size: p.shape === 'ring' ? p.size + 1.85 : p.size,
    rotation: p.rotation + p.vr,
    life: nextLife,
    alpha: Math.max(0, (1 - progress * progress) * (p.shape === 'ring' ? 0.45 : 0.9)),
  };
}

/**
 * Clamps Aero Snap ripple origin cleanly inside viewport edges so the concentric
 * Windows 11 glass wave always radiates visibly from the cursor contact point.
 */
export function createSnapRipple(
  zone: SnapMode,
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number,
  accentColor = '#0067c0',
  id = Date.now()
): Win11SnapRipple {
  const clampedX = Math.max(8, Math.min(Math.max(8, viewportWidth - 8), Math.round(clientX)));
  const clampedY = Math.max(8, Math.min(Math.max(8, viewportHeight - 8), Math.round(clientY)));
  return {
    id,
    x: clampedX,
    y: clampedY,
    zone,
    accentColor: /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#0067c0',
    createdAt: Date.now(),
    durationMs: 420,
  };
}

/**
 * Safely broadcasts a Windows 11 Fluent effect event to `<Win11ParticleLayer />`.
 */
export function dispatchWin11Effect(detail: Win11EffectEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<Win11EffectEventDetail>(WIN11_EFFECT_EVENT, { detail }));
}
