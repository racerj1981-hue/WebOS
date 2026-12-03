/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Pure logic helpers for Windows 11 24H2 shell power features:
 * - Xbox Game Bar (Win+G) performance telemetry & widget visibility
 * - Windows 11 Magnifier (Win+= / Win+-) zoom stepping
 * - System Media Transport Controls (SMTC) active media session detection
 * - Windows Spotlight wallpaper cycling
 */

export interface GameBarWidgetsState {
  capture: boolean;
  audio: boolean;
  performance: boolean;
  pinnedPerfHud: boolean;
}

export interface GameBarMetricsSample {
  fps: number;
  cpu: number;
  gpu: number;
  vram: number;
  ram: number;
}

export interface MediaSessionDescriptor {
  windowId: string;
  title: string;
  sourceApp: string;
  isYouTube: boolean;
}

export const MAGNIFIER_MIN_ZOOM = 100;
export const MAGNIFIER_MAX_ZOOM = 300;
export const MAGNIFIER_STEP = 25;

export function stepMagnifierZoom(currentZoom: number, direction: 'in' | 'out' | 'reset'): number {
  if (direction === 'reset') return 100;
  const base = Number.isFinite(currentZoom) ? currentZoom : 100;
  const next = direction === 'in' ? base + MAGNIFIER_STEP : base - MAGNIFIER_STEP;
  return Math.max(MAGNIFIER_MIN_ZOOM, Math.min(MAGNIFIER_MAX_ZOOM, Math.round(next / 25) * 25));
}

export function toggleGameBarWidget(
  state: GameBarWidgetsState,
  widget: keyof GameBarWidgetsState
): GameBarWidgetsState {
  return {
    ...state,
    [widget]: !state[widget],
  };
}

export function stepGameBarMetrics(
  prev: GameBarMetricsSample,
  openWindowCount: number,
  seed: number
): GameBarMetricsSample {
  const loadBias = Math.min(28, Math.max(0, openWindowCount) * 4);
  const waveA = Math.sin(seed * 0.7) * 5;
  const waveB = Math.cos(seed * 0.45) * 4;
  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(val)));

  return {
    fps: clamp(60 - Math.max(0, Math.round(waveA * 0.35)), 48, 60),
    cpu: clamp(prev.cpu * 0.65 + (14 + loadBias + waveA) * 0.35, 6, 94),
    gpu: clamp(prev.gpu * 0.65 + (18 + loadBias * 0.9 + waveB) * 0.35, 5, 96),
    vram: clamp(prev.vram * 0.8 + (24 + loadBias * 0.6 + waveB * 0.4) * 0.2, 12, 88),
    ram: clamp(prev.ram * 0.85 + (42 + loadBias * 0.8 + waveA * 0.3) * 0.15, 22, 92),
  };
}

export function detectActiveMediaSession(
  windows: Array<{ id: string; appId: string; title: string; isMinimized?: boolean }>
): MediaSessionDescriptor | null {
  const browserWin =
    windows.find((w) => w.appId === 'browser' && /youtube|spotify|soundcloud|music|twitch/i.test(w.title)) ||
    windows.find((w) => w.appId === 'browser');
  if (!browserWin) return null;

  const cleanTitle = browserWin.title
    .replace(/\s*-\s*Google Chrome$/i, '')
    .replace(/\s*-\s*YouTube$/i, '')
    .trim();

  const isYouTube = /youtube/i.test(browserWin.title);
  return {
    windowId: browserWin.id,
    title: cleanTitle || (isYouTube ? 'YouTube' : 'Google Chrome Media'),
    sourceApp: isYouTube ? 'Google Chrome · YouTube' : 'Google Chrome',
    isYouTube,
  };
}

export function cycleSpotlightWallpaper<T extends { id: string; url: string; name: string }>(
  wallpapers: T[],
  currentUrl: string,
  direction: 1 | -1 = 1
): T | null {
  if (!wallpapers.length) return null;
  const idx = wallpapers.findIndex((w) => w.url === currentUrl);
  const start = idx === -1 ? 0 : idx;
  const nextIdx = (start + direction + wallpapers.length) % wallpapers.length;
  return wallpapers[nextIdx];
}
