/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Clipboard, Pin, Trash2, Smile, Copy, Check, X, Search, Hash } from 'lucide-react';
import { ClipboardItem } from '../utils/win11Features';
import {
  EMOJI_CATALOG,
  KAOMOJI_CATALOG,
  SYMBOLS_CATALOG,
  filterPickerCatalog,
  recordRecentPickerValue,
} from '../utils/win11EmojiCatalog';

export type PickerPanelTab = 'clipboard' | 'emoji' | 'kaomoji' | 'symbols';

interface ClipboardFlyoutProps {
  isOpen: boolean;
  initialTab?: PickerPanelTab;
  onClose: () => void;
  items: ClipboardItem[];
  onCopyItem: (text: string) => void;
  onTogglePin: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onClearUnpinned: () => void;
  isDark?: boolean;
}

const RECENT_PICKER_STORAGE_KEY = 'win11_recent_picker_items_v1';

export const ClipboardFlyout: React.FC<ClipboardFlyoutProps> = ({
  isOpen,
  initialTab = 'clipboard',
  onClose,
  items,
  onCopyItem,
  onTogglePin,
  onDeleteItem,
  onClearUnpinned,
  isDark = false,
}) => {
  const [activeTab, setActiveTab] = useState<PickerPanelTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [recentValues, setRecentValues] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_PICKER_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {}
    return ['✨', '🔥', '🚀', '😀', '👍', '❤️', '🎉', '💡'];
  });

  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setSearchQuery('');
      setSelectedCategory('all');
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    setSelectedCategory('all');
  }, [activeTab]);

  const activeCatalog = useMemo(() => {
    if (activeTab === 'emoji') return EMOJI_CATALOG;
    if (activeTab === 'kaomoji') return KAOMOJI_CATALOG;
    if (activeTab === 'symbols') return SYMBOLS_CATALOG;
    return [];
  }, [activeTab]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeCatalog) set.add(item.category);
    return ['all', ...Array.from(set)];
  }, [activeCatalog]);

  const filteredEntries = useMemo(
    () => filterPickerCatalog(activeCatalog, searchQuery, selectedCategory),
    [activeCatalog, searchQuery, selectedCategory]
  );

  if (!isOpen) return null;

  const micaBg = isDark
    ? 'bg-[#242424] border-[#383838] text-neutral-100 shadow-[0_24px_56px_-10px_rgba(0,0,0,0.78)]'
    : 'bg-[#f3f3f3] border-[#dcdcdc] text-neutral-900 shadow-[0_24px_56px_-10px_rgba(0,0,0,0.24)]';

  const handleCopy = (id: string, text: string, trackRecent = false) => {
    onCopyItem(text);
    setCopiedId(id);
    if (trackRecent) {
      setRecentValues((prev) => {
        const next = recordRecentPickerValue(prev, text, 16);
        try {
          localStorage.setItem(RECENT_PICKER_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    }
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => {
      copiedTimerRef.current = null;
      setCopiedId(null);
    }, 900);
  };

  return (
    <div
      data-flyout="true"
      data-clipboard-flyout="true"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ bottom: 'var(--win-flyout-bottom, 56px)' }}
      className={`fixed right-3 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 w-[372px] max-w-[94vw] rounded-[8px] border z-50 flex flex-col overflow-hidden win11-flyout-bottom ${micaBg}`}
    >
      {/* Windows 11 Win+. / Win+V Tab Header */}
      <div className="flex items-center justify-between px-2.5 pt-2.5 pb-2 border-b border-black/[0.06] dark:border-white/[0.07] gap-1">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            data-picker-tab="clipboard"
            onClick={() => setActiveTab('clipboard')}
            className={`flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-medium transition-colors duration-75 cursor-pointer shrink-0 ${
              activeTab === 'clipboard'
                ? 'bg-white dark:bg-[#333333] border border-[#e2e2e2] dark:border-[#444444] shadow-2xs text-neutral-900 dark:text-white'
                : 'win11-menu-item text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Clipboard size={12} />
            <span>Clipboard</span>
          </button>
          <button
            type="button"
            data-picker-tab="emoji"
            onClick={() => setActiveTab('emoji')}
            className={`flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-medium transition-colors duration-75 cursor-pointer shrink-0 ${
              activeTab === 'emoji'
                ? 'bg-white dark:bg-[#333333] border border-[#e2e2e2] dark:border-[#444444] shadow-2xs text-neutral-900 dark:text-white'
                : 'win11-menu-item text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Smile size={12} />
            <span>Emoji</span>
          </button>
          <button
            type="button"
            data-picker-tab="kaomoji"
            onClick={() => setActiveTab('kaomoji')}
            className={`flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-medium transition-colors duration-75 cursor-pointer shrink-0 ${
              activeTab === 'kaomoji'
                ? 'bg-white dark:bg-[#333333] border border-[#e2e2e2] dark:border-[#444444] shadow-2xs text-neutral-900 dark:text-white'
                : 'win11-menu-item text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <span>;-)</span>
            <span>Kaomoji</span>
          </button>
          <button
            type="button"
            data-picker-tab="symbols"
            onClick={() => setActiveTab('symbols')}
            className={`flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-medium transition-colors duration-75 cursor-pointer shrink-0 ${
              activeTab === 'symbols'
                ? 'bg-white dark:bg-[#333333] border border-[#e2e2e2] dark:border-[#444444] shadow-2xs text-neutral-900 dark:text-white'
                : 'win11-menu-item text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Hash size={12} />
            <span>Symbols</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTab === 'clipboard' && items.some((i) => !i.pinned) && (
            <button
              type="button"
              onClick={onClearUnpinned}
              className="px-2 py-1 text-[10px] win11-control text-neutral-700 dark:text-neutral-200 cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Clipboard"
            className="p-1 win11-menu-item cursor-pointer text-neutral-500"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Body */}
      {activeTab === 'clipboard' ? (
        <div className="p-2.5 max-h-[340px] overflow-y-auto flex flex-col gap-1.5">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
              <Clipboard size={24} className="mx-auto mb-2 opacity-45" />
              <p className="font-medium">Your clipboard is empty</p>
              <p className="text-[11px] opacity-75 mt-1">Copy text anywhere or press Ctrl+C to save clips</p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                onClick={() => handleCopy(item.id, item.text)}
                className="group p-2.5 rounded-[6px] border border-[#e5e5e5] dark:border-[#3a3a3a] bg-white dark:bg-[#2b2b2b] hover:bg-[#fafafa] dark:hover:bg-[#323232] hover:border-[#d0d0d0] dark:hover:border-[#4c4c4c] transition-[background-color,border-color] duration-75 cursor-pointer flex items-start justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-snug line-clamp-3 break-words text-neutral-800 dark:text-neutral-100">
                    {item.text}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-neutral-400">
                    <span>{item.timestamp}</span>
                    {copiedId === item.id && (
                      <span className="flex items-center gap-0.5 font-medium" style={{ color: 'var(--win-accent)' }}>
                        <Check size={10} /> Copied
                      </span>
                    )}
                  </div>
                </div>
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? 'Unpin' : 'Pin item'}
                    className={`p-1 rounded-[4px] win11-menu-item cursor-pointer ${
                      item.pinned ? 'text-blue-500' : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                    }`}
                  >
                    <Pin size={12} className={item.pinned ? 'fill-current' : ''} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.id, item.text)}
                    title="Copy"
                    className="p-1 rounded-[4px] win11-menu-item text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    title="Delete clip"
                    className="p-1 rounded-[4px] win11-menu-item text-neutral-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="flex flex-col max-h-[340px]">
          {/* Search + Category Pills */}
          <div className="px-3 pt-2.5 pb-1.5 flex flex-col gap-2 border-b border-black/[0.05] dark:border-white/[0.06]">
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-2 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${activeTab}...`}
                className="w-full pl-7 pr-2.5 py-1 text-xs rounded-[4px] bg-white dark:bg-[#1f1f1f] border border-[#d6d6d6] dark:border-[#454545] outline-none win11-input-focus text-neutral-800 dark:text-neutral-100"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2 py-0.5 rounded-[4px] text-[10px] font-medium capitalize cursor-pointer whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? 'text-white shadow-2xs'
                      : 'win11-menu-item text-neutral-600 dark:text-neutral-300'
                  }`}
                  style={selectedCategory === cat ? { backgroundColor: 'var(--win-accent)' } : undefined}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="p-2.5 overflow-y-auto flex-1 flex flex-col gap-2.5">
            {activeTab === 'emoji' && !searchQuery.trim() && selectedCategory === 'all' && recentValues.length > 0 && (
              <div>
                <div className="text-[10px] font-semibold text-neutral-400 px-1 mb-1">Most recently used</div>
                <div className="grid grid-cols-8 gap-1">
                  {recentValues.slice(0, 8).map((val) => (
                    <button
                      key={`recent-${val}`}
                      type="button"
                      onClick={() => handleCopy(`recent-${val}`, val, true)}
                      className="h-8 rounded-[4px] win11-tile-hover flex items-center justify-center text-base cursor-pointer active:scale-90 transition-transform duration-75"
                      title={`Insert ${val}`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {filteredEntries.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-400">No matching {activeTab}</div>
            ) : activeTab === 'kaomoji' ? (
              <div className="grid grid-cols-2 gap-1.5">
                {filteredEntries.map((entry) => (
                  <button
                    key={entry.label}
                    type="button"
                    onClick={() => handleCopy(entry.label, entry.value, true)}
                    className="px-2 py-1.5 rounded-[4px] win11-tile-hover text-xs font-medium truncate text-center cursor-pointer active:scale-95 transition-transform duration-75"
                    title={entry.label}
                  >
                    {entry.value}
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-8 gap-1">
                {filteredEntries.map((entry) => (
                  <button
                    key={`${entry.category}-${entry.label}`}
                    type="button"
                    onClick={() => handleCopy(entry.label, entry.value, true)}
                    className="h-9 rounded-[4px] win11-tile-hover flex items-center justify-center text-lg cursor-pointer active:scale-90 transition-transform duration-75"
                    title={entry.label}
                  >
                    {entry.value}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="px-3 py-1.5 border-t border-black/[0.05] dark:border-white/[0.06] text-[10px] text-neutral-400 flex items-center justify-between bg-black/[0.02] dark:bg-white/[0.02]">
        <span>Win+. for Emoji · Win+V for Clipboard</span>
        <span>{activeTab === 'clipboard' ? `${items.length} clips` : `${filteredEntries.length} items`}</span>
      </div>
    </div>
  );
};
