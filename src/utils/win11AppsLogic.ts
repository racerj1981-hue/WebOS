/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppId } from '../types';

/* ============================================================================
 * 1. Paint Logic (Palette, Undo/Redo History, Flood Fill)
 * ============================================================================ */

export const PAINT_COLOR_PALETTE: string[] = [
  '#000000', '#7F7F7F', '#880015', '#ED1C24', '#FF7F27', '#FFF200', '#22B14C', '#00A2E8', '#3F48CC', '#A349A4',
  '#FFFFFF', '#C3C3C3', '#B97A57', '#FFAEC9', '#FFC90E', '#EFE4B0', '#B5E61D', '#99D9EA', '#7092BE', '#C8BFE7',
];

export interface PaintHistoryState<T> {
  stack: T[];
  index: number;
}

export function pushPaintHistory<T>(
  prev: PaintHistoryState<T>,
  snapshot: T,
  maxLength: number = 25
): PaintHistoryState<T> {
  const truncated = prev.stack.slice(0, prev.index + 1);
  truncated.push(snapshot);
  if (truncated.length > maxLength) {
    truncated.shift();
  }
  return {
    stack: truncated,
    index: truncated.length - 1,
  };
}

function parseHexRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return [0, 0, 0, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

export function floodFillImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance: number = 24
): number {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;

  const [fr, fg, fb, fa] = parseHexRgba(fillHex);
  const startOffset = (sy * width + sx) * 4;
  const tr = data[startOffset];
  const tg = data[startOffset + 1];
  const tb = data[startOffset + 2];
  const ta = data[startOffset + 3];

  if (
    Math.abs(tr - fr) <= 2 &&
    Math.abs(tg - fg) <= 2 &&
    Math.abs(tb - fb) <= 2 &&
    Math.abs(ta - fa) <= 2
  ) {
    return 0;
  }

  const visited = new Uint8Array(width * height);
  const stack: number[] = [sy * width + sx];
  let changed = 0;

  while (stack.length > 0) {
    const idx = stack.pop()!;
    if (visited[idx]) continue;
    visited[idx] = 1;

    const offset = idx * 4;
    if (
      Math.abs(data[offset] - tr) > tolerance ||
      Math.abs(data[offset + 1] - tg) > tolerance ||
      Math.abs(data[offset + 2] - tb) > tolerance ||
      Math.abs(data[offset + 3] - ta) > tolerance
    ) {
      continue;
    }

    data[offset] = fr;
    data[offset + 1] = fg;
    data[offset + 2] = fb;
    data[offset + 3] = fa;
    changed += 1;

    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) stack.push(idx - 1);
    if (x < width - 1) stack.push(idx + 1);
    if (y > 0) stack.push(idx - width);
    if (y < height - 1) stack.push(idx + width);
  }

  return changed;
}

/* ============================================================================
 * 2. Photos Logic
 * ============================================================================ */

export interface PhotoAdjustments {
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  grayscale: number;
}

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  sepia: 0,
  grayscale: 0,
};

export function isImageFileName(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(name.trim());
}

export function normalizePhotoRotation(deg: number): 0 | 90 | 180 | 270 {
  const norm = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (norm === 90 || norm === 180 || norm === 270) return norm;
  return 0;
}

export function buildPhotoFilterCss(adj: PhotoAdjustments): string {
  return `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturate}%) sepia(${adj.sepia}%) grayscale(${adj.grayscale}%)`;
}

export function extractImageSrcFromContent(content?: string): string | null {
  if (!content) return null;
  const trimmed = content.trim();
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const match = trimmed.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/);
  return match ? match[0] : null;
}

/* ============================================================================
 * 3. Clock Logic (Stopwatch, Countdown, Laps, World Clock, Focus Breaks)
 * ============================================================================ */

export function formatStopwatchMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function formatCountdownSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface StopwatchLapEntry {
  lapNumber: number;
  splitMs: number;
  totalMs: number;
}

export function computeLapSummary(laps: number[]): {
  entries: StopwatchLapEntry[];
  fastestIndex: number;
  slowestIndex: number;
} {
  let prevTotal = 0;
  const entries: StopwatchLapEntry[] = laps.map((totalMs, idx) => {
    const splitMs = Math.max(0, totalMs - prevTotal);
    prevTotal = totalMs;
    return { lapNumber: idx + 1, splitMs, totalMs };
  });

  if (entries.length < 2) {
    return { entries, fastestIndex: -1, slowestIndex: -1 };
  }

  let fastestIndex = 0;
  let slowestIndex = 0;
  for (let i = 1; i < entries.length; i++) {
    if (entries[i].splitMs < entries[fastestIndex].splitMs) fastestIndex = i;
    if (entries[i].splitMs > entries[slowestIndex].splitMs) slowestIndex = i;
  }
  return { entries, fastestIndex, slowestIndex };
}

