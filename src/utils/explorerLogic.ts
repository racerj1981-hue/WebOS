/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FSItem } from './fileSystem';

export interface ExplorerTabState {
  id: string;
  folderId: string;
  history: string[];
  historyIdx: number;
  selectedIds: string[];
  searchQuery: string;
}

export interface RecycleBinSettings {
  confirmOnDelete: boolean;
  recycleMaxMb: number;
  bypassRecycleBin: boolean;
}

export const RECYCLE_BIN_SETTINGS_KEY = 'win11_recycle_settings_v1';

export const DEFAULT_RECYCLE_BIN_SETTINGS: RecycleBinSettings = {
  confirmOnDelete: true,
  recycleMaxMb: 4096,
  bypassRecycleBin: false,
};

export function loadRecycleBinSettings(): RecycleBinSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_RECYCLE_BIN_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(RECYCLE_BIN_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_RECYCLE_BIN_SETTINGS };
    const parsed = JSON.parse(raw);
    const maxMb = Number(parsed?.recycleMaxMb);
    return {
      confirmOnDelete: typeof parsed?.confirmOnDelete === 'boolean' ? parsed.confirmOnDelete : true,
      recycleMaxMb: Number.isFinite(maxMb) && maxMb >= 64 ? Math.min(1048576, Math.round(maxMb)) : 4096,
      bypassRecycleBin: typeof parsed?.bypassRecycleBin === 'boolean' ? parsed.bypassRecycleBin : false,
    };
  } catch {
    return { ...DEFAULT_RECYCLE_BIN_SETTINGS };
  }
}

export function saveRecycleBinSettings(settings: RecycleBinSettings): RecycleBinSettings {
  const sanitized: RecycleBinSettings = {
    confirmOnDelete: Boolean(settings.confirmOnDelete),
    recycleMaxMb: Number.isFinite(settings.recycleMaxMb) && settings.recycleMaxMb >= 64
      ? Math.min(1048576, Math.round(settings.recycleMaxMb))
      : 4096,
    bypassRecycleBin: Boolean(settings.bypassRecycleBin),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(RECYCLE_BIN_SETTINGS_KEY, JSON.stringify(sanitized));
      window.dispatchEvent(new CustomEvent('win11-recycle-settings-changed', { detail: sanitized }));
    } catch {}
  }
  return sanitized;
}

export function formatExplorerBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 bytes';
  if (bytes < 1024) return `${Math.round(bytes)} bytes`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export interface RecycleBinSummary {
  totalCount: number;
  totalBytes: number;
  selectedCount: number;
  selectedBytes: number;
  formattedTotalSize: string;
  formattedSelectedSize: string;
}

export function computeRecycleBinSummary(
  items: FSItem[],
  selectedIds: string[]
): RecycleBinSummary {
  const selectedSet = new Set(selectedIds);
  let totalBytes = 0;
  let selectedBytes = 0;
  let selectedCount = 0;

  for (const item of items) {
    const sz = typeof item.size === 'number' && item.size > 0 ? item.size : 0;
    totalBytes += sz;
    if (selectedSet.has(item.id)) {
      selectedCount += 1;
      selectedBytes += sz;
    }
  }

  return {
    totalCount: items.length,
    totalBytes,
    selectedCount,
    selectedBytes,
    formattedTotalSize: formatExplorerBytes(totalBytes),
    formattedSelectedSize: formatExplorerBytes(selectedBytes),
  };
}

export function filterFolderItems(items: FSItem[], query: string): FSItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      (item.deletedFromPath && item.deletedFromPath.toLowerCase().includes(q))
  );
}

export function computeShiftSelectionRange(
  orderedIds: string[],
  anchorId: string | null,
  targetId: string
): string[] {
  const targetIdx = orderedIds.indexOf(targetId);
  if (targetIdx === -1) return [];
  const anchorIdx = anchorId ? orderedIds.indexOf(anchorId) : -1;
  if (anchorIdx === -1) return [targetId];
  const start = Math.min(anchorIdx, targetIdx);
  const end = Math.max(anchorIdx, targetIdx);
  return orderedIds.slice(start, end + 1);
}

