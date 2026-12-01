/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Plus, Search, Pin, PinOff, Trash2, CheckSquare, Bold, Italic, ListChecks } from 'lucide-react';
import {
  STICKY_NOTE_THEMES,
  StickyNoteColorId,
  StickyNoteItem,
  filterStickyNotes,
  toggleChecklistLine,
} from '../../utils/win11AppsLogic';
import { StickyNotesIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';

interface StickyNotesAppProps {
  isDark?: boolean;
}

const STORAGE_KEY = 'win11_sticky_notes_v1';

const DEFAULT_NOTES: StickyNoteItem[] = [
  {
    id: 'sn-1',
    title: 'Welcome to Sticky Notes',
    content: '[x] Try Windows 11 Paint & Photos\n[ ] Test World Clock & Stopwatch\n[ ] Press Win+R and type winver',
    color: 'yellow',
    pinned: true,
    updatedAt: 'Today',
  },
  {
    id: 'sn-2',
    title: 'Quick Keyboard Shortcuts',
    content: 'Win + E  File Explorer\nWin + R  Run dialog\nWin + Shift + S  Snipping Tool\nWin + V  Clipboard history',
    color: 'blue',
    pinned: false,
    updatedAt: 'Today',
  },
];

// Dark mode adaptive note body surfaces (matching official Windows 11 Sticky Notes Dark Theme)
const DARK_NOTE_SURFACE: Record<StickyNoteColorId, { header: string; body: string; accentBar: string }> = {
  yellow: { header: '#524921', body: '#363222', accentBar: '#e6c949' },
  green: { header: '#264a2d', body: '#233326', accentBar: '#76d97c' },
  pink: { header: '#54263f', body: '#37232f', accentBar: '#f28ac4' },
  purple: { header: '#3f2a57', body: '#2e243a', accentBar: '#c595f5' },
  blue: { header: '#1f4259', body: '#202f3b', accentBar: '#70c4f5' },
  charcoal: { header: '#3c3c3f', body: '#2c2c2f', accentBar: '#8a8a93' },
};

export const StickyNotesApp: React.FC<StickyNotesAppProps> = ({ isDark = false }) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const [notes, setNotes] = useState<StickyNoteItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_NOTES;
  });
  const [selectedId, setSelectedId] = useState<string>(() => notes[0]?.id || '');
  const [query, setQuery] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch {}
  }, [notes]);

  const visibleNotes = filterStickyNotes(notes, query);
  const activeNote = notes.find((n) => n.id === selectedId) || visibleNotes[0] || null;

  const createNote = (color: StickyNoteColorId = 'yellow') => {
    const nowLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const next: StickyNoteItem = {
      id: `sn-${Date.now()}`,
      title: 'Untitled note',
      content: '',
      color,
      pinned: false,
      updatedAt: nowLabel,
    };
    setNotes((prev) => [next, ...prev]);
    setSelectedId(next.id);
  };

  const updateNote = (id: string, patch: Partial<StickyNoteItem>) => {
    const nowLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: nowLabel } : n))
    );
  };

  const deleteNote = (id: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id || '');
      }
      return next;
    });
  };

  const getNoteColors = (colorId: StickyNoteColorId) => {
    const base = STICKY_NOTE_THEMES[colorId] || STICKY_NOTE_THEMES.yellow;
    if (isDark) {
      const d = DARK_NOTE_SURFACE[colorId] || DARK_NOTE_SURFACE.yellow;
      return {
        headerBg: d.header,
        bodyBg: d.body,
        topBar: d.accentBar,
        textClass: 'text-neutral-100',
      };
    }
    return {
      headerBg: base.headerBg,
      bodyBg: base.bodyBg,
      topBar: base.swatch,
      textClass: base.textClass,
    };
  };

  const activeColors = activeNote ? getNoteColors(activeNote.color) : getNoteColors('yellow');

  return (
    <div
      data-testid="win11-stickynotes-app"
      className={`w-full h-full flex flex-col select-none font-sans overflow-hidden ${
        isDark ? 'bg-[#202020] text-neutral-100' : 'bg-[#f3f3f3] text-neutral-900'
      }`}
    >
      {/* 1. Authentic Windows 11 Sticky Notes Seamless Mica Titlebar */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className="h-[38px] pl-3 pr-[140px] flex items-center gap-2 shrink-0 cursor-default"
      >
        <button
          type="button"
          data-testid="sticky-new-btn"
          aria-label="New note"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={() => createNote('yellow')}
          className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.09] transition-colors cursor-pointer"
          title="New note"
        >
          <Plus size={16} strokeWidth={1.8} />
        </button>
        <StickyNotesIcon size={15} className="shrink-0" />
        <span className="text-[12px] font-normal text-neutral-800 dark:text-neutral-200">
          Sticky Notes
        </span>
      </div>

      {/* 2. Split View: Left Notes List + Right Sticky Note Surface */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Notes List */}
        <aside
          className={`w-[252px] shrink-0 border-r flex flex-col ${
            isDark ? 'bg-[#202020] border-white/[0.07]' : 'bg-[#f6f6f6] border-black/[0.07]'
          }`}
        >
          <div className="px-3 pt-1 pb-2.5">
            <div className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search..."
                aria-label="Search sticky notes"
                className={`w-full h-[32px] pl-3 pr-8 rounded-[4px] border text-[12px] outline-none win11-input-focus ${
                  isDark
                    ? 'bg-[#2b2b2b] border-white/[0.08] border-b-white/[0.22] text-neutral-100 placeholder:text-neutral-400'
                    : 'bg-white border-black/[0.08] border-b-black/[0.22] text-neutral-900 placeholder:text-neutral-500'
                }`}
              />
              <Search size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-3 flex flex-col gap-2.5">
            {visibleNotes.map((note) => {
              const colors = getNoteColors(note.color);
              const isSelected = note.id === activeNote?.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedId(note.id)}
                  style={{ backgroundColor: colors.bodyBg }}
                  className={`w-full text-left rounded-[6px] overflow-hidden border transition cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-[var(--win-accent)] border-transparent shadow-sm'
                      : isDark
                      ? 'border-white/[0.08] hover:brightness-108'
                      : 'border-black/[0.09] hover:brightness-[0.98]'
                  } ${colors.textClass}`}
                >
                  <div className="h-[3px] w-full" style={{ backgroundColor: colors.topBar }} />
                  <div className="p-3">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[12px] font-semibold truncate">{note.title || 'Untitled'}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {note.pinned && <Pin size={10} className="opacity-70" />}
                        <span className="text-[10px] opacity-60 tabular-nums">{note.updatedAt}</span>
                      </div>
                    </div>
                    <p className="text-[11px] opacity-80 line-clamp-3 mt-1.5 whitespace-pre-line leading-relaxed">
                      {note.content || 'Take a note...'}
                    </p>
                  </div>
                </button>
              );
            })}
            {visibleNotes.length === 0 && (
              <div className="py-10 text-center text-[12px] text-neutral-500">No matching notes.</div>
            )}
          </div>
        </aside>

        {/* Active Note Editor */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {activeNote ? (
            <div
              className={`flex-1 flex flex-col min-h-0 ${activeColors.textClass}`}
              style={{ backgroundColor: activeColors.bodyBg }}
            >
              {/* Colored Sticky Note Top Strip */}
              <div
                style={{ backgroundColor: activeColors.headerBg }}
                className="h-[38px] px-4 flex items-center justify-between gap-2 border-b border-black/[0.08] dark:border-white/[0.08] shrink-0"
              >
                <div className="flex items-center gap-1.5">
                  {(Object.keys(STICKY_NOTE_THEMES) as StickyNoteColorId[]).map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      aria-label={`Set note color ${STICKY_NOTE_THEMES[cid].label}`}
                      onClick={() => updateNote(activeNote.id, { color: cid })}
                      style={{ backgroundColor: STICKY_NOTE_THEMES[cid].swatch }}
                      className={`w-[18px] h-[18px] rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                        activeNote.color === cid
                          ? 'ring-2 ring-neutral-900 dark:ring-white ring-offset-1 border-transparent scale-105'
                          : 'border-black/20'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                    title={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                    onClick={() => updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                    className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    {activeNote.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete note"
                    title="Delete note"
                    onClick={() => deleteNote(activeNote.id)}
                    className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-red-500/20 text-red-700 dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="px-5 pt-4 pb-1 shrink-0">
                <input
                  type="text"
                  data-testid="sticky-title-input"
                  value={activeNote.title}
                  onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                  placeholder="Title"
                  className="w-full bg-transparent text-[17px] font-semibold outline-none placeholder:opacity-45"
                />
              </div>

              <textarea
                data-testid="sticky-body-input"
                value={activeNote.content}
                onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                placeholder="Take a note..."
                className="flex-1 px-5 py-2 bg-transparent resize-none outline-none text-[14px] leading-relaxed select-text placeholder:opacity-45"
              />

              {/* Quick interactive checklist bar when note contains [ ] / [x] lines */}
              {activeNote.content.split('\n').some((l) => /^\s*\[[ xX]?\]\s/.test(l)) && (
                <div className="px-5 py-2 border-t border-black/[0.07] dark:border-white/[0.08] flex flex-wrap gap-1.5 shrink-0">
                  {activeNote.content.split('\n').map((line, idx) => {
                    if (!/^\s*\[[ xX]?\]\s/.test(line)) return null;
                    const checked = /^\s*\[x\]\s/i.test(line);
                    const label = line.replace(/^\s*\[[ xX]?\]\s/, '').trim();
                    if (!label) return null;
                    return (
                      <button
                        key={`${idx}-${label}`}
                        type="button"
                        onClick={() =>
                          updateNote(activeNote.id, {
                            content: toggleChecklistLine(activeNote.content, idx),
                          })
                        }
                        className={`px-2 py-1 rounded-[4px] bg-black/[0.07] dark:bg-white/[0.08] hover:bg-black/[0.12] dark:hover:bg-white/[0.14] text-[11px] flex items-center gap-1.5 cursor-pointer ${
                          checked ? 'line-through opacity-60' : ''
                        }`}
                      >
                        <span>{checked ? '☑' : '☐'}</span>
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Authentic Windows 11 Sticky Notes Bottom Formatting Toolbar */}
              <div className="h-[38px] px-4 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="Insert bold snippet"
                    title="Bold (**text**)"
                    onClick={() =>
                      updateNote(activeNote.id, {
                        content: `${activeNote.content}${activeNote.content ? ' ' : ''}**bold**`,
                      })
                    }
                    className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Bold size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Insert italic snippet"
                    title="Italic (_text_)"
                    onClick={() =>
                      updateNote(activeNote.id, {
                        content: `${activeNote.content}${activeNote.content ? ' ' : ''}_italic_`,
                      })
                    }
                    className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Italic size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Insert checklist item"
                    title="Toggle checklist item"
                    onClick={() =>
                      updateNote(activeNote.id, {
                        content: activeNote.content
                          ? `${activeNote.content}\n[ ] `
                          : '[ ] ',
                      })
                    }
                    className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <ListChecks size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Add checklist item"
                    title="Add task"
                    onClick={() =>
                      updateNote(activeNote.id, {
                        content: activeNote.content
                          ? `${activeNote.content}\n[ ] New item`
                          : '[ ] New item',
                      })
                    }
                    className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <CheckSquare size={14} />
                  </button>
                </div>
                <span className="text-[11px] opacity-60 tabular-nums">
                  {activeNote.content.length} chars · Saved
                </span>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[13px] text-neutral-500">
              <p>No sticky notes yet.</p>
              <button
                type="button"
                onClick={() => createNote('yellow')}
                style={{ backgroundColor: 'var(--win-accent)' }}
                className="px-4 py-1.5 rounded-[5px] text-white font-medium cursor-pointer"
              >
                Create your first note
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
