/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { BrowserTabState } from './browserNavigation';

export interface ChromeWorkspaceTabSnapshot {
  title: string;
  url: string;
  type: BrowserTabState['type'];
  pinned?: boolean;
}

export interface ChromeWorkspace {
  id: string;
  name: string;
  colorHex: string;
  tabs: ChromeWorkspaceTabSnapshot[];
  updatedAt: number;
}

export interface ChromePageNote {
  id: string;
  url: string;
  host: string;
  title: string;
  body: string;
  updatedAt: number;
}

export interface ChromeCommandItem {
  id: string;
  label: string;
  category: 'Tab' | 'Workspace' | 'Action' | 'Bookmark';
  subtitle?: string;
  shortcut?: string;
  proOnly?: boolean;
}

export const WORKSPACE_COLOR_PRESETS = [
  '#1a73e8',
  '#1e8e3e',
  '#d93025',
  '#9334e6',
  '#e37400',
  '#00897b',
];

export const MEDIA_SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3] as const;

const WORKSPACES_STORAGE_KEY = 'win11_chrome_workspaces_v1';
const PAGE_NOTES_STORAGE_KEY = 'win11_chrome_page_notes_v1';

export function buildWorkspaceFromTabs(
  name: string,
  colorHex: string,
  tabs: BrowserTabState[],
  existingId?: string
): ChromeWorkspace {
  const cleanName = name.trim().slice(0, 32) || 'Workspace';
  const safeColor = /^#[0-9a-f]{6}$/i.test(colorHex) ? colorHex : WORKSPACE_COLOR_PRESETS[0];
  const snapshots: ChromeWorkspaceTabSnapshot[] = tabs.slice(0, 24).map((t) => ({
    title: t.title || 'New Tab',
    url: t.url || 'chrome://newtab',
    type: t.type,
    pinned: Boolean(t.isPinned),
  }));
  return {
    id: existingId || `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    colorHex: safeColor,
    tabs: snapshots,
    updatedAt: Date.now(),
  };
}

export function loadSavedWorkspaces(): ChromeWorkspace[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(WORKSPACES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (w): w is ChromeWorkspace =>
        Boolean(w && typeof w.id === 'string' && typeof w.name === 'string' && Array.isArray(w.tabs))
    );
  } catch {
    return [];
  }
}

export function saveWorkspacesToStorage(workspaces: ChromeWorkspace[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces.slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

export function extractNoteHost(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./, '') || rawUrl;
  } catch {
    return rawUrl || 'chrome://newtab';
  }
}

export function upsertPageNote(
  notes: ChromePageNote[],
  url: string,
  title: string,
  body: string
): ChromePageNote[] {
  const cleanUrl = (url || 'chrome://newtab').trim();
  const cleanBody = body.trim();
  if (!cleanBody) {
    return notes.filter((n) => n.url !== cleanUrl);
  }
  const existing = notes.find((n) => n.url === cleanUrl);
  const nextNote: ChromePageNote = {
    id: existing?.id || `note-${Date.now()}`,
    url: cleanUrl,
    host: extractNoteHost(cleanUrl),
    title: (title || extractNoteHost(cleanUrl)).trim().slice(0, 80),
    body: cleanBody.slice(0, 2000),
    updatedAt: Date.now(),
  };
  return [nextNote, ...notes.filter((n) => n.url !== cleanUrl)].slice(0, 50);
}

export function loadPageNotes(): ChromePageNote[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(PAGE_NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (n): n is ChromePageNote =>
        Boolean(n && typeof n.id === 'string' && typeof n.url === 'string' && typeof n.body === 'string')
    );
  } catch {
    return [];
  }
}

export function savePageNotesToStorage(notes: ChromePageNote[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PAGE_NOTES_STORAGE_KEY, JSON.stringify(notes.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

export function clampMediaPlaybackRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.max(0.25, Math.min(4, Math.round(rate * 100) / 100));
}

export function filterCommandPaletteItems(
  items: ChromeCommandItem[],
  query: string
): ChromeCommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const tokens = q.split(/\s+/).filter(Boolean);
  return items
    .map((item) => {
      const hay = `${item.label} ${item.subtitle || ''} ${item.category}`.toLowerCase();
      const allMatch = tokens.every((tok) => hay.includes(tok));
      if (!allMatch) return null;
      const startsBonus = item.label.toLowerCase().startsWith(q) ? 2 : 0;
      return { item, score: startsBonus + (item.category === 'Action' ? 1 : 0) };
    })
    .filter((entry): entry is { item: ChromeCommandItem; score: number } => entry !== null)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}
