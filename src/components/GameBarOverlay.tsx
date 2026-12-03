/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Camera,
  Circle,
  Square,
  Volume2,
  Activity,
  Pin,
  PinOff,
  X,
  Mic,
  MicOff,
  Sliders,
  Gamepad2,
} from 'lucide-react';
import {
  GameBarMetricsSample,
  GameBarWidgetsState,
  stepGameBarMetrics,
  toggleGameBarWidget,
} from '../utils/win11PowerFeatures';

interface GameBarOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  volume: number;
  onVolumeChange: (nextVolume: number) => void;
  openWindowCount: number;
  onTakeScreenshot: () => void;
  onNotify?: (title: string, content: string) => void;
}

export const GameBarOverlay: React.FC<GameBarOverlayProps> = ({
  isOpen,
  onClose,
  volume,
  onVolumeChange,
  openWindowCount,
  onTakeScreenshot,
  onNotify,
}) => {
  const [widgets, setWidgets] = useState<GameBarWidgetsState>({
    capture: true,
    audio: true,
    performance: true,
    pinnedPerfHud: false,
  });
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [appVolumes, setAppVolumes] = useState({
    chrome: 90,
    system: 75,
    store: 80,
  });
  const [metrics, setMetrics] = useState<GameBarMetricsSample>({
    fps: 60,
    cpu: 18,
    gpu: 24,
    vram: 31,
    ram: 46,
  });
  const [history, setHistory] = useState<number[]>([22, 24, 21, 26, 23, 25, 22, 24, 27, 25, 23, 24]);
  const [clockLabel, setClockLabel] = useState(() =>
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  );

  // Tick telemetry only while Game Bar or its pinned Performance HUD is visible
  useEffect(() => {
    if (!isOpen && !widgets.pinnedPerfHud) return;
    let tick = 1;
    const id = window.setInterval(() => {
      tick += 1;
      setClockLabel(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
      setMetrics((prev) => {
        const next = stepGameBarMetrics(prev, openWindowCount, tick);
        setHistory((h) => [...h.slice(-15), next.gpu]);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, widgets.pinnedPerfHud, openWindowCount]);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const formatRecordTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      const duration = formatRecordTime(recordSeconds);
      setIsRecording(false);
      setRecordSeconds(0);
      onNotify?.('Game Bar Capture', `Game clip saved (${duration}) to Videos\\Captures.`);
    } else {
      setRecordSeconds(0);
      setIsRecording(true);
    }
  };

  const renderSparkline = (values: number[]) => {
    const max = 100;
    const w = 180;
    const h = 34;
    const step = w / Math.max(1, values.length - 1);
    const points = values
      .map((v, idx) => `${Math.round(idx * step)},${Math.round(h - (v / max) * (h - 4) - 2)}`)
      .join(' ');
    return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="w-full h-[34px] overflow-visible">
        <polyline
          fill="none"
          stroke="#60cdff"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
      </svg>
    );
  };

  // Pinned compact Performance HUD stays visible even when Game Bar overlay is dismissed
  if (!isOpen) {
    if (!widgets.pinnedPerfHud) return null;
    return (
      <aside
        data-testid="gamebar-pinned-hud"
        aria-label="Game Bar Performance HUD"
        className="fixed top-4 right-4 z-[62] w-[198px] rounded-[10px] bg-[#16191f]/82 border border-white/[0.14] text-neutral-100 p-3 backdrop-blur-2xl shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)] select-none"
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold tracking-tight text-white/90 flex items-center gap-1.5">
            <Activity size={12} className="text-[#60cdff]" />
            Performance
          </span>
          <button
            type="button"
            onClick={() => setWidgets((prev) => toggleGameBarWidget(prev, 'pinnedPerfHud'))}
            className="w-5 h-5 rounded flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
            title="Unpin Performance HUD"
            aria-label="Unpin Performance HUD"
          >
            <PinOff size={11} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-white/60">FPS</span>
            <span className="font-semibold text-[#60cdff]">{metrics.fps}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">CPU</span>
            <span className="font-semibold">{metrics.cpu}%</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">GPU</span>
            <span className="font-semibold">{metrics.gpu}%</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/60">RAM</span>
            <span className="font-semibold">{metrics.ram}%</span>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <div
      data-testid="win11-game-bar"
      role="dialog"
      aria-label="Windows 11 Game Bar"
      onClick={onClose}
      className="fixed inset-0 z-[82] bg-black/28 backdrop-blur-[3px] select-none win11-overlay-fade"
    >
      {/* Top-center Windows 11 Game Bar Floating Command Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#191c22]/88 border border-white/[0.15] text-white backdrop-blur-2xl shadow-[0_20px_48px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] win11-menu-pop"
      >
        <div className="flex items-center gap-2 pr-2.5 border-r border-white/12">
          <Gamepad2 size={15} className="text-[#60cdff]" />
          <span className="text-[12px] font-semibold tracking-tight whitespace-nowrap">Game Bar</span>
        </div>

        <button
          type="button"
          onClick={() => setWidgets((prev) => toggleGameBarWidget(prev, 'capture'))}
          className={`h-8 px-2.5 rounded-[6px] flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
            widgets.capture ? 'bg-white/16 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
          }`}
          title="Toggle Capture widget"
        >
          <Camera size={13} />
          <span>Capture</span>
        </button>

        <button
          type="button"
          onClick={() => setWidgets((prev) => toggleGameBarWidget(prev, 'audio'))}
          className={`h-8 px-2.5 rounded-[6px] flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
            widgets.audio ? 'bg-white/16 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
          }`}
          title="Toggle Audio Mixer widget"
        >
          <Volume2 size={13} />
          <span>Audio</span>
        </button>

        <button
          type="button"
          onClick={() => setWidgets((prev) => toggleGameBarWidget(prev, 'performance'))}
          className={`h-8 px-2.5 rounded-[6px] flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
            widgets.performance ? 'bg-white/16 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
          }`}
          title="Toggle Performance widget"
        >
          <Activity size={13} />
          <span>Performance</span>
        </button>

        <div className="pl-2.5 ml-1 border-l border-white/12 flex items-center gap-2">
          <span className="text-[11.5px] font-medium text-white/80 tabular-nums whitespace-nowrap">
            {clockLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-white/75 hover:bg-white/12 hover:text-white cursor-pointer"
            aria-label="Close Game Bar"
            title="Close Game Bar (Esc / Win+G)"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Floating Game Bar Widgets Grid */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-[78px] left-6 right-6 flex flex-wrap items-start justify-between gap-4 pointer-events-none"
      >
        {/* Left Column: Capture + Audio Mixer */}
        <div className="flex flex-col gap-3.5 pointer-events-auto">
          {widgets.capture && (
            <section className="w-[276px] rounded-[12px] bg-[#191c22]/86 border border-white/[0.14] text-white p-3.5 backdrop-blur-2xl shadow-[0_20px_48px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.1)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[12px] font-semibold flex items-center gap-2">
                  <Camera size={14} className="text-[#60cdff]" />
                  Capture
                </span>
                {isRecording && (
                  <span className="text-[11px] font-semibold text-red-400 tabular-nums">
                    REC {formatRecordTime(recordSeconds)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTakeScreenshot();
                  }}
                  className="flex-1 h-9 rounded-[7px] bg-white/10 hover:bg-white/16 border border-white/10 text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Camera size={13} />
                  <span>Screenshot</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleRecord}
                  className={`flex-1 h-9 rounded-[7px] border text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isRecording
                      ? 'bg-[#c42b1c] hover:bg-[#d13438] border-red-400/40 text-white'
                      : 'bg-white/10 hover:bg-white/16 border-white/10 text-white'
                  }`}
                >
                  {isRecording ? <Square size={12} /> : <Circle size={12} className="fill-red-500 text-red-500" />}
                  <span>{isRecording ? 'Stop' : 'Record'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMicMuted((m) => !m)}
                  className={`w-9 h-9 rounded-[7px] border flex items-center justify-center transition-colors cursor-pointer ${
                    micMuted
                      ? 'bg-[#c42b1c]/30 border-red-400/35 text-red-300'
                      : 'bg-white/10 hover:bg-white/16 border-white/10 text-white'
                  }`}
                  title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                  aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                >
                  {micMuted ? <MicOff size={14} /> : <Mic size={14} />}
                </button>
              </div>
            </section>
          )}

          {widgets.audio && (
            <section className="w-[276px] rounded-[12px] bg-[#191c22]/86 border border-white/[0.14] text-white p-3.5 backdrop-blur-2xl shadow-[0_20px_48px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.1)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[12px] font-semibold flex items-center gap-2">
                  <Sliders size={14} className="text-[#60cdff]" />
                  Audio Mix
                </span>
                <span className="text-[11px] text-white/60 tabular-nums">{Math.round(volume)}%</span>
              </div>
              <div className="space-y-2.5 text-[11.5px]">
                <label className="block">
                  <div className="flex justify-between text-white/85 mb-1">
                    <span>Speakers (Master)</span>
                    <span className="tabular-nums text-white/60">{Math.round(volume)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volume)}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    className="w-full accent-[#60cdff] h-1.5 bg-white/15 rounded-lg cursor-pointer"
                  />
                </label>
                <label className="block">
                  <div className="flex justify-between text-white/80 mb-1">
                    <span>Google Chrome</span>
                    <span className="tabular-nums text-white/55">{appVolumes.chrome}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={appVolumes.chrome}
                    onChange={(e) => setAppVolumes((p) => ({ ...p, chrome: Number(e.target.value) }))}
                    className="w-full accent-[#60cdff] h-1.5 bg-white/15 rounded-lg cursor-pointer"
                  />
                </label>
                <label className="block">
                  <div className="flex justify-between text-white/80 mb-1">
                    <span>System Sounds</span>
                    <span className="tabular-nums text-white/55">{appVolumes.system}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={appVolumes.system}
                    onChange={(e) => setAppVolumes((p) => ({ ...p, system: Number(e.target.value) }))}
                    className="w-full accent-[#60cdff] h-1.5 bg-white/15 rounded-lg cursor-pointer"
                  />
                </label>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Live Performance Telemetry Widget */}
        {widgets.performance && (
          <section className="w-[244px] rounded-[12px] bg-[#191c22]/86 border border-white/[0.14] text-white p-3.5 backdrop-blur-2xl shadow-[0_20px_48px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.1)] pointer-events-auto">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[12px] font-semibold flex items-center gap-2">
                <Activity size={14} className="text-[#60cdff]" />
                Performance
              </span>
              <button
                type="button"
                onClick={() => setWidgets((prev) => toggleGameBarWidget(prev, 'pinnedPerfHud'))}
                className={`w-7 h-7 rounded-[6px] flex items-center justify-center transition-colors cursor-pointer ${
                  widgets.pinnedPerfHud
                    ? 'bg-[#0067c0] text-white'
                    : 'text-white/70 hover:bg-white/12 hover:text-white'
                }`}
                title={widgets.pinnedPerfHud ? 'Unpin Performance HUD' : 'Pin Performance HUD to desktop'}
                aria-label="Pin Performance HUD"
              >
                {widgets.pinnedPerfHud ? <PinOff size={13} /> : <Pin size={13} />}
              </button>
            </div>

            <div className="space-y-2 text-[11.5px] tabular-nums">
              {[
                { label: 'FPS', val: `${metrics.fps}`, pct: (metrics.fps / 60) * 100 },
                { label: 'CPU', val: `${metrics.cpu}%`, pct: metrics.cpu },
                { label: 'GPU', val: `${metrics.gpu}%`, pct: metrics.gpu },
                { label: 'VRAM', val: `${metrics.vram}%`, pct: metrics.vram },
                { label: 'RAM', val: `${metrics.ram}%`, pct: metrics.ram },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-white/70">{row.label}</span>
                    <span className="font-semibold text-white">{row.val}</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/12 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#60cdff] transition-[width] duration-300"
                      style={{ width: `${Math.min(100, Math.max(4, row.pct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 pt-2.5 border-t border-white/10">
              <div className="text-[10.5px] text-white/55 mb-1">GPU Frame Activity</div>
              {renderSparkline(history)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
