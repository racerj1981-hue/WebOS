/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { BrowserTabState, SearchEngineId } from './browserNavigation';

export const CHROME_PROFILE_STORAGE_KEY = 'win11_chrome_profile_v2';

export const CHROME_ZOOM_STEPS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200] as const;

export type ChromeStartupMode = 'newtab' | 'continue';

export interface SitePermissionEntry {
  sound: 'allow' | 'mute';
  popups: 'block' | 'allow';
  shield: 'on' | 'off';
  forceDark: 'default' | 'on' | 'off';
}

export const DEFAULT_SITE_PERMISSIONS: SitePermissionEntry = {
  sound: 'allow',
  popups: 'block',
  shield: 'on',
  forceDark: 'default',
};

export interface SavedPasswordEntry {
  id: string;
  site: string;
  origin: string;
  username: string;
  password: string;
  updatedAt: string;
  note?: string;
}

export interface ChromeExtensionToggleState {
  devMode: boolean;
  linwizeTunnel: boolean;
  docsOffline: boolean;
  adShield: boolean;
}

export const DEFAULT_EXTENSION_STATE: ChromeExtensionToggleState = {
  devMode: true,
  linwizeTunnel: true,
  docsOffline: true,
  adShield: true,
};

export type ChromeFlagValue = 'Default' | 'Enabled' | 'Disabled';

export const DEFAULT_CHROME_FLAGS: Record<string, ChromeFlagValue> = {
  'chrome-refresh-2023': 'Enabled',
  'smooth-scrolling': 'Enabled',
  'parallel-downloading': 'Enabled',
  'linwize-script-rewrite': 'Enabled',
  'hardware-media-keys': 'Enabled',
  'reading-mode-tts': 'Enabled',
};

export interface PersistedHistoryItem {
  id: string;
  title: string;
  url: string;
  time: string;
}

export interface PersistedDownloadItem {
  id: string;
  fileName: string;
  size: string;
  progress: number;
  completed: boolean;
  date: string;
  url?: string;
  sourceUrl?: string;
}

export interface PersistedClosedTab {
  title: string;
  url: string;
  closedAt: string;
}

export interface ChromePersistedProfile {
  version: 2;
  startupMode: ChromeStartupMode;
  searchEngine: SearchEngineId;
  showBookmarksBar: boolean;
  showHomeButton: boolean;
  zoomByOrigin: Record<string, number>;
  sitePermissions: Record<string, SitePermissionEntry>;
  historyLog: PersistedHistoryItem[];
  downloads: PersistedDownloadItem[];
  recentlyClosedTabs: PersistedClosedTab[];
  savedTabs: BrowserTabState[];
  activeTabId: string | null;
  flags: Record<string, ChromeFlagValue>;
  extensions: ChromeExtensionToggleState;
  savedPasswords: SavedPasswordEntry[];
}

export const DEFAULT_SAVED_PASSWORDS: SavedPasswordEntry[] = [
  {
    id: 'pw-github',
    site: 'github.com',
    origin: 'https://github.com',
    username: 'developer@win11.local',
    password: 'Gh!94kLm#2025xP',
    updatedAt: 'Today',
    note: 'Developer workspace account',
  },
  {
    id: 'pw-wiki',
    site: 'en.wikipedia.org',
    origin: 'https://en.wikipedia.org',
    username: 'Win11Editor',
    password: 'Wk@72nQp$881rV',
    updatedAt: 'Yesterday',
  },
];

