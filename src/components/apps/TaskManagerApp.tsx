/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Activity,
  Layers,
  Cpu,
  HardDrive,
  XCircle,
  RefreshCw,
  Search,
  Play,
  Wifi,
  List,
  Zap,
  Leaf,
  ChevronDown,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { AppWindow, AppId } from '../../types';
import { renderAppIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';
import { computeTaskManagerTotals, getHeatmapTier } from '../../utils/win11AppsLogic';

interface TaskManagerAppProps {
  windows: AppWindow[];
  onCloseWindow: (id: string) => void;
  onLaunchApp?: (appId: AppId) => void;
  isDark?: boolean;
  fpsBoost?: boolean;
  onToggleFpsBoost?: () => void;
}

interface ProcessItem {
  id: string;
  name: string;
  type: 'app' | 'background' | 'windows';
  pid: number;
  cpu: number; // percentage
  memory: number; // in MB
  disk: number; // in MB/s
  network: number; // in Mbps
  status: 'Running' | 'Suspended' | 'Terminated';
  isWindow?: boolean;
  iconName?: string;
}

const INITIAL_BACKGROUND_PROCESSES: ProcessItem[] = [
  { id: 'proc-dwm', name: 'Desktop Window Manager', type: 'windows', pid: 1042, cpu: 1.4, memory: 64.2, disk: 0.1, network: 0.0, status: 'Running' },
  { id: 'proc-explorer', name: 'Windows Explorer', type: 'windows', pid: 2184, cpu: 0.9, memory: 128.4, disk: 0.3, network: 0.1, status: 'Running' },
  { id: 'proc-defender', name: 'Antimalware Service Executable', type: 'windows', pid: 4120, cpu: 1.1, memory: 152.6, disk: 0.8, network: 0.0, status: 'Running' },
  { id: 'proc-search', name: 'Windows Search Indexer', type: 'background', pid: 5214, cpu: 0.3, memory: 62.1, disk: 0.4, network: 0.0, status: 'Running' },
  { id: 'proc-onedrive', name: 'Microsoft OneDrive', type: 'background', pid: 3410, cpu: 0.2, memory: 41.8, disk: 0.0, network: 0.2, status: 'Running' },
  { id: 'proc-audio', name: 'Windows Audio Device Graph Isolation', type: 'windows', pid: 840, cpu: 0.1, memory: 19.4, disk: 0.0, network: 0.0, status: 'Running' },
  { id: 'proc-csrss', name: 'Client Server Runtime Process', type: 'windows', pid: 612, cpu: 0.1, memory: 8.6, disk: 0.0, network: 0.0, status: 'Running' },
  { id: 'proc-spooler', name: 'Spooler SubSystem App', type: 'background', pid: 2890, cpu: 0.0, memory: 14.2, disk: 0.0, network: 0.0, status: 'Running' },
];

type PerfResourceId = 'cpu' | 'memory' | 'disk' | 'wifi';

export const TaskManagerApp: React.FC<TaskManagerAppProps> = ({
  windows,
  onCloseWindow,
  onLaunchApp,
  isDark = false,
  fpsBoost = false,
  onToggleFpsBoost,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const [activeTab, setActiveTab] = useState<'processes' | 'performance' | 'startup' | 'details' | 'services'>('processes');
  const [activePerfResource, setActivePerfResource] = useState<PerfResourceId>('cpu');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [selectedProcId, setSelectedProcId] = useState<string | null>(null);
  const [efficiencyModeIds, setEfficiencyModeIds] = useState<Record<string, boolean>>({});
  const [bgProcesses, setBgProcesses] = useState<ProcessItem[]>(INITIAL_BACKGROUND_PROCESSES);
  const [appsExpanded, setAppsExpanded] = useState<boolean>(true);
  const [bgExpanded, setBgExpanded] = useState<boolean>(true);

  const [perfHistory, setPerfHistory] = useState<{
    cpu: number[];
    memory: number[];
    disk: number[];
    network: number[];
  }>({
    cpu: [12, 14, 18, 15, 20, 16, 14, 19, 22, 18, 15, 17, 16, 14, 21, 19, 15, 14, 16, 18],
    memory: [42, 42, 43, 43, 44, 44, 43, 45, 45, 44, 44, 45, 46, 45, 45, 46, 45, 46, 46, 47],
    disk: [2, 1, 4, 3, 2, 5, 1, 2, 8, 3, 1, 2, 1, 3, 2, 1, 4, 2, 1, 2],
    network: [0.1, 0.4, 0.2, 0.8, 1.2, 0.5, 0.2, 0.1, 0.3, 0.6, 0.2, 0.1, 0.5, 0.4, 0.2, 0.3, 0.1, 0.2, 0.4, 0.2],
  });

  const [startupApps, setStartupApps] = useState([
    { name: 'Microsoft OneDrive', publisher: 'Microsoft Corporation', status: 'Enabled', impact: 'Medium' },
    { name: 'SecurityHealthSystray', publisher: 'Microsoft Corporation', status: 'Enabled', impact: 'Low' },
    { name: 'Windows Terminal', publisher: 'Microsoft Corporation', status: 'Disabled', impact: 'None' },
    { name: 'Google Chrome', publisher: 'Google LLC', status: 'Enabled', impact: 'Low' },
    { name: 'WebGL 3D Compositor Host', publisher: 'Khronos Group', status: 'Enabled', impact: 'High' },
  ]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const activeWindowCount = windows.length;
      const baseCpu = Math.min(95, Math.floor(10 + Math.random() * 8 + activeWindowCount * 3.5));
      const baseMem = Math.min(92, Math.floor(40 + Math.random() * 3 + activeWindowCount * 2.2));
      const baseDisk = Math.floor(1 + Math.random() * 4);
      const baseNet = parseFloat((0.1 + Math.random() * 0.7).toFixed(1));

      setPerfHistory((prev) => ({
        cpu: [...prev.cpu.slice(1), baseCpu],
        memory: [...prev.memory.slice(1), baseMem],
        disk: [...prev.disk.slice(1), baseDisk],
        network: [...prev.network.slice(1), baseNet],
      }));

      setBgProcesses((prev) =>
        prev.map((p) => {
          if (p.status === 'Terminated') return p;
          const cpuDelta = Math.random() * 0.4 - 0.2;
          return {
            ...p,
            cpu: Math.max(0, parseFloat((p.cpu + cpuDelta).toFixed(1))),
          };
        })
      );
    }, 1500);

    return () => clearInterval(timer);
  }, [windows.length]);

  const foregroundProcesses: ProcessItem[] = useMemo(() => {
    return windows.map((w, idx) => ({
      id: w.id,
      name: w.title,
      type: 'app',
      pid: 6000 + idx * 112,
      cpu: parseFloat((0.8 + idx * 0.5 + (w.isMinimized ? 0.1 : 1.2)).toFixed(1)),
      memory: Number((95 + idx * 35 + (w.isMaximized ? 40 : 0)).toFixed(1)),
      disk: parseFloat((0.1 + (idx % 2) * 0.2).toFixed(1)),
      network: parseFloat((0.1 + (idx % 3) * 0.1).toFixed(1)),
      status: w.isMinimized ? 'Suspended' : 'Running',
      isWindow: true,
      iconName: w.iconName,
    }));
  }, [windows]);

  useEffect(() => {
    const allIds = [...foregroundProcesses.map((p) => p.id), ...bgProcesses.map((p) => p.id)];
    if (selectedProcId && !allIds.includes(selectedProcId)) {
      setSelectedProcId(allIds[0] || null);
    } else if (!selectedProcId && allIds.length > 0) {
      setSelectedProcId(allIds[0]);
    }
  }, [foregroundProcesses, bgProcesses, selectedProcId]);

  const handleEndTask = () => {
    if (!selectedProcId) return;
    const targetWin = windows.find((w) => w.id === selectedProcId);
    if (targetWin) {
      onCloseWindow(targetWin.id);
      setSelectedProcId(null);
      return;
    }
    const isBg = bgProcesses.some((p) => p.id === selectedProcId);
    if (isBg) {
      setBgProcesses((prev) => prev.filter((p) => p.id !== selectedProcId));
      setSelectedProcId(null);
    }
  };

  const [showRunModal, setShowRunModal] = useState<boolean>(false);
  const [newRunCmd, setNewRunCmd] = useState<string>('');

  const handleLaunchNewTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newRunCmd.toLowerCase().trim();
    if (clean && onLaunchApp) {
      if (clean.includes('chrome') || clean.includes('browser')) onLaunchApp('browser');
      else if (clean.includes('cmd') || clean.includes('terminal')) onLaunchApp('cmd');
      else if (clean.includes('calc')) onLaunchApp('calc');
      else if (clean.includes('note')) onLaunchApp('notepad');
      else if (clean.includes('file') || clean.includes('explorer')) onLaunchApp('explorer');
      else if (clean.includes('setting')) onLaunchApp('settings');
      else if (clean.includes('3d')) onLaunchApp('three3d');
      else onLaunchApp('cmd');
    }
    setNewRunCmd('');
    setShowRunModal(false);
  };

  const filterMatches = (text: string) =>
    !searchFilter.trim() || text.toLowerCase().includes(searchFilter.toLowerCase());

  const allProcesses = useMemo(
    () => [...foregroundProcesses, ...bgProcesses],
    [foregroundProcesses, bgProcesses]
  );

  const columnTotals = useMemo(
    () =>
      computeTaskManagerTotals(
        allProcesses.map((p) => ({
          cpu: efficiencyModeIds[p.id] ? p.cpu * 0.4 : p.cpu,
          memoryMb: p.memory,
          diskMb: p.disk,
          networkMbps: p.network,
        }))
      ),
    [allProcesses, efficiencyModeIds]
  );

  const currentCpu = perfHistory.cpu[perfHistory.cpu.length - 1] || 15;
  const currentMem = perfHistory.memory[perfHistory.memory.length - 1] || 45;
  const currentDisk = perfHistory.disk[perfHistory.disk.length - 1] || 2;
  const currentNet = perfHistory.network[perfHistory.network.length - 1] || 0.3;

  // Authentic Windows 11 Task Manager amber heatmap tints
  const heatmapClass = (tier: 0 | 1 | 2 | 3) => {
    if (tier === 0) return '';
    if (isDark) {
      if (tier === 3) return 'bg-[#7a4b00]/55 text-[#ffd98a]';
      if (tier === 2) return 'bg-[#664100]/40 text-[#ffe6b3]';
      return 'bg-[#543700]/22 text-neutral-200';
    }
    if (tier === 3) return 'bg-[#ffd873]/75 text-neutral-900';
    if (tier === 2) return 'bg-[#ffe8a6]/70 text-neutral-900';
    return 'bg-[#fff5d6]/75 text-neutral-800';
  };

  const shellBg = isDark ? 'bg-transparent text-neutral-100' : 'bg-transparent text-neutral-900';
  const canvasBg = isDark
    ? 'bg-[#25262a]/94 border-white/[0.07]'
    : 'bg-white/95 border-black/[0.065]';
  const rowHover = isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-black/[0.03]';

  const perfResources = [
    {
      id: 'cpu' as const,
      title: 'CPU',
      subtitle: `${currentCpu}% 3.42 GHz`,
      headline: 'Intel(R) Core(TM) i7-13700H',
      color: '#117dbb',
      fill: 'rgba(17, 125, 187, 0.16)',
      points: perfHistory.cpu.map((val, idx) => `${idx * 10.5},${100 - val}`).join(' '),
      unitTop: '% Utilization',
      unitBottom: '100%',
      stats: [
        { label: 'Utilization', value: `${currentCpu}%` },
        { label: 'Speed', value: '3.42 GHz' },
        { label: 'Processes', value: String(allProcesses.length + 148) },
        { label: 'Threads', value: '2,418' },
        { label: 'Handles', value: '86,420' },
        { label: 'Up time', value: '0:04:28:15' },
      ],
      specs: [
        { label: 'Base speed:', value: '2.40 GHz' },
        { label: 'Sockets:', value: '1' },
        { label: 'Cores:', value: '14' },
        { label: 'Logical processors:', value: '20' },
        { label: 'Virtualization:', value: 'Enabled' },
        { label: 'L1 / L2 / L3 cache:', value: '1.2 MB / 11.5 MB / 24.0 MB' },
      ],
    },
    {
      id: 'memory' as const,
      title: 'Memory',
      subtitle: `${((currentMem / 100) * 16).toFixed(1)}/16.0 GB (${currentMem}%)`,
      headline: '16.0 GB LPDDR5',
      color: '#8b12ae',
      fill: 'rgba(139, 18, 174, 0.16)',
      points: perfHistory.memory.map((val, idx) => `${idx * 10.5},${100 - val}`).join(' '),
      unitTop: 'Memory usage',
      unitBottom: '16.0 GB',
      stats: [
        { label: 'In use (Compressed)', value: `${((currentMem / 100) * 16).toFixed(1)} GB` },
        { label: 'Available', value: `${(16 - (currentMem / 100) * 16).toFixed(1)} GB` },
        { label: 'Committed', value: '9.4/20.0 GB' },
        { label: 'Cached', value: '4.8 GB' },
        { label: 'Paged pool', value: '512 MB' },
        { label: 'Non-paged pool', value: '384 MB' },
      ],
      specs: [
        { label: 'Speed:', value: '5200 MT/s' },
        { label: 'Slots used:', value: '2 of 2' },
        { label: 'Form factor:', value: 'Row of chips' },
        { label: 'Hardware reserved:', value: '318 MB' },
      ],
    },
    {
      id: 'disk' as const,
      title: 'Disk 0 (C:)',
      subtitle: `SSD (NVMe) • ${currentDisk}%`,
      headline: 'NVMe KXG80ZNV512G 512 GB',
      color: '#107c10',
      fill: 'rgba(16, 124, 16, 0.16)',
      points: perfHistory.disk.map((val, idx) => `${idx * 10.5},${100 - val * 10}`).join(' '),
      unitTop: 'Active time',
      unitBottom: '100%',
      stats: [
        { label: 'Active time', value: `${currentDisk}%` },
        { label: 'Average response time', value: '0.4 ms' },
        { label: 'Read speed', value: `${(currentDisk * 2.4).toFixed(1)} MB/s` },
        { label: 'Write speed', value: `${(currentDisk * 1.1).toFixed(1)} MB/s` },
      ],
      specs: [
        { label: 'Capacity:', value: '512 GB' },
        { label: 'Formatted:', value: '476 GB' },
        { label: 'System disk:', value: 'Yes' },
        { label: 'Type:', value: 'SSD (NVMe)' },
      ],
    },
    {
      id: 'wifi' as const,
      title: 'Wi-Fi',
      subtitle: `S: ${currentNet} R: ${(currentNet * 2.1).toFixed(1)} Mbps`,
      headline: 'Intel(R) Wi-Fi 6E AX211 160MHz',
      color: '#ca5010',
      fill: 'rgba(202, 80, 16, 0.16)',
      points: perfHistory.network.map((val, idx) => `${idx * 10.5},${100 - val * 40}`).join(' '),
      unitTop: 'Throughput',
      unitBottom: '100 Mbps',
      stats: [
        { label: 'Send', value: `${currentNet} Mbps` },
        { label: 'Receive', value: `${(currentNet * 2.1).toFixed(1)} Mbps` },
      ],
      specs: [
        { label: 'Adapter name:', value: 'Wi-Fi' },
        { label: 'SSID:', value: 'Windows11-5G' },
        { label: 'Connection type:', value: '802.11ax (Wi-Fi 6E)' },
        { label: 'IPv4 address:', value: '192.168.1.105' },
      ],
    },
  ];

  const selectedPerf = perfResources.find((r) => r.id === activePerfResource) || perfResources[0];

  const pageTitle =
    activeTab === 'processes'
      ? 'Processes'
      : activeTab === 'performance'
      ? 'Performance'
      : activeTab === 'startup'
      ? 'Startup apps'
      : activeTab === 'details'
      ? 'Details'
      : 'Services';

  return (
    <div className={`flex flex-col h-full w-full select-none text-xs font-sans overflow-hidden ${shellBg}`}>
      {/* 1. Authentic Windows 11 24H2 Seamless Mica Titlebar with Centered Search */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className="h-[46px] pl-3.5 pr-[140px] flex items-center justify-between gap-4 shrink-0 cursor-default"
      >
        <div className="flex items-center gap-2 shrink-0">
          {renderAppIcon('taskmgr', 16, 'shrink-0')}
          <span className="text-[12px] font-normal text-neutral-800 dark:text-neutral-200">
            Task Manager
          </span>
        </div>

        {/* Centered Iconic Windows 11 24H2 Task Manager Search Box */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="flex-1 max-w-[420px] mx-auto relative flex items-center"
        >
          <Search size={13} className="absolute left-3 text-neutral-500 dark:text-neutral-400 pointer-events-none" />
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Type a name, publisher, or PID to search"
            aria-label="Filter processes"
            className="w-full h-[30px] pl-8 pr-3 rounded-[5px] bg-white/88 dark:bg-white/[0.065] border border-black/[0.08] border-b-black/[0.20] dark:border-white/[0.08] dark:border-b-white/[0.22] text-[12px] outline-none win11-input-focus placeholder:text-neutral-500 dark:placeholder:text-neutral-400 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          />
        </div>

        <div className="w-4 shrink-0 hidden md:block" />
      </div>

      {/* 2. Main Body: Left Mica NavigationView + Rounded Top-Left Elevated Canvas */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Windows 11 Mica Nav Rail */}
        <nav
          aria-label="Task Manager sections"
          className="w-12 sm:w-[192px] flex flex-col justify-between px-1.5 pb-2.5 shrink-0"
        >
          <div className="flex flex-col gap-0.5">
            {[
              { id: 'processes', label: 'Processes', icon: Activity },
              { id: 'performance', label: 'Performance', icon: Cpu },
              { id: 'startup', label: 'Startup apps', icon: RefreshCw },
              { id: 'details', label: 'Details', icon: List },
              { id: 'services', label: 'Services', icon: Layers },
            ].map((tab) => {
              const Icon = tab.icon;
              const isTabActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`taskmgr-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`relative flex items-center gap-3 px-3 h-9 rounded-[5px] transition-colors text-[13px] text-left cursor-pointer ${
                    isTabActive
                      ? 'bg-black/[0.05] dark:bg-white/[0.07] text-neutral-900 dark:text-white font-medium'
                      : 'text-neutral-700 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                  title={tab.label}
                >
                  {isTabActive && (
                    <span
                      style={{ backgroundColor: 'var(--win-accent-adaptive)' }}
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full"
                    />
                  )}
                  <Icon size={16} strokeWidth={1.7} className="shrink-0" />
                  <span className="hidden sm:inline truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {onToggleFpsBoost && (
            <button
              type="button"
              onClick={onToggleFpsBoost}
              className="hidden sm:flex items-center gap-2.5 px-3 h-9 rounded-[5px] text-[12px] text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              title="Toggle Fluent FPS Boost"
            >
              <Zap size={15} className={fpsBoost ? 'text-emerald-500' : 'text-neutral-500'} />
              <span className="truncate">{fpsBoost ? 'FPS Boost: On' : 'FPS Boost: Off'}</span>
            </button>
          )}
        </nav>

        {/* Right Elevated WinUI 3 Content Canvas */}
        <div className={`flex-1 flex flex-col min-w-0 overflow-hidden rounded-tl-[8px] border-t border-l ${canvasBg}`}>
          {/* Page Title + Right-Aligned WinUI 3 Command Bar */}
          <div className="px-5 py-3 flex items-center justify-between gap-3 border-b border-black/[0.06] dark:border-white/[0.06] shrink-0">
            <h1 className="text-[19px] font-semibold tracking-[-0.01em]">{pageTitle}</h1>

            {(activeTab === 'processes' || activeTab === 'details') && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRunModal(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-[12px] font-normal transition-colors cursor-pointer"
                  title="Create a new task"
                >
                  <Plus size={14} />
                  <span className="hidden md:inline">Run new task</span>
                </button>

                <button
                  type="button"
                  onClick={handleEndTask}
                  disabled={!selectedProcId}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-[12px] transition-colors ${
                    selectedProcId
                      ? 'hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-neutral-800 dark:text-neutral-100 cursor-pointer'
                      : 'opacity-40 cursor-not-allowed'
                  }`}
                  title={selectedProcId ? 'End selected task' : 'Select a process to terminate'}
                >
                  <XCircle size={14} className={selectedProcId ? 'text-[#c42b1c] dark:text-red-400' : ''} />
                  <span>End task</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedProcId}
                  onClick={() => {
                    if (!selectedProcId) return;
                    setEfficiencyModeIds((prev) => ({
                      ...prev,
                      [selectedProcId]: !prev[selectedProcId],
                    }));
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-[12px] transition-colors ${
                    selectedProcId
                      ? efficiencyModeIds[selectedProcId]
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-medium cursor-pointer'
                        : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer'
                      : 'opacity-40 cursor-not-allowed'
                  }`}
                  title="Toggle Efficiency mode on selected process"
                >
                  <Leaf size={14} className="text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden lg:inline">Efficiency mode</span>
                </button>
              </div>
            )}
          </div>

          {/* Tab 1: Processes View (Authentic Windows 11 Stacked Utilization Header + Heatmap) */}
          {activeTab === 'processes' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Iconic Windows 11 Live Totals Header */}
              <div className="grid grid-cols-12 items-end border-b border-black/[0.08] dark:border-white/[0.08] bg-[#fafafa] dark:bg-[#232323] shrink-0">
                <div className="col-span-5 px-4 py-2 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 border-r border-black/[0.06] dark:border-white/[0.06]">
                  Name
                </div>
                <div className="col-span-1 px-2 py-2 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 text-center border-r border-black/[0.06] dark:border-white/[0.06]">
                  Status
                </div>
                <div className="col-span-2 px-3 py-1.5 text-right border-r border-black/[0.06] dark:border-white/[0.06]">
                  <div className="text-[16px] font-semibold tabular-nums leading-tight">{columnTotals.cpuPercent}%</div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">CPU</div>
                </div>
                <div className="col-span-2 px-3 py-1.5 text-right border-r border-black/[0.06] dark:border-white/[0.06]">
                  <div className="text-[16px] font-semibold tabular-nums leading-tight">{columnTotals.memoryPercent}%</div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Memory</div>
                </div>
                <div className="col-span-1 px-2 py-1.5 text-right border-r border-black/[0.06] dark:border-white/[0.06]">
                  <div className="text-[15px] font-semibold tabular-nums leading-tight">{columnTotals.diskPercent}%</div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Disk</div>
                </div>
                <div className="col-span-1 px-2 py-1.5 text-right">
                  <div className="text-[15px] font-semibold tabular-nums leading-tight">{columnTotals.networkPercent}%</div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Net</div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto">
                {/* Apps Group Header */}
                <button
                  type="button"
                  onClick={() => setAppsExpanded((v) => !v)}
                  className="w-full px-3 py-1.5 text-[12px] font-semibold text-neutral-700 dark:text-neutral-200 bg-black/[0.02] dark:bg-white/[0.02] border-b border-black/[0.05] dark:border-white/[0.05] flex items-center gap-1.5 cursor-pointer"
                >
                  {appsExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <span>Apps ({foregroundProcesses.length})</span>
                </button>

                {appsExpanded && (
                  foregroundProcesses.length === 0 ? (
                    <div className="px-6 py-3 text-neutral-500 dark:text-neutral-400 text-[12px]">
                      No foreground apps currently running.
                    </div>
                  ) : (
                    foregroundProcesses
                      .filter((p) => filterMatches(p.name))
                      .map((p) => {
                        const isSelected = selectedProcId === p.id;
                        const isEco = Boolean(efficiencyModeIds[p.id]);
                        const cpuVal = isEco ? Math.max(0.1, Number((p.cpu * 0.4).toFixed(1))) : p.cpu;
                        const cpuTier = getHeatmapTier(cpuVal, 1.5, 3.0);
                        const memTier = getHeatmapTier(p.memory, 110, 170);
                        const diskTier = getHeatmapTier(p.disk, 0.4, 1.0);
                        const netTier = getHeatmapTier(p.network, 0.3, 1.0);

                        return (
                          <div
                            key={p.id}
                            onClick={() => setSelectedProcId(p.id)}
                            className={`group grid grid-cols-12 items-stretch cursor-pointer text-[12px] border-b border-black/[0.04] dark:border-white/[0.04] transition-colors ${
                              isSelected
                                ? 'bg-[#0067c0]/[0.12] dark:bg-[#60cdff]/[0.14]'
                                : rowHover
                            }`}
                          >
                            <div className="col-span-5 px-4 py-1.5 truncate flex items-center gap-2 border-r border-black/[0.04] dark:border-white/[0.04]">
                              {renderAppIcon(p.iconName || 'explorer', 16, 'shrink-0')}
                              <span className="truncate">{p.name}</span>
                            </div>
                            <div className="col-span-1 px-2 py-1.5 flex items-center justify-center border-r border-black/[0.04] dark:border-white/[0.04]">
                              {isEco ? (
                                <span title="Efficiency mode" className="text-emerald-600 dark:text-emerald-400">
                                  <Leaf size={13} />
                                </span>
                              ) : (
                                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                                  {p.status === 'Suspended' ? 'Susp.' : ''}
                                </span>
                              )}
                            </div>
                            <div className={`col-span-2 px-3 py-1.5 text-right tabular-nums border-r border-black/[0.04] dark:border-white/[0.04] ${heatmapClass(cpuTier)}`}>
                              {cpuVal.toFixed(1)}%
                            </div>
                            <div className={`col-span-2 px-3 py-1.5 text-right tabular-nums border-r border-black/[0.04] dark:border-white/[0.04] ${heatmapClass(memTier)}`}>
                              {p.memory.toFixed(1)} MB
                            </div>
                            <div className={`col-span-1 px-2 py-1.5 text-right tabular-nums border-r border-black/[0.04] dark:border-white/[0.04] ${heatmapClass(diskTier)}`}>
                              {p.disk.toFixed(1)}
                            </div>
                            <div className={`col-span-1 px-2 py-1.5 text-right tabular-nums ${heatmapClass(netTier)}`}>
                              {p.network.toFixed(1)}
                            </div>
                          </div>
                        );
                      })
                  )
                )}

                {/* Background Processes Group Header */}
                <button
                  type="button"
                  onClick={() => setBgExpanded((v) => !v)}
                  className="w-full px-3 py-1.5 text-[12px] font-semibold text-neutral-700 dark:text-neutral-200 bg-black/[0.02] dark:bg-white/[0.02] border-y border-black/[0.05] dark:border-white/[0.05] flex items-center gap-1.5 cursor-pointer"
                >
                  {bgExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <span>Background processes ({bgProcesses.length})</span>
                </button>

                {bgExpanded &&
                  bgProcesses
                    .filter((p) => filterMatches(p.name))
                    .map((p) => {
                      const isSelected = selectedProcId === p.id;
                      const isEco = Boolean(efficiencyModeIds[p.id]);
                      const cpuVal = isEco ? Math.max(0.0, Number((p.cpu * 0.4).toFixed(1))) : p.cpu;
                      const cpuTier = getHeatmapTier(cpuVal, 1.0, 2.5);
                      const memTier = getHeatmapTier(p.memory, 80, 140);
                      const diskTier = getHeatmapTier(p.disk, 0.5, 1.2);
                      const netTier = getHeatmapTier(p.network, 0.2, 0.8);

                      return (
                        <div
                          key={p.id}
                          onClick={() => setSelectedProcId(p.id)}
                          className={`group grid grid-cols-12 items-stretch cursor-pointer text-[12px] border-b border-black/[0.04] dark:border-white/[0.04] transition-colors ${
                            isSelected
                              ? 'bg-[#0067c0]/[0.12] dark:bg-[#60cdff]/[0.14]'
                              : rowHover
                          }`}
                        >
                          <div className="col-span-5 px-4 py-1.5 truncate flex items-center gap-2 border-r border-black/[0.04] dark:border-white/[0.04]">
                            <div className="w-4 h-4 rounded-[3px] bg-neutral-200 dark:bg-neutral-700 flex items-center justify-center shrink-0">
                              <Cpu size={10} className="text-neutral-600 dark:text-neutral-300" />
                            </div>
                            <span className="truncate text-neutral-800 dark:text-neutral-200">{p.name}</span>
                          </div>
                          <div className="col-span-1 px-2 py-1.5 flex items-center justify-center border-r border-black/[0.04] dark:border-white/[0.04]">
                            {isEco && (
                              <span title="Efficiency mode" className="text-emerald-600 dark:text-emerald-400">
                                <Leaf size={13} />
                              </span>
                            )}
                          </div>
                          <div className={`col-span-2 px-3 py-1.5 text-right tabular-nums border-r border-black/[0.04] dark:border-white/[0.04] ${heatmapClass(cpuTier)}`}>
                            {cpuVal.toFixed(1)}%
                          </div>
                          <div className={`col-span-2 px-3 py-1.5 text-right tabular-nums border-r border-black/[0.04] dark:border-white/[0.04] ${heatmapClass(memTier)}`}>
                            {p.memory.toFixed(1)} MB
                          </div>
                          <div className={`col-span-1 px-2 py-1.5 text-right tabular-nums border-r border-black/[0.04] dark:border-white/[0.04] ${heatmapClass(diskTier)}`}>
                            {p.disk.toFixed(1)}
                          </div>
                          <div className={`col-span-1 px-2 py-1.5 text-right tabular-nums ${heatmapClass(netTier)}`}>
                            {p.network.toFixed(1)}
                          </div>
                        </div>
                      );
                    })}
              </div>
            </div>
          )}

          {/* Tab 2: Authentic Windows 11 Split-Pane Performance View */}
          {activeTab === 'performance' && (
            <div className="flex-1 flex min-h-0 overflow-hidden">
              {/* Left Mini-Sparkline Resource List */}
              <div className="w-[215px] border-r border-black/[0.06] dark:border-white/[0.06] p-2 flex flex-col gap-1 overflow-y-auto shrink-0">
                {perfResources.map((res) => {
                  const selected = res.id === activePerfResource;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => setActivePerfResource(res.id)}
                      className={`flex items-center gap-2.5 p-2 rounded-[5px] text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-black/[0.06] dark:bg-white/[0.09]'
                          : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div
                        className="w-[54px] h-[38px] rounded-[3px] border shrink-0 overflow-hidden"
                        style={{
                          borderColor: `${res.color}70`,
                          backgroundColor: isDark ? 'rgba(0,0,0,0.22)' : '#ffffff',
                        }}
                      >
                        <svg className="w-full h-full" viewBox="0 0 200 100" preserveAspectRatio="none">
                          <polygon fill={res.fill} points={`0,100 ${res.points} 200,100`} />
                          <polyline fill="none" stroke={res.color} strokeWidth="3" points={res.points} />
                        </svg>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold truncate">{res.title}</div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate tabular-nums">
                          {res.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Detailed Live Graph & Hardware Telemetry */}
              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
                <div className="flex items-baseline justify-between gap-4 flex-wrap">
                  <h2 className="text-[22px] font-semibold tracking-tight">{selectedPerf.title}</h2>
                  <span className="text-[13px] text-neutral-600 dark:text-neutral-300 font-medium">
                    {selectedPerf.headline}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">
                    <span>{selectedPerf.unitTop}</span>
                    <span>{selectedPerf.unitBottom}</span>
                  </div>
                  <div
                    className="h-44 w-full rounded-[4px] border overflow-hidden relative"
                    style={{
                      borderColor: `${selectedPerf.color}70`,
                      backgroundColor: isDark ? '#1e1e1e' : '#ffffff',
                    }}
                  >
                    <svg className="w-full h-full" viewBox="0 0 200 100" preserveAspectRatio="none">
                      {[20, 40, 60, 80].map((y) => (
                        <line key={`h-${y}`} x1="0" y1={y} x2="200" y2={y} stroke={selectedPerf.color} strokeOpacity="0.18" strokeWidth="0.6" />
                      ))}
                      {[20, 40, 60, 80, 100, 120, 140, 160, 180].map((x) => (
                        <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="100" stroke={selectedPerf.color} strokeOpacity="0.16" strokeWidth="0.6" />
                      ))}
                      <polygon fill={selectedPerf.fill} points={`0,100 ${selectedPerf.points} 200,100`} />
                      <polyline
                        fill="none"
                        stroke={selectedPerf.color}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={selectedPerf.points}
                      />
                    </svg>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                    <span>60 seconds</span>
                    <span>0</span>
                  </div>
                </div>

                {/* Windows 11 2-Column Stats & Hardware Specs */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-3 gap-x-4">
                    {selectedPerf.stats.map((st) => (
                      <div key={st.label}>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{st.label}</div>
                        <div className="text-[18px] font-normal tabular-nums mt-0.5">{st.value}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col gap-1.5 text-[12px]">
                    {selectedPerf.specs.map((sp) => (
                      <div key={sp.label} className="flex items-center justify-between gap-4">
                        <span className="text-neutral-500 dark:text-neutral-400">{sp.label}</span>
                        <span className="font-medium tabular-nums text-right">{sp.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* FPS Boost Integration Card */}
                {onToggleFpsBoost && (
                  <div className="mt-2 p-3 rounded-[6px] border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Zap size={15} className={fpsBoost ? 'text-emerald-500' : 'text-neutral-500'} />
                      <div>
                        <div className="font-semibold text-[12px]">
                          {fpsBoost ? 'FPS Boost Active' : 'Standard Fluent Compositor'}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {fpsBoost
                            ? 'Reduced transparency and shadows for maximum frame rate'
                            : 'Full Acrylic transparency and animations enabled'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleFpsBoost}
                      style={fpsBoost ? undefined : { backgroundColor: 'var(--win-accent)' }}
                      className={`px-3 py-1.5 rounded-[4px] text-[12px] font-medium shrink-0 cursor-pointer transition-colors ${
                        fpsBoost
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'text-white hover:brightness-110'
                      }`}
                    >
                      {fpsBoost ? 'Disable Boost' : 'Enable FPS Boost'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Startup Apps View */}
          {activeTab === 'startup' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="grid grid-cols-12 px-4 py-2 border-b border-black/[0.07] dark:border-white/[0.07] text-[11px] font-medium text-neutral-500 dark:text-neutral-400 bg-black/[0.02] dark:bg-white/[0.02]">
                <span className="col-span-5">Name</span>
                <span className="col-span-4">Publisher</span>
                <span className="col-span-2">Status</span>
                <span className="col-span-1 text-right">Startup impact</span>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                {startupApps.map((app, idx) => (
                  <div key={idx} className={`grid grid-cols-12 items-center px-4 py-2.5 text-[12px] ${rowHover}`}>
                    <span className="col-span-5 font-medium truncate">{app.name}</span>
                    <span className="col-span-4 text-neutral-500 dark:text-neutral-400 truncate">{app.publisher}</span>
                    <div className="col-span-2">
                      <button
                        type="button"
                        onClick={() => {
                          setStartupApps((prev) =>
                            prev.map((a, i) => (i === idx ? { ...a, status: a.status === 'Enabled' ? 'Disabled' : 'Enabled' } : a))
                          );
                        }}
                        className={`text-[11px] font-medium px-2.5 py-0.5 rounded-[4px] cursor-pointer transition-colors ${
                          app.status === 'Enabled'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                            : 'bg-neutral-500/12 text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {app.status}
                      </button>
                    </div>
                    <span className="col-span-1 text-right text-neutral-500 dark:text-neutral-400">{app.impact}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 4: Details View */}
          {activeTab === 'details' && (
            <div className="flex-1 flex flex-col overflow-hidden" data-testid="taskmgr-details-view">
              <div className="grid grid-cols-12 px-4 py-2 border-b border-black/[0.07] dark:border-white/[0.07] text-[11px] font-medium text-neutral-500 dark:text-neutral-400 bg-black/[0.02] dark:bg-white/[0.02]">
                <span className="col-span-4">Name</span>
                <span className="col-span-2">PID</span>
                <span className="col-span-2">Status</span>
                <span className="col-span-2">User name</span>
                <span className="col-span-2 text-right">Memory (active private working set)</span>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-black/[0.04] dark:divide-white/[0.04]">
                {allProcesses
                  .filter((p) => filterMatches(p.name))
                  .map((p) => (
                    <div
                      key={`detail-${p.id}`}
                      onClick={() => setSelectedProcId(p.id)}
                      className={`grid grid-cols-12 items-center px-4 py-2 text-[12px] cursor-pointer ${
                        selectedProcId === p.id
                          ? 'bg-[#0067c0]/[0.12] dark:bg-[#60cdff]/[0.14] font-medium'
                          : rowHover
                      }`}
                    >
                      <span className="col-span-4 truncate">{p.name}</span>
                      <span className="col-span-2 tabular-nums text-neutral-500 dark:text-neutral-400">{p.pid}</span>
                      <span className="col-span-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                        {efficiencyModeIds[p.id] ? 'Efficiency' : p.status}
                      </span>
                      <span className="col-span-2 text-neutral-500 dark:text-neutral-400 truncate">
                        {p.type === 'windows' ? 'SYSTEM' : 'User'}
                      </span>
                      <span className="col-span-2 text-right tabular-nums text-neutral-600 dark:text-neutral-300">
                        {Math.round(p.memory * 1024).toLocaleString()} K
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Tab 5: Services View */}
          {activeTab === 'services' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="grid grid-cols-12 px-4 py-2 border-b border-black/[0.07] dark:border-white/[0.07] text-[11px] font-medium text-neutral-500 dark:text-neutral-400 bg-black/[0.02] dark:bg-white/[0.02]">
                <span className="col-span-3">Name</span>
                <span className="col-span-2">PID</span>
                <span className="col-span-5">Description</span>
                <span className="col-span-2 text-right">Status</span>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-black/[0.04] dark:divide-white/[0.04]">
                {[
                  { name: 'AppXSvc', pid: 1420, desc: 'AppX Deployment Service (AppXSVC)', status: 'Running' },
                  { name: 'AudioSrv', pid: 840, desc: 'Windows Audio', status: 'Running' },
                  { name: 'CryptSvc', pid: 1120, desc: 'Cryptographic Services', status: 'Running' },
                  { name: 'Dhcp', pid: 980, desc: 'DHCP Client', status: 'Running' },
                  { name: 'EventLog', pid: 560, desc: 'Windows Event Log', status: 'Running' },
                  { name: 'LanmanServer', pid: 1800, desc: 'Server', status: 'Stopped' },
                  { name: 'PlugPlay', pid: 720, desc: 'Plug and Play', status: 'Running' },
                  { name: 'Spooler', pid: 2890, desc: 'Print Spooler', status: 'Running' },
                  { name: 'W32Time', pid: 0, desc: 'Windows Time', status: 'Stopped' },
                  { name: 'WinDefend', pid: 4120, desc: 'Microsoft Defender Antivirus Service', status: 'Running' },
                ].map((svc, i) => (
                  <div key={i} className={`grid grid-cols-12 items-center px-4 py-2 text-[12px] ${rowHover}`}>
                    <span className="col-span-3 font-medium truncate">{svc.name}</span>
                    <span className="col-span-2 tabular-nums text-neutral-500 dark:text-neutral-400">{svc.pid || ''}</span>
                    <span className="col-span-5 text-neutral-600 dark:text-neutral-300 truncate">{svc.desc}</span>
                    <span className={`col-span-2 text-right text-[11px] ${
                      svc.status === 'Running' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
                    }`}>
                      {svc.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create New Task Modal (WinUI 3 Dialog) */}
      {showRunModal && (
        <div className="absolute inset-0 bg-black/35 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleLaunchNewTask}
            className={`w-full max-w-sm p-5 rounded-[8px] border shadow-2xl flex flex-col gap-3 win11-menu-pop ${
              isDark ? 'bg-[#2c2c2c] border-white/[0.1] text-white' : 'bg-white border-black/[0.1] text-neutral-900'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-[14px]">
              <Play size={15} style={{ color: 'var(--win-accent)' }} />
              <span>Create new task</span>
            </div>
            <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
              Type the name of a program, folder, document, or Internet resource, and Windows will open it for you.
            </p>
            <input
              type="text"
              value={newRunCmd}
              onChange={(e) => setNewRunCmd(e.target.value)}
              placeholder="Open: chrome, cmd, calc, notepad, explorer"
              className="px-3 py-1.5 rounded-[4px] border border-black/[0.14] dark:border-white/[0.14] bg-white dark:bg-[#1f1f1f] text-[12px] outline-none win11-input-focus"
              autoFocus
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                style={{ backgroundColor: 'var(--win-accent)' }}
                className="px-5 py-1.5 rounded-[4px] text-[12px] text-white font-medium hover:brightness-110 cursor-pointer"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => setShowRunModal(false)}
                className="px-5 py-1.5 rounded-[4px] text-[12px] win11-control cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
