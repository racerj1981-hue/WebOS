/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { X, Cpu, Moon, Zap, Trash2, Shield } from 'lucide-react';
import type { BrowserTabState } from '../../../utils/browserNavigation';
import { renderSiteFavicon } from './GoogleHome';

interface ChromeTaskManagerModalProps {
  isDark: boolean;
  tabs: BrowserTabState[];
  activeTabId: string;
  splitTabId: string | null;
  liveWebTabIds: Set<string>;
  sleepingTabIds: Set<string>;
  blockedAdsCount: number;
  onFocusTab: (tabId: string) => void;
  onSleepTab: (tabId: string) => void;
  onEndTabProcess: (tabId: string) => void;
  onClose: () => void;
}

export const ChromeTaskManagerModal: React.FC<ChromeTaskManagerModalProps> = ({
  isDark,
  tabs,
  activeTabId,
  splitTabId,
  liveWebTabIds,
  sleepingTabIds,
  blockedAdsCount,
  onFocusTab,
  onSleepTab,
  onEndTabProcess,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-[10000] bg-black/45 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="chrome-task-manager-modal"
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[80vh] ${
          isDark
            ? 'bg-[#292a2d] border-white/[0.14] text-neutral-100'
            : 'bg-white border-black/[0.12] text-neutral-900'
        }`}
      >
        <div className="px-4 py-3 border-b border-black/[0.08] dark:border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cpu size={16} className="text-[#1a73e8] dark:text-[#8ab4f8]" />
            <span className="text-sm font-semibold">Task Manager - Google Chrome</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Task Manager"
            className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead
              className={`sticky top-0 text-[11px] ${
                isDark ? 'bg-[#202124] text-neutral-400' : 'bg-[#f1f3f4] text-neutral-600'
              }`}
            >
              <tr className="border-b border-black/[0.08] dark:border-white/[0.08]">
                <th className="py-2 px-4 font-medium">Task</th>
                <th className="py-2 px-3 font-medium w-28">State</th>
                <th className="py-2 px-3 font-medium w-28 text-right">Memory</th>
                <th className="py-2 px-3 font-medium w-36 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {/* Core Browser Process */}
              <tr className="opacity-85">
                <td className="py-2 px-4 flex items-center gap-2 font-medium">
                  <Shield size={14} className="text-emerald-500 shrink-0" />
                  <span className="truncate">Browser · Linwize Proxy Engine v5 ({blockedAdsCount} blocked)</span>
                </td>
                <td className="py-2 px-3 text-emerald-600 dark:text-emerald-400 font-medium">System</td>
                <td className="py-2 px-3 text-right tabular-nums">64.2 MB</td>
                <td className="py-2 px-3 text-right text-[10px] opacity-50">Protected</td>
              </tr>

              {tabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                const isSplit = tab.id === splitTabId;
                const isWeb = tab.type === 'web';
                const isLive = isWeb && liveWebTabIds.has(tab.id);
                const isSleeping = isWeb && (sleepingTabIds.has(tab.id) || !isLive);
                const estMemory = isSleeping
                  ? '4.2 MB'
                  : isWeb
                  ? isActive
                    ? '118.4 MB'
                    : '84.6 MB'
                  : '24.8 MB';

                return (
                  <tr
                    key={tab.id}
                    className={`${
                      isActive
                        ? isDark
                          ? 'bg-[#8ab4f8]/10'
                          : 'bg-[#d3e3fd]/40'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <td className="py-2 px-4">
                      <button
                        type="button"
                        onClick={() => {
                          onFocusTab(tab.id);
                          onClose();
                        }}
                        className="flex items-center gap-2 text-left min-w-0 max-w-[300px] cursor-pointer"
                      >
                        <span className="shrink-0">
                          {renderSiteFavicon(tab.url, undefined, 14, tab.favicon)}
                        </span>
                        <span className="truncate font-medium">
                          Tab: {tab.title}
                        </span>
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 text-[#1a73e8] dark:text-[#8ab4f8] font-medium">
                          <Zap size={11} /> Active
                        </span>
                      ) : isSplit ? (
                        <span className="inline-flex items-center gap-1 text-indigo-500 font-medium">
                          <Zap size={11} /> Split
                        </span>
                      ) : isSleeping ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Moon size={11} /> Sleeping
                        </span>
                      ) : isLive ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Live (BG)</span>
                      ) : (
                        <span className="opacity-70">Ready</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums opacity-80">{estMemory}</td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {isWeb && !isActive && !isSplit && !isSleeping && (
                          <button
                            type="button"
                            onClick={() => onSleepTab(tab.id)}
                            title="Put tab to sleep (Memory Saver)"
                            className="px-2 py-0.5 rounded border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 text-[10px] cursor-pointer"
                          >
                            Sleep
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEndTabProcess(tab.id)}
                          disabled={tabs.length <= 1}
                          title="End tab process (close tab)"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/12 text-red-600 dark:text-red-400 hover:bg-red-500/20 disabled:opacity-35 text-[10px] font-medium cursor-pointer"
                        >
                          <Trash2 size={10} />
                          <span>End</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center justify-between text-[11px] opacity-75">
          <span>Shortcut: Shift+Esc · Memory Saver keeps up to 6 recent web tabs live</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1 rounded-full bg-[#1a73e8] text-white font-medium opacity-100 hover:bg-[#1557b0] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
