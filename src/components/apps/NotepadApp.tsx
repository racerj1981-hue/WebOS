/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Plus, X, Search, ChevronDown, ChevronUp, Settings,
  Folder, FileText, Check
} from 'lucide-react';
import { VirtualFileSystem, FSItem } from '../../utils/fileSystem';
import {
  computeCursorLineCol,
  findTextMatches,
  replaceAllOccurrences,
  formatNotepadTimestamp,
  getLineStartOffset,
  clampNotepadZoom,
} from '../../utils/notepadLogic';
import { renderAppIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';

interface NotepadAppProps {
  fs: VirtualFileSystem;
  fileItem?: FSItem;
  filePath?: string;
  isDark?: boolean;
}

interface NotepadTab {
  id: string;
  targetId: string | null;
  fileName: string;
  content: string;
  savedContent: string;
  cursorPos: number;
}

type ActiveMenu = 'file' | 'edit' | 'view' | null;

const FONT_FAMILIES = [
  { label: 'Consolas', css: "'Consolas', 'Courier New', monospace" },
  { label: 'Cascadia Mono', css: "'Cascadia Mono', 'Consolas', monospace" },
  { label: 'Courier New', css: "'Courier New', monospace" },
  { label: 'Segoe UI', css: "'Segoe UI Variable', 'Segoe UI', sans-serif" },
];

export const NotepadApp: React.FC<NotepadAppProps> = ({
  fs,
  fileItem,
  filePath,
  isDark = false,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const resolveInitialDoc = (): NotepadTab => {
    if (fileItem) {
      return {
        id: `np-${fileItem.id}-${Date.now()}`,
        targetId: fileItem.id,
        fileName: fileItem.name,
        content: fileItem.content || '',
        savedContent: fileItem.content || '',
        cursorPos: 0,
      };
    }
    if (filePath) {
      const found = fs.getItemByPath(filePath);
      if (found && found.type === 'file') {
        return {
          id: `np-${found.id}-${Date.now()}`,
          targetId: found.id,
          fileName: found.name,
          content: found.content || '',
          savedContent: found.content || '',
          cursorPos: 0,
        };
      }
    }
    return {
      id: `np-untitled-${Date.now()}`,
      targetId: null,
      fileName: 'Untitled.txt',
      content: '',
      savedContent: '',
      cursorPos: 0,
    };
  };

  const initialTabRef = useRef<NotepadTab | null>(null);
  if (!initialTabRef.current) {
    initialTabRef.current = resolveInitialDoc();
  }
  const [tabs, setTabs] = useState<NotepadTab[]>(() => [initialTabRef.current!]);
  const [activeTabId, setActiveTabId] = useState<string>(() => initialTabRef.current!.id);
  const effectiveActiveTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  // Open incoming fileItem / filePath in a tab when props change
  const lastHandledPropRef = useRef<string | null>(null);
  useEffect(() => {
    const sig = fileItem?.id || filePath || null;
    if (!sig || lastHandledPropRef.current === sig) return;
    lastHandledPropRef.current = sig;

    const item = fileItem || (filePath ? fs.getItemByPath(filePath) : null);
    if (!item || item.type !== 'file') return;

    setTabs((prev) => {
      const existing = prev.find((t) => t.targetId === item.id);
      if (existing) {
        setActiveTabId(existing.id);
        return prev;
      }
      const nextTab: NotepadTab = {
        id: `np-${item.id}-${Date.now()}`,
        targetId: item.id,
        fileName: item.name,
        content: item.content || '',
        savedContent: item.content || '',
        cursorPos: 0,
      };
      setActiveTabId(nextTab.id);
      return [...prev, nextTab];
    });
  }, [fileItem, filePath, fs]);

  const [openMenu, setOpenMenu] = useState<ActiveMenu>(null);
  const [wordWrap, setWordWrap] = useState<boolean>(true);
  const [showStatusBar, setShowStatusBar] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(100);
  const [fontIdx, setFontIdx] = useState<number>(0);
  const [fontSizePx, setFontSizePx] = useState<number>(14);

  // Floating Find & Replace Bar
  const [findOpen, setFindOpen] = useState<boolean>(false);
  const [replaceExpanded, setReplaceExpanded] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceQuery, setReplaceQuery] = useState<string>('');
  const [matchCase, setMatchCase] = useState<boolean>(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0);

  // Modals: Open, Save As, Go To Line, Font
  const [openDialog, setOpenDialog] = useState<{ folderId: string } | null>(null);
  const [saveAsDialog, setSaveAsDialog] = useState<{ folderId: string; name: string } | null>(null);
  const [gotoDialog, setGotoDialog] = useState<{ lineInput: string } | null>(null);
  const [fontDialogOpen, setFontDialogOpen] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const closeMenu = () => setOpenMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const updateActiveTab = (updater: (tab: NotepadTab) => NotepadTab) => {
    setTabs((prev) => prev.map((t) => (t.id === effectiveActiveTab.id ? updater(t) : t)));
  };

  const handleNewTab = () => {
    const nextTab: NotepadTab = {
      id: `np-untitled-${Date.now()}`,
      targetId: null,
      fileName: 'Untitled.txt',
      content: '',
      savedContent: '',
      cursorPos: 0,
    };
    setTabs((prev) => [...prev, nextTab]);
    setActiveTabId(nextTab.id);
    setOpenMenu(null);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleCloseTab = (tabId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (tabs.length === 1) {
      const fresh: NotepadTab = {
        id: `np-untitled-${Date.now()}`,
        targetId: null,
        fileName: 'Untitled.txt',
        content: '',
        savedContent: '',
        cursorPos: 0,
      };
      setTabs([fresh]);
      setActiveTabId(fresh.id);
      return;
    }
    const idx = tabs.findIndex((t) => t.id === tabId);
    const nextTabs = tabs.filter((t) => t.id !== tabId);
    setTabs(nextTabs);
    if (effectiveActiveTab.id === tabId) {
      setActiveTabId(nextTabs[Math.max(0, idx - 1)].id);
    }
  };

  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const flashSaved = (name: string) => {
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    setSavedNotice(`Saved ${name}`);
    savedTimerRef.current = window.setTimeout(() => {
      setSavedNotice(null);
      savedTimerRef.current = null;
    }, 1800);
  };

  const handleSave = () => {
    setOpenMenu(null);
    if (effectiveActiveTab.targetId && fs.getItem(effectiveActiveTab.targetId)) {
      fs.updateFile(effectiveActiveTab.targetId, effectiveActiveTab.content);
      updateActiveTab((t) => ({ ...t, savedContent: t.content }));
      flashSaved(effectiveActiveTab.fileName);
    } else {
      setSaveAsDialog({
        folderId: 'desktop',
        name: effectiveActiveTab.fileName || 'Untitled.txt',
      });
    }
  };

  const handleConfirmSaveAs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveAsDialog || !saveAsDialog.name.trim()) return;
    const cleanName = saveAsDialog.name.trim();
    const existing = fs
      .getChildren(saveAsDialog.folderId)
      .find((c) => c.type === 'file' && c.name.toLowerCase() === cleanName.toLowerCase());

    let targetFileId: string;
    if (existing) {
      fs.updateFile(existing.id, effectiveActiveTab.content);
      targetFileId = existing.id;
    } else {
      const folder = fs.getItem(saveAsDialog.folderId);
      const created = fs.createFile(
        saveAsDialog.folderId,
        cleanName,
        effectiveActiveTab.content,
        folder?.isCloud
      );
      targetFileId = created.id;
    }

    updateActiveTab((t) => ({
      ...t,
      targetId: targetFileId,
      fileName: cleanName,
      savedContent: t.content,
    }));
    setSaveAsDialog(null);
    flashSaved(cleanName);
  };

  const handleOpenVfsFile = (item: FSItem) => {
    if (item.type !== 'file') return;
    const existing = tabs.find((t) => t.targetId === item.id);
    if (existing) {
      setActiveTabId(existing.id);
    } else {
      const nextTab: NotepadTab = {
        id: `np-${item.id}-${Date.now()}`,
        targetId: item.id,
        fileName: item.name,
        content: item.content || '',
        savedContent: item.content || '',
        cursorPos: 0,
      };
      setTabs((prev) => [...prev, nextTab]);
      setActiveTabId(nextTab.id);
    }
    setOpenDialog(null);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const matches = useMemo(
    () => findTextMatches(effectiveActiveTab.content, findQuery, matchCase),
    [effectiveActiveTab.content, findQuery, matchCase]
  );

  const selectMatchRange = (idx: number) => {
    if (matches.length === 0 || !textareaRef.current) return;
    const safeIdx = ((idx % matches.length) + matches.length) % matches.length;
    setActiveMatchIdx(safeIdx);
    const range = matches[safeIdx];
    textareaRef.current.focus();
    textareaRef.current.setSelectionRange(range.start, range.end);
    updateActiveTab((t) => ({ ...t, cursorPos: range.end }));
  };

  const handleFindNext = () => selectMatchRange(activeMatchIdx + 1);
  const handleFindPrev = () => selectMatchRange(activeMatchIdx - 1);

  const handleReplaceSingle = () => {
    if (matches.length === 0) return;
    const safeIdx = Math.min(activeMatchIdx, matches.length - 1);
    const range = matches[safeIdx];
    const nextContent =
      effectiveActiveTab.content.slice(0, range.start) +
      replaceQuery +
      effectiveActiveTab.content.slice(range.end);
    updateActiveTab((t) => ({
      ...t,
      content: nextContent,
      cursorPos: range.start + replaceQuery.length,
    }));
  };

  const handleReplaceAll = () => {
    const { nextText } = replaceAllOccurrences(
      effectiveActiveTab.content,
      findQuery,
      replaceQuery,
      matchCase
    );
    updateActiveTab((t) => ({ ...t, content: nextText }));
  };

  const handleInsertTimeDate = () => {
    setOpenMenu(null);
    const el = textareaRef.current;
    const start = el ? el.selectionStart : effectiveActiveTab.content.length;
    const end = el ? el.selectionEnd : start;
    const stamp = formatNotepadTimestamp();
    const nextContent =
      effectiveActiveTab.content.slice(0, start) +
      stamp +
      effectiveActiveTab.content.slice(end);
    const nextPos = start + stamp.length;
    updateActiveTab((t) => ({ ...t, content: nextContent, cursorPos: nextPos }));
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const handleGoToLineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gotoDialog) return;
    const lineNum = parseInt(gotoDialog.lineInput, 10) || 1;
    const offset = getLineStartOffset(effectiveActiveTab.content, lineNum);
    updateActiveTab((t) => ({ ...t, cursorPos: offset }));
    setGotoDialog(null);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(offset, offset);
      }
    }, 0);
  };

  const handleEditorShortcut = (e: React.KeyboardEvent) => {
    if (typeof e.key !== 'string') return;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      setSaveAsDialog({
        folderId: 'desktop',
        name: effectiveActiveTab.fileName || 'Untitled.txt',
      });
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSave();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      handleNewTab();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      setOpenDialog({ folderId: 'desktop' });
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w') {
      e.preventDefault();
      handleCloseTab(effectiveActiveTab.id);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setFindOpen(true);
      setReplaceExpanded(false);
      setTimeout(() => findInputRef.current?.focus(), 0);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      setFindOpen(true);
      setReplaceExpanded(true);
      setTimeout(() => findInputRef.current?.focus(), 0);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      setGotoDialog({ lineInput: String(cursor.line) });
    } else if (e.key === 'F5') {
      e.preventDefault();
      handleInsertTimeDate();
    } else if (e.key === 'F3' && findOpen && matches.length > 0) {
      e.preventDefault();
      if (e.shiftKey) handleFindPrev();
      else handleFindNext();
    } else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
      e.preventDefault();
      setZoom((z) => clampNotepadZoom(z + 10));
    } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
      e.preventDefault();
      setZoom((z) => clampNotepadZoom(z - 10));
    } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
      e.preventDefault();
      setZoom(100);
    }
  };

  const syncCursor = () => {
    const pos = textareaRef.current?.selectionStart ?? 0;
    updateActiveTab((t) => (t.cursorPos === pos ? t : { ...t, cursorPos: pos }));
  };

  const cursor = computeCursorLineCol(effectiveActiveTab.content, effectiveActiveTab.cursorPos);
  const charsCount = effectiveActiveTab.content.length;
  const computedFontSize = Math.round((fontSizePx * zoom) / 100);

  const chromeBg = isDark ? 'bg-transparent text-neutral-100' : 'bg-transparent text-neutral-900';
  const menuStripBg = isDark ? 'bg-[#2c2c2c] text-neutral-100' : 'bg-[#f9f9f9] text-neutral-900';
  const canvasBg = isDark ? 'bg-[#272727] text-neutral-100' : 'bg-[#ffffff] text-neutral-900';
  const statusBarBg = isDark ? 'bg-[#202020]/90 text-neutral-400' : 'bg-[#f3f3f3]/92 text-neutral-600';
  const menuPanelBg = isDark
    ? 'bg-[#2c2c2c] border-white/[0.12] text-neutral-100'
    : 'bg-[#fcfcfc] border-black/[0.1] text-neutral-800';
  const borderCol = isDark ? 'border-white/[0.08]' : 'border-black/[0.075]';

  const vfsQuickFolders = [
    { id: 'desktop', name: 'Desktop' },
    { id: 'documents', name: 'Documents' },
    { id: 'downloads', name: 'Downloads' },
    { id: 'pictures', name: 'Pictures' },
    { id: 'onedrive', name: 'OneDrive' },
    { id: 'windows-dir', name: 'Windows' },
  ];

  return (
    <div
      data-testid="win11-notepad-app"
      onKeyDown={handleEditorShortcut}
      className={`flex flex-col h-full w-full select-none text-xs font-sans relative ${chromeBg}`}
    >
      {/* Windows 11 24H2 Integrated Mica-Alt Titlebar + Curved Tab Strip */}
      <div
        data-testid="notepad-tab-strip"
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className={`flex items-end pl-2.5 pr-[144px] pt-1.5 gap-1 relative win11-mica-alt h-[38px] shrink-0`}
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-black/[0.06] dark:bg-white/[0.06]" />
        <div className="flex items-center pb-1.5 pr-1 shrink-0 pointer-events-none">
          {renderAppIcon('notepad', 15)}
        </div>
        <div className="flex items-end gap-1 px-2 overflow-x-auto no-scrollbar max-w-[calc(100%-56px)]">
          {tabs.map((tab) => {
            const isCurrent = tab.id === effectiveActiveTab.id;
            const isDirty = tab.content !== tab.savedContent;
            return (
              <div
                key={tab.id}
                data-notepad-tab={tab.id}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={() => {
                  setActiveTabId(tab.id);
                  setTimeout(() => textareaRef.current?.focus(), 0);
                }}
                className={`group relative flex items-center gap-2 pl-3 pr-1.5 h-[30px] min-w-[130px] max-w-[200px] rounded-t-[8px] text-xs cursor-pointer shrink-0 transition-colors duration-75 ${
                  isCurrent
                    ? `${menuStripBg} font-medium z-10 shadow-[0_-1px_3px_rgba(0,0,0,0.04)]`
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] mb-1 h-[26px] rounded-[6px]'
                }`}
              >
                {isCurrent && (
                  <>
                    <svg
                      width="7"
                      height="7"
                      viewBox="0 0 7 7"
                      className="pointer-events-none absolute -left-[7px] bottom-0"
                      aria-hidden="true"
                    >
                      <path d="M7 0V7H0C3.87 7 7 3.87 7 0Z" fill={isDark ? '#2c2c2c' : '#f9f9f9'} />
                    </svg>
                    <svg
                      width="7"
                      height="7"
                      viewBox="0 0 7 7"
                      className="pointer-events-none absolute -right-[7px] bottom-0"
                      aria-hidden="true"
                    >
                      <path d="M0 0V7H7C3.13 7 0 3.87 0 0Z" fill={isDark ? '#2c2c2c' : '#f9f9f9'} />
                    </svg>
                  </>
                )}
                <span className="truncate flex-1">{tab.fileName}</span>
                {isDirty && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    title="Unsaved changes"
                  />
                )}
                <button
                  type="button"
                  aria-label={`Close ${tab.fileName}`}
                  onClick={(e) => handleCloseTab(tab.id, e)}
                  className="p-0.5 rounded-[4px] opacity-60 group-hover:opacity-100 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] cursor-pointer"
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="notepad-new-tab-btn"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={handleNewTab}
          aria-label="Add new tab"
          title="New tab (Ctrl+N)"
          className="mb-1 p-1.5 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
        >
          <Plus size={13} />
        </button>
      </div>

      {/* Classic Windows 11 File | Edit | View Menu Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex items-center justify-between px-2 py-1 border-b ${borderCol} ${menuStripBg} relative z-30`}
      >
        <div className="flex items-center gap-0.5">
          {/* File Menu */}
          <div className="relative">
            <button
              type="button"
              data-testid="notepad-menu-file"
              onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              className={`px-2.5 py-1 rounded-[4px] text-xs cursor-pointer ${
                openMenu === 'file' ? 'bg-black/[0.07] dark:bg-white/[0.1]' : 'win11-menu-item'
              }`}
            >
              File
            </button>
            {openMenu === 'file' && (
              <div
                className={`absolute left-0 top-8 w-56 p-1 rounded-[8px] border win11-context-surface shadow-2xl flex flex-col gap-0.5 win11-menu-pop ${menuPanelBg}`}
              >
                <button
                  type="button"
                  onClick={handleNewTab}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>New tab</span>
                  <span className="text-[10px] opacity-55">Ctrl+N</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setOpenDialog({ folderId: 'desktop' });
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Open...</span>
                  <span className="text-[10px] opacity-55">Ctrl+O</span>
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Save</span>
                  <span className="text-[10px] opacity-55">Ctrl+S</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setSaveAsDialog({
                      folderId: 'desktop',
                      name: effectiveActiveTab.fileName || 'Untitled.txt',
                    });
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Save as...</span>
                  <span className="text-[10px] opacity-55">Ctrl+Shift+S</span>
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    handleCloseTab(effectiveActiveTab.id);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Close tab</span>
                  <span className="text-[10px] opacity-55">Ctrl+W</span>
                </button>
              </div>
            )}
          </div>

          {/* Edit Menu */}
          <div className="relative">
            <button
              type="button"
              data-testid="notepad-menu-edit"
              onClick={() => setOpenMenu((m) => (m === 'edit' ? null : 'edit'))}
              className={`px-2.5 py-1 rounded-[4px] text-xs cursor-pointer ${
                openMenu === 'edit' ? 'bg-black/[0.07] dark:bg-white/[0.1]' : 'win11-menu-item'
              }`}
            >
              Edit
            </button>
            {openMenu === 'edit' && (
              <div
                className={`absolute left-0 top-8 w-56 p-1 rounded-[8px] border win11-context-surface shadow-2xl flex flex-col gap-0.5 win11-menu-pop ${menuPanelBg}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    textareaRef.current?.focus();
                    document.execCommand('undo');
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Undo</span>
                  <span className="text-[10px] opacity-55">Ctrl+Z</span>
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setFindOpen(true);
                    setReplaceExpanded(false);
                    setTimeout(() => findInputRef.current?.focus(), 0);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Find</span>
                  <span className="text-[10px] opacity-55">Ctrl+F</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setFindOpen(true);
                    setReplaceExpanded(true);
                    setTimeout(() => findInputRef.current?.focus(), 0);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Replace</span>
                  <span className="text-[10px] opacity-55">Ctrl+H</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setGotoDialog({ lineInput: String(cursor.line) });
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Go to</span>
                  <span className="text-[10px] opacity-55">Ctrl+G</span>
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    textareaRef.current?.select();
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Select all</span>
                  <span className="text-[10px] opacity-55">Ctrl+A</span>
                </button>
                <button
                  type="button"
                  onClick={handleInsertTimeDate}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Time/Date</span>
                  <span className="text-[10px] opacity-55">F5</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setFontDialogOpen(true);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Font</span>
                </button>
              </div>
            )}
          </div>

          {/* View Menu */}
          <div className="relative">
            <button
              type="button"
              data-testid="notepad-menu-view"
              onClick={() => setOpenMenu((m) => (m === 'view' ? null : 'view'))}
              className={`px-2.5 py-1 rounded-[4px] text-xs cursor-pointer ${
                openMenu === 'view' ? 'bg-black/[0.07] dark:bg-white/[0.1]' : 'win11-menu-item'
              }`}
            >
              View
            </button>
            {openMenu === 'view' && (
              <div
                className={`absolute left-0 top-8 w-56 p-1 rounded-[8px] border win11-context-surface shadow-2xl flex flex-col gap-0.5 win11-menu-pop ${menuPanelBg}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setZoom((z) => clampNotepadZoom(z + 10));
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Zoom in</span>
                  <span className="text-[10px] opacity-55">Ctrl+Plus</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom((z) => clampNotepadZoom(z - 10));
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Zoom out</span>
                  <span className="text-[10px] opacity-55">Ctrl+Minus</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(100);
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Restore default zoom</span>
                  <span className="text-[10px] opacity-55">Ctrl+0</span>
                </button>
                <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setShowStatusBar((s) => !s);
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Status bar</span>
                  {showStatusBar && <Check size={13} style={{ color: 'var(--win-accent)' }} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWordWrap((w) => !w);
                    setOpenMenu(null);
                  }}
                  className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
                >
                  <span>Word wrap</span>
                  {wordWrap && <Check size={13} style={{ color: 'var(--win-accent)' }} />}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {savedNotice && (
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium px-1.5 whitespace-nowrap">
              {savedNotice}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setFindOpen((v) => !v);
              setTimeout(() => findInputRef.current?.focus(), 0);
            }}
            className="flex items-center gap-1 px-2 py-1 rounded-[4px] win11-menu-item text-[11px] opacity-80 cursor-pointer"
            title="Find (Ctrl+F)"
          >
            <Search size={12} />
            <span>Find</span>
          </button>
          <button
            type="button"
            onClick={() => setFontDialogOpen(true)}
            className="p-1.5 rounded-[4px] win11-menu-item opacity-75 hover:opacity-100 cursor-pointer"
            title="Font settings"
            aria-label="Font settings"
          >
            <Settings size={13} />
          </button>
        </div>
      </div>

      {/* Floating Windows 11 Fluent Find & Replace Bar */}
      {findOpen && (
        <div
          data-testid="notepad-find-bar"
          className={`absolute top-[78px] right-4 z-20 w-[356px] max-w-[calc(100%-32px)] rounded-[8px] border win11-acrylic shadow-xl p-2 flex flex-col gap-1.5 win11-menu-pop ${menuPanelBg}`}
        >
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => setReplaceExpanded((r) => !r)}
              aria-label="Toggle Replace"
              className="p-1 rounded-[4px] win11-menu-item cursor-pointer shrink-0"
              title="Toggle Replace"
            >
              {replaceExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
            <input
              ref={findInputRef}
              data-testid="notepad-find-input"
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setActiveMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.shiftKey) handleFindPrev();
                  else handleFindNext();
                } else if (e.key === 'Escape') {
                  setFindOpen(false);
                }
              }}
              placeholder="Find"
              className="flex-1 min-w-0 px-2 py-1 text-xs rounded-[4px] border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#1e1e1e] outline-none win11-input-focus"
            />
            <span className="text-[10px] tabular-nums opacity-65 px-1 shrink-0 text-center">
              {findQuery ? (matches.length > 0 ? `${Math.min(activeMatchIdx + 1, matches.length)}/${matches.length}` : '0/0') : ''}
            </span>
            <button
              type="button"
              onClick={() => setMatchCase((c) => !c)}
              className={`px-1.5 py-0.5 rounded-[4px] text-[10px] font-semibold border cursor-pointer shrink-0 ${
                matchCase
                  ? 'border-[var(--win-accent)] text-[var(--win-accent)] bg-blue-500/10'
                  : 'border-transparent win11-menu-item'
              }`}
              title="Match case"
            >
              Aa
            </button>
            <button
              type="button"
              onClick={handleFindPrev}
              disabled={matches.length === 0}
              className="p-1 rounded-[4px] win11-menu-item disabled:opacity-35 cursor-pointer shrink-0"
              title="Previous match"
            >
              <ChevronUp size={13} />
            </button>
            <button
              type="button"
              onClick={handleFindNext}
              disabled={matches.length === 0}
              className="p-1 rounded-[4px] win11-menu-item disabled:opacity-35 cursor-pointer shrink-0"
              title="Next match (Enter / F3)"
            >
              <ChevronDown size={13} />
            </button>
            <button
              type="button"
              onClick={() => setFindOpen(false)}
              className="p-1 rounded-[4px] win11-menu-item cursor-pointer shrink-0"
              title="Close (Esc)"
            >
              <X size={13} />
            </button>
          </div>

          {replaceExpanded && (
            <div className="flex items-center gap-1 pl-6 min-w-0">
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder="Replace"
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded-[4px] border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#1e1e1e] outline-none win11-input-focus"
              />
              <button
                type="button"
                onClick={handleReplaceSingle}
                disabled={matches.length === 0}
                className="px-2 py-1 rounded-[4px] win11-control text-[11px] disabled:opacity-40 cursor-pointer"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={handleReplaceAll}
                disabled={matches.length === 0}
                className="px-2 py-1 rounded-[4px] win11-control text-[11px] disabled:opacity-40 cursor-pointer"
              >
                All
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Editor Canvas (Authentic Windows 11 24H2 Elevated White / Charcoal Sheet) */}
      <div className={`flex-1 p-4 overflow-auto ${canvasBg}`}>
        <textarea
          ref={textareaRef}
          data-testid="notepad-editor"
          value={effectiveActiveTab.content}
          onChange={(e) => {
            const val = e.target.value;
            const pos = e.target.selectionStart ?? val.length;
            updateActiveTab((t) => ({ ...t, content: val, cursorPos: pos }));
          }}
          onSelect={syncCursor}
          onKeyUp={syncCursor}
          onClick={syncCursor}
          placeholder="Start typing..."
          style={{
            fontFamily: FONT_FAMILIES[fontIdx]?.css,
            fontSize: `${computedFontSize}px`,
          }}
          className={`w-full h-full bg-transparent border-none outline-none resize-none leading-[1.6] select-text ${
            wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
          } ${isDark ? 'text-neutral-100 placeholder:text-neutral-500' : 'text-neutral-900 placeholder:text-neutral-400'}`}
        />
      </div>

      {/* Authentic Windows 11 24H2 Notepad Bottom Status Bar */}
      {showStatusBar && (
        <div
          data-testid="notepad-status-bar"
          className={`flex items-center justify-between px-4 h-[28px] border-t ${borderCol} text-[11px] ${statusBarBg} shrink-0`}
        >
          <div className="flex items-center gap-3">
            <span className="tabular-nums">Ln {cursor.line}, Col {cursor.col}</span>
            <span className="w-px h-3 bg-black/[0.12] dark:bg-white/[0.12]" />
            <span className="tabular-nums">{charsCount} character{charsCount === 1 ? '' : 's'}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="tabular-nums">{zoom}%</span>
            <span className="w-px h-3 bg-black/[0.12] dark:bg-white/[0.12]" />
            <span>Windows (CRLF)</span>
            <span className="w-px h-3 bg-black/[0.12] dark:bg-white/[0.12]" />
            <span>UTF-8</span>
          </div>
        </div>
      )}

      {/* Open File Dialog (Browse VFS) */}
      {openDialog && (
        <div
          onClick={() => setOpenDialog(null)}
          className="absolute inset-0 bg-black/30 z-40 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-[440px] max-w-full rounded-[8px] border win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop ${menuPanelBg}`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-black/[0.08] dark:border-white/[0.08]">
              <span className="font-semibold text-xs">Open</span>
              <button type="button" onClick={() => setOpenDialog(null)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>
            <div className="flex gap-3 h-52">
              <div className="w-32 border-r border-black/[0.08] dark:border-white/[0.08] pr-2 flex flex-col gap-0.5">
                {vfsQuickFolders.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOpenDialog({ folderId: f.id })}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-[4px] text-left cursor-pointer ${
                      openDialog.folderId === f.id ? 'bg-blue-500/15 text-blue-500 font-medium' : 'win11-menu-item'
                    }`}
                  >
                    <Folder size={13} className="text-amber-500 shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto flex flex-col gap-0.5">
                {fs
                  .getChildren(openDialog.folderId)
                  .filter((item) => item.type === 'file')
                  .map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => handleOpenVfsFile(file)}
                      className="flex items-center gap-2 px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                    >
                      <FileText size={14} className="text-blue-500 shrink-0" />
                      <span className="truncate flex-1">{file.name}</span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Save As Dialog */}
      {saveAsDialog && (
        <div
          onClick={() => setSaveAsDialog(null)}
          className="absolute inset-0 bg-black/30 z-40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmSaveAs}
            onClick={(e) => e.stopPropagation()}
            className={`w-96 rounded-[8px] border win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop ${menuPanelBg}`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-black/[0.08] dark:border-white/[0.08]">
              <span className="font-semibold text-xs">Save as</span>
              <button type="button" onClick={() => setSaveAsDialog(null)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] opacity-75">Location:</span>
              <select
                value={saveAsDialog.folderId}
                onChange={(e) => setSaveAsDialog({ ...saveAsDialog, folderId: e.target.value })}
                className="px-2 py-1.5 rounded-[4px] border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#1e1e1e] text-xs outline-none"
              >
                {vfsQuickFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {fs.getPath(f.id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] opacity-75">File name:</span>
              <input
                type="text"
                autoFocus
                value={saveAsDialog.name}
                onChange={(e) => setSaveAsDialog({ ...saveAsDialog, name: e.target.value })}
                className="px-2.5 py-1.5 rounded-[4px] border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#1e1e1e] text-xs outline-none win11-input-focus"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <button
                type="submit"
                className="px-4 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--win-accent)' }}
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setSaveAsDialog(null)}
                className="px-4 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Go To Line Dialog (Ctrl+G) */}
      {gotoDialog && (
        <div
          onClick={() => setGotoDialog(null)}
          className="absolute inset-0 bg-black/30 z-40 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleGoToLineSubmit}
            onClick={(e) => e.stopPropagation()}
            className={`w-72 rounded-[8px] border win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop ${menuPanelBg}`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs">Go to line</span>
              <button type="button" onClick={() => setGotoDialog(null)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] opacity-75">Line number:</span>
              <input
                type="number"
                min={1}
                autoFocus
                value={gotoDialog.lineInput}
                onChange={(e) => setGotoDialog({ lineInput: e.target.value })}
                className="px-2.5 py-1.5 rounded-[4px] border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#1e1e1e] text-xs outline-none win11-input-focus"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="px-4 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--win-accent)' }}
              >
                Go to
              </button>
              <button
                type="button"
                onClick={() => setGotoDialog(null)}
                className="px-4 py-1 win11-control text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Font Settings Dialog */}
      {fontDialogOpen && (
        <div
          onClick={() => setFontDialogOpen(false)}
          className="absolute inset-0 bg-black/30 z-40 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-80 rounded-[8px] border win11-acrylic shadow-2xl p-4 flex flex-col gap-3 win11-menu-pop ${menuPanelBg}`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-black/[0.08] dark:border-white/[0.08]">
              <span className="font-semibold text-xs">Font</span>
              <button type="button" onClick={() => setFontDialogOpen(false)} className="p-1 win11-menu-item cursor-pointer">
                <X size={13} />
              </button>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] opacity-75">Family:</span>
              <select
                value={fontIdx}
                onChange={(e) => setFontIdx(Number(e.target.value))}
                className="px-2 py-1.5 rounded-[4px] border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#1e1e1e] text-xs outline-none"
              >
                {FONT_FAMILIES.map((f, idx) => (
                  <option key={f.label} value={idx}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] opacity-75">Size: {fontSizePx}px</span>
              <input
                type="range"
                min={11}
                max={24}
                value={fontSizePx}
                onChange={(e) => setFontSizePx(Number(e.target.value))}
                className="accent-[var(--win-accent)]"
              />
            </label>
            <div className="flex justify-end pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setFontDialogOpen(false)}
                className="px-4 py-1 text-white rounded-[4px] text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--win-accent)' }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