export const CHROME_INTERNAL_URL_DIRECTORY: Array<{
  url: string;
  label: string;
  description: string;
}> = [
  { url: 'chrome://newtab', label: 'chrome://newtab', description: 'Google New Tab & Shortcuts' },
  { url: 'chrome://history', label: 'chrome://history', description: 'Browsing history & search' },
  { url: 'chrome://downloads', label: 'chrome://downloads', description: 'Downloaded files & installers' },
  { url: 'chrome://bookmarks', label: 'chrome://bookmarks', description: 'Bookmark manager & Reading list' },
  { url: 'chrome://passwords', label: 'chrome://passwords', description: 'Google Password Manager & generator' },
  { url: 'chrome://settings', label: 'chrome://settings', description: 'Browser, privacy, proxy & startup settings' },
  { url: 'chrome://extensions', label: 'chrome://extensions', description: 'Installed browser extensions' },
  { url: 'chrome://flags', label: 'chrome://flags', description: 'Experimental browser features' },
  { url: 'chrome://version', label: 'chrome://version', description: 'Chrome build & engine diagnostics' },
  { url: 'chrome://urls', label: 'chrome://urls', description: 'Directory of all internal Chrome URLs' },
  { url: 'chrome://games/dino', label: 'chrome://dino', description: 'Offline T-Rex Dino Runner game' },
  { url: 'chrome://games/2048', label: 'chrome://2048', description: 'Built-in 2048 puzzle game' },
  { url: 'chrome://code/editor', label: 'chrome://code/editor', description: 'Built-in HTML/CSS/JS Web Sandbox' },
];

/**
 * Extracts a normalized per-site origin key for zoom & site permissions.
 */
export function extractOriginKey(rawUrl: string): string {
  const clean = String(rawUrl || '').trim();
  if (!clean) return 'chrome://newtab';
  if (clean.startsWith('chrome://')) {
    const seg = clean.slice('chrome://'.length).split('/')[0] || 'newtab';
    return `chrome://${seg.toLowerCase()}`;
  }
  try {
    const normalized = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    const parsed = new URL(normalized);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.hostname.toLowerCase().replace(/^www\./, '');
    }
  } catch {}
  return clean.toLowerCase();
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 100;
  return Math.max(50, Math.min(200, Math.round(zoom)));
}

export function getZoomForUrl(zoomMap: Record<string, number>, rawUrl: string): number {
  const key = extractOriginKey(rawUrl);
  const val = zoomMap[key];
  return typeof val === 'number' && Number.isFinite(val) ? clampZoom(val) : 100;
}

export function setZoomForUrl(
  zoomMap: Record<string, number>,
  rawUrl: string,
  nextZoom: number
): Record<string, number> {
  const key = extractOriginKey(rawUrl);
  const clamped = clampZoom(nextZoom);
  const next = { ...zoomMap };
  if (clamped === 100) {
    delete next[key];
  } else {
    next[key] = clamped;
  }
  return next;
}

export function stepZoomForUrl(
  zoomMap: Record<string, number>,
  rawUrl: string,
  direction: 1 | -1
): { nextMap: Record<string, number>; nextZoom: number } {
  const current = getZoomForUrl(zoomMap, rawUrl);
  let nextZoom = current;
  if (direction > 0) {
    const found = CHROME_ZOOM_STEPS.find((step) => step > current);
    nextZoom = found ?? 200;
  } else {
    for (let i = CHROME_ZOOM_STEPS.length - 1; i >= 0; i--) {
      if (CHROME_ZOOM_STEPS[i] < current) {
        nextZoom = CHROME_ZOOM_STEPS[i];
        break;
      }
    }
    if (nextZoom === current) nextZoom = 50;
  }
  return {
    nextMap: setZoomForUrl(zoomMap, rawUrl, nextZoom),
    nextZoom,
  };
}

export function resetZoomForUrl(
  zoomMap: Record<string, number>,
  rawUrl: string
): Record<string, number> {
  return setZoomForUrl(zoomMap, rawUrl, 100);
}

export function getSitePermissions(
  permMap: Record<string, SitePermissionEntry>,
  rawUrl: string
): SitePermissionEntry {
  const key = extractOriginKey(rawUrl);
  const entry = permMap[key];
  if (!entry) return { ...DEFAULT_SITE_PERMISSIONS };
  return {
    sound: entry.sound === 'mute' ? 'mute' : 'allow',
    popups: entry.popups === 'allow' ? 'allow' : 'block',
    shield: entry.shield === 'off' ? 'off' : 'on',
    forceDark:
      entry.forceDark === 'on' || entry.forceDark === 'off' ? entry.forceDark : 'default',
  };
}

