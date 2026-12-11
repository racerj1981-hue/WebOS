/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { resolvePublicAssetUrl } from '../utils/githubHosting';
import { X, Plus, Monitor, Pencil, ArrowRightLeft } from 'lucide-react';
import { AppWindow } from '../types';
import { VirtualDesktop } from '../utils/win11Features';
import { renderAppIcon } from './Win11Icons';

interface TaskViewOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  windows: AppWindow[];
  activeWindowId: string | null;
  onSelectWindow: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onMoveWindowToDesktop?: (windowId: string, desktopId: string) => void;
  desktops: VirtualDesktop[];
  activeDesktopId: string;
  onSelectDesktop: (id: string) => void;
  onCreateDesktop: () => void;
  onRemoveDesktop: (id: string) => void;
  onRenameDesktop?: (id: string, name: string) => void;
  wallpaper: string;
  isDark?: boolean;
}

export const TaskViewOverlay: React.FC<TaskViewOverlayProps> = ({
  isOpen,
  onClose,
  windows,
  activeWindowId,
  onSelectWindow,
  onCloseWindow,
  onMoveWindowToDesktop,
  desktops,
  activeDesktopId,
  onSelectDesktop,
  onCreateDesktop,
  onRemoveDesktop,
  onRenameDesktop,
  wallpaper,
  isDark = false,
}) => {
  const [renamingDesktopId, setRenamingDesktopId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [moveMenuWinId, setMoveMenuWinId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setRenamingDesktopId(null);
      setRenameDraft('');
      setMoveMenuWinId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const activeDesktop = desktops.find((d) => d.id === activeDesktopId) ?? desktops[0];
  const visibleWindows = windows.filter((w) => (w.desktopId || desktops[0]?.id) === activeDesktop?.id);

  const commitRename = (id: string) => {
    if (renameDraft.trim()) {
      onRenameDesktop?.(id, renameDraft);
    }
    setRenamingDesktopId(null);
    setRenameDraft('');
  };

  return (
    <div
      data-task-view="true"
      onClick={() => {
        setMoveMenuWinId(null);
        onClose();
      }}
      className="fixed inset-0 bottom-12 z-[55] flex flex-col justify-between p-6 sm:p-10 select-none font-sans win11-fade-zoom"
    >
      {/* Blurred Windows 11 Acrylic Backdrop */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${resolvePublicAssetUrl(wallpaper)})` }}
      />
      <div
        className={`absolute inset-0 win11-acrylic ${
          isDark ? 'bg-black/62' : 'bg-white/35'
        }`}
      />

      {/* Running Windows Grid */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          setMoveMenuWinId(null);
        }}
        className="relative z-10 flex-1 flex items-center justify-center overflow-y-auto py-4"
      >
        {visibleWindows.length === 0 ? (
          <div className="text-center px-6 py-8 rounded-[8px] border border-[#dcdcdc] dark:border-[#383838] bg-[#f3f3f3] dark:bg-[#242424] text-neutral-900 dark:text-neutral-100 shadow-xl">
            <Monitor size={36} className="mx-auto mb-2 opacity-80" />
            <p className="text-sm font-medium">
              {activeDesktop?.name || 'Desktop'} has no open windows
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Switch desktops below or click anywhere to start working here
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl w-full">
            {visibleWindows.map((win) => {
              const isFocused = win.id === activeWindowId && !win.isMinimized;
              const otherDesktops = desktops.filter((d) => d.id !== (win.desktopId || desktops[0]?.id));
              return (
                <div
                  key={win.id}
                  className={`group relative rounded-[8px] border transition-[border-color,box-shadow] duration-100 overflow-visible cursor-pointer shadow-2xl ${
                    isDark
                      ? 'bg-[#242424] border-[#3d3d3d] hover:border-white/45 text-neutral-100'
                      : 'bg-white border-[#dcdcdc] hover:border-[var(--win-accent)] hover:shadow-[0_24px_50px_-10px_rgba(0,0,0,0.34)] text-neutral-800'
                  }`}
                  style={
                    isFocused
                      ? { boxShadow: '0 0 0 2px var(--win-accent), 0 20px 40px -12px rgba(0,0,0,0.45)' }
                      : undefined
                  }
                  onClick={() => {
                    onSelectWindow(win.id);
                    onClose();
                  }}
                >
                  {/* Mini Window Titlebar */}
                  <div className="flex items-center justify-between px-3 py-2 border-b border-black/10 dark:border-white/10">
                    <div className="flex items-center gap-2 truncate">
                      {renderAppIcon(win.iconName, 16)}
                      <span className="text-xs font-medium truncate">{win.title}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 relative">
                      {onMoveWindowToDesktop && otherDesktops.length > 0 && (
                        <button
                          type="button"
                          aria-label={`Move ${win.title} to another desktop`}
                          title="Move to desktop"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMoveMenuWinId((cur) => (cur === win.id ? null : win.id));
                          }}
                          className="p-1 rounded-[4px] opacity-70 group-hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/15 transition-colors duration-75 cursor-pointer"
                        >
                          <ArrowRightLeft size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Close ${win.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onCloseWindow(win.id);
                        }}
                        className="p-1 rounded-[4px] opacity-70 group-hover:opacity-100 hover:bg-[#c42b1c] hover:text-white transition-colors duration-75 cursor-pointer"
                      >
                        <X size={13} />
                      </button>

                      {moveMenuWinId === win.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute top-7 right-0 w-44 p-1 rounded-[8px] border win11-acrylic shadow-2xl z-30 flex flex-col gap-0.5 text-xs win11-menu-pop ${
                            isDark
                              ? 'bg-[#2a2a2a]/96 border-white/15 text-neutral-100'
                              : 'bg-[#fafafa]/96 border-black/10 text-neutral-800'
                          }`}
                        >
                          <div className="px-2.5 py-1 text-[10px] font-semibold opacity-60">Move to</div>
                          {otherDesktops.map((dest) => (
                            <button
                              key={dest.id}
                              type="button"
                              onClick={() => {
                                onMoveWindowToDesktop?.(win.id, dest.id);
                                setMoveMenuWinId(null);
                              }}
                              className="px-2.5 py-1.5 win11-menu-item text-left cursor-pointer"
                            >
                              {dest.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mini Preview Body */}
                  <div className="h-36 rounded-b-[7px] flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-black/[0.03] to-black/[0.08] dark:from-white/[0.03] dark:to-white/[0.07]">
                    <div>{renderAppIcon(win.iconName, 44)}</div>
                    <span className="text-[11px] opacity-65">
                      {win.isMinimized ? 'Minimized' : win.isMaximized ? 'Maximized' : `${win.width} × ${win.height}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Virtual Desktops Strip */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 flex items-center justify-center gap-4 pt-3 overflow-x-auto"
      >
        {desktops.map((desktop) => {
          const isCurrent = desktop.id === activeDesktopId;
          const desktopWins = windows.filter((w) => (w.desktopId || desktops[0]?.id) === desktop.id);
          const isRenaming = renamingDesktopId === desktop.id;
          return (
            <div key={desktop.id} className="group relative flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-1.5 min-h-[20px]">
                {isRenaming ? (
                  <input
                    type="text"
                    value={renameDraft}
                    autoFocus
                    aria-label={`Rename ${desktop.name}`}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => commitRename(desktop.id)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') commitRename(desktop.id);
                      if (e.key === 'Escape') {
                        setRenamingDesktopId(null);
                        setRenameDraft('');
                      }
                    }}
                    className="w-28 px-1.5 py-0.5 rounded-[4px] bg-black/65 text-white text-[11px] text-center border border-[#60cdff] outline-none"
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingDesktopId(desktop.id);
                        setRenameDraft(desktop.name);
                      }}
                      title="Click to rename desktop"
                      className="text-[11px] font-medium text-white drop-shadow hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <span>{desktop.name}</span>
                      <Pencil size={9} className="opacity-0 group-hover:opacity-80 transition-opacity" />
                    </button>
                    {desktops.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Close ${desktop.name}`}
                        onClick={() => onRemoveDesktop(desktop.id)}
                        className="w-4 h-4 rounded-full bg-black/55 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-[#c42b1c] transition-opacity duration-75 cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    )}
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectDesktop(desktop.id);
                  onClose();
                }}
                className={`w-36 h-20 rounded-[8px] bg-cover bg-center border-2 transition-[border-color,box-shadow] duration-100 shadow-lg overflow-hidden relative cursor-pointer ${
                  !isCurrent ? 'border-white/35 hover:border-white/85 hover:shadow-xl' : ''
                }`}
                style={{
                  backgroundImage: `url(${resolvePublicAssetUrl(wallpaper)})`,
                  borderColor: isCurrent ? 'var(--win-accent)' : undefined,
                }}
              >
                {desktopWins.length > 0 && (
                  <div className="absolute inset-2 flex items-center justify-center gap-1 opacity-90">
                    {desktopWins.slice(0, 3).map((w) => (
                      <div
                        key={w.id}
                        className="w-8 h-6 rounded-[3px] bg-white/90 dark:bg-neutral-800/90 shadow-sm flex items-center justify-center"
                      >
                        {renderAppIcon(w.iconName, 12)}
                      </div>
                    ))}
                  </div>
                )}
              </button>
            </div>
          );
        })}

        <div className="flex flex-col items-center gap-1.5">
          <span className="text-[11px] font-medium text-white/90 drop-shadow min-h-[20px] flex items-center">
            New desktop
          </span>
          <button
            type="button"
            onClick={onCreateDesktop}
            className="w-36 h-20 rounded-[8px] border border-white/35 bg-black/25 hover:bg-black/40 backdrop-blur-md flex items-center justify-center text-white transition cursor-pointer"
            aria-label="New desktop"
          >
            <Plus size={22} />
          </button>
        </div>
      </div>
    </div>
  );
};

