/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppWindow } from '../types';
import { renderAppIcon } from './Win11Icons';

interface AltTabOverlayProps {
  isOpen: boolean;
  windows: AppWindow[];
  selectedIndex: number;
  onSelectWindow: (id: string) => void;
  onHoverIndex: (idx: number) => void;
  onClose: () => void;
  isDark?: boolean;
}

export const AltTabOverlay: React.FC<AltTabOverlayProps> = ({
  isOpen,
  windows,
  selectedIndex,
  onSelectWindow,
  onHoverIndex,
  onClose,
  isDark = false,
}) => {
  if (!isOpen) return null;

  return (
    <div
      data-alt-tab-overlay="true"
      onClick={onClose}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/15"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`max-w-[82vw] px-5 py-4 rounded-[8px] border win11-acrylic shadow-[0_24px_60px_rgba(0,0,0,0.34)] win11-menu-pop ${
          isDark
            ? 'bg-[#242424]/90 border-white/[0.09] text-neutral-100 shadow-[0_24px_60px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.06)]'
            : 'bg-[#f3f3f3]/90 border-black/[0.08] text-neutral-900 shadow-[0_24px_60px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.74)]'
        }`}
      >
        {windows.length === 0 ? (
          <div className="px-6 py-4 text-xs text-neutral-400">
            No open windows
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {windows.map((win, idx) => {
              const isSelected = idx === selectedIndex;
              const ringColor = isDark ? '#60CDFF' : 'var(--win-accent)';
              return (
                <button
                  key={win.id}
                  type="button"
                  data-alt-tab-item={win.id}
                  onMouseEnter={() => onHoverIndex(idx)}
                  onClick={() => onSelectWindow(win.id)}
                  style={
                    isSelected
                      ? {
                          borderColor: ringColor,
                          boxShadow: `0 0 0 1px ${ringColor}`,
                        }
                      : undefined
                  }
                  className={`w-44 p-2.5 rounded-[6px] border flex flex-col gap-2 text-left transition-colors duration-75 cursor-pointer ${
                    isSelected
                      ? isDark
                        ? 'bg-white/[0.11]'
                        : 'bg-white/95'
                      : isDark
                      ? 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]'
                      : 'bg-white/70 border-black/[0.06] hover:bg-white/90'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {renderAppIcon(win.iconName, 16, 'shrink-0')}
                    <span className="text-[11px] font-medium truncate flex-1">
                      {win.title}
                    </span>
                  </div>
                  <div
                    className={`h-24 rounded-[4px] border flex flex-col items-center justify-center gap-1.5 relative overflow-hidden ${
                      isDark
                        ? 'bg-[#171717]/90 border-white/[0.06]'
                        : 'bg-[#f8f9fb] border-black/[0.06]'
                    }`}
                  >
                    {renderAppIcon(win.iconName, 36)}
                    <span className="text-[10px] text-neutral-400">
                      {win.isMinimized ? 'Minimized' : win.isMaximized ? 'Maximized' : 'Active'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-2.5 text-center text-[10px] text-neutral-400">
          Alt+Tab to cycle windows • Release Alt or press Enter to switch
        </div>
      </div>
    </div>
  );
};