export function updateSitePermissions(
  permMap: Record<string, SitePermissionEntry>,
  rawUrl: string,
  patch: Partial<SitePermissionEntry>
): Record<string, SitePermissionEntry> {
  const key = extractOriginKey(rawUrl);
  const merged: SitePermissionEntry = {
    ...getSitePermissions(permMap, rawUrl),
    ...patch,
  };
  const isDefault =
    merged.sound === DEFAULT_SITE_PERMISSIONS.sound &&
    merged.popups === DEFAULT_SITE_PERMISSIONS.popups &&
    merged.shield === DEFAULT_SITE_PERMISSIONS.shield &&
    merged.forceDark === DEFAULT_SITE_PERMISSIONS.forceDark;

  const next = { ...permMap };
  if (isDefault) {
    delete next[key];
  } else {
    next[key] = merged;
  }
  return next;
}

export function resetSitePermissions(
  permMap: Record<string, SitePermissionEntry>,
  rawUrl: string
): Record<string, SitePermissionEntry> {
  const key = extractOriginKey(rawUrl);
  const next = { ...permMap };
  delete next[key];
  return next;
}

export function sanitizePersistedProfile(raw: unknown): Partial<ChromePersistedProfile> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const result: Partial<ChromePersistedProfile> = {};

  if (obj.startupMode === 'newtab' || obj.startupMode === 'continue') {
    result.startupMode = obj.startupMode;
  }
  if (
    obj.searchEngine === 'Google' ||
    obj.searchEngine === 'DuckDuckGo' ||
    obj.searchEngine === 'Bing' ||
    obj.searchEngine === 'Brave' ||
    obj.searchEngine === 'Yahoo'
  ) {
    result.searchEngine = obj.searchEngine;
  }
  if (typeof obj.showBookmarksBar === 'boolean') {
    result.showBookmarksBar = obj.showBookmarksBar;
  }
  if (typeof obj.showHomeButton === 'boolean') {
    result.showHomeButton = obj.showHomeButton;
  }

  if (obj.zoomByOrigin && typeof obj.zoomByOrigin === 'object') {
    const cleanZoom: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj.zoomByOrigin as Record<string, unknown>)) {
      if (typeof k === 'string' && k.length < 180 && typeof v === 'number' && Number.isFinite(v)) {
        const clamped = clampZoom(v);
        if (clamped !== 100) cleanZoom[k] = clamped;
      }
    }
    result.zoomByOrigin = cleanZoom;
  }

  if (obj.sitePermissions && typeof obj.sitePermissions === 'object') {
    const cleanPerms: Record<string, SitePermissionEntry> = {};
    for (const [k, v] of Object.entries(obj.sitePermissions as Record<string, unknown>)) {
      if (typeof k === 'string' && k.length < 180 && v && typeof v === 'object') {
        const p = v as Partial<SitePermissionEntry>;
        cleanPerms[k] = {
          sound: p.sound === 'mute' ? 'mute' : 'allow',
          popups: p.popups === 'allow' ? 'allow' : 'block',
          shield: p.shield === 'off' ? 'off' : 'on',
          forceDark: p.forceDark === 'on' || p.forceDark === 'off' ? p.forceDark : 'default',
        };
      }
    }
    result.sitePermissions = cleanPerms;
  }

  if (Array.isArray(obj.historyLog)) {
    result.historyLog = obj.historyLog
      .filter(
        (item): item is PersistedHistoryItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as any).id === 'string' &&
          typeof (item as any).title === 'string' &&
          typeof (item as any).url === 'string' &&
          typeof (item as any).time === 'string'
      )
      .slice(0, 150);
  }

  if (Array.isArray(obj.downloads)) {
    result.downloads = obj.downloads
      .filter(
        (item): item is PersistedDownloadItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as any).id === 'string' &&
          typeof (item as any).fileName === 'string'
      )
      .map((item) => ({
        id: item.id,
        fileName: item.fileName,
        size: typeof item.size === 'string' ? item.size : '0 KB',
        progress: typeof item.progress === 'number' ? Math.max(0, Math.min(100, item.progress)) : 100,
        completed: Boolean(item.completed),
        date: typeof item.date === 'string' ? item.date : 'Saved',
        url: typeof item.url === 'string' ? item.url : undefined,
        sourceUrl: typeof item.sourceUrl === 'string' ? item.sourceUrl : undefined,
      }))
      .slice(0, 60);
  }

  if (Array.isArray(obj.recentlyClosedTabs)) {
    result.recentlyClosedTabs = obj.recentlyClosedTabs
      .filter(
        (item): item is PersistedClosedTab =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as any).title === 'string' &&
          typeof (item as any).url === 'string'
      )
      .map((item) => ({
        title: item.title,
        url: item.url,
        closedAt: typeof item.closedAt === 'string' ? item.closedAt : 'Earlier',
      }))
      .slice(0, 20);
  }

  if (Array.isArray(obj.savedTabs)) {
    result.savedTabs = obj.savedTabs
      .filter(
        (t): t is BrowserTabState =>
          Boolean(t) &&
          typeof t === 'object' &&
          typeof (t as any).id === 'string' &&
          typeof (t as any).url === 'string' &&
          typeof (t as any).title === 'string' &&
          typeof (t as any).type === 'string' &&
          Array.isArray((t as any).historyStack)
      )
      .map((t) => ({
        ...t,
        isAudible: false,
      }))
      .slice(0, 24);
  }

  if (typeof obj.activeTabId === 'string') {
    result.activeTabId = obj.activeTabId;
  }

  if (obj.flags && typeof obj.flags === 'object') {
    const cleanFlags: Record<string, ChromeFlagValue> = { ...DEFAULT_CHROME_FLAGS };
    for (const [k, v] of Object.entries(obj.flags as Record<string, unknown>)) {
      if (v === 'Default' || v === 'Enabled' || v === 'Disabled') {
        cleanFlags[k] = v;
      }
    }
    result.flags = cleanFlags;
  }

  if (obj.extensions && typeof obj.extensions === 'object') {
    const ext = obj.extensions as Partial<ChromeExtensionToggleState>;
    result.extensions = {
      devMode: typeof ext.devMode === 'boolean' ? ext.devMode : DEFAULT_EXTENSION_STATE.devMode,
      linwizeTunnel:
        typeof ext.linwizeTunnel === 'boolean'
          ? ext.linwizeTunnel
          : DEFAULT_EXTENSION_STATE.linwizeTunnel,
      docsOffline:
        typeof ext.docsOffline === 'boolean' ? ext.docsOffline : DEFAULT_EXTENSION_STATE.docsOffline,
      adShield: typeof ext.adShield === 'boolean' ? ext.adShield : DEFAULT_EXTENSION_STATE.adShield,
    };
  }

  if (Array.isArray(obj.savedPasswords)) {
    result.savedPasswords = obj.savedPasswords
      .filter(
        (p): p is SavedPasswordEntry =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof (p as any).id === 'string' &&
          typeof (p as any).site === 'string' &&
          typeof (p as any).username === 'string' &&
          typeof (p as any).password === 'string'
      )
      .slice(0, 100);
  }

  return result;
}

