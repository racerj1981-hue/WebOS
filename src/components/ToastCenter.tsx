/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Bell, X } from 'lucide-react';
import { SystemNotification } from '../utils/win11Features';

interface ToastCenterProps {
  toasts: SystemNotification[];
  onDismiss: (id: string) => void;
  onOpenCenter?: () => void;
  isDark?: boolean;
}

export const ToastCenter: React.FC<ToastCenterProps> = ({
  toasts,
  onDismiss,
  onOpenCenter,
  isDark = false,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      data-toast-center="true"
      className="fixed bottom-14 right-3 z-[85] flex flex-col gap-2 w-80 max-w-[90vw] pointer-events-none"
    >
      {toasts.slice(0, 3).map((toast) => (
        <div
          key={toast.id}
          data-toast-item={toast.id}
          onClick={() => onOpenCenter?.()}
          className={`pointer-events-auto rounded-[8px] border win11-acrylic p-3 shadow-[0_14px_34px_rgba(0,0,0,0.28)] flex flex-col gap-1 cursor-pointer win11-flyout-bottom ${
            isDark
              ? 'bg-[#242424]/92 border-white/[0.1] text-neutral-100'
              : 'bg-[#f8f8f8]/94 border-black/[0.08] text-neutral-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Bell size={12} style={{ color: 'var(--win-accent)' }} className="shrink-0" />
              <span className="text-[11px] font-semibold truncate">{toast.title}</span>
            </div>
            <button
              type="button"
              aria-label={`Dismiss ${toast.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onDismiss(toast.id);
              }}
              className="p-0.5 rounded-[4px] win11-menu-item text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer shrink-0"
            >
              <X size={12} />
            </button>
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-300 leading-snug line-clamp-2">
            {toast.content}
          </p>
        </div>
      ))}
    </div>
  );
};
