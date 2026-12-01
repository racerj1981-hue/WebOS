/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Terminal,
  Code2,
  Network,
  Database,
  X,
  Trash2,
  RefreshCw,
  MousePointerClick,
  Smartphone,
  PanelBottom,
  PanelRight,
  Shield,
} from 'lucide-react';
import type { CookieDomainSummary } from '../../../utils/browserCookies';
import {
  DEVICE_EMULATION_PRESETS,
  type DeviceEmulationId,
} from '../../../utils/linwizeFeatures';

export interface DevToolsConsoleEntry {
  id: string;
  kind: 'input' | 'result' | 'error' | 'info' | 'warn';
  text: string;
}

export interface InspectedElementInfo {
  tag: string;
  id: string;
  classes: string;
  width: number;
  height: number;
  color: string;
  background: string;
  fontSize: string;
  fontFamily: string;
  display: string;
  textPreview: string;
  outerHtmlPreview: string;
}

export interface DevToolsNetworkEvent {
  method: string;
  url: string;
  status: string;
  duration: number;
  initiatorType: string;
}

interface NetworkRow {
  name: string;
  method?: string;
  initiatorType: string;
  duration: number;
  transferSize: number;
  status: string;
  blocked?: boolean;
}

interface StorageRow {
  key: string;
  value: string;
}

interface ChromeDevToolsProps {
  activeUrl: string;
  activeTitle: string;
  isDark: boolean;
  iframeEl?: HTMLIFrameElement | null;
  dockPosition: 'bottom' | 'right';
  onToggleDock: () => void;
  devicePreset: DeviceEmulationId;
  onChangeDevicePreset: (preset: DeviceEmulationId) => void;
  inspectMode: boolean;
  onToggleInspectMode: () => void;
  inspectedElement: InspectedElementInfo | null;
  externalConsoleLogs: DevToolsConsoleEntry[];
  onClearExternalLogs: () => void;
  externalNetworkEvents?: DevToolsNetworkEvent[];
  cookieDomains: CookieDomainSummary[];
  onDeleteDomainCookies: (domain: string) => void;
  blockedCount: number;
  recentBlockedDomains: string[];
  onClose: () => void;
}

type NetworkFilter = 'all' | 'doc' | 'js' | 'css' | 'img' | 'xhr';

function matchesNetworkFilter(row: NetworkRow, filter: NetworkFilter): boolean {
  if (filter === 'all') return true;
  const t = row.initiatorType.toLowerCase();
  const n = row.name.toLowerCase();
  if (filter === 'doc') return t === 'document' || t === 'navigation' || t === 'iframe';
  if (filter === 'js') return t === 'script' || n.endsWith('.js');
  if (filter === 'css') return t === 'link' || t === 'css' || n.endsWith('.css');
  if (filter === 'img') return t === 'img' || /\.(png|jpe?g|webp|gif|svg|ico)(?:\?|$)/.test(n);
  if (filter === 'xhr') return t === 'fetch' || t === 'xmlhttprequest';
  return true;
}