export function loadPersistedChromeProfile(
  storageKey = CHROME_PROFILE_STORAGE_KEY
): Partial<ChromePersistedProfile> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    return sanitizePersistedProfile(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function savePersistedChromeProfile(
  profile: ChromePersistedProfile,
  storageKey = CHROME_PROFILE_STORAGE_KEY
): void {
  try {
    const bounded: ChromePersistedProfile = {
      ...profile,
      historyLog: profile.historyLog.slice(0, 150),
      downloads: profile.downloads.slice(0, 60),
      recentlyClosedTabs: profile.recentlyClosedTabs.slice(0, 20),
      savedTabs: profile.savedTabs.slice(0, 24).map((t) => ({ ...t, isAudible: false })),
      savedPasswords: profile.savedPasswords.slice(0, 100),
    };
    localStorage.setItem(storageKey, JSON.stringify(bounded));
  } catch {}
}

/**
 * Generates a strong password containing uppercase, lowercase, digits, and symbols.
 */
export function generateStrongPassword(length = 16): string {
  const safeLen = Math.max(10, Math.min(32, Math.floor(length)));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*?_-';
  const all = upper + lower + digits + symbols;

  const getRandomByte = (): number => {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const arr = new Uint32Array(1);
      globalThis.crypto.getRandomValues(arr);
      return arr[0];
    }
    return Math.floor(Math.random() * 0xffffffff);
  };

  const chars = [
    upper[getRandomByte() % upper.length],
    lower[getRandomByte() % lower.length],
    digits[getRandomByte() % digits.length],
    symbols[getRandomByte() % symbols.length],
  ];

  while (chars.length < safeLen) {
    chars.push(all[getRandomByte() % all.length]);
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandomByte() % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export interface PrintDocumentOptions {
  destination: 'print' | 'html' | 'text';
  layout: 'portrait' | 'landscape';
  color: 'color' | 'bw';
  scale: number;
  headersFooters: boolean;
}

export const DEFAULT_PRINT_OPTIONS: PrintDocumentOptions = {
  destination: 'html',
  layout: 'portrait',
  color: 'color',
  scale: 100,
  headersFooters: true,
};

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds an XSS-safe, standards-compliant printable HTML document reflecting Chrome Print Preview options.
 */
export function buildPrintableDocumentHtml(
  page: { title: string; url: string; bodyText?: string },
  options: PrintDocumentOptions
): string {
  const safeTitle = escapeHtml(page.title || 'Untitled Page');
  const safeUrl = escapeHtml(page.url || '');
  const safeDate = escapeHtml(new Date().toLocaleString());
  const clampedScale = Math.max(50, Math.min(150, Math.round(options.scale || 100)));
  const pageOrientation = options.layout === 'landscape' ? 'landscape' : 'portrait';
  const filterCss = options.color === 'bw' ? 'filter: grayscale(100%);' : '';
  const bodyLines = (page.bodyText || `Captured from ${page.url}`)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 120)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('\n');

  const headerHtml = options.headersFooters
    ? `<header class="chrome-print-meta"><span>${safeDate}</span><span>${safeTitle}</span></header>`
    : '';
  const footerHtml = options.headersFooters
    ? `<footer class="chrome-print-meta"><span>${safeUrl}</span><span>1/1</span></footer>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: A4 ${pageOrientation}; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #202124;
      background: #ffffff;
      ${filterCss}
    }
    .sheet {
      max-width: ${pageOrientation === 'landscape' ? '1020px' : '720px'};
      margin: 0 auto;
      zoom: ${clampedScale}%;
    }
    .chrome-print-meta {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      font-size: 11px;
      color: #5f6368;
      padding: 8px 0;
      border-bottom: 1px solid #e0e0e0;
      margin-bottom: 18px;
    }
    footer.chrome-print-meta {
      border-bottom: none;
      border-top: 1px solid #e0e0e0;
      margin-top: 28px;
      margin-bottom: 0;
    }
    h1 { font-size: 22px; margin: 0 0 8px 0; color: #1a73e8; }
    .url { font-size: 12px; color: #5f6368; margin-bottom: 18px; word-break: break-all; }
    p { font-size: 13.5px; line-height: 1.65; margin: 0 0 10px 0; }
  </style>
</head>
<body>
  <div class="sheet">
    ${headerHtml}
    <h1>${safeTitle}</h1>
    <div class="url">${safeUrl}</div>
    <main>${bodyLines}</main>
    ${footerHtml}
  </div>
</body>
</html>`;
}

// ============================================================================
// Pure Standards-Compliant QR Code Encoder (Byte Mode, ECC Level L, V1-V4)
// Generates real scannable QR matrices with zero external dependencies!
// ============================================================================

const QR_VERSION_PARAMS = [
  // version, size, totalDataCodewords, eccCodewords, alignmentCenters
  { version: 1, size: 21, dataBytes: 19, eccBytes: 7, align: [] as number[] },
  { version: 2, size: 25, dataBytes: 34, eccBytes: 10, align: [6, 18] },
  { version: 3, size: 29, dataBytes: 55, eccBytes: 15, align: [6, 22] },
  { version: 4, size: 33, dataBytes: 80, eccBytes: 20, align: [6, 26] },
];

// GF(256) with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomonEcc(data: number[], eccCount: number): number[] {
  const gen = rsGeneratorPoly(eccCount);
  const rem = new Array(eccCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let i = 0; i < eccCount; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

/**
 * Encodes a URL or short string into a standards-compliant QR Code boolean matrix (ECC Level L).
 */
export function encodeQrMatrix(input: string): boolean[][] {
  const rawBytes = Array.from(new TextEncoder().encode(String(input || 'https://www.google.com')));
  // Truncate cleanly to fit Version 4 Level L byte capacity (78 bytes)
  const payload = rawBytes.slice(0, 78);

  const spec =
    QR_VERSION_PARAMS.find((v) => payload.length + 2 <= v.dataBytes) ??
    QR_VERSION_PARAMS[QR_VERSION_PARAMS.length - 1];

  // Build bit stream: Mode 0100 (Byte), 8-bit length, payload bytes, terminator, padding
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);

  const maxDataBits = spec.dataBytes * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataCodewords.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < spec.dataBytes) {
    dataCodewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  const eccCodewords = computeReedSolomonEcc(dataCodewords, spec.eccBytes);
  const fullCodewords = [...dataCodewords, ...eccCodewords];
  const fullBits: number[] = [];
  for (const cw of fullCodewords) {
    for (let i = 7; i >= 0; i--) fullBits.push((cw >> i) & 1);
  }

  const size = spec.size;
  const matrix: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setModule = (r: number, c: number, val: boolean, isFunc = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    matrix[r][c] = val;
    if (isFunc) reserved[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const isDark =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        setModule(rr, cc, isDark, true);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns (V2-V4)
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if (reserved[ar][ac]) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const isDark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
          setModule(ar + r, ac + c, isDark, true);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0, true);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0, true);
  }

  // Dark module
  setModule(size - 8, 8, true, true);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  // Place data bits in upward/downward 2-column zig-zag with Mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let rowStep = 0; rowStep < size; rowStep++) {
      const r = upward ? size - 1 - rowStep : rowStep;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (reserved[r][c]) continue;
        const rawBit = bitIdx < fullBits.length ? fullBits[bitIdx++] === 1 : false;
        const maskBit = (r + c) % 2 === 0;
        matrix[r][c] = rawBit !== maskBit;
      }
    }
    upward = !upward;
  }

  // Format information for ECC Level L (01) + Mask 0 (000) -> 15-bit BCH + XOR 0x5412 = 0x77c4 (111011111000100)
  const formatBits = 0b111011111000100;
  const getFmtBit = (i: number) => ((formatBits >> i) & 1) === 1;

  // Around top-left finder
  const topLeftRowCoords = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let i = 0; i < 8; i++) {
    matrix[8][topLeftRowCoords[i]] = getFmtBit(14 - i);
  }
  const topLeftColCoords = [7, 5, 4, 3, 2, 1, 0];
  for (let i = 0; i < 7; i++) {
    matrix[topLeftColCoords[i]][8] = getFmtBit(6 - i);
  }

  // Bottom-left & top-right copies
  for (let i = 0; i < 7; i++) {
    matrix[size - 1 - i][8] = getFmtBit(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    matrix[8][size - 8 + i] = getFmtBit(7 - i);
  }

  return matrix;
}

