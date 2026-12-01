/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ChromeBookmarkEntry } from '../components/apps/browser/ChromeInternalPages';

export interface ChromeProfileTheme {
  id: string;
  label: string;
  accentHex: string;
  stripLightHex: string;
  stripDarkHex: string;
}

export const CHROME_PROFILE_THEMES: ChromeProfileTheme[] = [
  { id: 'blue', label: 'Chrome Blue', accentHex: '#1a73e8', stripLightHex: '#d3e3fd', stripDarkHex: '#202124' },
  { id: 'emerald', label: 'Forest Mint', accentHex: '#137333', stripLightHex: '#ceead6', stripDarkHex: '#1b2620' },
  { id: 'violet', label: 'Royal Violet', accentHex: '#7627bb', stripLightHex: '#e9d2fd', stripDarkHex: '#251e2e' },
  { id: 'rose', label: 'Warm Rose', accentHex: '#c5221f', stripLightHex: '#fad2cf', stripDarkHex: '#2c1e20' },
  { id: 'amber', label: 'Sunlit Amber', accentHex: '#b06000', stripLightHex: '#feefc3', stripDarkHex: '#2a2419' },
  { id: 'slate', label: 'Graphite Slate', accentHex: '#3c4043', stripLightHex: '#dadce0', stripDarkHex: '#1f2023' },
];

export interface ChromeProfileMeta {
  id: string;
  name: string;
  email: string;
  initial: string;
  themeId: string;
  isGuest?: boolean;
}

export const CHROME_PROFILES_LIST_KEY = 'win11_chrome_profiles_v1';
export const CHROME_ACTIVE_PROFILE_KEY = 'win11_chrome_active_profile_v1';

export const DEFAULT_CHROME_PROFILES: ChromeProfileMeta[] = [
  {
    id: 'default',
    name: 'Personal',
    email: 'user@windows11.local',
    initial: 'U',
    themeId: 'blue',
  },
  {
    id: 'work',
    name: 'Work',
    email: 'work@workspace.local',
    initial: 'W',
    themeId: 'emerald',
  },
  {
    id: 'gaming',
    name: 'Gaming',
    email: 'player@linwize.local',
    initial: 'G',
    themeId: 'violet',
  },
];

export const GUEST_CHROME_PROFILE: ChromeProfileMeta = {
  id: 'guest',
  name: 'Guest',
  email: 'Temporary browsing session',
  initial: '?',
  themeId: 'slate',
  isGuest: true,
};

export function getProfileTheme(themeId: string): ChromeProfileTheme {
  return CHROME_PROFILE_THEMES.find((t) => t.id === themeId) || CHROME_PROFILE_THEMES[0];
}

export function getProfileStorageKey(profileId: string): string {
  const safeId = String(profileId || 'default').replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'default';
  return safeId === 'default' ? 'win11_chrome_profile_v2' : `win11_chrome_profile_v2_${safeId}`;
}

export function createChromeProfile(name: string, themeId: string): ChromeProfileMeta {
  const cleanName = name.trim().slice(0, 28) || 'Profile';
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile';
  const validTheme = CHROME_PROFILE_THEMES.some((t) => t.id === themeId) ? themeId : 'blue';
  return {
    id: `${slug}-${Date.now().toString(36).slice(-4)}`,
    name: cleanName,
    email: `${slug}@windows11.local`,
    initial: cleanName.charAt(0).toUpperCase() || 'P',
    themeId: validTheme,
  };
}

export function loadChromeProfiles(): ChromeProfileMeta[] {
  try {
    const raw = localStorage.getItem(CHROME_PROFILES_LIST_KEY);
    if (!raw) return DEFAULT_CHROME_PROFILES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CHROME_PROFILES;
    const valid = parsed.filter(
      (p): p is ChromeProfileMeta =>
        Boolean(p) &&
        typeof p === 'object' &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        typeof p.themeId === 'string' &&
        p.id !== 'guest'
    );
    return valid.length > 0 ? valid.slice(0, 12) : DEFAULT_CHROME_PROFILES;
  } catch {
    return DEFAULT_CHROME_PROFILES;
  }
}

export function saveChromeProfiles(profiles: ChromeProfileMeta[]): void {
  try {
    const bounded = profiles.filter((p) => !p.isGuest).slice(0, 12);
    localStorage.setItem(CHROME_PROFILES_LIST_KEY, JSON.stringify(bounded));
  } catch {}
}

export function loadActiveProfileId(): string {
  try {
    return localStorage.getItem(CHROME_ACTIVE_PROFILE_KEY) || 'default';
  } catch {
    return 'default';
  }
}

export function saveActiveProfileId(profileId: string): void {
  try {
    if (profileId === 'guest') return;
    localStorage.setItem(CHROME_ACTIVE_PROFILE_KEY, profileId);
  } catch {}
}

// ============================================================================
// Chrome Translate Languages Allowlist
// ============================================================================

export interface ChromeTranslateLanguage {
  code: string;
  label: string;
  nativeLabel: string;
}

