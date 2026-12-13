/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Plus, ChevronDown, X, Trash2, Palette, Terminal as TermIcon, ZoomIn, ZoomOut } from 'lucide-react';
import { VirtualFileSystem } from '../../utils/fileSystem';
import {
  DEFAULT_ENV_VARS,
  isHexColorLight,
  parseAndExecuteCommand,
  parseCmdColorAttr,
  TerminalExecutionResult,
} from '../../utils/terminalParser';
import { useWindowChrome } from '../WindowFrame';

interface TerminalAppProps {
  fs: VirtualFileSystem;
  runningApps?: { id: string; name: string }[];
  initialShell?: 'cmd' | 'powershell';
  onAction?: (action: TerminalExecutionResult['action']) => void;
  onCloseWindow?: () => void;
}

interface TermSessionTab {
  id: string;
  shell: 'cmd' | 'powershell';
  title: string;
  cwdId: string;
  lines: string[];
  history: string[];
  historyIdx: number;
  draftInput: string;
  colorAttr: string;
  envVars: Record<string, string>;
}

const getInitialBanner = (shell: 'cmd' | 'powershell'): string[] =>
  shell === 'powershell'
    ? [
        'Windows PowerShell',
        'Copyright (C) Microsoft Corporation. All rights reserved.',
        '',
        'Install the latest PowerShell for new features and improvements! https://aka.ms/PSWindows',
        '',
      ]
    : [
        'Microsoft Windows [Version 10.0.26100.2894]',
        '(c) Microsoft Corporation. All rights reserved.',
        '',
      ];

const createTabSession = (shell: 'cmd' | 'powershell', idSuffix?: string): TermSessionTab => ({
  id: `term-${shell}-${idSuffix || Date.now()}`,
  shell,
  title: shell === 'powershell' ? 'Windows PowerShell' : 'Command Prompt',
  cwdId: 'desktop',
  lines: getInitialBanner(shell),
  history: [],
  historyIdx: -1,
  draftInput: '',
  colorAttr: '',
  envVars: { ...DEFAULT_ENV_VARS },
});

