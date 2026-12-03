/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Minus, Plus, RotateCcw, Search, X } from 'lucide-react';
import { MAGNIFIER_MAX_ZOOM, MAGNIFIER_MIN_ZOOM } from '../utils/win11PowerFeatures';

interface MagnifierBarProps {
  isOpen: boolean;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onClose: () => void;
  isDark?: boolean;
}

export const MagnifierBar: React.FC<MagnifierBarProps> = ({
  isOpen,
  zoom,
  onZoomIn,
  onZoomOut,
  onReset,
  onClose,
  isDark = false,
}) => {
  if (!isOpen) return null;

  return (
    <div
      data-testid="win11-magnifier-bar"
      role="region"
      aria-label="Windows Magnifier"
      className={`fixed top-3 left-1/2 -translate-x-1/2 z-[84] flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border win11-acrylic win11-menu-pop select-none ${
        isDark
          ? 'bg-[#202020]/88 border-white/[0.14] text-neutral-100 shadow-[0_16px_40px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.1)]'
          : 'bg-[#f6f6f6]/90 border-black/[0.09] text-neutral-900 shadow-[0_14px_34px_rgba(0,0,0,0.16),inset_0_1px_0_rgba(255,255,255,0.85)]'
      }`}
    >
      <div className="flex items-center gap-1.5 pr-2 border-r border-black/10 dark:border-white/12 text-[12px] font-medium">
        <Search size={13} style={{ color: 'var(--win-accent)' }} />
        <span>Magnifier</span>
      </div>
      <button
        type="button"
        onClick={onZoomOut}
        disabled={zoom <= MAGNIFIER_MIN_ZOOM}
        className="w-7 h-7 rounded-[6px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.09] disabled:opacity-35 cursor-pointer"
        title="Zoom out (Win + -)"
        aria-label="Zoom out"
      >
        <Minus size={14} />
      </button>
      <span className="min-w-[44px] text-center text-[12px] font-semibold tabular-nums">{zoom}%</span>
      <button
        type="button"
        onClick={onZoomIn}
        disabled={zoom >= MAGNIFIER_MAX_ZOOM}
        className="w-7 h-7 rounded-[6px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.09] disabled:opacity-35 cursor-pointer"
        title="Zoom in (Win + =)"
        aria-label="Zoom in"
      >
        <Plus size={14} />
      </button>
      {zoom !== 100 && (
        <button
          type="button"
          onClick={onReset}
          className="w-7 h-7 rounded-[6px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.09] cursor-pointer"
          title="Reset zoom to 100%"
          aria-label="Reset zoom"
        >
          <RotateCcw size={13} />
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className="w-7 h-7 rounded-[6px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.09] ml-0.5 cursor-pointer"
        title="Close Magnifier (Esc)"
        aria-label="Close Magnifier"
      >
        <X size={14} />
      </button>
    </div>
  );
};