export const CHROME_TRANSLATE_LANGUAGES: ChromeTranslateLanguage[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'ko', label: 'Korean', nativeLabel: '한국어' },
  { code: 'zh-CN', label: 'Chinese (Simplified)', nativeLabel: '简体中文' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية' },
  { code: 'ru', label: 'Russian', nativeLabel: 'Русский' },
];

const TRANSLATE_LANG_SET = new Set(CHROME_TRANSLATE_LANGUAGES.map((l) => l.code));

export function isValidTranslateLang(code: string): boolean {
  return TRANSLATE_LANG_SET.has(code);
}

// ============================================================================
// Chrome Omnibox Scoped Search (@tabs, @bookmarks, @history) + Unit & Color Tools
// ============================================================================

export type OmniboxScopeKind = 'tabs' | 'bookmarks' | 'history';

export interface ParsedOmniboxScope {
  scope: OmniboxScopeKind;
  label: string;
  query: string;
}

export function parseOmniboxScope(input: string): ParsedOmniboxScope | null {
  const trimmed = input.trim();
  const match = /^@(tabs|bookmarks|history)(?:\s+(.*))?$/i.exec(trimmed);
  if (!match) return null;
  const scope = match[1].toLowerCase() as OmniboxScopeKind;
  const label =
    scope === 'tabs'
      ? 'Search Tabs'
      : scope === 'bookmarks'
      ? 'Search Bookmarks'
      : 'Search History';
  return {
    scope,
    label,
    query: (match[2] || '').trim(),
  };
}

export interface OmniboxUnitConversion {
  expression: string;
  result: string;
  formatted: string;
}

const LENGTH_TO_METERS: Record<string, { factor: number; label: string }> = {
  mm: { factor: 0.001, label: 'mm' },
  millimeter: { factor: 0.001, label: 'mm' },
  millimeters: { factor: 0.001, label: 'mm' },
  cm: { factor: 0.01, label: 'cm' },
  centimeter: { factor: 0.01, label: 'cm' },
  centimeters: { factor: 0.01, label: 'cm' },
  m: { factor: 1, label: 'm' },
  meter: { factor: 1, label: 'm' },
  meters: { factor: 1, label: 'm' },
  km: { factor: 1000, label: 'km' },
  kilometer: { factor: 1000, label: 'km' },
  kilometers: { factor: 1000, label: 'km' },
  in: { factor: 0.0254, label: 'in' },
  inch: { factor: 0.0254, label: 'in' },
  inches: { factor: 0.0254, label: 'in' },
  ft: { factor: 0.3048, label: 'ft' },
  foot: { factor: 0.3048, label: 'ft' },
  feet: { factor: 0.3048, label: 'ft' },
  yd: { factor: 0.9144, label: 'yd' },
  yard: { factor: 0.9144, label: 'yd' },
  yards: { factor: 0.9144, label: 'yd' },
  mi: { factor: 1609.344, label: 'miles' },
  mile: { factor: 1609.344, label: 'miles' },
  miles: { factor: 1609.344, label: 'miles' },
};

const MASS_TO_GRAMS: Record<string, { factor: number; label: string }> = {
  mg: { factor: 0.001, label: 'mg' },
  g: { factor: 1, label: 'g' },
  gram: { factor: 1, label: 'g' },
  grams: { factor: 1, label: 'g' },
  kg: { factor: 1000, label: 'kg' },
  kilogram: { factor: 1000, label: 'kg' },
  kilograms: { factor: 1000, label: 'kg' },
  oz: { factor: 28.349523125, label: 'oz' },
  ounce: { factor: 28.349523125, label: 'oz' },
  ounces: { factor: 28.349523125, label: 'oz' },
  lb: { factor: 453.59237, label: 'lb' },
  lbs: { factor: 453.59237, label: 'lb' },
  pound: { factor: 453.59237, label: 'lb' },
  pounds: { factor: 453.59237, label: 'lb' },
};

const DATA_TO_BYTES: Record<string, { factor: number; label: string }> = {
  b: { factor: 1, label: 'B' },
  bytes: { factor: 1, label: 'B' },
  kb: { factor: 1024, label: 'KB' },
  mb: { factor: 1024 ** 2, label: 'MB' },
  gb: { factor: 1024 ** 3, label: 'GB' },
  tb: { factor: 1024 ** 4, label: 'TB' },
};

const SPEED_TO_MPS: Record<string, { factor: number; label: string }> = {
  mps: { factor: 1, label: 'm/s' },
  kph: { factor: 1000 / 3600, label: 'km/h' },
  kmh: { factor: 1000 / 3600, label: 'km/h' },
  'km/h': { factor: 1000 / 3600, label: 'km/h' },
  mph: { factor: 1609.344 / 3600, label: 'mph' },
  knots: { factor: 1852 / 3600, label: 'knots' },
};