/**
 * Renders a QR matrix into a crisp standalone SVG markup string (for download / export).
 */
export function buildQrSvgString(url: string, quietZone = 2): string {
  const matrix = encodeQrMatrix(url);
  const size = matrix.length;
  const total = size + quietZone * 2;
  const rects: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quietZone}" y="${r + quietZone}" width="1" height="1" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="256" height="256" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#111827">${rects.join('')}</g></svg>`;
}

export interface CleanReaderBlock {
  type: 'h1' | 'h2' | 'p' | 'li';
  text: string;
}

export interface CleanReaderResult {
  title: string;
  description: string;
  blocks: CleanReaderBlock[];
  links: { label: string; url: string }[];
}

function decodeReaderEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function stripReaderTags(html: string): string {
  return decodeReaderEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\[\s*edit\s*\]/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?)\]])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .trim();
}

/**
 * Removes balanced container tags (e.g. nav, header, footer, aside, table, script, style)
 * in linear O(n) time so nested tables/navbars never leak menu noise into Reader Mode.
 */
function stripHtmlContainers(html: string, tagNames: ReadonlySet<string>): string {
  const out: string[] = [];
  const lower = html.toLowerCase();
  const len = html.length;
  let pos = 0;
  let skipTag: string | null = null;
  let skipDepth = 0;

  while (pos < len) {
    const lt = lower.indexOf('<', pos);
    if (lt === -1) {
      if (!skipTag) out.push(html.slice(pos));
      break;
    }
    if (!skipTag && lt > pos) {
      out.push(html.slice(pos, lt));
    }

    // Skip HTML comments <!-- ... -->
    if (lower.startsWith('<!--', lt)) {
      const endComment = lower.indexOf('-->', lt + 4);
      pos = endComment === -1 ? len : endComment + 3;
      continue;
    }

    const gt = lower.indexOf('>', lt + 1);
    if (gt === -1) {
      if (!skipTag) out.push(html.slice(lt));
      break;
    }

    const rawTag = lower.slice(lt + 1, gt).trim();
    const isClosing = rawTag.startsWith('/');
    const isSelfClosing = rawTag.endsWith('/');
    const namePart = isClosing ? rawTag.slice(1).trim() : rawTag;
    const tagMatch = /^([a-z0-9-]+)/.exec(namePart);
    const tagName = tagMatch ? tagMatch[1] : '';

    if (skipTag) {
      if (tagName === skipTag) {
        if (isClosing) {
          skipDepth--;
          if (skipDepth <= 0) {
            skipTag = null;
            skipDepth = 0;
          }
        } else if (!isSelfClosing) {
          skipDepth++;
        }
      }
    } else if (!isClosing && !isSelfClosing && tagName && tagNames.has(tagName)) {
      skipTag = tagName;
      skipDepth = 1;
      out.push(' ');
    } else {
      out.push(html.slice(lt, gt + 1));
    }

    pos = gt + 1;
  }

  return out.join('');
}

const READER_BOILERPLATE_TAGS = new Set([
  'script',
  'style',
  'noscript',
  'svg',
  'template',
  'nav',
  'header',
  'footer',
  'aside',
  'form',
  'table',
  'iframe',
  'figure',
  'button',
]);

const READER_CHROME_NOISE = new Set([
  'jump to content',
  'main menu',
  'contents',
  'navigation',
  'navigation menu',
  'personal tools',
  'namespaces',
  'views',
  'search',
  'tools',
  'languages',
  'appearance',
  'from wikipedia, the free encyclopedia',
  'toggle the table of contents',
  'move to sidebar',
  'hide',
  'donate',
  'create account',
  'log in',
  'about wikipedia',
  'contact us',
  'disclaimers',
]);

/**
 * Extracts clean, article-focused Reader Mode content from arbitrary web HTML,
 * stripping navigation sidebars, infobox tables, footnotes, and boilerplate chrome.
 */
export function extractCleanReaderContent(html: string, baseUrl: string): CleanReaderResult {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripReaderTags(titleMatch[1]) : baseUrl;
  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const description = descMatch ? decodeReaderEntities(descMatch[1]).trim() : '';

  // Isolate primary article container when available (Wikipedia, articles, main landmarks)
  let scopedHtml = html;
  const mwIdx = html.search(/id=["'](?:mw-content-text|bodyContent)["']/i);
  if (mwIdx !== -1) {
    const startTag = html.lastIndexOf('<', mwIdx);
    const mwSlice = html.slice(startTag >= 0 ? startTag : mwIdx);
    // Stop before Wikipedia footer / printfooter / catlinks if present
    const catIdx = mwSlice.search(/id=["'](?:catlinks|mw-navigation|footer)["']|class=["'][^"']*printfooter/i);
    scopedHtml = catIdx > 300 ? mwSlice.slice(0, catIdx) : mwSlice;
  } else {
    const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch && articleMatch[1].length > 350) {
      scopedHtml = articleMatch[1];
    } else {
      const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
      if (mainMatch && mainMatch[1].length > 350) {
        scopedHtml = mainMatch[1];
      }
    }
  }

  // Strip navigation, sidebars, infobox tables, scripts, styles, and citation superscripts
  const strippedHtml = stripHtmlContainers(scopedHtml, READER_BOILERPLATE_TAGS)
    .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<span\b[^>]*class=["'][^"']*mw-editsection[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, '');

  const rawBlocks: CleanReaderBlock[] = [];
  const blockRegex = /<(h1|h2|h3|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(strippedHtml)) !== null && rawBlocks.length < 90) {
    const tag = match[1].toLowerCase();
    const text = stripReaderTags(match[2]);
    if (!text) continue;
    const normalized = text.toLowerCase();
    if (READER_CHROME_NOISE.has(normalized)) continue;
    if (normalized.startsWith('jump to content') || normalized.startsWith('main menu ')) continue;

    if (tag === 'p' || tag === 'blockquote') {
      if (text.length < 30) continue;
      rawBlocks.push({ type: 'p', text });
    } else if (tag === 'li') {
      if (text.length < 28) continue;
      rawBlocks.push({ type: 'li', text });
    } else {
      if (text.length < 3 || text.length > 160) continue;
      rawBlocks.push({ type: tag === 'h1' ? 'h1' : 'h2', text });
    }
  }

  // If the page has substantial prose paragraphs, drop any stray bullet items appearing before the first paragraph
  const firstParagraphIdx = rawBlocks.findIndex((b) => b.type === 'p');
  const paragraphCount = rawBlocks.filter((b) => b.type === 'p').length;
  const filteredBlocks =
    paragraphCount >= 2 && firstParagraphIdx > 0
      ? rawBlocks.filter((b, idx) => idx >= firstParagraphIdx || b.type === 'h1')
      : rawBlocks;

  // Deduplicate adjacent identical blocks and cap at 45
  const blocks: CleanReaderBlock[] = [];
  for (const block of filteredBlocks) {
    if (blocks.length > 0 && blocks[blocks.length - 1].text === block.text) continue;
    blocks.push(block);
    if (blocks.length >= 45) break;
  }

  // Fallback to full body paragraphs if strict container scoping returned nothing
  if (blocks.length === 0 && scopedHtml !== html) {
    const fallbackHtml = stripHtmlContainers(html, READER_BOILERPLATE_TAGS);
    const fallbackRegex = /<(h1|h2|p)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    while ((match = fallbackRegex.exec(fallbackHtml)) !== null && blocks.length < 30) {
      const tag = match[1].toLowerCase();
      const text = stripReaderTags(match[2]);
      if (text.length < (tag === 'p' ? 30 : 4)) continue;
      if (READER_CHROME_NOISE.has(text.toLowerCase())) continue;
      blocks.push({ type: tag === 'h1' ? 'h1' : tag === 'h2' ? 'h2' : 'p', text });
    }
  }

  const links: { label: string; url: string }[] = [];
  const linkRegex = /<a\b[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const seenUrls = new Set<string>();
  while ((match = linkRegex.exec(strippedHtml)) !== null && links.length < 18) {
    const rawHref = match[1].trim();
    const label = stripReaderTags(match[2]);
    if (
      !label ||
      label.length < 3 ||
      rawHref.startsWith('#') ||
      rawHref.startsWith('javascript:') ||
      rawHref.includes('action=edit') ||
      READER_CHROME_NOISE.has(label.toLowerCase())
    ) {
      continue;
    }
    try {
      const absUrl = new URL(rawHref, baseUrl).toString();
      if (!seenUrls.has(absUrl)) {
        seenUrls.add(absUrl);
        links.push({ label: label.slice(0, 80), url: absUrl });
      }
    } catch {}
  }

  return { title, description, blocks, links };
}

