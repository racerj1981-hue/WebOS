/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Command,
  X,
  Plus,
  Crown,
  Lock,
  Layers,
  ShieldCheck,
  Gauge,
  Moon,
  Terminal,
  Columns2,
  Trash2,
  FolderOpen,
  Camera,
  Sparkles,
  Volume2,
  VolumeX,
  Pin,
  FileText,
  Save,
  Monitor,
  SlidersHorizontal,
} from 'lucide-react';
import type { BrowserTabState } from '../../../utils/browserNavigation';
import {
  MEDIA_SPEED_PRESETS,
  WORKSPACE_COLOR_PRESETS,
  filterCommandPaletteItems,
  type ChromeCommandItem,
  type ChromePageNote,
  type ChromeWorkspace,
} from '../../../utils/chromePowerSuite';

// ============================================================================
// 1. Chrome Command Palette (Ctrl+K Quick Switcher & Power Actions)
// ============================================================================

export const ChromeCommandPalette: React.FC<{
  isOpen: boolean;
  isDark: boolean;
  isPro: boolean;
  items: ChromeCommandItem[];
  onSelect: (item: ChromeCommandItem) => void;
  onClose: () => void;
}> = ({ isOpen, isDark, isPro, items, onSelect, onClose }) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = filterCommandPaletteItems(items, query).slice(0, 14);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((idx) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((idx) =>
        filtered.length > 0 ? (idx - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[selectedIdx]) {
      e.preventDefault();
      onSelect(filtered[selectedIdx]);
      onClose();
    }
  };

  return (
    <div
      data-testid="chrome-command-palette"
      role="dialog"
      aria-label="Chrome Command Palette"
      onClick={onClose}
      className="absolute inset-0 z-[150] bg-black/40 backdrop-blur-[1px] flex items-start justify-center pt-16 px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col win11-menu-pop ${
          isDark
            ? 'bg-[#292a2d] border-white/12 text-neutral-100'
            : 'bg-white border-black/12 text-neutral-900'
        }`}
      >
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-black/[0.08] dark:border-white/[0.08]">
          <Command size={15} className="text-[#1a73e8] shrink-0" />
          <input
            ref={inputRef}
            data-testid="chrome-command-palette-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search tabs, bookmarks, workspaces, or Chrome commands…"
            className="flex-1 bg-transparent text-xs outline-none"
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.1] opacity-70">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5 flex flex-col gap-0.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs opacity-60">
              No matching tabs or Chrome actions for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`chrome-cmd-${item.id}`}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                    active
                      ? isDark
                        ? 'bg-[#8ab4f8]/20 text-white'
                        : 'bg-[#d3e3fd] text-[#041e49]'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium truncate">{item.label}</span>
                      {item.proOnly && !isPro && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-semibold">
                          <Crown size={9} />
                          PRO
                        </span>
                      )}
                    </div>
                    {item.subtitle && (
                      <div className="text-[10.5px] opacity-65 truncate">{item.subtitle}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9.5px] uppercase tracking-wider opacity-55">
                      {item.category}
                    </span>
                    {item.shortcut && (
                      <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.1] opacity-75">
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. Vertical Tabs & Workspaces Sidebar
// ============================================================================

export const ChromeVerticalTabsSidebar: React.FC<{
  isDark: boolean;
  isPro: boolean;
  tabs: BrowserTabState[];
  activeTabId: string;
  workspaces: ChromeWorkspace[];
  activeWorkspaceId: string | null;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onSaveWorkspace: (name: string, colorHex: string) => void;
  onLoadWorkspace: (workspace: ChromeWorkspace) => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  onRequirePro: () => void;
  onCollapse: () => void;
}> = ({
  isDark,
  isPro,
  tabs,
  activeTabId,
  workspaces,
  activeWorkspaceId,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onSaveWorkspace,
  onLoadWorkspace,
  onDeleteWorkspace,
  onRequirePro,
  onCollapse,
}) => {
  const [creatingWs, setCreatingWs] = useState(false);
  const [wsName, setWsName] = useState('');
  const [wsColor, setWsColor] = useState(WORKSPACE_COLOR_PRESETS[0]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    if (!isPro && workspaces.length >= 1) {
      onRequirePro();
      return;
    }
    onSaveWorkspace(wsName.trim(), wsColor);
    setWsName('');
    setCreatingWs(false);
  };

  return (
    <aside
      data-testid="chrome-vertical-tabs-sidebar"
      className={`w-56 shrink-0 border-r flex flex-col select-none ${
        isDark
          ? 'bg-[#202124] border-white/[0.08] text-neutral-100'
          : 'bg-[#f1f3f4] border-black/[0.08] text-neutral-800'
      }`}
    >
      {/* Workspaces Header */}
      <div className="px-2.5 py-2 border-b border-black/[0.08] dark:border-white/[0.08] flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider opacity-70 flex items-center gap-1.5">
            <Layers size={11} className="text-[#1a73e8]" />
            Workspaces
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              data-testid="chrome-save-workspace-btn"
              onClick={() => {
                if (!isPro && workspaces.length >= 1) {
                  onRequirePro();
                  return;
                }
                setCreatingWs((v) => !v);
              }}
              title="Save current tabs as a Workspace"
              className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <Plus size={12} />
            </button>
            <button
              type="button"
              onClick={onCollapse}
              title="Switch back to horizontal tabs"
              className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
        </div>

        {creatingWs && (
          <form onSubmit={handleSave} className="flex flex-col gap-1.5 pt-1">
            <input
              type="text"
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              placeholder="Workspace name…"
              autoFocus
              className="w-full px-2 py-1 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-[#292a2d] text-[11px] outline-none focus:border-[#1a73e8]"
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                {WORKSPACE_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setWsColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-3.5 h-3.5 rounded-full cursor-pointer ${
                      wsColor === c ? 'ring-2 ring-offset-1 ring-[#1a73e8]' : 'opacity-75'
                    }`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="px-2 py-0.5 rounded-md bg-[#1a73e8] text-white text-[10px] font-medium cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        )}

        {workspaces.length > 0 && (
          <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
            {workspaces.map((ws) => (
              <div
                key={ws.id}
                className={`group flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-[11px] transition ${
                  activeWorkspaceId === ws.id
                    ? isDark
                      ? 'bg-[#8ab4f8]/20 text-[#8ab4f8] font-medium'
                      : 'bg-[#d3e3fd] text-[#041e49] font-medium'
                    : 'hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onLoadWorkspace(ws)}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: ws.colorHex }}
                  />
                  <span className="truncate">{ws.name}</span>
                  <span className="text-[9.5px] opacity-60 shrink-0">({ws.tabs.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteWorkspace(ws.id)}
                  title="Delete workspace"
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-red-500 cursor-pointer"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Vertical Tabs List */}
      <div className="flex-1 overflow-y-auto p-1.5 flex flex-col gap-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`group flex items-center gap-2 px-2 py-1.5 rounded-xl text-xs cursor-pointer transition ${
                isActive
                  ? isDark
                    ? 'bg-[#35363a] text-white font-medium shadow-2xs'
                    : 'bg-white text-neutral-900 font-medium shadow-2xs'
                  : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06] opacity-85'
              }`}
            >
              {tab.isPinned && <Pin size={10} className="text-[#1a73e8] shrink-0" />}
              <span className="truncate flex-1">{tab.title}</span>
              {(tab.isAudible || tab.isMuted) && (
                <span className="opacity-70 shrink-0">
                  {tab.isMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                </span>
              )}
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  aria-label={`Close ${tab.title}`}
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onNewTab}
          className="mt-1 flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs opacity-75 hover:opacity-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] cursor-pointer"
        >
          <Plus size={13} />
          <span>New Tab</span>
        </button>
      </div>
    </aside>
  );
};

// ============================================================================
// 3. Video Speed & Cinema Controller Popover (Works on Real YouTube!)
// ============================================================================

export const ChromeMediaSpeedPopover: React.FC<{
  isDark: boolean;
  isPro: boolean;
  playbackRate: number;
  cinemaDimmer: boolean;
  onChangeSpeed: (rate: number) => void;
  onToggleCinema: () => void;
  onRequirePro: () => void;
  onClose: () => void;
}> = ({
  isDark,
  isPro,
  playbackRate,
  cinemaDimmer,
  onChangeSpeed,
  onToggleCinema,
  onRequirePro,
  onClose,
}) => {
  return (
    <div
      data-testid="chrome-media-speed-popover"
      role="dialog"
      aria-label="Video Speed and Cinema Controller"
      onClick={(e) => e.stopPropagation()}
      className={`absolute top-9 right-0 w-72 p-3.5 rounded-2xl border shadow-2xl z-50 flex flex-col gap-3 win11-menu-pop ${
        isDark
          ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
          : 'bg-white border-neutral-200 text-neutral-800'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Gauge size={14} className="text-amber-500" />
          <span>Video Speed &amp; Cinema</span>
          {!isPro && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-bold">
              PRO
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
        >
          <X size={12} />
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] opacity-80">
          <span>Playback Speed (YouTube &amp; HTML5 Video)</span>
          <span className="font-mono font-semibold text-[#1a73e8] dark:text-[#8ab4f8]">
            {playbackRate.toFixed(2).replace(/\.00$/, '')}x
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {MEDIA_SPEED_PRESETS.map((preset) => {
            const locked = !isPro && preset !== 1;
            const active = Math.abs(playbackRate - preset) < 0.01;
            return (
              <button
                key={preset}
                type="button"
                data-testid={`chrome-speed-${preset}`}
                onClick={() => {
                  if (locked) {
                    onRequirePro();
                    return;
                  }
                  onChangeSpeed(preset);
                }}
                className={`py-1 rounded-lg text-[11px] font-medium transition cursor-pointer flex items-center justify-center gap-0.5 ${
                  active
                    ? 'bg-[#1a73e8] text-white'
                    : isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.12]'
                    : 'bg-black/[0.05] hover:bg-black/[0.1]'
                }`}
              >
                <span>{preset}x</span>
                {locked && <Lock size={9} className="opacity-65" />}
              </button>
            );
          })}
        </div>
      </div>

      <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] cursor-pointer">
        <div className="flex items-center gap-2">
          <Monitor size={13} className="text-indigo-500" />
          <div>
            <div className="text-xs font-medium flex items-center gap-1">
              <span>Cinema Dimmer</span>
              {!isPro && <Lock size={10} className="text-amber-500" />}
            </div>
            <div className="text-[10px] opacity-65">Dims browser chrome while watching</div>
          </div>
        </div>
        <input
          type="checkbox"
          checked={cinemaDimmer}
          onChange={() => {
            if (!isPro) {
              onRequirePro();
              return;
            }
            onToggleCinema();
          }}
          className="accent-[#1a73e8] w-4 h-4 cursor-pointer"
        />
      </label>
    </div>
  );
};

// ============================================================================
// 4. Chrome Live Performance & Power HUD Strip
// ============================================================================

export const ChromePerformanceHudBar: React.FC<{
  isDark: boolean;
  isPro: boolean;
  engineLabel: string;
  blockedAdsCount: number;
  adBlockerEnabled: boolean;
  tabCount: number;
  playbackRate: number;
  zoomLevel: number;
  onZoomChange: (next: number) => void;
  onToggleDevTools: () => void;
  onOpenCommandPalette: () => void;
  onCaptureSnapshot: () => void;
  onOpenProModal: () => void;
  onClose: () => void;
}> = ({
  isDark,
  isPro,
  engineLabel,
  blockedAdsCount,
  adBlockerEnabled,
  tabCount,
  playbackRate,
  zoomLevel,
  onZoomChange,
  onToggleDevTools,
  onOpenCommandPalette,
  onCaptureSnapshot,
  onOpenProModal,
  onClose,
}) => {
  return (
    <div
      data-testid="chrome-performance-hud"
      className={`h-7 px-3 border-t flex items-center justify-between gap-3 text-[10.5px] select-none shrink-0 ${
        isDark
          ? 'bg-[#202124] border-white/[0.08] text-neutral-300'
          : 'bg-[#f1f3f4] border-black/[0.08] text-neutral-700'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 overflow-hidden">
        <span className="flex items-center gap-1.5 font-medium truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span>{engineLabel}</span>
        </span>
        <span className="opacity-40">|</span>
        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
          <ShieldCheck size={11} />
          <span>{adBlockerEnabled ? `${blockedAdsCount} blocked` : 'Shield off'}</span>
        </span>
        <span className="opacity-40 hidden sm:inline">|</span>
        <span className="hidden sm:inline tabular-nums opacity-80">
          {tabCount} {tabCount === 1 ? 'tab' : 'tabs'} · Speed {playbackRate}x
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden md:flex items-center gap-1.5">
          <SlidersHorizontal size={10} className="opacity-65" />
          <input
            type="range"
            min={50}
            max={200}
            step={10}
            value={zoomLevel}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            aria-label="Page zoom"
            className="w-16 accent-[#1a73e8] cursor-pointer"
          />
          <span className="w-8 tabular-nums text-[10px] opacity-75">{zoomLevel}%</span>
        </div>

        <button
          type="button"
          onClick={onCaptureSnapshot}
          title="Save page snapshot to Downloads"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
        >
          <Camera size={11} />
          <span className="hidden sm:inline">Capture</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Command Palette (Ctrl+K)"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
        >
          <Command size={11} />
          <span className="hidden sm:inline">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={onToggleDevTools}
          title="Toggle Chrome DevTools (F12)"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
        >
          <Terminal size={11} />
          <span className="hidden sm:inline">DevTools</span>
        </button>

        <button
          type="button"
          onClick={onOpenProModal}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
            isPro
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
          }`}
        >
          <Crown size={10} />
          <span>{isPro ? 'PRO' : 'Upgrade'}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Hide Status HUD"
          className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer opacity-70"
        >
          <X size={11} />
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 5. Chrome Side Panel Page Notes / Web Clipper Tab
// ============================================================================

export const ChromePageNotesPanel: React.FC<{
  activeUrl: string;
  activeTitle: string;
  notes: ChromePageNote[];
  isDark: boolean;
  onSaveNote: (url: string, title: string, body: string) => void;
  onNavigate: (url: string, title?: string) => void;
}> = ({ activeUrl, activeTitle, notes, isDark, onSaveNote, onNavigate }) => {
  const currentNote = notes.find((n) => n.url === activeUrl);
  const [draft, setDraft] = useState(currentNote?.body || '');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setDraft(currentNote?.body || '');
  }, [activeUrl, currentNote?.body]);

  const handleSave = () => {
    onSaveNote(activeUrl, activeTitle, draft);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1500);
  };

  return (
    <div data-testid="chrome-page-notes-panel" className="flex flex-col gap-3 p-1">
      <div
        className={`p-2.5 rounded-xl border flex flex-col gap-2 ${
          isDark ? 'bg-[#202124] border-white/10' : 'bg-white border-black/10'
        }`}
      >
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="flex items-center gap-1.5 truncate">
            <FileText size={12} className="text-[#1a73e8] shrink-0" />
            <span className="truncate">Note for {activeTitle}</span>
          </span>
        </div>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={4}
          placeholder="Clip ideas, timestamps, or study notes for this page…"
          className="w-full bg-transparent text-xs outline-none resize-none leading-relaxed"
        />
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-emerald-500">
            {savedToast ? 'Saved to browser notes' : ''}
          </span>
          <button
            type="button"
            data-testid="chrome-save-note-btn"
            onClick={handleSave}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-[11px] font-medium cursor-pointer"
          >
            <Save size={11} />
            <span>Save Note</span>
          </button>
        </div>
      </div>

      {notes.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider opacity-60 px-1">
            All Clipped Pages ({notes.length})
          </div>
          {notes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onNavigate(n.url, n.title)}
              className="p-2 rounded-xl text-left border border-black/[0.06] dark:border-white/[0.08] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] cursor-pointer"
            >
              <div className="text-[11px] font-medium truncate">{n.title}</div>
              <div className="text-[10px] opacity-65 line-clamp-2 mt-0.5">{n.body}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