export const WORLD_CLOCK_CATALOG = [
  { id: 'sf', city: 'San Francisco', country: 'United States', timeZone: 'America/Los_Angeles' },
  { id: 'nyc', city: 'New York', country: 'United States', timeZone: 'America/New_York' },
  { id: 'ldn', city: 'London', country: 'United Kingdom', timeZone: 'Europe/London' },
  { id: 'par', city: 'Paris', country: 'France', timeZone: 'Europe/Paris' },
  { id: 'tyo', city: 'Tokyo', country: 'Japan', timeZone: 'Asia/Tokyo' },
  { id: 'syd', city: 'Sydney', country: 'Australia', timeZone: 'Australia/Sydney' },
];

export function formatCityClock(date: Date, timeZone: string): {
  time: string;
  period: string;
  date: string;
  isNight: boolean;
} {
  try {
    const timeParts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).formatToParts(date);

    const hourPart = timeParts.find((p) => p.type === 'hour')?.value || '12';
    const minPart = timeParts.find((p) => p.type === 'minute')?.value || '00';
    const period = timeParts.find((p) => p.type === 'dayPeriod')?.value || '';

    const hour24 = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(date)
    );

    const dateStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(date);

    return {
      time: `${hourPart}:${minPart}`,
      period,
      date: dateStr,
      isNight: hour24 < 6 || hour24 >= 19,
    };
  } catch {
    return { time: '12:00', period: 'PM', date: 'Today', isNight: false };
  }
}

export function computeFocusSessionBreaks(durationMinutes: number): {
  breakCount: number;
  summaryText: string;
} {
  const mins = Math.max(5, Math.round(durationMinutes));
  if (mins < 45) {
    return { breakCount: 0, summaryText: "You'll have no breaks." };
  }
  const breakCount = Math.floor(mins / 30);
  return {
    breakCount,
    summaryText: breakCount === 1 ? "You'll have 1 break." : `You'll have ${breakCount} breaks.`,
  };
}

/* ============================================================================
 * 4. Sticky Notes Logic
 * ============================================================================ */

export type StickyNoteColorId = 'yellow' | 'green' | 'pink' | 'purple' | 'blue' | 'charcoal';

export interface StickyNoteTheme {
  label: string;
  headerBg: string;
  bodyBg: string;
  swatch: string;
  textClass: string;
}

export const STICKY_NOTE_THEMES: Record<StickyNoteColorId, StickyNoteTheme> = {
  yellow: {
    label: 'Yellow',
    headerBg: '#fff2ab',
    bodyBg: '#fff7d1',
    swatch: '#ffe66e',
    textClass: 'text-neutral-900',
  },
  green: {
    label: 'Green',
    headerBg: '#cbf1c4',
    bodyBg: '#e4f9e0',
    swatch: '#a1ef9b',
    textClass: 'text-neutral-900',
  },
  pink: {
    label: 'Pink',
    headerBg: '#ffcce5',
    bodyBg: '#ffe4f1',
    swatch: '#ffafdf',
    textClass: 'text-neutral-900',
  },
  purple: {
    label: 'Purple',
    headerBg: '#e7cfff',
    bodyBg: '#f2e6ff',
    swatch: '#d7afff',
    textClass: 'text-neutral-900',
  },
  blue: {
    label: 'Blue',
    headerBg: '#cde9ff',
    bodyBg: '#e2f1ff',
    swatch: '#9edfff',
    textClass: 'text-neutral-900',
  },
  charcoal: {
    label: 'Charcoal',
    headerBg: '#3a3a3d',
    bodyBg: '#2e2e31',
    swatch: '#52525b',
    textClass: 'text-neutral-100',
  },
};

export interface StickyNoteItem {
  id: string;
  title: string;
  content: string;
  color: StickyNoteColorId;
  pinned: boolean;
  updatedAt: string;
}

export function filterStickyNotes(notes: StickyNoteItem[], query: string): StickyNoteItem[] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? notes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
      )
    : [...notes];
  return filtered.sort((a, b) => Number(b.pinned) - Number(a.pinned));
}

