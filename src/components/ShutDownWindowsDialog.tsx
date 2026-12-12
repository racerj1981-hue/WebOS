/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Monitor, X } from 'lucide-react';
import { Win11Logo } from './Win11Icons';
import {
  SHUT_DOWN_WINDOWS_OPTIONS,
  Win11PowerAction,
  getShutDownOptionByValue,
} from '../utils/win11PowerFlow';

interface ShutDownWindowsDialogProps {
  isOpen: boolean;
  isDark?: boolean;
  onClose: () => void;
  onConfirm: (action: Win11PowerAction) => void;
}

export const ShutDownWindowsDialog: React.FC<ShutDownWindowsDialogProps> = ({
  isOpen,
  isDark = false,
  onClose,
  onConfirm,
}) => {
  const [selectedAction, setSelectedAction] = useState<Win11PowerAction>('shutdown');
  const selectRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedAction('shutdown');
    const raf = window.requestAnimationFrame(() => {
      selectRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeOption = getShutDownOptionByValue(selectedAction);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClose();
    onConfirm(selectedAction);
  };

  return (
    <div
      data-testid="win11-shutdown-dialog-backdrop"
      data-run-dialog="true"
      className="fixed inset-0 z-[105] bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 select-none font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="win11-shutdown-dialog-title"
        data-testid="win11-shutdown-dialog"
        className={`w-full max-w-[440px] rounded-[8px] border shadow-[0_24px_64px_rgba(0,0,0,0.42)] overflow-hidden win11-menu-pop ${
          isDark
            ? 'bg-[#202020] border-white/[0.12] text-[#f3f3f3]'
            : 'bg-[#f3f3f3] border-black/[0.14] text-[#1a1a1a]'
        }`}
      >
        {/* Classic-Modernized Windows 11 Dialog Title Bar */}
        <div
          className={`flex items-center justify-between h-9 pl-3.5 pr-1 border-b ${
            isDark
              ? 'bg-[#202020] border-white/[0.06]'
              : 'bg-white border-black/[0.06]'
          }`}
        >
          <span
            id="win11-shutdown-dialog-title"
            className="text-[12px] font-normal tracking-[0.005em]"
          >
            Shut Down Windows
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Shut Down Windows dialog"
            className={`w-9 h-7 flex items-center justify-center rounded-[4px] transition-colors cursor-pointer ${
              isDark
                ? 'text-neutral-300 hover:bg-[#c42b1c] hover:text-white'
                : 'text-neutral-600 hover:bg-[#c42b1c] hover:text-white'
            }`}
          >
            <X size={13} strokeWidth={1.7} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit}>
          <div className={`px-6 pt-5 pb-5 ${isDark ? 'bg-[#202020]' : 'bg-white'}`}>
            {/* Windows 11 Header Banner */}
            <div className="flex items-center justify-center gap-3 pb-5 mb-5 border-b border-black/[0.08] dark:border-white/[0.08]">
              <Win11Logo size={34} />
              <span
                className={`text-[28px] font-light tracking-[-0.02em] leading-none ${
                  isDark ? 'text-[#4cc2ff]' : 'text-[#0078d4]'
                }`}
              >
                Windows 11
              </span>
            </div>

            {/* Action Selector Row */}
            <div className="flex items-start gap-4">
              <div
                aria-hidden="true"
                className={`w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5 ${
                  isDark
                    ? 'bg-[#0078d4]/20 text-[#60cdff]'
                    : 'bg-[#0078d4]/10 text-[#0078d4]'
                }`}
              >
                <Monitor size={21} strokeWidth={1.7} />
              </div>

              <div className="flex-1 min-w-0">
                <label
                  htmlFor="win11-shutdown-select"
                  className="block text-[13px] font-normal mb-2"
                >
                  What do you want the computer to do?
                </label>
                <select
                  ref={selectRef}
                  id="win11-shutdown-select"
                  data-testid="win11-shutdown-select"
                  value={selectedAction}
                  onChange={(e) => setSelectedAction(e.target.value as Win11PowerAction)}
                  className={`w-full h-8 px-2.5 rounded-[5px] border text-[13px] outline-none transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-[#2b2b2b] border-white/[0.16] focus:border-[#4cc2ff] text-white'
                      : 'bg-white border-black/[0.22] focus:border-[#0078d4] text-[#111827]'
                  }`}
                >
                  {SHUT_DOWN_WINDOWS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p
                  data-testid="win11-shutdown-description"
                  className={`text-[12px] leading-[1.45] mt-2.5 min-h-[34px] ${
                    isDark ? 'text-neutral-300' : 'text-neutral-600'
                  }`}
                >
                  {activeOption.description}
                </p>
              </div>
            </div>
          </div>

          {/* Fluent Footer */}
          <div
            className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${
              isDark
                ? 'bg-[#1c1c1c] border-white/[0.08]'
                : 'bg-[#f3f3f3] border-black/[0.08]'
            }`}
          >
            <button
              type="submit"
              data-testid="win11-shutdown-ok"
              className="min-w-[82px] h-8 px-4 rounded-[5px] bg-[#0067c0] hover:bg-[#005fb8] active:bg-[#00529e] text-white text-[12.5px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0067c0]"
            >
              OK
            </button>
            <button
              type="button"
              data-testid="win11-shutdown-cancel"
              onClick={onClose}
              className={`min-w-[82px] h-8 px-4 rounded-[5px] border text-[12.5px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0067c0] ${
                isDark
                  ? 'bg-[#2d2d2d] hover:bg-[#353535] border-white/[0.12] text-white'
                  : 'bg-white hover:bg-[#f9f9f9] border-black/[0.14] text-[#1a1a1a]'
              }`}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