export const TerminalApp: React.FC<TerminalAppProps> = ({
  fs,
  runningApps = [],
  initialShell = 'cmd',
  onAction,
  onCloseWindow,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const setForceDarkCaption = windowChrome?.setForceDarkCaption;

  // Windows Terminal always uses a dark Mica tab strip (#202020), so keep window caption controls crisp white
  useEffect(() => {
    setForceDarkCaption?.(true);
    return () => setForceDarkCaption?.(false);
  }, [setForceDarkCaption]);

  const [tabs, setTabs] = useState<TermSessionTab[]>(() => [
    createTabSession(initialShell, '1'),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(`term-${initialShell}-1`);
  const [fontSize, setFontSize] = useState<number>(13);
  const [showProfileMenu, setShowProfileMenu] = useState<boolean>(false);
  const tabMatchesRef = useRef<{ prefix: string; matches: string[]; idx: number } | null>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentPath = fs.getPath(activeTab.cwdId);
  const promptPrefix =
    activeTab.shell === 'powershell' ? `PS ${currentPath}> ` : `${currentPath}>`;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [activeTab.lines.length, activeTabId]);

  useEffect(() => {
    const closeMenu = () => setShowProfileMenu(false);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const updateActiveTab = useCallback(
    (updater: (tab: TermSessionTab) => TermSessionTab) => {
      setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? updater(t) : t)));
    },
    [activeTab.id]
  );

  const setDraftInput = useCallback(
    (val: string) => {
      updateActiveTab((tab) => ({ ...tab, draftInput: val }));
    },
    [updateActiveTab]
  );

  const handleAddTab = useCallback((shell: 'cmd' | 'powershell') => {
    const newTab = createTabSession(shell, `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
    setShowProfileMenu(false);
    tabMatchesRef.current = null;
    setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  const handleCloseTab = useCallback(
    (tabId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (tabs.length === 1) {
        onCloseWindow?.();
        return;
      }
      const idx = tabs.findIndex((t) => t.id === tabId);
      const nextTabs = tabs.filter((t) => t.id !== tabId);
      setTabs(nextTabs);
      if (activeTabId === tabId) {
        setActiveTabId(nextTabs[Math.max(0, idx - 1)].id);
        tabMatchesRef.current = null;
        setTimeout(() => inputRef.current?.focus(), 0);
      }
    },
    [tabs, activeTabId, onCloseWindow]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    tabMatchesRef.current = null;
    const cmd = activeTab.draftInput;

    if (!cmd.trim()) {
      updateActiveTab((tab) => ({
        ...tab,
        draftInput: '',
        lines: [...tab.lines, `${promptPrefix}`],
      }));
      return;
    }

    const echoedLine = `${promptPrefix}${cmd}`;
    const result = parseAndExecuteCommand(cmd, activeTab.cwdId, fs, runningApps, activeTab.shell, {
      envVars: activeTab.envVars,
      commandHistory: activeTab.history,
    });

    updateActiveTab((tab) => {
      let nextTitle = tab.title;
      let nextColor = tab.colorAttr;
      let nextEnvVars = tab.envVars;

      if (result.action?.type === 'set_color') {
        nextColor = result.action.payload === '07' ? '' : result.action.payload;
      } else if (result.action?.type === 'set_title') {
        nextTitle = result.action.payload;
      } else if (result.action?.type === 'set_env') {
        nextEnvVars = { ...tab.envVars };
        const existingKey = Object.keys(nextEnvVars).find(
          (k) => k.toUpperCase() === result.action!.payload.toUpperCase()
        );
        nextEnvVars[existingKey || result.action.payload] = String(
          result.action.params?.value ?? ''
        );
      } else if (result.action?.type === 'unset_env') {
        nextEnvVars = { ...tab.envVars };
        for (const k of Object.keys(nextEnvVars)) {
          if (k.toUpperCase() === result.action.payload.toUpperCase()) {
            delete nextEnvVars[k];
          }
        }
      }

      return {
        ...tab,
        title: nextTitle,
        colorAttr: nextColor,
        envVars: nextEnvVars,
        draftInput: '',
        cwdId: result.newCwdId || tab.cwdId,
        history: [...tab.history, cmd],
        historyIdx: -1,
        lines: result.clearScreen
          ? []
          : result.output
          ? [...tab.lines, echoedLine, result.output, '']
          : [...tab.lines, echoedLine],
      };
    });

    if (result.action) {
      if (result.action.type === 'close_app' && result.action.payload === 'cmd') {
        handleCloseTab(activeTab.id);
      } else if (result.action.type === 'new_tab') {
        handleAddTab(result.action.payload === 'powershell' ? 'powershell' : 'cmd');
      } else if (
        result.action.type !== 'set_color' &&
        result.action.type !== 'set_title' &&
        result.action.type !== 'set_env' &&
        result.action.type !== 'unset_env'
      ) {
        onAction?.(result.action);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.key !== 'string') return;
    const keyLower = e.key.toLowerCase();

    // Windows Terminal tab shortcuts
    if (e.ctrlKey && e.shiftKey && keyLower === 't') {
      e.preventDefault();
      handleAddTab(activeTab.shell);
      return;
    }
    if (e.ctrlKey && e.shiftKey && keyLower === 'w') {
      e.preventDefault();
      handleCloseTab(activeTab.id);
      return;
    }
    if (e.ctrlKey && e.key === 'Tab') {
      e.preventDefault();
      if (tabs.length > 1) {
        const curIdx = tabs.findIndex((t) => t.id === activeTab.id);
        const delta = e.shiftKey ? -1 : 1;
        const nextIdx = (curIdx + delta + tabs.length) % tabs.length;
        setActiveTabId(tabs[nextIdx].id);
        tabMatchesRef.current = null;
      }
      return;
    }

    // Font zoom shortcuts (Ctrl+=, Ctrl+-, Ctrl+0)
    if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
      e.preventDefault();
      setFontSize((s) => Math.min(22, s + 1));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '-') {
      e.preventDefault();
      setFontSize((s) => Math.max(10, s - 1));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '0') {
      e.preventDefault();
      setFontSize(13);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && keyLower === 'c') {
      const sel = window.getSelection()?.toString();
      if (!sel) {
        e.preventDefault();
        const interrupted = `${promptPrefix}${activeTab.draftInput}^C`;
        tabMatchesRef.current = null;
        updateActiveTab((tab) => ({
          ...tab,
          draftInput: '',
          historyIdx: -1,
          lines: [...tab.lines, interrupted],
        }));
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && keyLower === 'l') {
      e.preventDefault();
      updateActiveTab((tab) => ({ ...tab, lines: [] }));
      return;
    }

    // Classic CMD Escape clears the current input line
    if (e.key === 'Escape') {
      e.preventDefault();
      tabMatchesRef.current = null;
      updateActiveTab((tab) => ({ ...tab, draftInput: '', historyIdx: -1 }));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (activeTab.history.length === 0) return;
      const nextIdx =
        activeTab.historyIdx === -1
          ? activeTab.history.length - 1
          : Math.max(0, activeTab.historyIdx - 1);
      updateActiveTab((tab) => ({
        ...tab,
        historyIdx: nextIdx,
        draftInput: tab.history[nextIdx],
      }));
      tabMatchesRef.current = null;
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (activeTab.historyIdx === -1) return;
      const nextIdx = activeTab.historyIdx + 1;
      if (nextIdx >= activeTab.history.length) {
        updateActiveTab((tab) => ({ ...tab, historyIdx: -1, draftInput: '' }));
      } else {
        updateActiveTab((tab) => ({
          ...tab,
          historyIdx: nextIdx,
          draftInput: tab.history[nextIdx],
        }));
      }
      tabMatchesRef.current = null;
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const parts = activeTab.draftInput.split(' ');
      const rawPartial = parts[parts.length - 1];
      const partial = rawPartial.replace(/^"/, '').toLowerCase();
      const children = fs.getChildren(activeTab.cwdId).map((c) => c.name);
      const cached = tabMatchesRef.current;

      let matches: string[];
      let idx = 0;
      if (cached && cached.matches.includes(rawPartial.replace(/^"(.*)"$/, '$1'))) {
        matches = cached.matches;
        idx = (cached.idx + 1) % matches.length;
      } else {
        matches = children.filter((name) => name.toLowerCase().startsWith(partial));
        if (matches.length === 0) return;
      }

      tabMatchesRef.current = { prefix: partial, matches, idx };
      const chosen = matches[idx];
      parts[parts.length - 1] = chosen.includes(' ') ? `"${chosen}"` : chosen;
      setDraftInput(parts.join(' '));
    } else {
      tabMatchesRef.current = null;
    }
  };

  const handleConsoleClick = () => {
    const sel = window.getSelection()?.toString();
    if (!sel) {
      inputRef.current?.focus();
    }
  };

  // Authentic Windows Terminal right-click: copy selection if highlighted, otherwise paste clipboard
  const handleConsoleContextMenu = async (e: React.MouseEvent) => {
    e.preventDefault();
    const sel = window.getSelection()?.toString();
    if (sel) {
      try {
        await navigator.clipboard?.writeText(sel);
      } catch {
        // Clipboard permission denied in sandboxed iframe — ignore gracefully
      }
      window.getSelection()?.removeAllRanges();
      inputRef.current?.focus();
      return;
    }
    try {
      const clipText = await navigator.clipboard?.readText();
      if (clipText) {
        const cleanClip = clipText.replace(/\r?\n/g, ' ');
        setDraftInput(`${activeTab.draftInput}${cleanClip}`);
      }
    } catch {
      // Clipboard read not permitted — focus input silently
    }
    inputRef.current?.focus();
  };

  const parsedColor = parseCmdColorAttr(activeTab.colorAttr);
  const bgHex =
    parsedColor?.bg || (activeTab.shell === 'powershell' ? '#012456' : '#0C0C0C');
  const fgHex =
    parsedColor?.fg || (activeTab.shell === 'powershell' ? '#EEEDF0' : '#CCCCCC');
  const isLightConsoleBg = isHexColorLight(bgHex);

  return (
    <div
      data-testid="windows-terminal-app"
      className="flex flex-col h-full w-full font-mono select-text overflow-hidden relative"
      style={{ backgroundColor: bgHex, color: fgHex, fontSize: `${fontSize}px` }}
      onClick={handleConsoleClick}
    >
      {/* Authentic Windows 11 Terminal Integrated Mica Tab Strip with Seamless Curved Active Tabs */}
      <div
        data-testid="terminal-tab-strip"
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        onClick={(e) => e.stopPropagation()}
        className="flex items-end bg-[#1e1f22]/92 backdrop-blur-xl pl-2 pr-[144px] pt-1.5 gap-1 select-none h-[38px] shrink-0 relative z-20"
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/[0.06]" />
        <div className="flex items-end gap-1 px-2 overflow-x-auto no-scrollbar max-w-[calc(100%-64px)]">
          {tabs.map((tab) => {
            const isCurrent = tab.id === activeTab.id;
            const tabColor = parseCmdColorAttr(tab.colorAttr);
            const tabBg = isCurrent
              ? tabColor?.bg || (tab.shell === 'powershell' ? '#012456' : '#0C0C0C')
              : undefined;
            const tabIsLight = isCurrent && tabBg ? isHexColorLight(tabBg) : false;

            return (
              <div
                key={tab.id}
                data-terminal-tab={tab.id}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={() => {
                  setActiveTabId(tab.id);
                  tabMatchesRef.current = null;
                  setTimeout(() => inputRef.current?.focus(), 0);
                }}
                style={isCurrent ? { backgroundColor: tabBg } : undefined}
                className={`group relative flex items-center gap-2 pl-3 pr-1.5 h-[31px] min-w-[148px] max-w-[215px] rounded-t-[8px] text-xs font-sans transition-colors duration-75 cursor-pointer shrink-0 ${
                  isCurrent
                    ? tabIsLight
                      ? 'text-neutral-900 font-medium z-10 shadow-[inset_0_1px_0_rgba(0,0,0,0.08)]'
                      : 'text-white font-medium z-10 shadow-[inset_0_1px_0_rgba(255,255,255,0.09)]'
                    : 'text-neutral-300/80 hover:bg-white/[0.07] hover:text-white mb-1 h-[27px] rounded-[6px]'
                }`}
              >
                {isCurrent && tabBg && (
                  <>
                    <svg
                      width="7"
                      height="7"
                      viewBox="0 0 7 7"
                      className="pointer-events-none absolute -left-[7px] bottom-0"
                      aria-hidden="true"
                    >
                      <path d="M7 0V7H0C3.87 7 7 3.87 7 0Z" fill={tabBg} />
                    </svg>
                    <svg
                      width="7"
                      height="7"
                      viewBox="0 0 7 7"
                      className="pointer-events-none absolute -right-[7px] bottom-0"
                      aria-hidden="true"
                    >
                      <path d="M0 0V7H7C3.13 7 0 3.87 0 0Z" fill={tabBg} />
                    </svg>
                  </>
                )}
                {tab.shell === 'powershell' ? (
                  <span className="inline-flex items-center justify-center w-4 h-3.5 rounded-[2.5px] bg-[#1D73C4] text-[9px] font-bold text-white font-mono shrink-0">
                    PS
                  </span>
                ) : (
                  <span className="inline-flex items-center justify-center w-4 h-3.5 rounded-[2.5px] bg-[#111111] border border-white/25 text-[9px] font-bold text-neutral-100 font-mono shrink-0">
                    &gt;_
                  </span>
                )}
                <span className="truncate flex-1">{tab.title}</span>
                <button
                  type="button"
                  aria-label={`Close ${tab.title}`}
                  onClick={(e) => handleCloseTab(tab.id, e)}
                  className={`p-0.5 rounded-[4px] opacity-70 group-hover:opacity-100 cursor-pointer ${
                    tabIsLight
                      ? 'hover:bg-black/[0.1] text-neutral-700 hover:text-neutral-950'
                      : 'hover:bg-white/[0.14] text-neutral-300 hover:text-white'
                  }`}
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Joined + New Tab & Profile Selector Chevron with anchored dropdown */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="relative flex items-center mb-1 bg-white/[0.06] rounded-[5px] border border-white/[0.06] shrink-0"
        >
          <button
            type="button"
            data-testid="terminal-new-tab-btn"
            onClick={() => handleAddTab(activeTab.shell)}
            aria-label="New tab"
            title="New tab (Ctrl+Shift+T)"
            className="px-1.5 py-1 text-neutral-200 hover:bg-white/[0.12] rounded-l-[5px] cursor-pointer"
          >
            <Plus size={13} />
          </button>
          <div className="w-px h-3.5 bg-white/[0.12]" />
          <button
            type="button"
            data-testid="terminal-profile-dropdown"
            onClick={(e) => {
              e.stopPropagation();
              setShowProfileMenu((v) => !v);
            }}
            aria-label="Open profile menu"
            title="New tab profile"
            className="px-1 py-1 text-neutral-200 hover:bg-white/[0.12] rounded-r-[5px] cursor-pointer"
          >
            <ChevronDown size={12} />
          </button>

          {/* Anchored Windows Terminal Profile & Quick Settings Dropdown */}
          {showProfileMenu && (
            <div
              data-testid="terminal-profile-menu"
              onClick={(e) => e.stopPropagation()}
              className="absolute top-[calc(100%+6px)] left-0 w-60 p-1 rounded-[8px] border border-[#3d3d3d] bg-[#2c2c2c] shadow-[0_14px_34px_rgba(0,0,0,0.48)] z-50 flex flex-col gap-0.5 text-xs font-sans text-neutral-100 win11-menu-pop"
            >
              <button
                type="button"
                onClick={() => handleAddTab('cmd')}
                className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[4px] hover:bg-white/[0.09] active:bg-white/[0.05] text-left cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-4 h-3.5 rounded-[2px] bg-[#111] border border-white/25 text-[9px] font-bold font-mono">
                    &gt;_
                  </span>
                  <span>Command Prompt</span>
                </span>
                <span className="text-[10px] text-neutral-400">CMD</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddTab('powershell')}
                className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[4px] hover:bg-white/[0.09] active:bg-white/[0.05] text-left cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-4 h-3.5 rounded-[2px] bg-[#1D73C4] text-[9px] font-bold font-mono">
                    PS
                  </span>
                  <span>Windows PowerShell</span>
                </span>
                <span className="text-[10px] text-neutral-400">PS</span>
              </button>
              <div className="h-px bg-white/[0.09] my-1" />
              <button
                type="button"
                onClick={() => {
                  updateActiveTab((tab) => ({ ...tab, colorAttr: '0a' }));
                  setShowProfileMenu(false);
                }}
                className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] hover:bg-white/[0.09] active:bg-white/[0.05] text-left cursor-pointer transition-colors"
              >
                <Palette size={13} className="text-emerald-400" />
                <span>Retro Green (COLOR 0A)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  updateActiveTab((tab) => ({ ...tab, colorAttr: '' }));
                  setShowProfileMenu(false);
                }}
                className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] hover:bg-white/[0.09] active:bg-white/[0.05] text-left cursor-pointer transition-colors"
              >
                <TermIcon size={13} className="text-neutral-300" />
                <span>Reset Default Colors</span>
              </button>
              <div className="h-px bg-white/[0.09] my-1" />
              <div className="flex items-center justify-between px-2.5 py-1 text-neutral-300">
                <span>Font Size ({fontSize}px)</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease font size"
                    onClick={() => setFontSize((s) => Math.max(10, s - 1))}
                    className="p-1 rounded-[4px] hover:bg-white/[0.12] cursor-pointer"
                  >
                    <ZoomOut size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label="Increase font size"
                    onClick={() => setFontSize((s) => Math.min(22, s + 1))}
                    className="p-1 rounded-[4px] hover:bg-white/[0.12] cursor-pointer"
                  >
                    <ZoomIn size={12} />
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateActiveTab((tab) => ({ ...tab, lines: [] }));
                  setShowProfileMenu(false);
                }}
                className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-[4px] hover:bg-white/[0.09] active:bg-white/[0.05] text-left cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Trash2 size={13} className="text-neutral-400" />
                  <span>Clear Buffer</span>
                </span>
                <span className="text-[10px] text-neutral-400">Ctrl+L</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Authentic Console Buffer */}
      <div
        onContextMenu={handleConsoleContextMenu}
        className={`flex-1 px-3 py-2.5 overflow-y-auto leading-[1.42] ${
          isLightConsoleBg ? '[color-scheme:light]' : '[color-scheme:dark]'
        }`}
        style={{ fontFamily: "'Cascadia Mono', 'Consolas', 'Courier New', monospace" }}
      >
        {activeTab.lines.map((line, idx) => (
          <div key={idx} className="whitespace-pre-wrap break-words min-h-[1.4em]">
            {line}
          </div>
        ))}

        {/* Continuous Inline Command Prompt Input */}
        <form onSubmit={handleSubmit} className="flex items-baseline whitespace-pre">
          <span className="shrink-0 select-none">{promptPrefix}</span>
          <input
            ref={inputRef}
            data-testid="terminal-input"
            type="text"
            value={activeTab.draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
            spellCheck={false}
            autoComplete="off"
            className="flex-1 min-w-[40px] bg-transparent border-none outline-none p-0 m-0 caret-current"
            style={{
              color: fgHex,
              fontSize: `${fontSize}px`,
              fontFamily: "'Cascadia Mono', 'Consolas', 'Courier New', monospace",
            }}
          />
        </form>
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
