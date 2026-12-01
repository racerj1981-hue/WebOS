/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Win11Logo } from './Win11Icons';

interface WinverDialogProps {
  isOpen: boolean;
  onClose: () => void;
  isDark?: boolean;
}

export const WinverDialog: React.FC<WinverDialogProps> = ({
  isOpen,
  onClose,
  isDark = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="winver-dialog-backdrop"
      onClick={onClose}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/25 p-4 select-none font-sans"
    >
      <div
        data-testid="winver-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="winver-title"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={`w-[456px] max-w-[94vw] rounded-[8px] border overflow-hidden win11-menu-pop ${
          isDark
            ? 'bg-[#202020] text-neutral-100 border-white/[0.12] shadow-[0_24px_60px_rgba(0,0,0,0.75)]'
            : 'bg-[#f3f3f3] text-neutral-900 border-black/[0.1] shadow-[0_24px_60px_rgba(0,0,0,0.28)]'
        }`}
      >
        {/* Title bar */}
        <div className="h-8 pl-3.5 pr-0 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08]">
          <span id="winver-title" className="text-xs font-normal">
            About Windows
          </span>
          <button
            type="button"
            aria-label="Close About Windows"
            onClick={onClose}
            className="w-10 h-full flex items-center justify-center hover:bg-[#c42b1c] hover:text-white transition-colors cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>

        {/* Hero Windows 11 Wordmark Banner */}
        <div
          className={`px-7 py-6 flex flex-col items-center gap-2 border-b ${
            isDark ? 'bg-[#262629] border-white/[0.08]' : 'bg-white border-black/[0.07]'
          }`}
        >
          <div className="flex items-center gap-3">
            <Win11Logo size={38} />
            <span className="text-[30px] font-semibold tracking-tight text-[#0078D4] dark:text-[#60CDFF]">
              Windows 11
            </span>
          </div>
        </div>

        {/* Version & Build Metadata */}
        <div
          className={`px-7 py-5 text-xs leading-relaxed flex flex-col gap-3 ${
            isDark ? 'bg-[#202020]' : 'bg-[#fbfbfb]'
          }`}
        >
          <div className="space-y-0.5">
            <div className="font-semibold">Microsoft Windows</div>
            <div className="tabular-nums text-neutral-600 dark:text-neutral-300">
              Version 24H2 (OS Build 26100.2894)
            </div>
            <div className="text-neutral-600 dark:text-neutral-300">
              © Microsoft Corporation. All rights reserved.
            </div>
          </div>

          <p className="text-neutral-600 dark:text-neutral-300">
            The Windows 11 Pro operating system and its user interface are protected by trademark
            and other pending or existing intellectual property rights.
          </p>

          <div className="pt-1 text-neutral-600 dark:text-neutral-300">
            <div>This product is licensed under the Software License Terms to:</div>
            <div className="font-medium text-neutral-900 dark:text-white mt-0.5 pl-3">
              Windows User (Local Account)
            </div>
          </div>
        </div>

        {/* Footer OK Button */}
        <div className="px-5 py-3 flex justify-end border-t border-black/[0.06] dark:border-white/[0.08] bg-black/[0.025] dark:bg-black/25">
          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: 'var(--win-accent)' }}
            className="px-6 py-1.5 rounded-[4px] text-white text-xs font-medium hover:brightness-110 cursor-pointer"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
