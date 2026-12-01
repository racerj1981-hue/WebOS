/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Square, Maximize2, AppWindow as WindowIcon, X, Scissors, Lasso, Clock } from 'lucide-react';

export type SnipCaptureMode = 'rectangle' | 'freeform' | 'window' | 'fullscreen';

interface SnippingOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onCaptureComplete: (summary: { mode: SnipCaptureMode; width: number; height: number }) => void;
  isDark?: boolean;
}

export const SnippingOverlay: React.FC<SnippingOverlayProps> = ({
  isOpen,
  onClose,
  onCaptureComplete,
  isDark = false,
}) => {
  const [mode, setMode] = useState<SnipCaptureMode>('rectangle');
  const [delaySeconds, setDelaySeconds] = useState<0 | 3 | 5 | 10>(0);
  const [countdown, setCountdown] = useState<number>(0);
  const [dragBox, setDragBox] = useState<{ startX: number; startY: number; currX: number; currY: number } | null>(null);
  const [lassoPoints, setLassoPoints] = useState<Array<{ x: number; y: number }>>([]);
  const delayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setCountdown(0);
      setDragBox(null);
      setLassoPoints([]);
      if (delayTimerRef.current) {
        window.clearInterval(delayTimerRef.current);
        delayTimerRef.current = null;
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const finalizeCapture = (width: number, height: number, usedMode: SnipCaptureMode) => {
    setDragBox(null);
    setLassoPoints([]);
    onCaptureComplete({ mode: usedMode, width: Math.round(width), height: Math.round(height) });
    onClose();
  };

  const triggerWithDelay = (width: number, height: number, usedMode: SnipCaptureMode) => {
    if (delaySeconds === 0) {
      finalizeCapture(width, height, usedMode);
      return;
    }
    if (delayTimerRef.current) window.clearInterval(delayTimerRef.current);
    setCountdown(delaySeconds);
    let remaining = delaySeconds;
    delayTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (delayTimerRef.current) {
          window.clearInterval(delayTimerRef.current);
          delayTimerRef.current = null;
        }
        setCountdown(0);
        finalizeCapture(width, height, usedMode);
      } else {
        setCountdown(remaining);
      }
    }, 1000);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-snip-toolbar]')) return;
    if (countdown > 0) return;
    if (mode === 'fullscreen') {
      triggerWithDelay(window.innerWidth, window.innerHeight, 'fullscreen');
      return;
    }
    if (mode === 'window') {
      triggerWithDelay(920, 600, 'window');
      return;
    }
    if (mode === 'freeform') {
      setLassoPoints([{ x: e.clientX, y: e.clientY }]);
      return;
    }
    setDragBox({ startX: e.clientX, startY: e.clientY, currX: e.clientX, currY: e.clientY });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'freeform' && lassoPoints.length > 0) {
      setLassoPoints((prev) => [...prev, { x: e.clientX, y: e.clientY }]);
      return;
    }
    if (!dragBox) return;
    setDragBox((prev) => (prev ? { ...prev, currX: e.clientX, currY: e.clientY } : null));
  };

  const handlePointerUp = () => {
    if (mode === 'freeform' && lassoPoints.length > 0) {
      const xs = lassoPoints.map((p) => p.x);
      const ys = lassoPoints.map((p) => p.y);
      const w = Math.max(...xs) - Math.min(...xs);
      const h = Math.max(...ys) - Math.min(...ys);
      if (w > 12 && h > 12) {
        triggerWithDelay(w, h, 'freeform');
      } else {
        setLassoPoints([]);
      }
      return;
    }
    if (!dragBox) return;
    const w = Math.abs(dragBox.currX - dragBox.startX);
    const h = Math.abs(dragBox.currY - dragBox.startY);
    if (w > 12 && h > 12) {
      triggerWithDelay(w, h, 'rectangle');
    } else {
      setDragBox(null);
    }
  };

  const rectLeft = dragBox ? Math.min(dragBox.startX, dragBox.currX) : 0;
  const rectTop = dragBox ? Math.min(dragBox.startY, dragBox.currY) : 0;
  const rectW = dragBox ? Math.abs(dragBox.currX - dragBox.startX) : 0;
  const rectH = dragBox ? Math.abs(dragBox.currY - dragBox.startY) : 0;

  return (
    <div
      data-snipping-overlay="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="fixed inset-0 z-[96] cursor-crosshair select-none bg-black/35"
    >
      {/* Floating Windows 11 Top Snipping Bar */}
      <div
        data-snip-toolbar="true"
        onClick={(e) => e.stopPropagation()}
        className={`fixed top-4 left-1/2 -translate-x-1/2 px-2 py-1.5 rounded-[8px] border win11-acrylic shadow-[0_14px_34px_rgba(0,0,0,0.35)] flex items-center gap-1 z-20 cursor-default win11-topbar-drop ${
          isDark
            ? 'bg-[#282828]/94 border-white/[0.12] text-neutral-100'
            : 'bg-[#f8f8f8]/94 border-black/[0.1] text-neutral-800'
        }`}
      >
        <div className="flex items-center gap-1.5 px-2 pr-2.5 border-r border-black/10 dark:border-white/10 text-xs font-medium">
          <Scissors size={14} style={{ color: 'var(--win-accent)' }} />
          <span>Snipping Tool</span>
        </div>

        <button
          type="button"
          onClick={() => setMode('rectangle')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-xs cursor-pointer transition-colors duration-75 ${
            mode === 'rectangle' ? 'text-white shadow-xs' : 'win11-menu-item'
          }`}
          style={mode === 'rectangle' ? { backgroundColor: 'var(--win-accent)' } : undefined}
          title="Rectangular Snip"
        >
          <Square size={13} />
          <span className="hidden sm:inline">Rectangle</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('freeform')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-xs cursor-pointer transition-colors duration-75 ${
            mode === 'freeform' ? 'text-white shadow-xs' : 'win11-menu-item'
          }`}
          style={mode === 'freeform' ? { backgroundColor: 'var(--win-accent)' } : undefined}
          title="Freeform Snip"
        >
          <Lasso size={13} />
          <span className="hidden sm:inline">Freeform</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('window');
            triggerWithDelay(920, 600, 'window');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-xs cursor-pointer transition-colors duration-75 ${
            mode === 'window' ? 'text-white shadow-xs' : 'win11-menu-item'
          }`}
          style={mode === 'window' ? { backgroundColor: 'var(--win-accent)' } : undefined}
          title="Window Snip"
        >
          <WindowIcon size={13} />
          <span className="hidden sm:inline">Window</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('fullscreen');
            triggerWithDelay(window.innerWidth, window.innerHeight, 'fullscreen');
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-xs cursor-pointer transition-colors duration-75 ${
            mode === 'fullscreen' ? 'text-white shadow-xs' : 'win11-menu-item'
          }`}
          style={mode === 'fullscreen' ? { backgroundColor: 'var(--win-accent)' } : undefined}
          title="Full-screen Snip"
        >
          <Maximize2 size={13} />
          <span className="hidden sm:inline">Full screen</span>
        </button>

        <div className="w-[1px] h-5 bg-black/10 dark:bg-white/10 mx-0.5" />

        {/* Capture Delay Selector */}
        <label className="flex items-center gap-1 px-2 py-1 rounded-[4px] win11-menu-item text-xs cursor-pointer" title="Capture delay">
          <Clock size={13} className="opacity-75" />
          <select
            aria-label="Snip delay"
            value={delaySeconds}
            onChange={(e) => setDelaySeconds(Number(e.target.value) as 0 | 3 | 5 | 10)}
            className="bg-transparent outline-none text-xs cursor-pointer"
          >
            <option value={0} className="text-neutral-900">No delay</option>
            <option value={3} className="text-neutral-900">3s delay</option>
            <option value={5} className="text-neutral-900">5s delay</option>
            <option value={10} className="text-neutral-900">10s delay</option>
          </select>
        </label>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cancel snip"
          className="p-1.5 rounded-[4px] win11-menu-item hover:bg-[#c42b1c] hover:text-white cursor-pointer"
          title="Close (Esc)"
        >
          <X size={14} />
        </button>
      </div>

      {/* Live Cutout Selection (Rectangle) */}
      {dragBox && rectW > 2 && rectH > 2 && (
        <div
          style={{
            left: `${rectLeft}px`,
            top: `${rectTop}px`,
            width: `${rectW}px`,
            height: `${rectH}px`,
            borderColor: 'var(--win-accent)',
          }}
          className="fixed border-2 bg-white/15 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)] pointer-events-none"
        >
          <span className="absolute -bottom-6 right-0 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] tabular-nums">
            {Math.round(rectW)} × {Math.round(rectH)}
          </span>
        </div>
      )}

      {/* Live Freeform Lasso Path */}
      {lassoPoints.length > 1 && (
        <svg className="fixed inset-0 w-full h-full pointer-events-none">
          <polyline
            fill="rgba(255,255,255,0.14)"
            stroke="var(--win-accent)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            points={lassoPoints.map((p) => `${p.x},${p.y}`).join(' ')}
          />
        </svg>
      )}

      {countdown > 0 && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-black/80 text-white text-sm font-medium border border-white/15 backdrop-blur-md pointer-events-none shadow-xl">
          Capturing in {countdown}s...
        </div>
      )}

      {!dragBox && lassoPoints.length === 0 && countdown === 0 && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/65 text-white text-xs pointer-events-none backdrop-blur-md">
          {mode === 'freeform'
            ? 'Draw a freeform shape around the area, or press Esc to cancel'
            : 'Drag to capture a rectangle, click Full screen, or press Esc to cancel'}
        </div>
      )}
    </div>
  );
};
