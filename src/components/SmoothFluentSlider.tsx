/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';

interface SmoothFluentSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  dataTestId?: string;
  testId?: string;
  isDark?: boolean;
  disabled?: boolean;
  /** Optional tooltip formatter (defaults to rounded integer like real Windows 11 slider tooltip) */
  formatTooltip?: (value: number) => string;
}

/**
 * Authentic Windows 11 23H2/24H2 Fluent Slider:
 * - Slim 4px rounded track with active accent fill
 * - Concentric 20px outer circular thumb housing an inner accent dot
 *   that subtly scales on hover (12px) and press (8px)
 * - Floating Windows 11 value tooltip bubble directly above the thumb on hover/drag
 * - Pointer-captured continuous dragging + keyboard accessibility
 */
export const SmoothFluentSlider: React.FC<SmoothFluentSliderProps> = ({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  ariaLabel,
  dataTestId,
  testId,
  disabled = false,
  formatTooltip,
}) => {
  const resolvedTestId = dataTestId ?? testId;
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const clamped = Math.max(min, Math.min(max, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;
  const tooltipText = formatTooltip ? formatTooltip(clamped) : String(Math.round(clamped));

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const raw = min + ratio * (max - min);
    const snapped = Math.round(raw / step) * step;
    const next = Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
    onChange(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {}
    setIsDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || disabled) return;
    e.preventDefault();
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -step;
    else if (e.key === 'PageUp') delta = step * 10;
    else if (e.key === 'PageDown') delta = -step * 10;
    else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
      return;
    }
    if (delta !== 0) {
      e.preventDefault();
      onChange(Math.max(min, Math.min(max, clamped + delta)));
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(clamped)}
      data-testid={resolvedTestId}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onKeyDown={handleKeyDown}
      className={`relative flex-1 h-8 flex items-center select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--win-accent)] rounded-full ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-default'
      }`}
    >
      {/* Background 4px slim rounded rail */}
      <div className="relative w-full h-[4px] rounded-full bg-black/[0.24] dark:bg-white/[0.26] overflow-hidden">
        {/* Accent active fill bar */}
        <div
          className={`h-full rounded-full bg-[var(--win-accent)] dark:bg-[#60cdff] ${
            isDragging ? 'transition-none' : 'transition-[width] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Authentic Windows 11 floating numeric value tooltip above thumb */}
      {(isDragging || isHovered) && !disabled && (
        <div
          className={`pointer-events-none absolute -top-7 z-30 -translate-x-1/2 px-2 py-0.5 rounded-[4px] bg-[#f9f9f9]/95 dark:bg-[#2c2c2c]/95 border border-black/[0.12] dark:border-white/[0.12] shadow-[0_4px_12px_rgba(0,0,0,0.22)] text-[11px] font-medium text-neutral-900 dark:text-neutral-100 tabular-nums leading-[16px] ${
            isDragging ? 'transition-none' : 'transition-[left] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]'
          }`}
          style={{ left: `calc(${pct}% + ${10 - pct * 0.2}px)` }}
        >
          {tooltipText}
        </div>
      )}

      {/* Authentic Windows 11 20px outer circular thumb + concentric inner accent dot */}
      <div
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[20px] h-[20px] rounded-full bg-white dark:bg-[#454545] border border-black/[0.16] dark:border-white/[0.14] shadow-[0_1px_4px_rgba(0,0,0,0.28)] flex items-center justify-center ${
          isDragging ? 'transition-none' : 'transition-[left] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]'
        }`}
        style={{ left: `calc(${pct}% + ${10 - pct * 0.2}px)` }}
      >
        <span
          className="rounded-full bg-[var(--win-accent)] dark:bg-[#60cdff] transition-[width,height] duration-120 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            width: isDragging ? '8px' : isHovered ? '12px' : '10px',
            height: isDragging ? '8px' : isHovered ? '12px' : '10px',
          }}
        />
      </div>
    </div>
  );
};