function formatConvertedNum(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function evaluateUnitConversion(input: string): OmniboxUnitConversion | null {
  const trimmed = input.trim();
  const m = /^(-?\d+(?:\.\d+)?)\s*([a-z/]+)\s+(?:to|in)\s+([a-z/]+)$/i.exec(trimmed);
  if (!m) return null;
  const amount = parseFloat(m[1]);
  if (!Number.isFinite(amount)) return null;
  const fromKey = m[2].toLowerCase();
  const toKey = m[3].toLowerCase();

  // Temperature conversions
  const tempNorm = (k: string): 'c' | 'f' | 'k' | null => {
    if (k === 'c' || k === 'celsius') return 'c';
    if (k === 'f' || k === 'fahrenheit') return 'f';
    if (k === 'k' || k === 'kelvin') return 'k';
    return null;
  };
  const tFrom = tempNorm(fromKey);
  const tTo = tempNorm(toKey);
  if (tFrom && tTo && tFrom !== tTo) {
    const celsius = tFrom === 'c' ? amount : tFrom === 'f' ? ((amount - 32) * 5) / 9 : amount - 273.15;
    const out = tTo === 'c' ? celsius : tTo === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
    const unitLabel = tTo === 'c' ? '°C' : tTo === 'f' ? '°F' : 'K';
    const formatted = `${formatConvertedNum(out)} ${unitLabel}`;
    return { expression: trimmed, result: formatConvertedNum(out), formatted };
  }

  const tables = [LENGTH_TO_METERS, MASS_TO_GRAMS, DATA_TO_BYTES, SPEED_TO_MPS];
  for (const table of tables) {
    const src = table[fromKey];
    const dst = table[toKey];
    if (src && dst && src.label !== dst.label) {
      const converted = (amount * src.factor) / dst.factor;
      const numStr = formatConvertedNum(converted);
      return {
        expression: trimmed,
        result: numStr,
        formatted: `${numStr} ${dst.label}`,
      };
    }
  }
  return null;
}

export interface OmniboxColorPreview {
  hex: string;
  rgb: string;
}

export function parseOmniboxColorPreview(input: string): OmniboxColorPreview | null {
  const trimmed = input.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (!match) return null;
  const raw = match[1];
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return {
    hex: `#${full.toLowerCase()}`,
    rgb: `rgb(${r}, ${g}, ${b})`,
  };
}

// ============================================================================
// Netscape Bookmarks HTML Export & Safe Import (Chrome Compatible)
// ============================================================================

function escapeBookmarkAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeBookmarkText(value: string): string {
  return String(value || '')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .trim();
}

export function isSafeBookmarkUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  return /^(?:https?:|chrome:)\/\//i.test(trimmed);
}

export function exportBookmarksToNetscapeHtml(bookmarks: ChromeBookmarkEntry[]): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const items = bookmarks
    .filter((b) => isSafeBookmarkUrl(b.url))
    .map(
      (b) =>
        `        <DT><A HREF="${escapeBookmarkAttr(b.url)}" ADD_DATE="${nowSec}">${escapeBookmarkAttr(
          b.name || b.url
        )}</A>`
    )
    .join('\n');

  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file.
     It will be read and overwritten.
     DO NOT EDIT! -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="${nowSec}" LAST_MODIFIED="${nowSec}" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
    <DL><p>
${items}
    </DL><p>
</DL><p>
`;
}

export function importBookmarksFromNetscapeHtml(rawText: string): ChromeBookmarkEntry[] {
  const text = String(rawText || '').slice(0, 500_000);
  const imported: ChromeBookmarkEntry[] = [];
  const seen = new Set<string>();

  // Support JSON bookmark arrays as well as standard Chrome Netscape HTML
  if (text.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.url === 'string' && isSafeBookmarkUrl(item.url)) {
            const norm = item.url.trim();
            if (!seen.has(norm.toLowerCase())) {
              seen.add(norm.toLowerCase());
              imported.push({
                id: `bm-imp-${Date.now()}-${imported.length}`,
                name: String(item.name || norm).slice(0, 64),
                url: norm,
                icon: '',
              });
            }
          }
        }
        return imported.slice(0, 200);
      }
    } catch {}
  }

  const anchorRe = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRe.exec(text)) !== null && imported.length < 200) {
    const rawHref = unescapeBookmarkText(match[1]);
    if (!isSafeBookmarkUrl(rawHref)) continue;
    const key = rawHref.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const label = unescapeBookmarkText(match[2].replace(/<[^>]+>/g, '')) || rawHref;
    imported.push({
      id: `bm-imp-${Date.now()}-${imported.length}`,
      name: label.slice(0, 64),
      url: rawHref,
      icon: '',
    });
  }

  return imported;
}

/**
 * Estimates realistic per-tab memory footprint in MB for Chrome Tab Hover Cards.
 */
export function estimateTabMemoryMb(tab: { url: string; type: string; isAudible?: boolean }, isSleeping: boolean): number {
  if (isSleeping) return 0;
  if (tab.type === 'home') return 38;
  if (tab.type === 'internal') return 44;
  const lower = tab.url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('poki.com') || lower.includes('crazygames.com')) {
    return tab.isAudible ? 186 : 142;
  }
  if (lower.includes('github.com') || lower.includes('wikipedia.org')) return 78;
  return 94;
}