export function createExplorerTab(folderId: string, id?: string): ExplorerTabState {
  return {
    id: id || `exp-tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    folderId,
    history: [folderId],
    historyIdx: 0,
    selectedIds: [],
    searchQuery: '',
  };
}

export function navigateExplorerTab(tab: ExplorerTabState, folderId: string): ExplorerTabState {
  if (tab.folderId === folderId) {
    return { ...tab, searchQuery: '', selectedIds: [] };
  }
  const nextHistory = [...tab.history.slice(0, tab.historyIdx + 1), folderId];
  return {
    ...tab,
    folderId,
    history: nextHistory,
    historyIdx: nextHistory.length - 1,
    selectedIds: [],
    searchQuery: '',
  };
}

export function stepExplorerTabHistory(tab: ExplorerTabState, delta: -1 | 1): ExplorerTabState {
  const nextIdx = tab.historyIdx + delta;
  if (nextIdx < 0 || nextIdx >= tab.history.length) return tab;
  return {
    ...tab,
    folderId: tab.history[nextIdx],
    historyIdx: nextIdx,
    selectedIds: [],
    searchQuery: '',
  };
}

export function closeExplorerTab(
  tabs: ExplorerTabState[],
  closeId: string,
  activeId: string
): { tabs: ExplorerTabState[]; activeId: string } {
  if (tabs.length <= 1) return { tabs, activeId };
  const idx = tabs.findIndex((t) => t.id === closeId);
  if (idx === -1) return { tabs, activeId };
  const remaining = tabs.filter((t) => t.id !== closeId);
  if (activeId !== closeId) return { tabs: remaining, activeId };
  const fallback = remaining[Math.max(0, idx - 1)] ?? remaining[0];
  return { tabs: remaining, activeId: fallback.id };
}

export type ExplorerViewSize = 'extra-large' | 'large' | 'medium' | 'details';

export function computeGridNavigationIndex(
  currentIndex: number,
  key: string,
  totalCount: number,
  columns: number
): number {
  if (totalCount <= 0) return -1;
  const cols = Math.max(1, Math.floor(columns));
  const safeIdx = currentIndex < 0 || currentIndex >= totalCount ? -1 : currentIndex;

  if (key === 'Home') return 0;
  if (key === 'End') return totalCount - 1;

  if (safeIdx === -1) {
    if (key === 'ArrowRight' || key === 'ArrowDown') return 0;
    if (key === 'ArrowLeft' || key === 'ArrowUp') return totalCount - 1;
    return -1;
  }

  switch (key) {
    case 'ArrowRight':
      return Math.min(totalCount - 1, safeIdx + 1);
    case 'ArrowLeft':
      return Math.max(0, safeIdx - 1);
    case 'ArrowDown': {
      const next = safeIdx + cols;
      return next < totalCount ? next : safeIdx;
    }
    case 'ArrowUp': {
      const prev = safeIdx - cols;
      return prev >= 0 ? prev : safeIdx;
    }
    default:
      return safeIdx;
  }
}

export function isGalleryItem(item: FSItem): boolean {
  if (item.type !== 'file' || item.parentId === 'recyclebin') return false;
  const ext = (item.iconType || item.name.split('.').pop() || '').toLowerCase();
  return (
    item.parentId === 'pictures' ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(ext) ||
    item.name.toLowerCase().startsWith('snip_')
  );
}

export function collectRecentExplorerFiles(items: FSItem[], limit = 12): FSItem[] {
  return items
    .filter(
      (item) =>
        item.type === 'file' &&
        !item.systemProtected &&
        item.parentId !== 'recyclebin' &&
        item.id !== 'win-hosts'
    )
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, Math.max(1, limit));
}

/**
 * Validates whether a set of dragged File Explorer item IDs can be dropped into a target folder
 * (or Recycle Bin), preventing drops onto self, current parent, system-protected moves, or cycles.
 */
export function canDropExplorerItemsIntoTarget(
  draggedIds: string[],
  targetFolderId: string,
  allItems: Record<string, FSItem>
): boolean {
  if (!targetFolderId || draggedIds.length === 0) return false;
  if (targetFolderId === 'home' || targetFolderId === 'gallery' || targetFolderId === 'thispc' || targetFolderId === 'network') {
    return false;
  }
  const target = allItems[targetFolderId];
  if (!target || target.type !== 'folder') return false;

  const draggedSet = new Set(draggedIds);
  if (draggedSet.has(targetFolderId)) return false;

  // Prevent dropping a folder into one of its own descendants
  let cursor: FSItem | undefined = target;
  let guard = 0;
  while (cursor && cursor.parentId && guard < 32) {
    if (draggedSet.has(cursor.parentId)) return false;
    cursor = allItems[cursor.parentId];
    guard++;
  }

  let movableCount = 0;
  for (const id of draggedIds) {
    const item = allItems[id];
    if (!item || item.systemProtected) continue;
    if (item.parentId === targetFolderId) continue;
    movableCount++;
  }
  return movableCount > 0;
}


