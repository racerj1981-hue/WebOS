/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Monitor, X } from 'lucide-react';
import { PROJECT_DISPLAY_MODES, ProjectDisplayMode } from '../utils/win11Shell';

interface ProjectFlyoutProps {
  isOpen: boolean;
  mode: ProjectDisplayMode;
  onSelectMode: (mode: ProjectDisplayMode) => void;
  onClose: () => void;
  onOpenDisplaySettings: () => void;
  isDark?: boolean;
}

const ProjectModeGraphic: React.FC<{ mode: ProjectDisplayMode; active: boolean }> = ({ mode, active }) => {
  const accent = active ? 'currentColor' : 'currentColor';
  const fillPrimary = active ? 'rgba(255,255,255,0.22)' : 'rgba(128,128,128,0.16)';
  return (
    <svg width="46" height="30" viewBox="0 0 46 30" fill="none" aria-hidden="true" className="shrink-0">
      {mode === 'pc-only' && (
        <>
          <rect x="3" y="4" width="18" height="14" rx="2" fill={fillPrimary} stroke={accent} strokeWidth="1.5" />
          <path d="M9 21H15M12 18V21" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
          <rect x="25" y="4" width="18" height="14" rx="2" stroke={accent} strokeOpacity="0.32" strokeWidth="1.3" strokeDasharray="2 2" />
          <path d="M31 21H37" stroke={accent} strokeOpacity="0.32" strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
      {mode === 'duplicate' && (
        <>
          <rect x="3" y="4" width="18" height="14" rx="2" fill={fillPrimary} stroke={accent} strokeWidth="1.5" />
          <path d="M8 9H16M8 13H13" stroke={accent} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M9 21H15M12 18V21" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
          <rect x="25" y="4" width="18" height="14" rx="2" fill={fillPrimary} stroke={accent} strokeWidth="1.5" />
          <path d="M30 9H38M30 13H35" stroke={accent} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M31 21H37M34 18V21" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {mode === 'extend' && (
        <>
          <rect x="3" y="4" width="19" height="14" rx="2" fill={fillPrimary} stroke={accent} strokeWidth="1.5" />
          <rect x="24" y="4" width="19" height="14" rx="2" fill={fillPrimary} stroke={accent} strokeWidth="1.5" />
          <path d="M18 11H28M25.5 8.5L28 11L25.5 13.5" stroke={accent} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 21H16M12.5 18V21M30 21H37M33.5 18V21" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {mode === 'second-only' && (
        <>
          <rect x="3" y="4" width="18" height="14" rx="2" stroke={accent} strokeOpacity="0.32" strokeWidth="1.3" strokeDasharray="2 2" />
          <path d="M9 21H15" stroke={accent} strokeOpacity="0.32" strokeWidth="1.3" strokeLinecap="round" />
          <rect x="25" y="4" width="18" height="14" rx="2" fill={fillPrimary} stroke={accent} strokeWidth="1.5" />
          <path d="M31 21H37M34 18V21" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};

export const ProjectFlyout: React.FC<ProjectFlyoutProps> = ({
  isOpen,
  mode,
  onSelectMode,
  onClose,
  onOpenDisplaySettings,
  isDark = false,
}) => {
  if (!isOpen) return null;

  return (
    <div
      data-flyout="true"
      data-testid="win11-project-flyout"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`fixed bottom-[60px] right-3 w-[348px] max-w-[94vw] rounded-[12px] border win11-acrylic overflow-hidden z-50 select-none win11-flyout-right ${
        isDark
          ? 'bg-[#242424]/92 border-white/[0.11] text-neutral-100 shadow-[0_22px_52px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.08)]'
          : 'bg-[#f4f6f9]/92 border-black/[0.1] text-neutral-900 shadow-[0_22px_52px_rgba(0,0,0,0.26),inset_0_1px_0_rgba(255,255,255,0.8)]'
      }`}
    >
      <div className="px-4 py-3.5 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Monitor size={16} style={{ color: 'var(--win-accent)' }} />
          <div>
            <div className="text-[13.5px] font-semibold leading-tight">Project</div>
            <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">Win+P display projection</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Project flyout"
          className="w-7 h-7 rounded-[4px] win11-menu-item flex items-center justify-center text-neutral-500 dark:text-neutral-400 cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-2.5 flex flex-col gap-1.5">
        {PROJECT_DISPLAY_MODES.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-project-mode={item.id}
              aria-pressed={active}
              onClick={() => onSelectMode(item.id)}
              style={active ? { backgroundColor: 'var(--win-accent)' } : undefined}
              className={`w-full px-3.5 py-3 rounded-[8px] border flex items-center gap-3.5 text-left transition-all duration-100 cursor-pointer ${
                active
                  ? 'text-white border-transparent shadow-sm'
                  : 'bg-white/70 dark:bg-white/[0.05] border-black/[0.06] dark:border-white/[0.07] hover:bg-white dark:hover:bg-white/[0.09] text-neutral-800 dark:text-neutral-100'
              }`}
            >
              <ProjectModeGraphic mode={item.id} active={active} />
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold leading-snug">{item.title}</div>
                <div className={`text-[11px] leading-snug mt-0.5 ${active ? 'text-white/85' : 'text-neutral-500 dark:text-neutral-400'}`}>
                  {item.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="px-4 py-2.5 border-t border-black/[0.07] dark:border-white/[0.08] bg-black/[0.03] dark:bg-black/25 flex items-center justify-between text-[11.5px]">
        <button
          type="button"
          onClick={() => {
            onOpenDisplaySettings();
            onClose();
          }}
          className="text-neutral-700 dark:text-neutral-200 hover:underline cursor-pointer"
        >
          More display settings
        </button>
        <span className="text-[10px] text-neutral-400">Display 1 • 1440×900</span>
      </div>
    </div>
  );
};