export function toggleChecklistLine(content: string, lineIdx: number): string {
  const lines = content.split('\n');
  if (lineIdx < 0 || lineIdx >= lines.length) return content;
  const line = lines[lineIdx];
  if (/^\s*\[x\]\s/i.test(line)) {
    lines[lineIdx] = line.replace(/^(\s*)\[x\](\s)/i, '$1[ ]$2');
  } else if (/^\s*\[\s?\]\s/.test(line)) {
    lines[lineIdx] = line.replace(/^(\s*)\[\s?\](\s)/, '$1[x]$2');
  }
  return lines.join('\n');
}

/* ============================================================================
 * 5. Win+R Run Command Resolver
 * ============================================================================ */

export type ResolvedRunCommand =
  | { kind: 'winver' }
  | { kind: 'snipping' }
  | { kind: 'app'; appId: AppId; params?: Record<string, any> };

export function resolveRunCommand(raw: string): ResolvedRunCommand {
  const clean = raw.trim().toLowerCase();
  if (clean === 'winver' || clean === 'winver.exe') {
    return { kind: 'winver' };
  }
  if (clean === 'snippingtool' || clean === 'snippingtool.exe' || clean === 'ms-screenclip:') {
    return { kind: 'snipping' };
  }
  if (clean === 'calc' || clean === 'calc.exe' || clean === 'calculator') {
    return { kind: 'app', appId: 'calc' };
  }
  if (clean === 'notepad' || clean === 'notepad.exe') {
    return { kind: 'app', appId: 'notepad' };
  }
  if (clean === 'mspaint' || clean === 'mspaint.exe' || clean === 'paint') {
    return { kind: 'app', appId: 'paint' };
  }
  if (clean === 'taskmgr' || clean === 'taskmgr.exe') {
    return { kind: 'app', appId: 'taskmgr' };
  }
  if (clean === 'explorer' || clean === 'explorer.exe') {
    return { kind: 'app', appId: 'explorer' };
  }
  if (clean === 'ms-settings:' || clean === 'settings' || clean === 'control') {
    return { kind: 'app', appId: 'settings' };
  }
  if (clean === 'ms-windows-store:' || clean === 'store') {
    return { kind: 'app', appId: 'store' };
  }
  if (clean === 'ms-photos:' || clean === 'photos') {
    return { kind: 'app', appId: 'photos' };
  }
  if (clean === 'ms-clock:' || clean === 'clock') {
    return { kind: 'app', appId: 'clock' };
  }
  if (clean === 'stikynot' || clean === 'stickynotes') {
    return { kind: 'app', appId: 'stickynotes' };
  }
  if (clean === 'chat' || clean === 'localchat' || clean === 'local-chat') {
    return { kind: 'app', appId: 'chat' };
  }
  if (clean === 'chrome' || clean === 'chrome.exe' || clean === 'msedge' || clean === 'browser') {
    return { kind: 'app', appId: 'browser' };
  }
  if (clean === 'powershell' || clean === 'powershell.exe' || clean === 'pwsh') {
    return { kind: 'app', appId: 'cmd', params: { initialShell: 'powershell' } };
  }
  return { kind: 'app', appId: 'cmd' };
}

/* ============================================================================
 * 6. Task Manager Live Utilization Totals & Heatmap Classification
 * ============================================================================ */

export interface ProcessMetricSample {
  cpu: number;
  memoryMb: number;
  diskMb: number;
  networkMbps: number;
}

export interface TaskManagerColumnTotals {
  cpuPercent: number;
  memoryPercent: number;
  diskPercent: number;
  networkPercent: number;
}

export function computeTaskManagerTotals(
  processes: readonly ProcessMetricSample[],
  totalRamMb: number = 16384
): TaskManagerColumnTotals {
  const cpuSum = processes.reduce((acc, p) => acc + Math.max(0, p.cpu), 0);
  const memSum = processes.reduce((acc, p) => acc + Math.max(0, p.memoryMb), 0);
  const diskSum = processes.reduce((acc, p) => acc + Math.max(0, p.diskMb), 0);
  const netSum = processes.reduce((acc, p) => acc + Math.max(0, p.networkMbps), 0);

  return {
    cpuPercent: Math.min(100, Math.round(cpuSum)),
    memoryPercent: Math.min(99, Math.max(12, Math.round((memSum / Math.max(1024, totalRamMb)) * 100) + 18)),
    diskPercent: Math.min(100, Math.round(diskSum * 1.4)),
    networkPercent: Math.min(100, Math.round(netSum * 2.5)),
  };
}

export function getHeatmapTier(value: number, mediumThreshold: number, highThreshold: number): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(value) || value <= 0.1) return 0;
  if (value >= highThreshold) return 3;
  if (value >= mediumThreshold) return 2;
  return 1;
}
