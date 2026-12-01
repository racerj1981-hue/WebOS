/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { TerminalIcon } from './Win11Icons';

interface RunDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onRun: (cmd: string) => void;
  isDark?: boolean;
}

const QUICK_RUN_COMMANDS = [
  'winver',
  'invisiproxy',
  'mspaint',
  'photos',
  'clock',
  'stickynotes',
  'notepad',
  'calc',
  'cmd',
  'explorer',
  'taskmgr',
  'ms-settings:',
];

export const RunDialog: React.FC<RunDialogProps> = ({
  isOpen,
  onClose,
  onRun,
  isDark = false,
}) => {
  const [val, setVal] = useState<string>('winver');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (val.trim()) {
      onRun(val.trim());
      onClose();
    }
  };

  const micaBg = isDark
    ? 'bg-[#202020]/95 text-neutral-100 border-white/[0.1] shadow-[0_24px_54px_rgba(0,0,0,0.72)]'
    : 'bg-[#f3f3f3]/95 text-neutral-800 border-black/[0.09] shadow-[0_24px_54px_rgba(0,0,0,0.24)]';

  return (
    <div
      data-flyout="true"
      data-run-dialog="true"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed bottom-14 left-6 w-[416px] max-w-[92vw] rounded-[8px] border win11-acrylic overflow-hidden z-50 text-xs font-sans win11-menu-pop ${micaBg}`}
    >
      {/* Win11 Window Caption Strip */}
      <div className="flex items-center justify-between pl-3.5 pr-0 h-8 border-b border-black/[0.06] dark:border-white/[0.07]">
        <div className="flex items-center gap-2">
          <TerminalIcon size={15} />
          <span className="font-normal text-xs">Run</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Run dialog"
          className="w-10 h-full flex items-center justify-center hover:bg-[#c42b1c] hover:text-white transition-colors duration-75 cursor-pointer"
        >
          <X size={13} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col">
        <div className="p-4 flex flex-col gap-3 bg-white/75 dark:bg-[#272727]/80">
          <div className="flex items-start gap-3">
            <TerminalIcon size={28} className="shrink-0 mt-0.5" />
            <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
              Type the name of a program, folder, document, or Internet resource, and Windows will open it for you.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="win11-run-input" className="text-xs font-medium shrink-0">
              Open:
            </label>
            <input
              id="win11-run-input"
              list="win11-run-suggestions"
              type="text"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              autoFocus
              className="flex-1 px-2.5 py-1.5 rounded-[4px] border border-black/[0.12] dark:border-white/[0.12] bg-white dark:bg-[#1e1e1e] text-neutral-800 dark:text-neutral-100 outline-none text-xs win11-input-focus"
            />
            <datalist id="win11-run-suggestions">
              {QUICK_RUN_COMMANDS.map((cmd) => (
                <option key={cmd} value={cmd} />
              ))}
            </datalist>
          </div>

          <div className="flex items-center flex-wrap gap-1.5 pl-11">
            {['winver', 'invisiproxy', 'mspaint', 'photos', 'clock', 'cmd'].map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => setVal(cmd)}
                className="px-2 py-0.5 rounded-[4px] text-[10.5px] font-mono bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.09] dark:hover:bg-white/[0.12] text-neutral-600 dark:text-neutral-300 transition-colors cursor-pointer"
              >
                {cmd}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-black/[0.06] dark:border-white/[0.07] bg-black/[0.025] dark:bg-black/25">
          <button
            type="submit"
            style={{ backgroundColor: 'var(--win-accent)' }}
            className="px-5 py-1.5 rounded-[4px] hover:brightness-110 active:brightness-90 text-white font-medium text-xs transition-[filter] duration-75 cursor-pointer"
          >
            OK
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 win11-control text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
};
