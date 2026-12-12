/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCw,
  Search,
  Plus,
  Trash2,
  Upload,
  Download,
  Cloud,
  CheckCircle,
  LayoutGrid,
  List,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Scissors,
  Copy,
  Clipboard,
  ArrowUpDown,
  RotateCcw,
  Info,
  X,
  PanelRight,
  Star,
  Check,
  Share2,
  MoreHorizontal,
} from 'lucide-react';
import { VirtualFileSystem, FSItem } from '../../utils/fileSystem';
import {
  ExplorerTabState,
  ExplorerViewSize,
  RecycleBinSettings,
  createExplorerTab,
  navigateExplorerTab,
  stepExplorerTabHistory,
  closeExplorerTab,
  filterFolderItems,
  computeRecycleBinSummary,
  computeShiftSelectionRange,
  computeGridNavigationIndex,
  isGalleryItem,
  collectRecentExplorerFiles,
  loadRecycleBinSettings,
  saveRecycleBinSettings,
  formatExplorerBytes,
  canDropExplorerItemsIntoTarget,
} from '../../utils/explorerLogic';
import { formatWin11ExplorerDate } from '../../utils/win11Features';
import {
  renderAppIcon,
  FluentFolderIcon,
  FluentFileIcon,
  FluentHomeIcon,
  FluentGalleryIcon,
  FluentThisPcIcon,
  FluentNetworkIcon,
  FluentRenameGlyph,
  FluentPinGlyph,
} from '../Win11Icons';
import { parseDownloadedPackage } from '../../utils/downloadedApps';
import { WALLPAPERS } from '../../utils/constants';
import { resolvePublicAssetUrl } from '../../utils/githubHosting';
import { useWindowChrome } from '../WindowFrame';

interface ExplorerAppProps {
  fs: VirtualFileSystem;
  initialPath?: string;
  initialFolderId?: string;
  openRecycleProps?: boolean;
  onOpenFile: (file: FSItem) => void;
  onNotify?: (title: string, content: string) => void;
  onSetWallpaper?: (url: string) => void;
  currentWallpaper?: string;
  isDark?: boolean;
}

type SortKey = 'name' | 'date' | 'size' | 'originalLocation' | 'type';

const HOME_VIRTUAL_FOLDER: FSItem = {
  id: 'home',
  name: 'Home',
  type: 'folder',
  parentId: null,
  updatedAt: '2026-11-10 09:00',
  systemProtected: true,
};

const GALLERY_VIRTUAL_FOLDER: FSItem = {
  id: 'gallery',
  name: 'Gallery',
  type: 'folder',
  parentId: null,
  updatedAt: '2026-11-10 09:00',
  systemProtected: true,
};

const THISPC_VIRTUAL_FOLDER: FSItem = {
  id: 'thispc',
  name: 'This PC',
  type: 'folder',
  parentId: null,
  updatedAt: '2026-11-10 09:00',
  systemProtected: true,
};

const NETWORK_VIRTUAL_FOLDER: FSItem = {
  id: 'network',
  name: 'Network',
  type: 'folder',
  parentId: null,
  updatedAt: '2026-11-10 09:00',
  systemProtected: true,
};

const PINNED_QUICK_ACCESS = [
  { id: 'desktop', name: 'Desktop' },
  { id: 'downloads', name: 'Downloads' },
  { id: 'documents', name: 'Documents' },
  { id: 'pictures', name: 'Pictures' },
  { id: 'music', name: 'Music' },
  { id: 'videos', name: 'Videos' },
] as const;