export const ChromeDevTools: React.FC<ChromeDevToolsProps> = ({
  activeUrl,
  activeTitle,
  isDark,
  iframeEl,
  dockPosition,
  onToggleDock,
  devicePreset,
  onChangeDevicePreset,
  inspectMode,
  onToggleInspectMode,
  inspectedElement,
  externalConsoleLogs,
  onClearExternalLogs,
  externalNetworkEvents = [],
  cookieDomains,
  onDeleteDomainCookies,
  blockedCount,
  recentBlockedDomains,
  onClose,
}) => {
  const [panelTab, setPanelTab] = useState<'elements' | 'console' | 'network' | 'application'>('console');
  const [consoleInput, setConsoleInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [cmdHistoryIdx, setCmdHistoryIdx] = useState(-1);
  const [localEntries, setLocalEntries] = useState<DevToolsConsoleEntry[]>([
    { id: 'welcome', kind: 'info', text: 'Chrome DevTools · Connected to Linwize Proxy Engine v5' },
  ]);
  const [domSnapshot, setDomSnapshot] = useState<string>('');
  const [networkRows, setNetworkRows] = useState<NetworkRow[]>([]);
  const [networkFilter, setNetworkFilter] = useState<NetworkFilter>('all');
  const [storageKind, setStorageKind] = useState<'cookies' | 'localStorage' | 'sessionStorage'>('cookies');
  const [storageRows, setStorageRows] = useState<StorageRow[]>([]);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  const combinedConsoleEntries = [...localEntries, ...externalConsoleLogs].slice(-120);

  // Auto-switch to Elements when user picks an element in the page
  useEffect(() => {
    if (inspectedElement) {
      setPanelTab('elements');
    }
  }, [inspectedElement]);

  const refreshDomAndNetwork = () => {
    // 1. DOM snapshot
    try {
      const doc = iframeEl?.contentDocument;
      if (doc && doc.documentElement) {
        const title = doc.title || activeTitle;
        const headTags = Array.from(doc.head?.children || [])
          .slice(0, 8)
          .map((el) => `    <${el.tagName.toLowerCase()}${el.id ? ` id="${el.id}"` : ''}>`)
          .join('\n');
        const bodyTags = Array.from(doc.body?.children || [])
          .slice(0, 22)
          .map((el) => {
            const cls =
              typeof el.className === 'string' && el.className.trim()
                ? ` class="${el.className.trim().slice(0, 48)}"`
                : '';
            const id = el.id ? ` id="${el.id}"` : '';
            const childCount = el.children.length;
            return `    <${el.tagName.toLowerCase()}${id}${cls}>${childCount > 0 ? ` <!-- ${childCount} children --> ` : ''}</${el.tagName.toLowerCase()}>`;
          })
          .join('\n');
        setDomSnapshot(
          `<!DOCTYPE html>\n<html lang="${doc.documentElement.lang || 'en'}">\n  <head>\n    <title>${title}</title>\n${headTags}\n  </head>\n  <body>\n${bodyTags}\n  </body>\n</html>`
        );
      } else {
        setDomSnapshot(
          `<!DOCTYPE html>\n<html>\n  <head>\n    <title>${activeTitle}</title>\n    <link rel="canonical" href="${activeUrl}" />\n  </head>\n  <body>\n    <!-- Active tab rendered as native Chrome view -->\n  </body>\n</html>`
        );
      }
    } catch {
      setDomSnapshot(`<!-- DOM inspection unavailable for ${activeUrl} -->`);
    }

    // 2. Network performance entries + Linwize Shield blocked domains
    try {
      const targetWin = iframeEl?.contentWindow || window;
      const perfEntries = targetWin.performance?.getEntriesByType('resource') as PerformanceResourceTiming[] | undefined;
      const rows: NetworkRow[] = [
        {
          name: activeUrl || 'chrome://newtab',
          initiatorType: 'document',
          duration: 42,
          transferSize: 18420,
          status: '200',
        },
      ];
      if (perfEntries && perfEntries.length > 0) {
        for (const e of perfEntries.slice(-40)) {
          const shortName = e.name.split('/').pop()?.split('?')[0] || e.name;
          rows.push({
            name: shortName.slice(0, 64),
            initiatorType: e.initiatorType || 'other',
            duration: Math.max(1, Math.round(e.duration)),
            transferSize: e.transferSize || 0,
            status: '200',
          });
        }
      }
      for (const liveEvt of externalNetworkEvents.slice(-50)) {
        const shortUrl = liveEvt.url.split('/').pop()?.split('?')[0] || liveEvt.url;
        rows.push({
          name: `${liveEvt.method} ${shortUrl}`.slice(0, 68),
          method: liveEvt.method,
          initiatorType: liveEvt.initiatorType || 'fetch',
          duration: Math.max(1, Math.round(liveEvt.duration || 1)),
          transferSize: 0,
          status: liveEvt.status || '200',
        });
      }
      for (const blockedHost of recentBlockedDomains.slice(0, 8)) {
        rows.push({
          name: blockedHost,
          initiatorType: 'script',
          duration: 0,
          transferSize: 0,
          status: 'blocked:shield',
          blocked: true,
        });
      }
      setNetworkRows(rows);
    } catch {
      setNetworkRows([
        { name: activeUrl, initiatorType: 'document', duration: 35, transferSize: 12000, status: '200' },
      ]);
    }

    // 3. Storage inspection
    try {
      const targetWin = iframeEl?.contentWindow || window;
      const store = storageKind === 'localStorage' ? targetWin.localStorage : targetWin.sessionStorage;
      const rows: StorageRow[] = [];
      for (let i = 0; i < Math.min(store.length, 40); i++) {
        const k = store.key(i);
        if (k !== null) {
          rows.push({ key: k, value: String(store.getItem(k) || '').slice(0, 140) });
        }
      }
      setStorageRows(rows);
    } catch {
      setStorageRows([]);
    }
  };

  useEffect(() => {
    refreshDomAndNetwork();
  }, [activeUrl, activeTitle, iframeEl, panelTab, storageKind, recentBlockedDomains.length, externalNetworkEvents.length]);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [combinedConsoleEntries.length]);

  const handleRunConsole = (e: React.FormEvent) => {
    e.preventDefault();
    const code = consoleInput.trim();
    if (!code) return;
    setCmdHistory((prev) => [code, ...prev.filter((c) => c !== code)].slice(0, 30));
    setCmdHistoryIdx(-1);
    setConsoleInput('');

    const inputEntry: DevToolsConsoleEntry = { id: `in-${Date.now()}`, kind: 'input', text: code };

    let resultEntry: DevToolsConsoleEntry;
    try {
      const targetWin = iframeEl?.contentWindow as (Window & { eval?: (s: string) => unknown }) | null;
      let val: unknown;
      if (targetWin && typeof targetWin.eval === 'function') {
        val = targetWin.eval(code);
      } else {
        const safeContext = {
          url: activeUrl,
          title: activeTitle,
          userAgent: navigator.userAgent,
          blockedAds: blockedCount,
        };
        if (code === 'location.href' || code === 'window.location.href') val = activeUrl;
        else if (code === 'document.title') val = activeTitle;
        else if (code === 'navigator.userAgent') val = navigator.userAgent;
        else {
          val = new Function('ctx', `with (ctx) { return (${code}); }`)(safeContext);
        }
      }
      const formatted =
        typeof val === 'string'
          ? JSON.stringify(val)
          : val === undefined
          ? 'undefined'
          : typeof val === 'object' && val !== null
          ? JSON.stringify(val, null, 2)?.slice(0, 500) || String(val)
          : String(val);
      resultEntry = { id: `res-${Date.now()}`, kind: 'result', text: formatted };
    } catch (err) {
      resultEntry = {
        id: `err-${Date.now()}`,
        kind: 'error',
        text: err instanceof Error ? err.message : String(err),
      };
    }

    setLocalEntries((prev) => [...prev, inputEntry, resultEntry].slice(-80));
  };

  const handleConsoleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
      e.preventDefault();
      const nextIdx = Math.min(cmdHistory.length - 1, cmdHistoryIdx + 1);
      setCmdHistoryIdx(nextIdx);
      setConsoleInput(cmdHistory[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cmdHistoryIdx <= 0) {
        setCmdHistoryIdx(-1);
        setConsoleInput('');
      } else {
        const nextIdx = cmdHistoryIdx - 1;
        setCmdHistoryIdx(nextIdx);
        setConsoleInput(cmdHistory[nextIdx]);
      }
    }
  };

  const filteredNetwork = networkRows.filter((r) => matchesNetworkFilter(r, networkFilter));

  const bgClass = isDark
    ? 'bg-[#202124] text-neutral-200 border-white/[0.12]'
    : 'bg-white text-neutral-800 border-black/[0.12]';
  const headerClass = isDark
    ? 'bg-[#292a2d] border-white/[0.08]'
    : 'bg-[#f1f3f4] border-black/[0.08]';

  return (
    <div
      data-testid="chrome-devtools-panel"
      className={`${
        dockPosition === 'right'
          ? 'w-[410px] h-full border-l shrink-0'
          : 'h-[260px] w-full border-t shrink-0'
      } flex flex-col select-text font-mono text-[11px] ${bgClass}`}
    >
      {/* DevTools Tab Bar */}
      <div className={`h-8 px-1.5 flex items-center justify-between border-b shrink-0 gap-1 ${headerClass}`}>
        <div className="flex items-center gap-0.5 h-full min-w-0 overflow-x-auto">
          <button
            type="button"
            onClick={onToggleInspectMode}
            title="Select an element in the page to inspect it"
            aria-label="Inspect element picker"
            className={`p-1.5 rounded transition-colors cursor-pointer shrink-0 ${
              inspectMode
                ? 'bg-[#1a73e8] text-white'
                : 'hover:bg-black/10 dark:hover:bg-white/10 opacity-80'
            }`}
          >
            <MousePointerClick size={13} />
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeDevicePreset(devicePreset === 'responsive' ? 'iphone-15' : 'responsive')
            }
            title="Toggle device toolbar (Mobile / Tablet emulation)"
            aria-label="Toggle device toolbar"
            className={`p-1.5 rounded transition-colors cursor-pointer shrink-0 ${
              devicePreset !== 'responsive'
                ? 'bg-[#1a73e8] text-white'
                : 'hover:bg-black/10 dark:hover:bg-white/10 opacity-80'
            }`}
          >
            <Smartphone size={13} />
          </button>

          <div className="w-[1px] h-4 bg-black/10 dark:bg-white/15 mx-1 shrink-0" />

          {[
            { id: 'elements' as const, label: 'Elements', icon: <Code2 size={12} /> },
            { id: 'console' as const, label: 'Console', icon: <Terminal size={12} /> },
            { id: 'network' as const, label: 'Network', icon: <Network size={12} /> },
            { id: 'application' as const, label: 'Application', icon: <Database size={12} /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPanelTab(item.id)}
              className={`h-full px-2.5 flex items-center gap-1.5 text-[11px] font-sans font-medium border-b-2 transition-colors cursor-pointer shrink-0 ${
                panelTab === item.id
                  ? isDark
                    ? 'border-[#8ab4f8] text-[#8ab4f8]'
                    : 'border-[#1a73e8] text-[#1a73e8]'
                  : 'border-transparent opacity-75 hover:opacity-100'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {devicePreset !== 'responsive' && (
            <select
              value={devicePreset}
              onChange={(e) => onChangeDevicePreset(e.target.value as DeviceEmulationId)}
              aria-label="Emulated device"
              className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.1] outline-none cursor-pointer"
            >
              {DEVICE_EMULATION_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id} className="text-neutral-900">
                  {preset.label}
                </option>
              ))}
            </select>
          )}
          {panelTab === 'console' && (
            <button
              type="button"
              onClick={() => {
                setLocalEntries([]);
                onClearExternalLogs();
              }}
              title="Clear console"
              className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <Trash2 size={12} />
            </button>
          )}
          <button
            type="button"
            onClick={refreshDomAndNetwork}
            title="Refresh snapshot"
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw size={12} />
          </button>
          <button
            type="button"
            onClick={onToggleDock}
            title={dockPosition === 'bottom' ? 'Dock to right' : 'Dock to bottom'}
            aria-label="Toggle DevTools dock side"
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            {dockPosition === 'bottom' ? <PanelRight size={12} /> : <PanelBottom size={12} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close DevTools"
            aria-label="Close DevTools"
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* DevTools Content */}
      {panelTab === 'console' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-3 py-1.5 space-y-1">
            {combinedConsoleEntries.map((entry) => (
              <div
                key={entry.id}
                className={`leading-relaxed whitespace-pre-wrap break-all ${
                  entry.kind === 'error'
                    ? 'text-red-500 bg-red-500/10 px-1.5 py-0.5 rounded'
                    : entry.kind === 'warn'
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded'
                    : entry.kind === 'info'
                    ? 'text-neutral-500 dark:text-neutral-400'
                    : entry.kind === 'input'
                    ? 'text-[#1a73e8] dark:text-[#8ab4f8]'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <span className="opacity-50 mr-1.5 select-none">
                  {entry.kind === 'input' ? '>' : entry.kind === 'result' ? '←' : entry.kind === 'warn' ? '⚠' : '•'}
                </span>
                {entry.text}
              </div>
            ))}
            <div ref={consoleEndRef} />
          </div>
          <form
            onSubmit={handleRunConsole}
            className="h-8 px-3 border-t border-inherit flex items-center gap-2 shrink-0"
          >
            <span className="text-[#1a73e8] dark:text-[#8ab4f8] font-bold select-none">&gt;</span>
            <input
              type="text"
              value={consoleInput}
              onChange={(e) => setConsoleInput(e.target.value)}
              onKeyDown={handleConsoleKeyDown}
              placeholder="Evaluate JavaScript (↑/↓ history)..."
              className="flex-1 bg-transparent outline-none text-[11px]"
            />
          </form>
        </div>
      )}

      {panelTab === 'elements' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="flex-1 overflow-auto p-3 border-r border-inherit">
            {inspectedElement ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-sans font-semibold text-xs text-[#1a73e8] dark:text-[#8ab4f8]">
                    &lt;{inspectedElement.tag}
                    {inspectedElement.id ? `#${inspectedElement.id}` : ''}
                    {inspectedElement.classes
                      ? `.${inspectedElement.classes.split(/\s+/).slice(0, 2).join('.')}`
                      : ''}
                    &gt;
                  </span>
                  <span className="text-[10px] opacity-70 tabular-nums">
                    {inspectedElement.width} × {inspectedElement.height}px
                  </span>
                </div>
                <pre className="p-2 rounded bg-black/[0.04] dark:bg-white/[0.05] text-[10px] leading-relaxed whitespace-pre-wrap break-all">
                  {inspectedElement.outerHtmlPreview}
                </pre>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="p-1.5 rounded bg-black/[0.03] dark:bg-white/[0.04]">
                    <span className="opacity-60">display: </span>
                    <span>{inspectedElement.display}</span>
                  </div>
                  <div className="p-1.5 rounded bg-black/[0.03] dark:bg-white/[0.04]">
                    <span className="opacity-60">font-size: </span>
                    <span>{inspectedElement.fontSize}</span>
                  </div>
                  <div className="p-1.5 rounded bg-black/[0.03] dark:bg-white/[0.04] truncate">
                    <span className="opacity-60">color: </span>
                    <span>{inspectedElement.color}</span>
                  </div>
                  <div className="p-1.5 rounded bg-black/[0.03] dark:bg-white/[0.04] truncate">
                    <span className="opacity-60">background: </span>
                    <span>{inspectedElement.background}</span>
                  </div>
                </div>
              </div>
            ) : (
              <pre className="text-[11px] leading-relaxed whitespace-pre-wrap text-[#1a73e8] dark:text-[#8ab4f8]">
                {domSnapshot}
              </pre>
            )}
          </div>
          {dockPosition === 'bottom' && (
            <div className="w-60 shrink-0 p-2.5 overflow-y-auto font-sans text-[11px] space-y-2 hidden md:block">
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-60">
                Computed &amp; Inspector
              </div>
              <div className="text-[11px] opacity-80 leading-relaxed">
                Click the <span className="font-semibold">Inspect</span> cursor icon above, then hover and click any element inside a proxied webpage to inspect its live box model and CSS styles.
              </div>
              <div className="pt-1 border-t border-inherit text-[10px] space-y-1 opacity-75">
                <div>Viewport: {DEVICE_EMULATION_PRESETS.find((d) => d.id === devicePreset)?.label}</div>
                <div>URL: {activeUrl.slice(0, 44)}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {panelTab === 'network' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-2.5 py-1 border-b border-inherit flex items-center justify-between gap-2 shrink-0 font-sans">
            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'doc', label: 'Doc' },
                  { id: 'js', label: 'JS' },
                  { id: 'css', label: 'CSS' },
                  { id: 'img', label: 'Img' },
                  { id: 'xhr', label: 'Fetch/XHR' },
                ] as { id: NetworkFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setNetworkFilter(f.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                    networkFilter === f.id
                      ? 'bg-[#1a73e8] text-white'
                      : 'hover:bg-black/10 dark:hover:bg-white/10 opacity-75'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0">
              <Shield size={11} />
              <span>{blockedCount} ads/trackers blocked</span>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className={`sticky top-0 ${headerClass}`}>
                <tr className="border-b border-inherit">
                  <th className="py-1 px-2.5 font-medium">Name</th>
                  <th className="py-1 px-2 font-medium w-24">Status</th>
                  <th className="py-1 px-2 font-medium w-20">Type</th>
                  <th className="py-1 px-2 font-medium w-20 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {filteredNetwork.map((row, idx) => (
                  <tr
                    key={`${row.name}-${idx}`}
                    className={
                      row.blocked
                        ? 'bg-red-500/[0.06] text-red-600 dark:text-red-400'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    }
                  >
                    <td className="py-1 px-2.5 truncate max-w-[260px]" title={row.name}>
                      {row.name}
                    </td>
                    <td
                      className={`py-1 px-2 ${
                        row.blocked || row.status === 'err' || /^[45]\d\d$/.test(row.status)
                          ? 'text-red-500 font-semibold'
                          : /^3\d\d$/.test(row.status)
                          ? 'text-amber-500 font-medium'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {row.status}
                    </td>
                    <td className="py-1 px-2 opacity-75">{row.initiatorType}</td>
                    <td className="py-1 px-2 text-right tabular-nums opacity-75">
                      {row.blocked ? '0 ms' : `${row.duration} ms`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {panelTab === 'application' && (
        <div className="flex-1 flex min-h-0 font-sans">
          <div className="w-36 shrink-0 border-r border-inherit p-1.5 flex flex-col gap-0.5 text-[11px]">
            {(
              [
                { id: 'cookies', label: `Cookies (${cookieDomains.length})` },
                { id: 'localStorage', label: 'Local Storage' },
                { id: 'sessionStorage', label: 'Session Storage' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStorageKind(item.id)}
                className={`px-2 py-1.5 rounded text-left cursor-pointer transition-colors ${
                  storageKind === item.id
                    ? isDark
                      ? 'bg-[#8ab4f8]/20 text-[#8ab4f8] font-medium'
                      : 'bg-[#d3e3fd] text-[#041e49] font-medium'
                    : 'hover:bg-black/5 dark:hover:bg-white/10 opacity-80'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-auto p-2">
            {storageKind === 'cookies' ? (
              cookieDomains.length === 0 ? (
                <div className="py-8 text-center text-xs opacity-60">
                  No Linwize proxy cookies stored yet. Visit a site like YouTube or GitHub to inspect live cookies.
                </div>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {cookieDomains.map((dom) => (
                    <div
                      key={dom.domain}
                      className="flex items-center justify-between py-1.5 px-2 text-[11px] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                    >
                      <span className="font-mono truncate">
                        {dom.domain}{' '}
                        <span className="opacity-60">({dom.count} cookies)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteDomainCookies(dom.domain)}
                        className="px-2 py-0.5 rounded text-[10px] text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : storageRows.length === 0 ? (
              <div className="py-8 text-center text-xs opacity-60">
                No {storageKind} keys in current context
              </div>
            ) : (
              <table className="w-full text-left border-collapse font-mono text-[10px]">
                <thead>
                  <tr className="border-b border-inherit opacity-70">
                    <th className="py-1 px-2 font-medium w-44">Key</th>
                    <th className="py-1 px-2 font-medium">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {storageRows.map((row) => (
                    <tr key={row.key}>
                      <td className="py-1 px-2 font-semibold truncate max-w-[170px]">{row.key}</td>
                      <td className="py-1 px-2 opacity-80 truncate max-w-[320px]">{row.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