export const ExplorerApp: React.FC<ExplorerAppProps> = ({
  fs,
  initialFolderId = 'home',
  openRecycleProps = false,
  onOpenFile,
  onNotify,
  onSetWallpaper,
  currentWallpaper,
  isDark = false,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;

  const [tabs, setTabs] = useState<ExplorerTabState[]>(() => [
    createExplorerTab(initialFolderId, 'exp-tab-initial'),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('exp-tab-initial');
  const [showDetailsPane, setShowDetailsPane] = useState<boolean>(false);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0],
    [tabs, activeTabId]
  );

  const currentFolderId = activeTab.folderId;
  const history = activeTab.history;
  const historyIdx = activeTab.historyIdx;
  const selectedIds = activeTab.selectedIds;
  const searchQuery = activeTab.searchQuery;

  const updateActiveTab = (updater: (tab: ExplorerTabState) => ExplorerTabState) => {
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? updater(t) : t)));
  };

  const setSelectedIds = (next: string[] | ((prev: string[]) => string[])) => {
    updateActiveTab((tab) => ({
      ...tab,
      selectedIds: typeof next === 'function' ? next(tab.selectedIds) : next,
    }));
  };

  const setSearchQuery = (q: string) => {
    updateActiveTab((tab) => ({ ...tab, searchQuery: q }));
  };

  const [viewSize, setViewSize] = useState<ExplorerViewSize>('details');
  const viewMode: 'grid' | 'details' = viewSize === 'details' ? 'details' : 'grid';

  const [sortBy, setSortBy] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [isRenaming, setIsRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');
  const [clipboard, setClipboard] = useState<{ id: string; mode: 'copy' | 'cut' } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editingPath, setEditingPath] = useState<boolean>(false);
  const [pathInput, setPathInput] = useState<string>('');
  const [pathError, setPathError] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; item: FSItem | null } | null>(null);
  const [propertiesItem, setPropertiesItem] = useState<FSItem | null>(null);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState<boolean>(false);
  const [confirmDeletePermIds, setConfirmDeletePermIds] = useState<string[] | null>(null);

  // Authentic Windows 11 dropdowns & collapsible tree sections
  const [newMenuOpen, setNewMenuOpen] = useState<boolean>(false);
  const [sortMenuOpen, setSortMenuOpen] = useState<boolean>(false);
  const [viewMenuOpen, setViewMenuOpen] = useState<boolean>(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
  const [thisPcExpanded, setThisPcExpanded] = useState<boolean>(true);
  const [homeQuickExpanded, setHomeQuickExpanded] = useState<boolean>(true);
  const [homeFavExpanded, setHomeFavExpanded] = useState<boolean>(true);
  const [homeRecentExpanded, setHomeRecentExpanded] = useState<boolean>(true);

  const [draftSettings, setDraftSettings] = useState<RecycleBinSettings>(() => loadRecycleBinSettings());
  const [binPropsOpen, setBinPropsOpen] = useState<boolean>(openRecycleProps);
  const [explorerDrag, setExplorerDrag] = useState<{
    ids: string[];
    anchorItem: FSItem;
    clientX: number;
    clientY: number;
    hoverTargetId: string | null;
    hoverTargetName: string | null;
    blockedTargetName: string | null;
  } | null>(null);

  const selectedId = selectedIds.length === 1 ? selectedIds[0] : selectedIds[0] ?? null;
  const setSelectedId = (id: string | null) => setSelectedIds(id ? [id] : []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const selectionAnchorRef = useRef<string | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const handleExplorerItemPointerDown = (e: React.PointerEvent, item: FSItem) => {
    if (e.button !== 0 || isRenaming === item.id || currentFolderId === 'recyclebin') return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('input, button, a')) return;

    const dragIds = selectedIds.includes(item.id) ? [...selectedIds] : [item.id];
    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    let cancelled = false;
    let lastHoverTargetId: string | null = null;
    let lastHoverTargetName: string | null = null;

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('contextmenu', onContextCancel, true);
      delete document.documentElement.dataset.draggingActive;
    };

    const resolveDropTarget = (clientX: number, clientY: number) => {
      const elements = document.elementsFromPoint(clientX, clientY);
      const dropEl = elements.find((el) => el.hasAttribute('data-explorer-drop-folder')) as HTMLElement | undefined;
      if (!dropEl) {
        return { hoverTargetId: null, hoverTargetName: null, blockedTargetName: null };
      }
      const targetId = dropEl.getAttribute('data-explorer-drop-folder') || '';
      const targetName = dropEl.getAttribute('data-explorer-drop-name') || targetId;
      const allMap = fs.getItems();
      if (canDropExplorerItemsIntoTarget(dragIds, targetId, allMap)) {
        return { hoverTargetId: targetId, hoverTargetName: targetName, blockedTargetName: null };
      }
      const hasProtected = dragIds.some((id) => Boolean(allMap[id]?.systemProtected));
      if (hasProtected && targetId && !dragIds.includes(targetId)) {
        return { hoverTargetId: null, hoverTargetName: null, blockedTargetName: targetName };
      }
      return { hoverTargetId: null, hoverTargetName: null, blockedTargetName: null };
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && active) {
        ev.preventDefault();
        cancelled = true;
        cleanup();
        setExplorerDrag(null);
      }
    };

    const onContextCancel = (ev: MouseEvent) => {
      if (active) {
        ev.preventDefault();
        cancelled = true;
        cleanup();
        setExplorerDrag(null);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (cancelled) return;
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
        active = true;
        document.documentElement.dataset.draggingActive = 'true';
        if (!selectedIds.includes(item.id)) {
          setSelectedIds([item.id]);
        }
      }
      const hit = resolveDropTarget(ev.clientX, ev.clientY);
      lastHoverTargetId = hit.hoverTargetId;
      lastHoverTargetName = hit.hoverTargetName;
      setExplorerDrag({
        ids: dragIds,
        anchorItem: item,
        clientX: ev.clientX,
        clientY: ev.clientY,
        hoverTargetId: hit.hoverTargetId,
        hoverTargetName: hit.hoverTargetName,
        blockedTargetName: hit.blockedTargetName,
      });
    };

    const onPointerCancel = () => {
      cancelled = true;
      cleanup();
      setExplorerDrag(null);
    };

    const onPointerUp = (ev: PointerEvent) => {
      cleanup();
      if (!active || cancelled) {
        setExplorerDrag(null);
        return;
      }
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 0);

      const finalHit = resolveDropTarget(ev.clientX, ev.clientY);
      const dropTargetId = finalHit.hoverTargetId ?? lastHoverTargetId;
      const dropTargetName = finalHit.hoverTargetName ?? lastHoverTargetName;

      if (dropTargetId) {
        let movedCount = 0;
        for (const id of dragIds) {
          const ok =
            dropTargetId === 'recyclebin'
              ? fs.moveToRecycleBin(id)
              : fs.moveItem(id, dropTargetId);
          if (ok) movedCount += 1;
        }
        if (movedCount > 0) {
          setSelectedIds([]);
          setRefreshKey((k) => k + 1);
          window.dispatchEvent(new CustomEvent('win11-fs-changed'));
          if (dropTargetId === 'recyclebin') {
            onNotify?.(
              'Recycle Bin',
              movedCount === 1
                ? `Moved "${item.name}" to Recycle Bin`
                : `Moved ${movedCount} items to Recycle Bin`
            );
          } else {
            onNotify?.(
              'File Explorer',
              movedCount === 1
                ? `Moved "${item.name}" to ${dropTargetName || 'folder'}`
                : `Moved ${movedCount} items to ${dropTargetName || 'folder'}`
            );
          }
        }
      }
      setExplorerDrag(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('contextmenu', onContextCancel, true);
  };

  const closeAllDropdowns = () => {
    setNewMenuOpen(false);
    setSortMenuOpen(false);
    setViewMenuOpen(false);
    setMoreMenuOpen(false);
    setContextMenu(null);
  };

  useEffect(() => {
    const dismiss = () => {
      setContextMenu(null);
      setNewMenuOpen(false);
      setSortMenuOpen(false);
      setViewMenuOpen(false);
      setMoreMenuOpen(false);
    };
    const onFsChanged = () => setRefreshKey((k) => k + 1);
    window.addEventListener('click', dismiss);
    window.addEventListener('win11-fs-changed', onFsChanged);
    return () => {
      window.removeEventListener('click', dismiss);
      window.removeEventListener('win11-fs-changed', onFsChanged);
    };
  }, []);

  const openRecycleBinProperties = () => {
    setDraftSettings(loadRecycleBinSettings());
    setBinPropsOpen(true);
  };

  useEffect(() => {
    if (currentFolderId === 'recyclebin') {
      setViewSize('details');
    }
  }, [currentFolderId]);

  const isHomeView = currentFolderId === 'home';
  const isGalleryView = currentFolderId === 'gallery';
  const isThisPcView = currentFolderId === 'thispc';
  const isNetworkView = currentFolderId === 'network';
  const isVirtualView = isHomeView || isGalleryView || isThisPcView || isNetworkView;

  const currentFolder: FSItem = useMemo(() => {
    if (isHomeView) return HOME_VIRTUAL_FOLDER;
    if (isGalleryView) return GALLERY_VIRTUAL_FOLDER;
    if (isThisPcView) return THISPC_VIRTUAL_FOLDER;
    if (isNetworkView) return NETWORK_VIRTUAL_FOLDER;
    return fs.getItem(currentFolderId) || fs.getItem('root')!;
  }, [isHomeView, isGalleryView, isThisPcView, isNetworkView, fs, currentFolderId, refreshKey]);

  const currentPathStr = useMemo(() => {
    if (isHomeView) return 'Home';
    if (isGalleryView) return 'Gallery';
    if (isThisPcView) return 'This PC';
    if (isNetworkView) return 'Network';
    return fs.getPath(currentFolder.id);
  }, [isHomeView, isGalleryView, isThisPcView, isNetworkView, fs, currentFolder.id, refreshKey]);

  const breadcrumbs = useMemo(() => {
    if (isHomeView) return [HOME_VIRTUAL_FOLDER];
    if (isGalleryView) return [GALLERY_VIRTUAL_FOLDER];
    if (isThisPcView) return [THISPC_VIRTUAL_FOLDER];
    if (isNetworkView) return [NETWORK_VIRTUAL_FOLDER];
    return fs.getBreadcrumbs(currentFolder.id);
  }, [isHomeView, isGalleryView, isThisPcView, isNetworkView, fs, currentFolder.id, refreshKey]);

  const recycleBinItemsCount = useMemo(
    () => fs.getChildren('recyclebin').length,
    [fs, refreshKey]
  );

  const getOriginalLocation = (item: FSItem): string =>
    item.deletedFromPath || (item.originalParentId ? fs.getPath(item.originalParentId) : 'C:\\Users\\User\\Desktop');

  const getItemTypeLabel = (item: FSItem): string => {
    if (item.itemKind === 'app') return 'Application';
    if (item.type === 'folder') return 'File folder';
    const ext = item.name.split('.').pop()?.toLowerCase() || '';
    if (['exe', 'msi', 'msix', 'appx', 'dmg', 'pkg', 'appimage', 'deb', 'rpm', 'apk', 'jar'].includes(ext)) {
      return 'Application';
    }
    if (['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'iso'].includes(ext)) {
      return 'Compressed (zipped) Folder';
    }
    if (ext === 'pdf') return 'PDF Document';
    if (ext === 'html' || ext === 'htm') return 'Chrome HTML Document';
    if (ext === 'png') return 'PNG File';
    if (ext === 'jpg' || ext === 'jpeg') return 'JPG File';
    if (ext === 'webp') return 'WEBP File';
    if (ext === 'svg') return 'SVG Document';
    if (ext === 'gif') return 'GIF File';
    if (['mp4', 'mkv', 'webm', 'mov', 'avi'].includes(ext)) return `${ext.toUpperCase()} Video`;
    if (['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext)) return `${ext.toUpperCase()} Audio`;
    if (['ps1', 'bat', 'cmd', 'sh'].includes(ext)) return 'Windows Script';
    if (['ts', 'tsx', 'js', 'jsx', 'css', 'py'].includes(ext)) return `${ext.toUpperCase()} Source File`;
    if (ext === 'json') return 'JSON File';
    if (ext === 'md') return 'Markdown Document';
    return 'Text Document';
  };

  const getItemDisplaySize = (item: FSItem): string => {
    if (item.type === 'folder') return '';
    if (item.content && item.content.includes('<!--LINWIZE_DOWNLOAD_META:')) {
      const parsed = parseDownloadedPackage(item.name, item.content);
      if (parsed.sizeLabel) return parsed.sizeLabel;
    }
    return formatExplorerBytes(item.size || 0);
  };

  const allFsItems = useMemo(() => Object.values(fs.getItems()), [fs, refreshKey]);

  const items = useMemo(() => {
    if (searchQuery.trim()) {
      const searched =
        currentFolder.id === 'recyclebin'
          ? filterFolderItems(fs.getChildren('recyclebin'), searchQuery)
          : fs.search(searchQuery);
      return [...searched].sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return sortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
      });
    }

    if (isHomeView) {
      return collectRecentExplorerFiles(allFsItems, 10);
    }

    if (isGalleryView) {
      return allFsItems
        .filter((item) => isGalleryItem(item))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    }

    if (isThisPcView || isNetworkView) {
      return [];
    }

    const raw = fs.getChildren(currentFolder.id);
    return [...raw].sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortBy === 'size') {
        cmp = (a.size || 0) - (b.size || 0);
      } else if (sortBy === 'originalLocation') {
        cmp = getOriginalLocation(a).localeCompare(getOriginalLocation(b));
      } else if (sortBy === 'type') {
        cmp = getItemTypeLabel(a).localeCompare(getItemTypeLabel(b));
      } else {
        const dA = a.deletedAt || a.updatedAt;
        const dB = b.deletedAt || b.updatedAt;
        cmp = dA.localeCompare(dB);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [currentFolder.id, isHomeView, isGalleryView, isThisPcView, isNetworkView, searchQuery, fs, allFsItems, refreshKey, sortBy, sortAsc]);

  const navigateTo = (folderId: string) => {
    if (folderId !== 'home' && folderId !== 'gallery' && folderId !== 'thispc' && folderId !== 'network') {
      const folder = fs.getItem(folderId);
      if (!folder || folder.type !== 'folder') return;
    }
    updateActiveTab((tab) => navigateExplorerTab(tab, folderId));
    selectionAnchorRef.current = null;
    setEditingPath(false);
    setPathError(null);
    closeAllDropdowns();
  };

  const handleNewTab = (folderId: string = 'home') => {
    const created = createExplorerTab(folderId);
    setTabs((prev) => [...prev, created]);
    setActiveTabId(created.id);
    selectionAnchorRef.current = null;
  };

  const handleCloseTab = (tabId: string) => {
    const res = closeExplorerTab(tabs, tabId, activeTabId);
    setTabs(res.tabs);
    setActiveTabId(res.activeId);
    selectionAnchorRef.current = null;
  };

  const handlePathSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pathInput.trim().toLowerCase();
    if (cleaned === 'home') {
      navigateTo('home');
      return;
    }
    if (cleaned === 'gallery') {
      navigateTo('gallery');
      return;
    }
    if (cleaned === 'this pc' || cleaned === 'thispc') {
      navigateTo('thispc');
      return;
    }
    if (cleaned === 'network') {
      navigateTo('network');
      return;
    }
    const target = fs.getItemByPath(pathInput);
    if (target && target.type === 'folder') {
      navigateTo(target.id);
    } else if (target && target.type === 'file') {
      onOpenFile(target);
      setEditingPath(false);
    } else {
      setPathError(`Windows can't find '${pathInput}'.`);
    }
  };

  const handleBack = () => {
    updateActiveTab((tab) => stepExplorerTabHistory(tab, -1));
    selectionAnchorRef.current = null;
  };

  const handleForward = () => {
    updateActiveTab((tab) => stepExplorerTabHistory(tab, 1));
    selectionAnchorRef.current = null;
  };

  const handleUp = () => {
    if (isVirtualView) {
      if (historyIdx > 0) handleBack();
      return;
    }
    if (currentFolder.parentId) {
      navigateTo(currentFolder.parentId);
    } else if (currentFolder.id !== 'home') {
      navigateTo('home');
    }
  };

  const handleItemDoubleClick = (item: FSItem) => {
    if (currentFolder.id === 'recyclebin') {
      setPropertiesItem(item);
      return;
    }
    if (item.type === 'folder') {
      navigateTo(item.id);
    } else {
      onOpenFile(item);
    }
  };

  const writeTargetFolderId = isHomeView || isThisPcView || isNetworkView ? 'desktop' : isGalleryView ? 'pictures' : currentFolder.id;

  const handleCreateFolder = () => {
    if (currentFolder.id === 'recyclebin') return;
    const siblingNames = fs.getChildren(writeTargetFolderId);
    const existingCount = siblingNames.filter((i) => i.name.startsWith('New folder')).length;
    const name = existingCount === 0 ? 'New folder' : `New folder (${existingCount + 1})`;
    const created = fs.createFolder(writeTargetFolderId, name, currentFolder.isCloud);
    setRefreshKey((k) => k + 1);
    if (isVirtualView) {
      navigateTo(writeTargetFolderId);
    }
    setSelectedId(created.id);
    setIsRenaming(created.id);
    setRenameValue(created.name);
  };

  const handleCreateFile = () => {
    if (currentFolder.id === 'recyclebin') return;
    const siblingNames = fs.getChildren(writeTargetFolderId);
    const existingCount = siblingNames.filter((i) => i.name.startsWith('New Text Document')).length;
    const name = existingCount === 0 ? 'New Text Document.txt' : `New Text Document (${existingCount + 1}).txt`;
    const created = fs.createFile(writeTargetFolderId, name, '', currentFolder.isCloud);
    setRefreshKey((k) => k + 1);
    if (isVirtualView) {
      navigateTo(writeTargetFolderId);
    }
    setSelectedId(created.id);
    setIsRenaming(created.id);
    setRenameValue(created.name);
  };

  const handleDelete = (targetId?: string) => {
    const idsToDelete = targetId
      ? [targetId]
      : selectedIds.length > 0
      ? selectedIds
      : [];
    if (idsToDelete.length === 0) return;

    const currentBinSettings = loadRecycleBinSettings();
    const permanent = currentFolder.id === 'recyclebin' || currentBinSettings.bypassRecycleBin;

    if (permanent) {
      if (currentBinSettings.confirmOnDelete) {
        setConfirmDeletePermIds(idsToDelete);
        return;
      }
      idsToDelete.forEach((id) => fs.deleteItem(id));
      setSelectedIds([]);
      setRefreshKey((k) => k + 1);
      return;
    }

    idsToDelete.forEach((id) => fs.moveToRecycleBin(id));
    setSelectedIds([]);
    setRefreshKey((k) => k + 1);
  };

  const handleRestoreSelected = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    selectedIds.forEach((id) => fs.restoreFromRecycleBin(id));
    setSelectedIds([]);
    setRefreshKey((k) => k + 1);
    onNotify?.('Recycle Bin', `Restored ${count} item${count === 1 ? '' : 's'} to original location.`);
  };

  const handleRestoreAll = () => {
    const count = fs.restoreAllFromRecycleBin();
    setSelectedIds([]);
    setRefreshKey((k) => k + 1);
    if (count > 0) {
      onNotify?.('Recycle Bin', `Restored ${count} item${count === 1 ? '' : 's'} to original locations.`);
    }
  };

  const handleEmptyRecycleBin = () => {
    if (items.length === 0) return;
    const currentBinSettings = loadRecycleBinSettings();
    if (currentBinSettings.confirmOnDelete) {
      setConfirmEmptyOpen(true);
    } else {
      const count = fs.emptyRecycleBin();
      setSelectedIds([]);
      setRefreshKey((k) => k + 1);
      onNotify?.('Recycle Bin', `Permanently deleted ${count} item${count === 1 ? '' : 's'}.`);
    }
  };

  const handleCopy = (targetId?: string) => {
    const id = targetId || selectedId;
    if (id) setClipboard({ id, mode: 'copy' });
  };

  const handleCut = (targetId?: string) => {
    const id = targetId || selectedId;
    if (id) setClipboard({ id, mode: 'cut' });
  };

  const handlePaste = () => {
    if (!clipboard || currentFolder.id === 'recyclebin' || isVirtualView) return;
    if (clipboard.mode === 'copy') {
      const copied = fs.copyItem(clipboard.id, currentFolder.id);
      if (copied) setSelectedId(copied.id);
    } else {
      fs.moveItem(clipboard.id, currentFolder.id);
      setSelectedId(clipboard.id);
      setClipboard(null);
    }
    setRefreshKey((k) => k + 1);
  };

  const handleDownload = (item: FSItem) => {
    if (item.type !== 'file') return;
    const blob = new Blob([item.content || ''], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startRename = (item: FSItem) => {
    if (item.systemProtected) return;
    setIsRenaming(item.id);
    setRenameValue(item.name);
  };

  const submitRename = () => {
    if (isRenaming && renameValue.trim()) {
      fs.renameItem(isRenaming, renameValue.trim());
      setRefreshKey((k) => k + 1);
    }
    setIsRenaming(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = (event.target?.result as string) || '';
      fs.createFile(writeTargetFolderId, file.name, text, currentFolder.isCloud);
      setRefreshKey((k) => k + 1);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const estimateGridColumns = (): number => {
    if (viewMode === 'details') return 1;
    const width = gridContainerRef.current?.clientWidth || 720;
    const cardMin = viewSize === 'extra-large' ? 148 : viewSize === 'large' ? 120 : 96;
    return Math.max(1, Math.floor((width - 32) / cardMin));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isRenaming || editingPath || typeof e.key !== 'string') return;

    const targetEl = e.target as HTMLElement | null;
    if (targetEl && (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA')) {
      return;
    }

    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'Escape') {
      closeAllDropdowns();
      setPropertiesItem(null);
      setConfirmEmptyOpen(false);
      setConfirmDeletePermIds(null);
      setBinPropsOpen(false);
      return;
    }

    if ((mod && e.key.toLowerCase() === 'l') || (e.altKey && e.key.toLowerCase() === 'd')) {
      e.preventDefault();
      setPathInput(currentPathStr);
      setEditingPath(true);
      setPathError(null);
      return;
    }

    if (mod && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'e')) {
      e.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
      return;
    }

    if (e.altKey && !e.shiftKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      handleBack();
      return;
    }

    if (e.altKey && !e.shiftKey && e.key === 'ArrowRight') {
      e.preventDefault();
      handleForward();
      return;
    }

    if (e.altKey && !e.shiftKey && e.key === 'ArrowUp') {
      e.preventDefault();
      handleUp();
      return;
    }

    if (e.key === 'Backspace') {
      e.preventDefault();
      handleUp();
      return;
    }

    if (e.shiftKey && e.key === 'F10') {
      e.preventDefault();
      const targetItem = selectedId ? items.find((i) => i.id === selectedId) || null : null;
      setContextMenu({ x: 320, y: 200, item: targetItem });
      return;
    }

    if (
      e.key === 'ArrowRight' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowUp' ||
      e.key === 'Home' ||
      e.key === 'End'
    ) {
      if (items.length === 0) return;
      e.preventDefault();
      const currentIndex = selectedId ? items.findIndex((i) => i.id === selectedId) : -1;
      const nextIndex = computeGridNavigationIndex(
        currentIndex,
        e.key,
        items.length,
        estimateGridColumns()
      );
      if (nextIndex >= 0 && items[nextIndex]) {
        const nextItem = items[nextIndex];
        if (e.shiftKey && selectionAnchorRef.current) {
          setSelectedIds(
            computeShiftSelectionRange(
              items.map((i) => i.id),
              selectionAnchorRef.current,
              nextItem.id
            )
          );
        } else {
          selectionAnchorRef.current = nextItem.id;
          setSelectedIds([nextItem.id]);
        }
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setSelectedIds(items.map((i) => i.id));
    } else if (mod && e.key.toLowerCase() === 't') {
      e.preventDefault();
      handleNewTab('home');
    } else if (mod && e.key.toLowerCase() === 'w') {
      e.preventDefault();
      if (tabs.length > 1) {
        handleCloseTab(activeTab.id);
      }
    } else if (e.key === 'F2' && selectedId) {
      const item = items.find((i) => i.id === selectedId);
      if (item) startRename(item);
    } else if (e.key === 'Delete' && selectedId) {
      handleDelete();
    } else if (mod && e.key.toLowerCase() === 'c' && selectedId) {
      handleCopy();
    } else if (mod && e.key.toLowerCase() === 'x' && selectedId) {
      handleCut();
    } else if (mod && e.key.toLowerCase() === 'v' && clipboard) {
      handlePaste();
    } else if (e.key === 'Enter' && selectedId) {
      const item = items.find((i) => i.id === selectedId);
      if (item) handleItemDoubleClick(item);
    }
  };

  const selectWithModifiers = (item: FSItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const orderedIds = items.map((i) => i.id);
    if (e.shiftKey && selectionAnchorRef.current) {
      setSelectedIds(computeShiftSelectionRange(orderedIds, selectionAnchorRef.current, item.id));
    } else if (e.ctrlKey || e.metaKey) {
      selectionAnchorRef.current = item.id;
      setSelectedIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
      );
    } else {
      selectionAnchorRef.current = item.id;
      setSelectedIds([item.id]);
    }
    setContextMenu(null);
  };

  const themeBg = isDark ? 'bg-transparent text-neutral-100' : 'bg-transparent text-neutral-900';
  const sidebarBg = isDark ? 'bg-white/[0.025] border-white/[0.06]' : 'bg-white/32 border-black/[0.06]';
  const navBarBg = isDark ? 'bg-[#282b30] border-white/[0.07]' : 'bg-[#f7fafe] border-black/[0.06]';
  const commandBarBg = isDark ? 'bg-[#202227]/94 border-white/[0.065]' : 'bg-[#f7fafe]/92 border-black/[0.06]';
  const tabStripBg = 'bg-transparent';
  const statusBarBg = isDark ? 'bg-white/[0.02] border-white/[0.06]' : 'bg-white/35 border-black/[0.06]';
  const cardBorder = isDark
    ? 'border-transparent hover:bg-white/[0.075] hover:border-white/[0.12] transition-[background-color,border-color] duration-100'
    : 'border-transparent hover:bg-[#e5f3ff] hover:border-[#b8dcff] transition-[background-color,border-color] duration-100';

  const selectedItem = items.find((i) => i.id === selectedId) || null;
  const isInRecycleBin = currentFolder.id === 'recyclebin';
  const recycleSummary = useMemo(
    () => computeRecycleBinSummary(items, selectedIds),
    [items, selectedIds]
  );

  const iconSizePx = viewSize === 'extra-large' ? 56 : viewSize === 'large' ? 48 : 38;
  const gridTemplateClass =
    viewSize === 'extra-large'
      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3'
      : viewSize === 'large'
      ? 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5'
      : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2';

  const focusRingClass = 'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--win-accent)]';

  const getFolderVariant = (folderId: string) =>
    folderId === 'windows-dir'
      ? ('windows' as const)
      : folderId === 'desktop' ||
        folderId === 'documents' ||
        folderId === 'downloads' ||
        folderId === 'pictures' ||
        folderId === 'music' ||
        folderId === 'videos'
      ? (folderId as 'desktop' | 'documents' | 'downloads' | 'pictures' | 'music' | 'videos')
      : ('default' as const);

  const renderFolderOrVirtualIcon = (folderId: string, size: number) => {
    if (folderId === 'home') return <FluentHomeIcon size={size} />;
    if (folderId === 'gallery') return <FluentGalleryIcon size={size} />;
    if (folderId === 'thispc') return <FluentThisPcIcon size={size} />;
    if (folderId === 'network') return <FluentNetworkIcon size={size} />;
    if (folderId === 'recyclebin') {
      return renderAppIcon(recycleBinItemsCount > 0 ? 'recycle-full' : 'recycle', size, 'shrink-0');
    }
    if (folderId === 'onedrive') return renderAppIcon('onedrive', size, 'shrink-0');
    if (folderId === 'root') return renderAppIcon('localdisk', size, 'shrink-0');
    return <FluentFolderIcon size={size} variant={getFolderVariant(folderId)} />;
  };

  const toggleSortColumn = (key: SortKey) => {
    if (sortBy === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortAsc(key !== 'date');
    }
  };

  const handleShareSelected = () => {
    if (!selectedItem) return;
    const path = fs.getPath(selectedItem.id);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(path).catch(() => {});
    }
    onNotify?.('Share', `Copied link to "${selectedItem.name}" (${path}).`);
  };

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onClick={() => {
        setNewMenuOpen(false);
        setSortMenuOpen(false);
        setViewMenuOpen(false);
        setMoreMenuOpen(false);
      }}
      className={`flex flex-col h-full w-full select-none text-xs font-sans outline-none relative ${themeBg}`}
    >
      <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileUpload} />

      {/* Screen-reader & accessibility live region */}
      <div className="sr-only" aria-live="polite">
        {currentFolder.name}, {recycleSummary.totalCount} {recycleSummary.totalCount === 1 ? 'item' : 'items'}
        {recycleSummary.selectedCount > 0 ? `, ${recycleSummary.selectedCount} selected` : ''}
      </div>

      {/* 1. Windows 11 24H2 File Explorer Seamless Mica-Alt Titlebar + Curved Tab Strip */}
      <div
        role="tablist"
        aria-label="File Explorer tabs"
        data-testid="explorer-tab-strip"
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className={`flex items-end gap-1 pl-2.5 pr-[144px] h-[42px] pt-2 overflow-x-auto no-scrollbar shrink-0 relative ${tabStripBg}`}
      >
        {/* Subtle bottom hairline along inactive tab strip only (active tab covers it seamlessly) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-black/[0.06] dark:bg-white/[0.06]" />
        {tabs.map((tab) => {
          const folder =
            tab.folderId === 'home'
              ? HOME_VIRTUAL_FOLDER
              : tab.folderId === 'gallery'
              ? GALLERY_VIRTUAL_FOLDER
              : tab.folderId === 'thispc'
              ? THISPC_VIRTUAL_FOLDER
              : tab.folderId === 'network'
              ? NETWORK_VIRTUAL_FOLDER
              : fs.getItem(tab.folderId);
          const tabTitle = folder ? (tab.folderId === 'root' ? 'Local Disk (C:)' : folder.name) : 'Home';
          const isTabActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isTabActive}
              tabIndex={isTabActive ? 0 : -1}
              data-explorer-tab={tab.id}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={() => {
                setActiveTabId(tab.id);
                selectionAnchorRef.current = null;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveTabId(tab.id);
                }
              }}
              className={`group flex items-center gap-2 h-[33px] min-w-[164px] max-w-[240px] px-3 rounded-t-[8px] text-[12px] cursor-default transition-colors ${focusRingClass} ${
                isTabActive
                  ? isDark
                    ? 'bg-[#282b30] text-neutral-100 font-normal relative z-10 shadow-[0_-1px_4px_rgba(0,0,0,0.28)]'
                    : 'bg-[#f7fafe] text-neutral-900 font-normal relative z-10 shadow-[0_-1px_3px_rgba(0,0,0,0.04)]'
                  : isDark
                  ? 'bg-transparent text-neutral-400 hover:bg-white/[0.075] mb-1 h-[29px] rounded-[6px]'
                  : 'bg-transparent text-neutral-700 hover:bg-black/[0.055] mb-1 h-[29px] rounded-[6px]'
              }`}
            >
              {isTabActive && (
                <>
                  <svg
                    width="8"
                    height="8"
                    viewBox="0 0 8 8"
                    className="pointer-events-none absolute -left-[8px] bottom-0"
                    aria-hidden="true"
                  >
                    <path d="M8 0V8H0C4.42 8 8 4.42 8 0Z" fill={isDark ? '#282b30' : '#f7fafe'} />
                  </svg>
                  <svg
                    width="8"
                    height="8"
                    viewBox="0 0 8 8"
                    className="pointer-events-none absolute -right-[8px] bottom-0"
                    aria-hidden="true"
                  >
                    <path d="M0 0V8H8C3.58 8 0 4.42 0 0Z" fill={isDark ? '#282b30' : '#f7fafe'} />
                  </svg>
                </>
              )}
              {renderFolderOrVirtualIcon(tab.folderId, 15)}
              <span className="truncate flex-1">{tabTitle}</span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  aria-label={`Close ${tabTitle} tab`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseTab(tab.id);
                  }}
                  className={`p-0.5 rounded-[4px] opacity-65 group-hover:opacity-100 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] cursor-pointer ${focusRingClass}`}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          data-testid="explorer-new-tab-btn"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={() => handleNewTab('home')}
          aria-label="New Explorer tab"
          title="New tab (Ctrl+T)"
          className={`h-7 w-7 mb-1 flex items-center justify-center rounded-[5px] win11-menu-item text-neutral-600 dark:text-neutral-300 cursor-pointer shrink-0 ${focusRingClass}`}
        >
          <Plus size={14} />
        </button>
      </div>

      {/* 2. Authentic Windows 11 24H2 Navigation (Back/Forward/Up) + Modernized Address Bar with Embedded Refresh + Search */}
      <div className={`flex items-center gap-2 px-3 h-[48px] border-b shrink-0 ${navBarBg}`}>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            disabled={historyIdx <= 0}
            aria-label="Back"
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              historyIdx > 0 ? 'win11-menu-item cursor-pointer text-neutral-700 dark:text-neutral-200' : 'opacity-30 cursor-not-allowed'
            }`}
            title="Back (Alt+Left)"
          >
            <ArrowLeft size={15} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            onClick={handleForward}
            disabled={historyIdx >= history.length - 1}
            aria-label="Forward"
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              historyIdx < history.length - 1 ? 'win11-menu-item cursor-pointer text-neutral-700 dark:text-neutral-200' : 'opacity-30 cursor-not-allowed'
            }`}
            title="Forward (Alt+Right)"
          >
            <ArrowRight size={15} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            onClick={handleUp}
            disabled={!currentFolder.parentId && currentFolder.id === 'home'}
            aria-label="Up to parent folder"
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              currentFolder.parentId || currentFolder.id !== 'home'
                ? 'win11-menu-item cursor-pointer text-neutral-700 dark:text-neutral-200'
                : 'opacity-30 cursor-not-allowed'
            }`}
            title="Up (Alt+Up)"
          >
            <ArrowUp size={15} strokeWidth={1.55} />
          </button>
        </div>

        {/* Authentic Windows 11 24H2 Modern Address Bar (with Refresh inside right edge!) */}
        <div
          onClick={() => {
            if (!editingPath) {
              setPathInput(currentPathStr);
              setEditingPath(true);
              setPathError(null);
            }
          }}
          className={`flex-1 flex items-center gap-1.5 h-[32px] pl-2.5 pr-1 rounded-[5px] border text-[12px] overflow-hidden cursor-text win11-input-focus ${
            isDark
              ? 'bg-[#32353b] border-white/[0.08] border-t-white/[0.11] text-neutral-100'
              : 'bg-white border-black/[0.08] border-b-black/[0.16] text-neutral-900 shadow-[0_1px_1px_rgba(0,0,0,0.03)]'
          }`}
        >
          {renderFolderOrVirtualIcon(currentFolder.id, 15)}
          {editingPath ? (
            <form onSubmit={handlePathSubmit} className="flex-1 flex items-center min-w-0">
              <input
                type="text"
                autoFocus
                aria-label="Address bar"
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                onBlur={() => setEditingPath(false)}
                className="w-full bg-transparent outline-none text-[12px] text-neutral-900 dark:text-neutral-100"
                placeholder="Enter path e.g. C:\Users\User\Desktop, This PC, or Home"
              />
            </form>
          ) : (
            <nav aria-label="Breadcrumb" className="flex-1 flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0">
              <ChevronRight size={11} className="text-neutral-400 shrink-0" />
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && <ChevronRight size={11} className="text-neutral-400 shrink-0" />}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigateTo(crumb.id);
                    }}
                    className={`px-1.5 py-0.5 rounded-[4px] hover:bg-black/[0.055] dark:hover:bg-white/[0.09] cursor-pointer whitespace-nowrap text-neutral-800 dark:text-neutral-100 ${focusRingClass}`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </nav>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setRefreshKey((k) => k + 1);
            }}
            aria-label="Refresh"
            className={`w-7 h-7 flex items-center justify-center rounded-[4px] win11-menu-item cursor-pointer text-neutral-600 dark:text-neutral-300 shrink-0 ${focusRingClass}`}
            title="Refresh"
          >
            <RotateCw size={13} strokeWidth={1.6} />
          </button>
        </div>

        {/* Authentic Windows 11 24H2 Search Box (Magnifying glass aligned on the RIGHT) */}
        <div className="relative w-44 sm:w-56 shrink-0">
          <input
            ref={searchInputRef}
            type="text"
            aria-label={`Search ${currentFolder.name}`}
            placeholder={`Search ${currentFolder.name}`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full h-[32px] pl-3 pr-8 rounded-[5px] border text-[12px] outline-none win11-input-focus ${
              isDark
                ? 'bg-[#32353b] border-white/[0.08] border-t-white/[0.11] text-neutral-100 placeholder:text-neutral-400'
                : 'bg-white border-black/[0.08] border-b-black/[0.16] text-neutral-900 placeholder:text-neutral-500 shadow-[0_1px_1px_rgba(0,0,0,0.03)]'
            }`}
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-[7px] p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 text-neutral-500 cursor-pointer"
            >
              <X size={12} />
            </button>
          ) : (
            <Search size={13} strokeWidth={1.7} className="-scale-x-100 absolute right-2.5 top-[9.5px] text-neutral-500 dark:text-neutral-400 pointer-events-none" />
          )}
        </div>
      </div>

      {/* 3. Authentic Windows 11 24H2 Fluent Command Bar (role="toolbar") */}
      <div
        role="toolbar"
        aria-label="File Explorer command bar"
        className={`flex items-center gap-1 px-2.5 min-h-[46px] py-1 border-b flex-wrap relative z-30 shrink-0 ${commandBarBg}`}
      >
        {isInRecycleBin ? (
          <div className="flex items-center gap-1 pr-2.5 border-r border-black/[0.08] dark:border-white/[0.09]">
            <button
              type="button"
              data-testid="empty-recycle-bin-btn"
              onClick={handleEmptyRecycleBin}
              disabled={items.length === 0}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[12px] ${focusRingClass} ${
                items.length > 0
                  ? 'hover:bg-[#c42b1c]/10 text-[#c42b1c] dark:text-red-400 font-normal cursor-pointer'
                  : 'opacity-40 cursor-not-allowed'
              }`}
              title="Permanently delete all items in the Recycle Bin"
            >
              <Trash2 size={14} strokeWidth={1.6} />
              <span>Empty Recycle Bin</span>
            </button>
            <button
              type="button"
              data-testid="restore-all-btn"
              onClick={handleRestoreAll}
              disabled={items.length === 0}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[12px] ${focusRingClass} ${
                items.length > 0
                  ? 'win11-menu-item text-[#0067c0] dark:text-[#60cdff] cursor-pointer'
                  : 'opacity-40 cursor-not-allowed'
              }`}
              title="Restore all items to their original locations"
            >
              <RotateCcw size={14} strokeWidth={1.6} />
              <span>Restore all items</span>
            </button>
            <button
              type="button"
              data-testid="restore-selected-btn"
              onClick={handleRestoreSelected}
              disabled={selectedIds.length === 0}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[12px] ${focusRingClass} ${
                selectedIds.length > 0 ? 'win11-menu-item cursor-pointer' : 'opacity-40 cursor-not-allowed'
              }`}
              title="Restore the selected items"
            >
              <RotateCcw size={14} strokeWidth={1.6} className="text-emerald-600 dark:text-emerald-400" />
              <span>Restore the selected items</span>
            </button>
            <button
              type="button"
              data-testid="recycle-bin-properties-btn"
              onClick={openRecycleBinProperties}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[12px] win11-menu-item cursor-pointer ${focusRingClass}`}
              title="Recycle Bin Properties"
            >
              <Info size={14} strokeWidth={1.6} className="text-neutral-500" />
              <span>Properties</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 pr-2 border-r border-black/[0.08] dark:border-white/[0.09] relative">
            {/* Authentic Windows 11 '+ New ▾' Dropdown */}
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={newMenuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setNewMenuOpen((v) => !v);
                setSortMenuOpen(false);
                setViewMenuOpen(false);
                setMoreMenuOpen(false);
              }}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[12px] win11-menu-item cursor-pointer ${focusRingClass}`}
              title="Create new item"
            >
              <span className="w-4 h-4 rounded-full border border-[var(--win-accent)] flex items-center justify-center text-[var(--win-accent)]">
                <Plus size={11} strokeWidth={2.2} />
              </span>
              <span>New</span>
              <ChevronDown size={11} className="text-neutral-500 dark:text-neutral-400" />
            </button>

            {newMenuOpen && (
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                className="absolute top-9 left-0 w-52 p-1 rounded-[8px] border border-black/[0.09] dark:border-white/[0.1] bg-[#f9f9f9]/96 dark:bg-[#2c2c2c]/96 win11-acrylic shadow-xl z-40 flex flex-col gap-0.5 win11-menu-pop"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleCreateFolder();
                    setNewMenuOpen(false);
                  }}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  <FluentFolderIcon size={16} />
                  <span>Folder</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleCreateFile();
                    setNewMenuOpen(false);
                  }}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  <FluentFileIcon size={16} fileName="document.txt" />
                  <span>Text Document</span>
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-0.5" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setNewMenuOpen(false);
                  }}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  <Upload size={14} className="text-emerald-600 dark:text-emerald-400" />
                  <span>Upload file...</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick Actions Strip: Cut, Copy, Paste, Rename, Share, Delete */}
        <div className="flex items-center gap-0.5 px-1.5 border-r border-black/[0.08] dark:border-white/[0.09]">
          <button
            type="button"
            aria-label="Cut"
            onClick={() => handleCut()}
            disabled={!selectedId || Boolean(selectedItem?.systemProtected)}
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              selectedId && !selectedItem?.systemProtected ? 'win11-menu-item cursor-pointer' : 'opacity-35 cursor-not-allowed'
            }`}
            title="Cut (Ctrl+X)"
          >
            <Scissors size={15} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            aria-label="Copy"
            onClick={() => handleCopy()}
            disabled={!selectedId}
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              selectedId ? 'win11-menu-item cursor-pointer' : 'opacity-35 cursor-not-allowed'
            }`}
            title="Copy (Ctrl+C)"
          >
            <Copy size={15} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            aria-label="Paste"
            onClick={handlePaste}
            disabled={!clipboard || isInRecycleBin || isVirtualView}
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              clipboard && !isInRecycleBin && !isVirtualView
                ? 'win11-menu-item text-[var(--win-accent)] cursor-pointer'
                : 'opacity-35 cursor-not-allowed'
            }`}
            title="Paste (Ctrl+V)"
          >
            <Clipboard size={15} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            aria-label="Rename"
            onClick={() => {
              if (selectedItem) startRename(selectedItem);
            }}
            disabled={!selectedItem || Boolean(selectedItem.systemProtected)}
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              selectedItem && !selectedItem.systemProtected ? 'win11-menu-item cursor-pointer' : 'opacity-35 cursor-not-allowed'
            }`}
            title="Rename (F2)"
          >
            <FluentRenameGlyph size={15} />
          </button>
          <button
            type="button"
            aria-label="Share"
            onClick={handleShareSelected}
            disabled={!selectedItem}
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] ${focusRingClass} ${
              selectedItem ? 'win11-menu-item cursor-pointer' : 'opacity-35 cursor-not-allowed'
            }`}
            title="Share"
          >
            <Share2 size={14} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            aria-label={isInRecycleBin ? 'Delete permanently' : 'Delete'}
            onClick={() => handleDelete()}
            disabled={!selectedId || Boolean(selectedItem?.systemProtected)}
            className={`w-8 h-8 flex items-center justify-center rounded-[4px] transition-colors ${focusRingClass} ${
              selectedId && !selectedItem?.systemProtected
                ? 'hover:bg-[#c42b1c]/10 hover:text-[#c42b1c] dark:hover:text-red-400 cursor-pointer'
                : 'opacity-35 cursor-not-allowed'
            }`}
            title={isInRecycleBin ? 'Permanently delete' : 'Delete (Del)'}
          >
            <Trash2 size={15} strokeWidth={1.55} />
          </button>
          {selectedItem?.type === 'file' && (
            <button
              type="button"
              aria-label="Download file"
              onClick={() => handleDownload(selectedItem)}
              className={`w-8 h-8 flex items-center justify-center rounded-[4px] win11-menu-item text-emerald-600 dark:text-emerald-400 cursor-pointer ${focusRingClass}`}
              title="Download file"
            >
              <Download size={15} strokeWidth={1.6} />
            </button>
          )}
        </div>

        {/* Sort ▾, View ▾, and ••• Overflow */}
        <div className="flex items-center gap-0.5 px-1 relative">
          {/* Sort ▾ Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={sortMenuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setSortMenuOpen((v) => !v);
                setViewMenuOpen(false);
                setNewMenuOpen(false);
                setMoreMenuOpen(false);
              }}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] win11-menu-item text-[12px] cursor-pointer ${focusRingClass}`}
              title="Sort options"
            >
              <ArrowUpDown size={13} strokeWidth={1.6} />
              <span>Sort</span>
              <ChevronDown size={11} className="text-neutral-500 dark:text-neutral-400" />
            </button>

            {sortMenuOpen && (
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                className="absolute top-9 left-0 w-44 p-1 rounded-[8px] border border-black/[0.09] dark:border-white/[0.1] bg-[#f9f9f9]/96 dark:bg-[#2c2c2c]/96 win11-acrylic shadow-xl z-40 flex flex-col gap-0.5 win11-menu-pop"
              >
                {[
                  { key: 'name' as SortKey, label: 'Name' },
                  { key: 'date' as SortKey, label: 'Date modified' },
                  { key: 'type' as SortKey, label: 'Type' },
                  { key: 'size' as SortKey, label: 'Size' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={sortBy === opt.key}
                    onClick={() => {
                      setSortBy(opt.key);
                      setSortMenuOpen(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                  >
                    <span>{opt.label}</span>
                    {sortBy === opt.key && <Check size={12} className="text-[var(--win-accent)]" />}
                  </button>
                ))}
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-0.5" />
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={sortAsc}
                  onClick={() => {
                    setSortAsc(true);
                    setSortMenuOpen(false);
                  }}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  <span>Ascending</span>
                  {sortAsc && <Check size={12} className="text-[var(--win-accent)]" />}
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={!sortAsc}
                  onClick={() => {
                    setSortAsc(false);
                    setSortMenuOpen(false);
                  }}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  <span>Descending</span>
                  {!sortAsc && <Check size={12} className="text-[var(--win-accent)]" />}
                </button>
              </div>
            )}
          </div>

          {/* View ▾ Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={viewMenuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setViewMenuOpen((v) => !v);
                setSortMenuOpen(false);
                setNewMenuOpen(false);
                setMoreMenuOpen(false);
              }}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] win11-menu-item text-[12px] cursor-pointer ${focusRingClass}`}
              title="Change view layout"
            >
              {viewMode === 'details' ? <List size={14} strokeWidth={1.6} /> : <LayoutGrid size={14} strokeWidth={1.6} />}
              <span>View</span>
              <ChevronDown size={11} className="text-neutral-500 dark:text-neutral-400" />
            </button>

            {viewMenuOpen && (
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                className="absolute top-9 left-0 w-44 p-1 rounded-[8px] border border-black/[0.09] dark:border-white/[0.1] bg-[#f9f9f9]/96 dark:bg-[#2c2c2c]/96 win11-acrylic shadow-xl z-40 flex flex-col gap-0.5 win11-menu-pop"
              >
                {[
                  { size: 'extra-large' as ExplorerViewSize, label: 'Extra large icons' },
                  { size: 'large' as ExplorerViewSize, label: 'Large icons' },
                  { size: 'medium' as ExplorerViewSize, label: 'Medium icons' },
                  { size: 'details' as ExplorerViewSize, label: 'Details' },
                ].map((opt) => (
                  <button
                    key={opt.size}
                    type="button"
                    role="menuitemradio"
                    aria-checked={viewSize === opt.size}
                    onClick={() => {
                      setViewSize(opt.size);
                      setViewMenuOpen(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                  >
                    <span>{opt.label}</span>
                    {viewSize === opt.size && <Check size={12} className="text-[var(--win-accent)]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ••• See more overflow */}
          <div className="relative">
            <button
              type="button"
              aria-label="See more"
              aria-haspopup="menu"
              aria-expanded={moreMenuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setMoreMenuOpen((v) => !v);
                setNewMenuOpen(false);
                setSortMenuOpen(false);
                setViewMenuOpen(false);
              }}
              className={`w-8 h-8 flex items-center justify-center rounded-[4px] win11-menu-item cursor-pointer ${focusRingClass}`}
              title="See more"
            >
              <MoreHorizontal size={15} />
            </button>
            {moreMenuOpen && (
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                className="absolute top-9 left-0 w-44 p-1 rounded-[8px] border border-black/[0.09] dark:border-white/[0.1] bg-[#f9f9f9]/96 dark:bg-[#2c2c2c]/96 win11-acrylic shadow-xl z-40 flex flex-col gap-0.5 win11-menu-pop"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSelectedIds(items.map((i) => i.id));
                    setMoreMenuOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  Select all
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSelectedIds([]);
                    setMoreMenuOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  Select none
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-0.5" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPropertiesItem(selectedItem || currentFolder);
                    setMoreMenuOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-[4px] win11-menu-item text-left cursor-pointer ${focusRingClass}`}
                >
                  Properties
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Far-Right Details Pane Toggle (exact Win11 24H2 position) */}
        <div className="flex items-center ml-auto">
          <button
            type="button"
            data-testid="explorer-details-pane-toggle"
            aria-pressed={showDetailsPane}
            onClick={() => setShowDetailsPane((v) => !v)}
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] text-[12px] cursor-pointer ${focusRingClass} ${
              showDetailsPane ? 'bg-black/[0.08] dark:bg-white/[0.12] font-medium' : 'win11-menu-item'
            }`}
            title="Toggle details pane"
            aria-label="Details pane"
          >
            <PanelRight size={14} strokeWidth={1.6} />
            <span className="hidden sm:inline">Details</span>
          </button>
        </div>
      </div>

      {pathError && (
        <div className="px-3 py-1 bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] flex items-center justify-between border-b border-red-500/20">
          <span>{pathError}</span>
          <button type="button" onClick={() => setPathError(null)} className="p-0.5 cursor-pointer">
            <X size={12} />
          </button>
        </div>
      )}

      {/* 4. Main Container: Authentic Windows 11 24H2 Navigation Pane + Main Viewport + Details Pane */}
      <div className="flex-1 flex min-h-0">
        {/* Left Navigation Tree Sidebar */}
        <nav
          aria-label="File Explorer Navigation"
          role="tree"
          className={`w-[216px] border-r px-2 py-2 flex flex-col gap-0.5 overflow-y-auto shrink-0 ${sidebarBg}`}
        >
          {/* Tier A: Home, Gallery, OneDrive - Personal */}
          {[
            { id: 'home', name: 'Home' },
            { id: 'gallery', name: 'Gallery' },
          ].map((item) => {
            const isActive = currentFolder.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="treeitem"
                aria-current={isActive ? 'page' : undefined}
                aria-selected={isActive}
                onClick={() => navigateTo(item.id)}
                className={`flex items-center gap-2.5 h-[30px] px-2.5 rounded-[4px] text-[12px] text-left cursor-default relative ${focusRingClass} ${
                  isActive
                    ? 'bg-black/[0.06] dark:bg-white/[0.09] font-medium text-neutral-900 dark:text-white'
                    : 'win11-menu-item text-neutral-800 dark:text-neutral-200'
                }`}
              >
                {isActive && (
                  <span
                    className="w-[3px] h-4 rounded-full absolute left-0.5"
                    style={{ backgroundColor: 'var(--win-accent)' }}
                  />
                )}
                {renderFolderOrVirtualIcon(item.id, 16)}
                <span className="truncate">{item.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            role="treeitem"
            data-explorer-drop-folder="onedrive"
            data-explorer-drop-name="OneDrive - Personal"
            aria-current={currentFolder.id === 'onedrive' ? 'page' : undefined}
            aria-selected={currentFolder.id === 'onedrive'}
            onClick={() => navigateTo('onedrive')}
            className={`flex items-center justify-between h-[30px] px-2.5 rounded-[4px] text-[12px] text-left cursor-default relative ${focusRingClass} ${
              explorerDrag?.hoverTargetId === 'onedrive'
                ? 'bg-[#cce8ff]/75 dark:bg-[#0078D4]/30 ring-1 ring-[#0078D4]/65 font-medium text-neutral-900 dark:text-white'
                : currentFolder.id === 'onedrive'
                ? 'bg-black/[0.06] dark:bg-white/[0.09] font-medium text-neutral-900 dark:text-white'
                : 'win11-menu-item text-neutral-800 dark:text-neutral-200'
            }`}
          >
            {currentFolder.id === 'onedrive' && (
              <span
                className="w-[3px] h-4 rounded-full absolute left-0.5"
                style={{ backgroundColor: 'var(--win-accent)' }}
              />
            )}
            <span className="flex items-center gap-2.5 truncate">
              {renderAppIcon('onedrive', 16)}
              <span className="truncate">OneDrive - Personal</span>
            </span>
          </button>

          <div className="h-px bg-black/[0.07] dark:bg-white/[0.07] my-1.5 mx-1" />

          {/* Tier B: Pinned Quick Access Folders (with subtle Windows 11 pushpin indicators) */}
          <div role="group" aria-label="Pinned folders" className="flex flex-col gap-0.5">
            {PINNED_QUICK_ACCESS.map((loc) => {
              const isActive = currentFolder.id === loc.id;
              const isDropHover = explorerDrag?.hoverTargetId === loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  role="treeitem"
                  data-explorer-drop-folder={loc.id}
                  data-explorer-drop-name={loc.name}
                  aria-current={isActive ? 'page' : undefined}
                  aria-selected={isActive}
                  onClick={() => navigateTo(loc.id)}
                  className={`flex items-center justify-between h-[30px] px-2.5 rounded-[4px] text-[12px] text-left cursor-default relative ${focusRingClass} ${
                    isDropHover
                      ? 'bg-[#cce8ff]/75 dark:bg-[#0078D4]/30 ring-1 ring-[#0078D4]/65 font-medium text-neutral-900 dark:text-white'
                      : isActive
                      ? 'bg-black/[0.06] dark:bg-white/[0.09] font-medium text-neutral-900 dark:text-white'
                      : 'win11-menu-item text-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  {isActive && (
                    <span
                      className="w-[3px] h-4 rounded-full absolute left-0.5"
                      style={{ backgroundColor: 'var(--win-accent)' }}
                    />
                  )}
                  <span className="flex items-center gap-2.5 truncate min-w-0">
                    {renderFolderOrVirtualIcon(loc.id, 16)}
                    <span className="truncate">{loc.name}</span>
                  </span>
                  <FluentPinGlyph size={11} className="text-neutral-400 dark:text-neutral-500 shrink-0" />
                </button>
              );
            })}
          </div>

          <div className="h-px bg-black/[0.07] dark:bg-white/[0.07] my-1.5 mx-1" />

          {/* Tier C: Expandable This PC, Network, Recycle Bin */}
          <div role="treeitem" aria-expanded={thisPcExpanded} className="flex flex-col gap-0.5">
            <div
              className={`flex items-center h-[30px] rounded-[4px] relative ${
                currentFolder.id === 'thispc'
                  ? 'bg-black/[0.06] dark:bg-white/[0.09] font-medium text-neutral-900 dark:text-white'
                  : 'win11-menu-item text-neutral-800 dark:text-neutral-200'
              }`}
            >
              {currentFolder.id === 'thispc' && (
                <span
                  className="w-[3px] h-4 rounded-full absolute left-0.5"
                  style={{ backgroundColor: 'var(--win-accent)' }}
                />
              )}
              <button
                type="button"
                aria-label={thisPcExpanded ? 'Collapse This PC' : 'Expand This PC'}
                onClick={(e) => {
                  e.stopPropagation();
                  setThisPcExpanded((v) => !v);
                }}
                className="w-6 h-full flex items-center justify-center text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer shrink-0"
              >
                {thisPcExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              </button>
              <button
                type="button"
                onClick={() => navigateTo('thispc')}
                className={`flex-1 flex items-center gap-2 h-full pr-2 text-[12px] text-left cursor-default truncate ${focusRingClass}`}
              >
                <FluentThisPcIcon size={16} />
                <span className="truncate">This PC</span>
              </button>
            </div>

            {thisPcExpanded && (
              <div role="group" className="flex flex-col gap-0.5 pl-4">
                {[
                  { id: 'root', name: 'Local Disk (C:)' },
                  { id: 'windows-dir', name: 'Windows' },
                  { id: 'program-files', name: 'Program Files' },
                ].map((loc) => {
                  const isActive = currentFolder.id === loc.id;
                  const isDropHover = explorerDrag?.hoverTargetId === loc.id;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      role="treeitem"
                      data-explorer-drop-folder={loc.id}
                      data-explorer-drop-name={loc.name}
                      aria-current={isActive ? 'page' : undefined}
                      aria-selected={isActive}
                      onClick={() => navigateTo(loc.id)}
                      className={`flex items-center gap-2 h-[28px] px-2 rounded-[4px] text-[12px] text-left cursor-default relative ${focusRingClass} ${
                        isDropHover
                          ? 'bg-[#cce8ff]/75 dark:bg-[#0078D4]/30 ring-1 ring-[#0078D4]/65 font-medium text-neutral-900 dark:text-white'
                          : isActive
                          ? 'bg-black/[0.06] dark:bg-white/[0.09] font-medium text-neutral-900 dark:text-white'
                          : 'win11-menu-item text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {isActive && (
                        <span
                          className="w-[3px] h-3.5 rounded-full absolute left-0.5"
                          style={{ backgroundColor: 'var(--win-accent)' }}
                        />
                      )}
                      {renderFolderOrVirtualIcon(loc.id, 15)}
                      <span className="truncate">{loc.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            role="treeitem"
            aria-current={currentFolder.id === 'network' ? 'page' : undefined}
            aria-selected={currentFolder.id === 'network'}
            onClick={() => navigateTo('network')}
            className={`flex items-center gap-2.5 h-[30px] px-2.5 rounded-[4px] text-[12px] text-left cursor-default relative ${focusRingClass} ${
              currentFolder.id === 'network'
                ? 'bg-black/[0.06] dark:bg-white/[0.09] font-medium text-neutral-900 dark:text-white'
                : 'win11-menu-item text-neutral-800 dark:text-neutral-200'
            }`}
          >
            {currentFolder.id === 'network' && (
              <span
                className="w-[3px] h-4 rounded-full absolute left-0.5"
                style={{ backgroundColor: 'var(--win-accent)' }}
              />
            )}
            <FluentNetworkIcon size={16} />
            <span className="truncate">Network</span>
          </button>

          <button
            type="button"
            role="treeitem"
            data-explorer-drop-folder="recyclebin"
            data-explorer-drop-name="Recycle Bin"
            aria-current={currentFolder.id === 'recyclebin' ? 'page' : undefined}
            aria-selected={currentFolder.id === 'recyclebin'}
            onClick={() => navigateTo('recyclebin')}
            className={`flex items-center gap-2.5 h-[30px] px-2.5 rounded-[4px] text-[12px] text-left cursor-default relative ${focusRingClass} ${
              explorerDrag?.hoverTargetId === 'recyclebin'
                ? 'bg-[#cce8ff]/75 dark:bg-[#0078D4]/30 ring-1 ring-[#0078D4]/65 font-medium text-neutral-900 dark:text-white'
                : currentFolder.id === 'recyclebin'
                ? 'bg-black/[0.06] dark:bg-white/[0.09] font-medium text-neutral-900 dark:text-white'
                : 'win11-menu-item text-neutral-800 dark:text-neutral-200'
            }`}
          >
            {currentFolder.id === 'recyclebin' && (
              <span
                className="w-[3px] h-4 rounded-full absolute left-0.5"
                style={{ backgroundColor: 'var(--win-accent)' }}
              />
            )}
            {renderFolderOrVirtualIcon('recyclebin', 16)}
            <span className="truncate">Recycle Bin</span>
          </button>
        </nav>

        {/* Main Content Area */}
        <div
          ref={gridContainerRef}
          className="flex-1 p-4 overflow-y-auto bg-white/95 dark:bg-[#191a1d]/95"
          onClick={() => {
            setSelectedIds([]);
            setContextMenu(null);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({ x: e.clientX, y: e.clientY, item: null });
          }}
        >
          {/* Windows 11 24H2 Home View Sections */}
          {isHomeView && !searchQuery.trim() && (
            <div className="flex flex-col gap-5 mb-4" data-testid="explorer-home-view">
              {/* Collapsible Quick access folder tiles */}
              <div>
                <button
                  type="button"
                  aria-expanded={homeQuickExpanded}
                  onClick={(e) => {
                    e.stopPropagation();
                    setHomeQuickExpanded((v) => !v);
                  }}
                  className={`w-full flex items-center gap-1.5 text-[12px] font-semibold text-neutral-800 dark:text-neutral-100 mb-2.5 cursor-pointer ${focusRingClass}`}
                >
                  {homeQuickExpanded ? <ChevronDown size={13} className="text-neutral-500" /> : <ChevronRight size={13} className="text-neutral-500" />}
                  <span>Quick access</span>
                  <span className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08] ml-2" />
                </button>
                {homeQuickExpanded && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {PINNED_QUICK_ACCESS.map((card) => {
                      const isDropHover = explorerDrag?.hoverTargetId === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          data-explorer-drop-folder={card.id}
                          data-explorer-drop-name={card.name}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigateTo(card.id);
                          }}
                          className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-[5px] border text-left transition-colors cursor-default ${focusRingClass} ${
                            isDropHover
                              ? 'bg-[#cce8ff]/75 border-[#0078D4] dark:bg-[#0078D4]/30 dark:border-[#60cdff]'
                              : isDark
                              ? 'bg-transparent border-transparent hover:bg-white/[0.06] hover:border-white/[0.09]'
                              : 'bg-transparent border-transparent hover:bg-[#e5f3ff]/75 hover:border-[#cce8ff]'
                          }`}
                        >
                          {renderFolderOrVirtualIcon(card.id, 38)}
                          <div className="min-w-0 flex-1 pr-4">
                            <div className="text-[12px] font-normal text-neutral-900 dark:text-neutral-100 truncate">
                              {card.name}
                            </div>
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                              Stored locally
                            </div>
                          </div>
                          <FluentPinGlyph
                            size={11}
                            className="absolute top-2.5 right-2.5 text-neutral-400 dark:text-neutral-500"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Favorites Section */}
              <div>
                <button
                  type="button"
                  aria-expanded={homeFavExpanded}
                  onClick={(e) => {
                    e.stopPropagation();
                    setHomeFavExpanded((v) => !v);
                  }}
                  className={`w-full flex items-center gap-1.5 text-[12px] font-semibold text-neutral-800 dark:text-neutral-100 mb-2 cursor-pointer ${focusRingClass}`}
                >
                  {homeFavExpanded ? <ChevronDown size={13} className="text-neutral-500" /> : <ChevronRight size={13} className="text-neutral-500" />}
                  <span>Favorites</span>
                  <span className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08] ml-2" />
                </button>
                {homeFavExpanded && (
                  <div className="flex flex-col gap-0.5">
                    {allFsItems
                      .filter((it) => it.id === 'file-welcome' || it.id === 'file-doc1')
                      .map((fav) => (
                        <button
                          key={fav.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFile(fav);
                          }}
                          className={`grid grid-cols-12 items-center px-2 py-1.5 rounded-[4px] border border-transparent text-left transition-colors cursor-default ${focusRingClass} ${cardBorder}`}
                        >
                          <div className="col-span-6 flex items-center gap-2 min-w-0">
                            <FluentFileIcon size={16} fileName={fav.name} />
                            <span className="text-[12px] text-neutral-900 dark:text-neutral-100 truncate">{fav.name}</span>
                            <Star size={11} className="text-amber-500 fill-amber-500 shrink-0" />
                          </div>
                          <span className="col-span-3 text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                            {fav.parentId === 'desktop' ? 'Desktop' : 'Documents'}
                          </span>
                          <span className="col-span-3 text-right text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                            {formatWin11ExplorerDate(fav.updatedAt)}
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Recent Header (Recent files render below as Details table) */}
              <button
                type="button"
                aria-expanded={homeRecentExpanded}
                onClick={(e) => {
                  e.stopPropagation();
                  setHomeRecentExpanded((v) => !v);
                }}
                className={`w-full flex items-center gap-1.5 text-[12px] font-semibold text-neutral-800 dark:text-neutral-100 -mb-2 cursor-pointer ${focusRingClass}`}
              >
                {homeRecentExpanded ? <ChevronDown size={13} className="text-neutral-500" /> : <ChevronRight size={13} className="text-neutral-500" />}
                <span>Recent</span>
                <span className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08] ml-2" />
              </button>
            </div>
          )}

          {/* Windows 11 24H2 This PC View */}
          {isThisPcView && !searchQuery.trim() && (
            <div className="flex flex-col gap-6" data-testid="explorer-thispc-view">
              <div>
                <div className="text-[12px] font-semibold text-neutral-800 dark:text-neutral-100 mb-3 flex items-center gap-2">
                  <ChevronDown size={13} className="text-neutral-500" />
                  <span>Devices and drives (1)</span>
                  <span className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08]" />
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    data-testid="thispc-local-disk-card"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedIds(['root']);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      navigateTo('root');
                    }}
                    className={`w-[252px] flex items-center gap-3 p-3 rounded-[5px] border text-left cursor-default transition-colors ${focusRingClass} ${
                      selectedIds.includes('root')
                        ? 'bg-[#cce8ff]/55 border-[#99d1ff] dark:bg-white/[0.11] dark:border-white/[0.18]'
                        : isDark
                        ? 'bg-transparent border-transparent hover:bg-white/[0.06] hover:border-white/[0.09]'
                        : 'bg-transparent border-transparent hover:bg-[#e5f3ff]/75 hover:border-[#cce8ff]'
                    }`}
                  >
                    <div className="w-11 h-11 flex items-center justify-center shrink-0">
                      {renderAppIcon('localdisk', 40)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-normal text-neutral-900 dark:text-neutral-100 truncate">
                        Local Disk (C:)
                      </div>
                      <div className="w-full h-[14px] rounded-[2px] bg-[#e6e6e6] dark:bg-[#3a3a3a] overflow-hidden my-1 border border-black/[0.1] dark:border-white/[0.1]">
                        <div className="h-full bg-[#26a0da]" style={{ width: '20%' }} />
                      </div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400 tabular-nums whitespace-nowrap">
                        412 GB free of 512 GB
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[12px] font-semibold text-neutral-800 dark:text-neutral-100 mb-3 flex items-center gap-2">
                  <ChevronDown size={13} className="text-neutral-500" />
                  <span>Folders (6)</span>
                  <span className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08]" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {PINNED_QUICK_ACCESS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigateTo(f.id);
                      }}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-[5px] border text-center cursor-default transition-colors ${focusRingClass} ${cardBorder}`}
                    >
                      {renderFolderOrVirtualIcon(f.id, 38)}
                      <span className="text-[12px] text-neutral-800 dark:text-neutral-200 truncate w-full">{f.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Windows 11 Network View */}
          {isNetworkView && !searchQuery.trim() && (
            <div className="flex flex-col gap-5" data-testid="explorer-network-view">
              <div className="text-[12px] font-semibold text-neutral-800 dark:text-neutral-100 flex items-center gap-2">
                <ChevronDown size={13} className="text-neutral-500" />
                <span>Computer (1)</span>
                <span className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08]" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onDoubleClick={() => navigateTo('thispc')}
                  className={`flex items-center gap-3 p-3 rounded-[5px] border text-left cursor-default ${cardBorder}`}
                >
                  <FluentThisPcIcon size={34} />
                  <div className="min-w-0">
                    <div className="text-[12px] text-neutral-900 dark:text-neutral-100 truncate">DESKTOP-WIN11</div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Local Workstation</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Windows 11 Gallery Showcase Banner */}
          {isGalleryView && !searchQuery.trim() && (
            <div className="mb-5" data-testid="explorer-gallery-view">
              <div className="flex items-center justify-between mb-2.5">
                <div>
                  <h2 className="text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">
                    All photos &amp; captures
                  </h2>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Pictures library and Snipping Tool screenshots
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigateTo('pictures');
                  }}
                  className={`px-2.5 py-1 rounded-[4px] win11-control text-[11px] cursor-pointer ${focusRingClass}`}
                >
                  Open Pictures folder
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                {WALLPAPERS.slice(0, 6).map((wp) => {
                  const isCurrent = currentWallpaper === wp.url;
                  return (
                    <div
                      key={wp.id}
                      data-gallery-wallpaper={wp.id}
                      className={`group rounded-[8px] overflow-hidden border transition-colors ${
                        isCurrent
                          ? 'border-[var(--win-accent)] ring-1 ring-[var(--win-accent)]/40'
                          : isDark
                          ? 'border-white/[0.09] bg-white/[0.03] hover:border-white/[0.18]'
                          : 'border-black/[0.08] bg-white shadow-2xs hover:border-black/[0.16]'
                      }`}
                    >
                      <div className="h-28 w-full overflow-hidden bg-neutral-900 relative">
                        <img
                          src={resolvePublicAssetUrl(wp.thumbnail)}
                          alt={wp.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="p-2.5 flex flex-col gap-2">
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium truncate text-neutral-900 dark:text-neutral-100">
                            {wp.name}
                          </div>
                          <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400 truncate">
                            {wp.themePreference === 'dark' ? 'Dark collection' : 'Light collection'} · 4K UHD
                          </div>
                        </div>
                        {onSetWallpaper && (
                          <button
                            type="button"
                            data-gallery-set-wallpaper={wp.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSetWallpaper(wp.url);
                              onNotify?.('Desktop background updated', `Applied "${wp.name}" as your wallpaper.`);
                            }}
                            style={isCurrent ? { backgroundColor: 'var(--win-accent)' } : undefined}
                            className={`w-full px-2.5 py-1 rounded-[4px] text-[11px] font-medium cursor-pointer transition-colors text-center ${
                              isCurrent
                                ? 'text-white'
                                : 'win11-control'
                            }`}
                          >
                            {isCurrent ? 'Current background' : 'Set as background'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mb-2">
                Saved Captures &amp; Picture Files ({items.length})
              </div>
            </div>
          )}

          {(isThisPcView || isNetworkView) && !searchQuery.trim() ? null : isHomeView && !homeRecentExpanded && !searchQuery.trim() ? null : items.length === 0 ? (
            <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-neutral-400 gap-2">
              {isInRecycleBin ? (
                <>
                  {renderAppIcon('recycle', 48, 'opacity-70')}
                  <p className="text-xs font-medium mt-1">This folder is empty.</p>
                </>
              ) : (
                <>
                  <FluentFolderIcon size={44} className="opacity-55" />
                  <p>This folder is empty.</p>
                  {!isVirtualView && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCreateFile();
                      }}
                      className={`mt-2 text-xs px-3 py-1.5 text-white rounded-[4px] hover:brightness-110 transition cursor-pointer ${focusRingClass}`}
                      style={{ backgroundColor: 'var(--win-accent)' }}
                    >
                      Create a document
                    </button>
                  )}
                </>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div
              role="grid"
              aria-label={`${currentFolder.name} items`}
              className={`grid ${gridTemplateClass}`}
            >
              {items.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const isDropHover = item.type === 'folder' && explorerDrag?.hoverTargetId === item.id;
                return (
                  <div
                    key={item.id}
                    role="row"
                    aria-selected={isSelected}
                    tabIndex={0}
                    data-explorer-item-id={item.id}
                    data-explorer-drop-folder={item.type === 'folder' ? item.id : undefined}
                    data-explorer-drop-name={item.type === 'folder' ? item.name : undefined}
                    onPointerDown={(e) => handleExplorerItemPointerDown(e, item)}
                    onClick={(e) => {
                      if (suppressNextClickRef.current) {
                        e.stopPropagation();
                        return;
                      }
                      selectWithModifiers(item, e);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleItemDoubleClick(item);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!selectedIds.includes(item.id)) setSelectedIds([item.id]);
                      setContextMenu({ x: e.clientX, y: e.clientY, item });
                    }}
                    onDoubleClick={() => handleItemDoubleClick(item)}
                    className={`group relative flex flex-col items-center min-w-0 p-3 rounded-[4px] border cursor-pointer transition-[background-color,border-color] duration-75 text-center select-none ${focusRingClass} ${
                      isDropHover
                        ? 'bg-[#cce8ff]/75 border-[#0078D4] dark:bg-[#0078D4]/30 dark:border-[#60cdff] shadow-xs'
                        : isSelected
                        ? 'bg-[#cce8ff]/55 border-[#99d1ff] dark:bg-white/[0.11] dark:border-white/[0.18] shadow-xs'
                        : cardBorder
                    }`}
                  >
                    {item.isCloud && (
                      <span className="absolute top-1.5 right-1.5 text-blue-500" title="Synced with OneDrive">
                        <CheckCircle size={12} />
                      </span>
                    )}

                    <div className="mb-2">
                      {item.itemKind === 'app' ? (
                        renderAppIcon(item.appIconName || 'explorer', iconSizePx)
                      ) : item.type === 'folder' ? (
                        <FluentFolderIcon size={iconSizePx} variant={getFolderVariant(item.id)} />
                      ) : (
                        <FluentFileIcon size={iconSizePx} fileName={item.name} />
                      )}
                    </div>

                    {isRenaming === item.id ? (
                      <input
                        type="text"
                        value={renameValue}
                        autoFocus
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={submitRename}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') submitRename();
                          if (e.key === 'Escape') setIsRenaming(null);
                        }}
                        className="w-full text-center text-xs px-1 py-0.5 border border-blue-500 rounded bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100 outline-none"
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      <span className="w-full text-xs font-normal line-clamp-2 break-words [overflow-wrap:anywhere] text-neutral-800 dark:text-neutral-200">
                        {item.name}
                      </span>
                    )}

                    {item.type !== 'folder' && (
                      <span className="text-[10px] text-neutral-400 mt-0.5 tabular-nums">
                        {formatExplorerBytes(item.size || 0)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : isInRecycleBin ? (
            /* Exact Windows 11 Recycle Bin Details Table View */
            <div className="w-full" role="grid" aria-label="Recycle Bin items" data-testid="recycle-bin-details">
              <div className="grid grid-cols-12 pb-1.5 mb-1 border-b border-neutral-200 dark:border-neutral-700 text-[11px] font-normal text-neutral-500 dark:text-neutral-400 px-2 select-none">
                <button
                  type="button"
                  onClick={() => {
                    if (sortBy === 'name') setSortAsc((s) => !s);
                    else { setSortBy('name'); setSortAsc(true); }
                  }}
                  className="col-span-3 flex items-center gap-1 text-left hover:text-neutral-800 dark:hover:text-neutral-200 border-r border-neutral-200/70 dark:border-neutral-700/70 pr-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    aria-label="Select all items"
                    checked={items.length > 0 && selectedIds.length === items.length}
                    onChange={(e) => {
                      e.stopPropagation();
                      setSelectedIds(e.target.checked ? items.map((i) => i.id) : []);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="mr-1 accent-[var(--win-accent)]"
                  />
                  <span>Name</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (sortBy === 'originalLocation') setSortAsc((s) => !s);
                    else { setSortBy('originalLocation'); setSortAsc(true); }
                  }}
                  className="col-span-3 text-left px-2 hover:text-neutral-800 dark:hover:text-neutral-200 border-r border-neutral-200/70 dark:border-neutral-700/70 cursor-pointer truncate"
                >
                  Original Location
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (sortBy === 'date') setSortAsc((s) => !s);
                    else { setSortBy('date'); setSortAsc(false); }
                  }}
                  className="col-span-2 text-left px-2 hover:text-neutral-800 dark:hover:text-neutral-200 border-r border-neutral-200/70 dark:border-neutral-700/70 cursor-pointer truncate"
                >
                  Date Deleted
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (sortBy === 'size') setSortAsc((s) => !s);
                    else { setSortBy('size'); setSortAsc(true); }
                  }}
                  className="col-span-2 text-right px-2 hover:text-neutral-800 dark:hover:text-neutral-200 border-r border-neutral-200/70 dark:border-neutral-700/70 cursor-pointer truncate"
                >
                  Size
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (sortBy === 'type') setSortAsc((s) => !s);
                    else { setSortBy('type'); setSortAsc(true); }
                  }}
                  className="col-span-2 text-left pl-2 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer truncate"
                >
                  Item type
                </button>
              </div>
              <div className="flex flex-col gap-0.5">
                {items.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const origLoc = getOriginalLocation(item);
                  const delDate = item.deletedAt || item.updatedAt;
                  return (
                    <div
                      key={item.id}
                      role="row"
                      aria-selected={isSelected}
                      tabIndex={0}
                      data-recycle-row={item.id}
                      onClick={(e) => selectWithModifiers(item, e)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleItemDoubleClick(item);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!selectedIds.includes(item.id)) setSelectedIds([item.id]);
                        setContextMenu({ x: e.clientX, y: e.clientY, item });
                      }}
                      onDoubleClick={() => handleItemDoubleClick(item)}
                      className={`grid grid-cols-12 items-center px-2 py-1.5 rounded-[4px] cursor-pointer text-xs ${focusRingClass} ${
                        isSelected
                          ? 'bg-[#cce8ff]/55 border border-[#99d1ff] text-neutral-900 dark:bg-white/[0.11] dark:border-white/[0.18] dark:text-neutral-100'
                          : 'border border-transparent win11-menu-item text-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      <div className="col-span-3 flex items-center gap-1.5 truncate pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.name}`}
                          checked={isSelected}
                          onChange={(e) => {
                            e.stopPropagation();
                            setSelectedIds((prev) =>
                              prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                            );
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0 accent-[var(--win-accent)]"
                        />
                        {item.itemKind === 'app' ? (
                          renderAppIcon(item.appIconName || 'explorer', 16, 'shrink-0')
                        ) : item.type === 'folder' ? (
                          <FluentFolderIcon size={16} />
                        ) : (
                          <FluentFileIcon size={16} fileName={item.name} />
                        )}
                        <span className="truncate">{item.name}</span>
                      </div>
                      <span className="col-span-3 px-2 text-neutral-500 dark:text-neutral-400 truncate" title={origLoc}>
                        {origLoc}
                      </span>
                      <span className="col-span-2 px-2 text-neutral-500 dark:text-neutral-400 truncate tabular-nums">
                        {delDate}
                      </span>
                      <span className="col-span-2 px-2 text-right text-neutral-500 dark:text-neutral-400 truncate tabular-nums">
                        {item.type === 'folder' ? '' : formatExplorerBytes(item.size || 0)}
                      </span>
                      <span className="col-span-2 pl-2 text-neutral-500 dark:text-neutral-400 truncate">
                        {getItemTypeLabel(item)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Authentic Windows 11 Sortable Details Table View */
            <div className="w-full" role="grid" aria-label={`${currentFolder.name} details`} data-testid="explorer-details-table">
              <div className="grid grid-cols-[minmax(160px,1fr)_128px_124px_74px] pb-1.5 mb-1 border-b border-black/[0.08] dark:border-white/[0.08] text-[11px] font-normal text-neutral-600 dark:text-neutral-400 px-2 select-none">
                <button
                  type="button"
                  onClick={() => toggleSortColumn('name')}
                  className="flex items-center gap-1 text-left border-r border-black/[0.07] dark:border-white/[0.07] pr-2 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                >
                  <span>Name</span>
                  {sortBy === 'name' && (sortAsc ? <ChevronUp size={11} /> : <ChevronDown size={11} />)}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSortColumn('date')}
                  className="flex items-center gap-1 text-left px-2 border-r border-black/[0.07] dark:border-white/[0.07] hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                >
                  <span>Date modified</span>
                  {sortBy === 'date' && (sortAsc ? <ChevronUp size={11} /> : <ChevronDown size={11} />)}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSortColumn('type')}
                  className="flex items-center gap-1 text-left px-2 border-r border-black/[0.07] dark:border-white/[0.07] hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                >
                  <span>Type</span>
                  {sortBy === 'type' && (sortAsc ? <ChevronUp size={11} /> : <ChevronDown size={11} />)}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSortColumn('size')}
                  className="flex items-center justify-end gap-1 pl-2 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                >
                  <span>Size</span>
                  {sortBy === 'size' && (sortAsc ? <ChevronUp size={11} /> : <ChevronDown size={11} />)}
                </button>
              </div>
              <div className="flex flex-col gap-0.5">
                {items.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const isDropHover = item.type === 'folder' && explorerDrag?.hoverTargetId === item.id;
                  return (
                    <div
                      key={item.id}
                      role="row"
                      aria-selected={isSelected}
                      tabIndex={0}
                      data-explorer-item-id={item.id}
                      data-explorer-drop-folder={item.type === 'folder' ? item.id : undefined}
                      data-explorer-drop-name={item.type === 'folder' ? item.name : undefined}
                      onPointerDown={(e) => handleExplorerItemPointerDown(e, item)}
                      onClick={(e) => {
                        if (suppressNextClickRef.current) {
                          e.stopPropagation();
                          return;
                        }
                        selectWithModifiers(item, e);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleItemDoubleClick(item);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedIds([item.id]);
                        setContextMenu({ x: e.clientX, y: e.clientY, item });
                      }}
                      onDoubleClick={() => handleItemDoubleClick(item)}
                      className={`grid grid-cols-[minmax(160px,1fr)_128px_124px_74px] items-center px-2 py-[5px] rounded-[4px] cursor-default text-[12px] select-none ${focusRingClass} ${
                        isDropHover
                          ? 'bg-[#cce8ff]/75 border border-[#0078D4] text-neutral-900 dark:bg-[#0078D4]/30 dark:border-[#60cdff] dark:text-neutral-100'
                          : isSelected
                          ? 'bg-[#cce8ff]/55 border border-[#99d1ff] text-neutral-900 dark:bg-white/[0.11] dark:border-white/[0.18] dark:text-neutral-100'
                          : 'border border-transparent hover:bg-[#e5f3ff]/70 dark:hover:bg-white/[0.06] text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate pr-2">
                        {item.itemKind === 'app' ? (
                          renderAppIcon(item.appIconName || 'explorer', 16, 'shrink-0')
                        ) : item.type === 'folder' ? (
                          <FluentFolderIcon size={16} variant={getFolderVariant(item.id)} />
                        ) : (
                          <FluentFileIcon size={16} fileName={item.name} />
                        )}
                        {isRenaming === item.id ? (
                          <input
                            type="text"
                            value={renameValue}
                            autoFocus
                            onChange={(e) => setRenameValue(e.target.value)}
                            onBlur={submitRename}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') submitRename();
                              if (e.key === 'Escape') setIsRenaming(null);
                            }}
                            className="flex-1 text-xs px-1 border border-blue-500 rounded bg-white dark:bg-neutral-800 outline-none"
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <span className="truncate">{item.name}</span>
                        )}
                        {item.isCloud && <Cloud size={11} className="text-sky-500 shrink-0" />}
                      </div>
                      <span className="px-2 text-[11.5px] text-neutral-600 dark:text-neutral-400 truncate tabular-nums">
                        {formatWin11ExplorerDate(item.updatedAt)}
                      </span>
                      <span className="px-2 text-[11.5px] text-neutral-600 dark:text-neutral-400 truncate">
                        {getItemTypeLabel(item)}
                      </span>
                      <span className="pl-2 text-right text-[11.5px] text-neutral-600 dark:text-neutral-400 truncate tabular-nums">
                        {getItemDisplaySize(item)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Windows 11 24H2 Modern Details Pane */}
        {showDetailsPane && (
          <aside
            data-testid="explorer-details-pane"
            className={`w-64 sm:w-72 border-l p-4 flex flex-col gap-3.5 overflow-y-auto shrink-0 ${
              isDark
                ? 'bg-[#202020] border-white/[0.08] text-neutral-200'
                : 'bg-[#f3f3f3] border-black/[0.07] text-neutral-800'
            }`}
          >
            {selectedItem ? (
              <>
                <div className={`flex flex-col items-center text-center p-4 rounded-[8px] border ${
                  isDark ? 'bg-[#2a2a2a]/85 border-white/[0.07]' : 'bg-white border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                }`}>
                  <div className="mb-2.5">
                    {selectedItem.itemKind === 'app' ? (
                      renderAppIcon(selectedItem.appIconName || 'explorer', 56)
                    ) : selectedItem.type === 'folder' ? (
                      <FluentFolderIcon
                        size={56}
                        variant={getFolderVariant(selectedItem.id)}
                      />
                    ) : (
                      <FluentFileIcon size={56} fileName={selectedItem.name} />
                    )}
                  </div>
                  <div className="text-[13px] font-semibold break-words w-full">{selectedItem.name}</div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {getItemTypeLabel(selectedItem)}
                  </div>
                </div>

                <div className={`flex flex-col gap-2.5 text-[11.5px] p-3.5 rounded-[8px] border ${
                  isDark ? 'bg-[#2a2a2a]/70 border-white/[0.06]' : 'bg-white border-black/[0.06]'
                }`}>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500 dark:text-neutral-400">Size</span>
                    <span className="font-medium tabular-nums">
                      {selectedItem.type === 'folder'
                        ? 'File folder'
                        : getItemDisplaySize(selectedItem)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500 dark:text-neutral-400">Date modified</span>
                    <span className="font-medium tabular-nums">{formatWin11ExplorerDate(selectedItem.updatedAt)}</span>
                  </div>
                  <div className="flex flex-col gap-0.5 pt-1 border-t border-black/[0.06] dark:border-white/[0.06]">
                    <span className="text-neutral-500 dark:text-neutral-400">Path</span>
                    <span className="font-medium break-all text-[10.5px]">
                      {isInRecycleBin ? getOriginalLocation(selectedItem) : fs.getPath(selectedItem.id)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => handleItemDoubleClick(selectedItem)}
                    className={`w-full py-1.5 rounded-[4px] text-xs font-medium cursor-pointer ${focusRingClass} ${
                      selectedItem.type === 'file' &&
                      /\.(?:exe|msi|msix|appx|dmg|pkg|appimage|deb|rpm|apk|jar)$/i.test(selectedItem.name)
                        ? 'bg-[#0067c0] hover:bg-[#005fb2] text-white shadow-xs'
                        : 'win11-control'
                    }`}
                  >
                    {selectedItem.type === 'file' &&
                    /\.(?:exe|msi|msix|appx|dmg|pkg|appimage|deb|rpm|apk|jar)$/i.test(selectedItem.name)
                      ? 'Run / Install'
                      : 'Open'}
                  </button>
                  {isInRecycleBin && (
                    <button
                      type="button"
                      onClick={() => {
                        fs.restoreFromRecycleBin(selectedItem.id);
                        setRefreshKey((k) => k + 1);
                      }}
                      className={`w-full py-1.5 rounded-[4px] text-xs font-medium text-white cursor-pointer ${focusRingClass}`}
                      style={{ backgroundColor: 'var(--win-accent)' }}
                    >
                      Restore item
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center text-center py-6 text-neutral-500 dark:text-neutral-400">
                <div className="mb-2">
                  {renderFolderOrVirtualIcon(currentFolder.id, 40)}
                </div>
                <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  {currentFolder.name}
                </div>
                <div className="text-[11px] mt-1">
                  {recycleSummary.totalCount} item{recycleSummary.totalCount === 1 ? '' : 's'}
                </div>
                <div className="text-[10px] opacity-75 mt-3">
                  Select a single file or folder to inspect its properties and quick actions.
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Explorer Footer Status Bar (Authentic Windows 11 26px bar) */}
      <div className={`flex items-center justify-between px-3 h-[26px] border-t text-[11px] text-neutral-600 dark:text-neutral-400 shrink-0 ${statusBarBg}`}>
        <div className="flex items-center gap-3">
          <span>
            {isThisPcView
              ? '1 drive · 6 folders'
              : isNetworkView
              ? '1 item'
              : `${recycleSummary.totalCount} item${recycleSummary.totalCount === 1 ? '' : 's'}`}
            {isInRecycleBin && recycleSummary.totalCount > 0 ? ` (${recycleSummary.formattedTotalSize})` : ''}
          </span>
          {recycleSummary.selectedCount > 0 && (
            <span className="border-l border-black/[0.12] dark:border-white/[0.12] pl-3">
              {recycleSummary.selectedCount} item{recycleSummary.selectedCount === 1 ? '' : 's'} selected
              {selectedItem && recycleSummary.selectedCount === 1 ? ` · ${selectedItem.name}` : ''} (
              {recycleSummary.formattedSelectedSize})
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Details view"
            title="Display information about each item in the window"
            onClick={() => setViewSize('details')}
            className={`w-6 h-5 flex items-center justify-center rounded-[3px] cursor-pointer ${
              viewMode === 'details'
                ? 'bg-black/[0.08] dark:bg-white/[0.12] text-neutral-900 dark:text-white'
                : 'opacity-65 hover:opacity-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            <List size={12} />
          </button>
          <button
            type="button"
            aria-label="Grid view"
            title="Display items by using large thumbnails"
            onClick={() => setViewSize('medium')}
            className={`w-6 h-5 flex items-center justify-center rounded-[3px] cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-black/[0.08] dark:bg-white/[0.12] text-neutral-900 dark:text-white'
                : 'opacity-65 hover:opacity-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            <LayoutGrid size={12} />
          </button>
        </div>
      </div>

      {/* Explorer Right-click Context Menu with Windows 11 Top Quick-Action Strip */}
      {contextMenu && (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            top: Math.min(contextMenu.y, window.innerHeight - 300),
            left: Math.min(contextMenu.x, window.innerWidth - 220),
          }}
          className="fixed w-52 p-1 rounded-[8px] border border-black/[0.08] dark:border-white/[0.09] bg-[#f9f9f9]/95 dark:bg-[#2c2c2c]/95 win11-acrylic shadow-2xl z-[80] text-xs flex flex-col gap-0.5 win11-menu-pop"
        >
          {contextMenu.item ? (
            <>
              {!contextMenu.item.systemProtected && (
                <div className="flex items-center gap-1 px-1.5 py-1 border-b border-black/[0.07] dark:border-white/[0.08] mb-0.5">
                  <button
                    type="button"
                    title="Cut (Ctrl+X)"
                    aria-label="Cut"
                    onClick={() => {
                      handleCut(contextMenu.item!.id);
                      setContextMenu(null);
                    }}
                    className="p-1.5 rounded-[4px] win11-menu-item cursor-pointer"
                  >
                    <Scissors size={13} />
                  </button>
                  <button
                    type="button"
                    title="Copy (Ctrl+C)"
                    aria-label="Copy"
                    onClick={() => {
                      handleCopy(contextMenu.item!.id);
                      setContextMenu(null);
                    }}
                    className="p-1.5 rounded-[4px] win11-menu-item cursor-pointer"
                  >
                    <Copy size={13} />
                  </button>
                  {!isInRecycleBin && (
                    <button
                      type="button"
                      title="Rename (F2)"
                      aria-label="Rename"
                      onClick={() => {
                        startRename(contextMenu.item!);
                        setContextMenu(null);
                      }}
                      className="p-1.5 rounded-[4px] win11-menu-item cursor-pointer"
                    >
                      <FluentRenameGlyph size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    title={isInRecycleBin ? 'Delete permanently' : 'Delete'}
                    aria-label={isInRecycleBin ? 'Delete permanently' : 'Delete'}
                    onClick={() => {
                      handleDelete(contextMenu.item!.id);
                      setContextMenu(null);
                    }}
                    className="p-1.5 rounded-[4px] hover:bg-[#c42b1c]/12 text-[#c42b1c] dark:text-red-400 cursor-pointer ml-auto"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleItemDoubleClick(contextMenu.item!);
                  setContextMenu(null);
                }}
                className="px-3 py-1.5 win11-menu-item text-left font-medium cursor-pointer"
              >
                {contextMenu.item.type === 'file' &&
                /\.(?:exe|msi|msix|appx|dmg|pkg|appimage|deb|rpm|apk|jar)$/i.test(contextMenu.item.name)
                  ? 'Run / Install'
                  : 'Open'}
              </button>
              {isInRecycleBin && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    fs.restoreFromRecycleBin(contextMenu.item!.id);
                    setRefreshKey((k) => k + 1);
                    setContextMenu(null);
                  }}
                  className="px-3 py-1.5 win11-menu-item text-left text-blue-600 dark:text-blue-400 cursor-pointer"
                >
                  Restore
                </button>
              )}
              {!contextMenu.item.systemProtected && !isInRecycleBin && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    startRename(contextMenu.item!);
                    setContextMenu(null);
                  }}
                  className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  Rename
                </button>
              )}
              {!contextMenu.item.systemProtected && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleDelete(contextMenu.item!.id);
                    setContextMenu(null);
                  }}
                  className="px-3 py-1.5 win11-menu-item text-left text-[#c42b1c] dark:text-red-400 cursor-pointer"
                >
                  {isInRecycleBin ? 'Delete permanently' : 'Delete'}
                </button>
              )}
              {contextMenu.item.type === 'file' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleDownload(contextMenu.item!);
                    setContextMenu(null);
                  }}
                  className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  Download
                </button>
              )}
              <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-0.5" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPropertiesItem(contextMenu.item!);
                  setContextMenu(null);
                }}
                className="flex items-center gap-2 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                <Info size={13} className="text-neutral-400" />
                <span>Properties</span>
              </button>
            </>
          ) : (
            <>
              {!isInRecycleBin && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleCreateFolder();
                      setContextMenu(null);
                    }}
                    className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                  >
                    New folder
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleCreateFile();
                      setContextMenu(null);
                    }}
                    className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                  >
                    New text document
                  </button>
                </>
              )}
              {clipboard && !isInRecycleBin && !isVirtualView && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handlePaste();
                    setContextMenu(null);
                  }}
                  className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  Paste
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setRefreshKey((k) => k + 1);
                  setContextMenu(null);
                }}
                className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                Refresh
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPropertiesItem(currentFolder);
                  setContextMenu(null);
                }}
                className="px-3 py-1.5 win11-menu-item text-left cursor-pointer"
              >
                Properties
              </button>
            </>
          )}
        </div>
      )}

      {/* File / Folder Properties Dialog */}
      {propertiesItem && (
        <div
          onClick={() => setPropertiesItem(null)}
          className="absolute inset-0 bg-black/25 z-[90] flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${propertiesItem.name} Properties`}
            onClick={(e) => e.stopPropagation()}
            className="w-80 rounded-[8px] border border-black/[0.1] dark:border-white/[0.12] bg-[#f9f9f9]/95 dark:bg-[#262626]/95 win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop"
          >
            <div className="flex items-center justify-between pb-2 border-b border-black/[0.08] dark:border-white/[0.08]">
              <div className="flex items-center gap-2 truncate">
                {propertiesItem.itemKind === 'app' ? (
                  renderAppIcon(propertiesItem.appIconName || 'explorer', 18, 'shrink-0')
                ) : propertiesItem.type === 'folder' ? (
                  <FluentFolderIcon size={18} />
                ) : (
                  <FluentFileIcon size={18} fileName={propertiesItem.name} />
                )}
                <span className="font-semibold truncate">{propertiesItem.name} Properties</span>
              </div>
              <button
                type="button"
                aria-label="Close properties"
                onClick={() => setPropertiesItem(null)}
                className="p-1 win11-menu-item cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-y-1.5 text-[11px]">
              <span className="text-neutral-400">Type:</span>
              <span className="col-span-2 font-medium">{getItemTypeLabel(propertiesItem)}</span>
              <span className="text-neutral-400">Location:</span>
              <span className="col-span-2 break-all">
                {propertiesItem.parentId === 'recyclebin'
                  ? getOriginalLocation(propertiesItem)
                  : isVirtualView
                  ? currentPathStr
                  : fs.getPath(propertiesItem.id)}
              </span>
              {propertiesItem.parentId === 'recyclebin' && (
                <>
                  <span className="text-neutral-400">Date deleted:</span>
                  <span className="col-span-2">{formatWin11ExplorerDate(propertiesItem.deletedAt || propertiesItem.updatedAt)}</span>
                </>
              )}
              <span className="text-neutral-400">Size:</span>
              <span className="col-span-2">
                {propertiesItem.type === 'folder'
                  ? `${fs.getChildren(propertiesItem.id).length} item(s)`
                  : `${propertiesItem.size || 0} bytes`}
              </span>
              <span className="text-neutral-400">Modified:</span>
              <span className="col-span-2">{formatWin11ExplorerDate(propertiesItem.updatedAt)}</span>
              <span className="text-neutral-400">Cloud Sync:</span>
              <span className="col-span-2">{propertiesItem.isCloud ? 'OneDrive Synced' : 'Local Disk'}</span>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              {propertiesItem.parentId === 'recyclebin' && (
                <button
                  type="button"
                  onClick={() => {
                    fs.restoreFromRecycleBin(propertiesItem.id);
                    setPropertiesItem(null);
                    setSelectedIds([]);
                    setRefreshKey((k) => k + 1);
                  }}
                  className="px-3.5 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--win-accent)' }}
                >
                  Restore
                </button>
              )}
              <button
                type="button"
                onClick={() => setPropertiesItem(null)}
                className="px-4 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty Recycle Bin Confirmation Dialog */}
      {confirmEmptyOpen && (
        <div
          onClick={() => setConfirmEmptyOpen(false)}
          className="absolute inset-0 bg-black/30 z-[95] flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            data-testid="empty-recycle-confirm-dialog"
            onClick={(e) => e.stopPropagation()}
            className="w-96 rounded-[8px] border border-black/[0.12] dark:border-white/[0.14] bg-[#f9f9f9]/95 dark:bg-[#262626]/95 win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs">
                {items.length > 1 ? 'Delete Multiple Items' : 'Delete File'}
              </span>
              <button type="button" onClick={() => setConfirmEmptyOpen(false)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>
            <div className="flex items-start gap-3">
              {renderAppIcon('recycle-full', 36, 'shrink-0')}
              <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                Are you sure you want to permanently delete {items.length === 1 ? `"${items[0].name}"` : `these ${items.length} items`}?
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <button
                type="button"
                data-testid="confirm-empty-yes"
                onClick={() => {
                  const count = fs.emptyRecycleBin();
                  setConfirmEmptyOpen(false);
                  setSelectedIds([]);
                  setRefreshKey((k) => k + 1);
                  onNotify?.('Recycle Bin', `Permanently deleted ${count} item${count === 1 ? '' : 's'}.`);
                }}
                className="px-5 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--win-accent)' }}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmEmptyOpen(false)}
                className="px-5 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Single/Multi Delete Confirmation Dialog inside Recycle Bin */}
      {confirmDeletePermIds && (
        <div
          onClick={() => setConfirmDeletePermIds(null)}
          className="absolute inset-0 bg-black/30 z-[95] flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-96 rounded-[8px] border border-black/[0.12] dark:border-white/[0.14] bg-[#f9f9f9]/95 dark:bg-[#262626]/95 win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs">Delete Permanently</span>
              <button type="button" onClick={() => setConfirmDeletePermIds(null)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>
            <div className="flex items-start gap-3">
              <Trash2 size={28} className="text-[#c42b1c] shrink-0" />
              <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-200">
                Are you sure you want to permanently delete {confirmDeletePermIds.length} selected item{confirmDeletePermIds.length === 1 ? '' : 's'}?
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  confirmDeletePermIds.forEach((id) => fs.deleteItem(id));
                  setConfirmDeletePermIds(null);
                  setSelectedIds([]);
                  setRefreshKey((k) => k + 1);
                }}
                className="px-5 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--win-accent)' }}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeletePermIds(null)}
                className="px-5 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recycle Bin Properties Modal (Persisted & Staged with OK / Cancel / Apply) */}
      {binPropsOpen && (
        <div
          onClick={() => setBinPropsOpen(false)}
          className="absolute inset-0 bg-black/30 z-[95] flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            data-testid="recycle-bin-properties-dialog"
            onClick={(e) => e.stopPropagation()}
            className="w-[410px] max-w-[95vw] rounded-[8px] border border-black/[0.12] dark:border-white/[0.14] bg-[#f9f9f9]/95 dark:bg-[#262626]/95 win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop"
          >
            <div className="flex items-center justify-between pb-2 border-b border-black/[0.08] dark:border-white/[0.08]">
              <div className="flex items-center gap-2">
                {renderAppIcon(recycleBinItemsCount > 0 ? 'recycle-full' : 'recycle', 16)}
                <span className="font-semibold text-xs">Recycle Bin Properties</span>
              </div>
              <button type="button" onClick={() => setBinPropsOpen(false)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>

            <div className="border border-black/[0.08] dark:border-white/[0.08] rounded-[6px] p-2.5 bg-white/60 dark:bg-black/20">
              <div className="text-[11px] font-medium mb-1">Recycle Bin location</div>
              <div className="flex items-center justify-between px-2 py-1.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 text-xs">
                <span className="flex items-center gap-1.5">
                  {renderAppIcon('localdisk', 14)}
                  Local Disk (C:)
                </span>
                <span>412 GB free</span>
              </div>
            </div>

            <div className="flex flex-col gap-2 text-xs">
              <div className="font-medium">Settings for selected location</div>
              <label className="flex items-center justify-between gap-2 pl-1 cursor-pointer">
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="recycle-mode"
                    checked={!draftSettings.bypassRecycleBin}
                    onChange={() => setDraftSettings((s) => ({ ...s, bypassRecycleBin: false }))}
                    className="accent-[var(--win-accent)]"
                  />
                  <span>Custom size (MB):</span>
                </span>
                <input
                  type="number"
                  min={64}
                  max={65536}
                  disabled={draftSettings.bypassRecycleBin}
                  value={draftSettings.recycleMaxMb}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, recycleMaxMb: Number(e.target.value) || 4096 }))
                  }
                  className="w-24 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-right outline-none win11-input-focus disabled:opacity-45"
                />
              </label>

              <label className="flex items-center gap-2 pl-1 cursor-pointer">
                <input
                  type="radio"
                  name="recycle-mode"
                  checked={draftSettings.bypassRecycleBin}
                  onChange={() => setDraftSettings((s) => ({ ...s, bypassRecycleBin: true }))}
                  className="accent-[var(--win-accent)]"
                />
                <span>Don&apos;t move files to the Recycle Bin. Remove files immediately when deleted.</span>
              </label>

              <label className="flex items-center gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.06] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.confirmOnDelete}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, confirmOnDelete: e.target.checked }))
                  }
                  className="accent-[var(--win-accent)]"
                />
                <span>Display delete confirmation dialog</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <button
                type="button"
                data-testid="recycle-props-ok"
                onClick={() => {
                  const saved = saveRecycleBinSettings(draftSettings);
                  setDraftSettings(saved);
                  setBinPropsOpen(false);
                }}
                className="px-4 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--win-accent)' }}
              >
                OK
              </button>
              <button
                type="button"
                data-testid="recycle-props-cancel"
                onClick={() => setBinPropsOpen(false)}
                className="px-4 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="recycle-props-apply"
                onClick={() => {
                  const saved = saveRecycleBinSettings(draftSettings);
                  setDraftSettings(saved);
                }}
                className="px-4 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Authentic Windows 11 File Explorer Floating Translucent Drag Preview & Cursor Tooltip */}
      {explorerDrag &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 pointer-events-none z-[9995] select-none"
            data-testid="explorer-drag-ghost"
          >
            <div
              className="fixed flex flex-col items-start gap-1.5"
              style={{
                left: explorerDrag.clientX + 12,
                top: explorerDrag.clientY + 10,
              }}
            >
              <div className="relative flex flex-col items-center justify-center w-[72px] p-1.5 opacity-[0.65]">
                {explorerDrag.anchorItem.itemKind === 'app' ? (
                  renderAppIcon(explorerDrag.anchorItem.appIconName || 'explorer', 42)
                ) : explorerDrag.anchorItem.type === 'folder' ? (
                  <FluentFolderIcon size={42} variant={getFolderVariant(explorerDrag.anchorItem.id)} />
                ) : (
                  <FluentFileIcon size={42} fileName={explorerDrag.anchorItem.name} />
                )}
                {explorerDrag.ids.length > 1 && (
                  <span className="absolute -top-0.5 right-0.5 min-w-[20px] h-[20px] px-1.5 rounded-[3px] bg-[#0078D4] text-white text-[11px] font-semibold flex items-center justify-center shadow-md tabular-nums">
                    {explorerDrag.ids.length}
                  </span>
                )}
              </div>

              {explorerDrag.hoverTargetName ? (
                <div
                  data-testid="explorer-drag-tooltip"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-white/96 dark:bg-[#2b2b2b]/96 text-[#1a1a1a] dark:text-white border border-black/15 dark:border-white/20 shadow-[0_4px_12px_rgba(0,0,0,0.28)] whitespace-nowrap text-[11.5px]"
                >
                  <span className="w-3.5 h-3.5 rounded-[2px] bg-[#0078D4] text-white flex items-center justify-center text-[10px] font-bold leading-none shrink-0">
                    →
                  </span>
                  <span>
                    <span className="text-[#0067C0] dark:text-[#60cdff] font-medium">Move to</span>{' '}
                    <span className="font-semibold">{explorerDrag.hoverTargetName}</span>
                  </span>
                </div>
              ) : explorerDrag.blockedTargetName ? (
                <div
                  data-testid="explorer-drag-blocked-tooltip"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-white/96 dark:bg-[#2b2b2b]/96 text-[#1a1a1a] dark:text-white border border-black/15 dark:border-white/20 shadow-[0_4px_12px_rgba(0,0,0,0.28)] whitespace-nowrap text-[11.5px]"
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-[#C42B1C] text-white flex items-center justify-center text-[10px] font-bold leading-none shrink-0">
                    ✕
                  </span>
                  <span className="font-medium text-[#C42B1C] dark:text-[#ff99a4]">
                    Protected item cannot be moved
                  </span>
                </div>
              ) : null}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
