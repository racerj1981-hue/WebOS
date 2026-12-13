/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Bluetooth,
  Plane,
  Moon,
  Settings,
  ChevronRight,
  ChevronLeft,
  BatteryCharging,
  Accessibility,
  Share2,
  Headphones,
  Speaker,
  Monitor,
  Cast,
  RefreshCw,
  Pencil,
  Info,
  Zap,
  Captions,
  SunMoon,
  Check,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Gamepad2,
  Music2,
} from 'lucide-react';
import { SystemSettings } from '../types';
import { SmoothFluentSlider } from './SmoothFluentSlider';
import { ProjectDisplayMode } from '../utils/win11Shell';
import { MediaSessionDescriptor } from '../utils/win11PowerFeatures';
import {
  Win11WifiIcon,
  Win11SpeakerIcon,
  Win11BatteryIcon,
  FluentBluetoothGlyph,
  FluentDarkModeGlyph,
  FluentEnergySaverGlyph,
  FluentNightLightGlyph,
  FluentAccessibilityGlyph,
  FluentAirplaneGlyph,
  FluentNearbyShareGlyph,
  FluentLiveCaptionsGlyph,
  FluentCastGlyph,
  FluentProjectGlyph,
  FluentEditGlyph,
  FluentSettingsGearGlyph,
} from './Win11Icons';
import { handleFluentRevealMove } from '../utils/fluentHover';
import { useDeviceBattery } from '../utils/useDeviceBattery';
import { formatBatteryStatusTooltip } from '../utils/deviceBattery';

interface WifiNetwork {
  id: string;
  ssid: string;
  signal: number;
  secured: boolean;
  connected: boolean;
  band: string;
}

interface BluetoothDevice {
  id: string;
  name: string;
  type: 'audio' | 'mouse' | 'controller';
  connected: boolean;
  battery?: number;
}

interface QuickSettingsProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SystemSettings;
  onUpdateSettings: (partial: Partial<SystemSettings>) => void;
  onOpenSettings: () => void;
  liveCaptionsEnabled?: boolean;
  onToggleLiveCaptions?: () => void;
  projectMode?: ProjectDisplayMode;
  onOpenProjectFlyout?: () => void;
  activeMediaSession?: MediaSessionDescriptor | null;
  onMediaCommand?: (action: 'play-pause' | 'prev' | 'next') => void;
  magnifierOpen?: boolean;
  onToggleMagnifier?: () => void;
  onOpenGameBar?: () => void;
  isDark?: boolean;
}

type SubPanel = 'main' | 'wifi' | 'bluetooth' | 'sound' | 'accessibility';

const INITIAL_WIFI_NETWORKS: WifiNetwork[] = [
  { id: 'wifi-1', ssid: 'Home Fiber 5G', signal: 4, secured: true, connected: true, band: '5 GHz' },
  { id: 'wifi-2', ssid: 'Office Guest Wi-Fi', signal: 3, secured: true, connected: false, band: '5 GHz' },
  { id: 'wifi-3', ssid: 'Studio Mesh 6E', signal: 4, secured: true, connected: false, band: '6 GHz' },
  { id: 'wifi-4', ssid: 'CoffeeShop Free', signal: 2, secured: false, connected: false, band: '2.4 GHz' },
];

const INITIAL_BT_DEVICES: BluetoothDevice[] = [
  { id: 'bt-1', name: 'Surface Headphones 2', type: 'audio', connected: true, battery: 82 },
  { id: 'bt-2', name: 'MX Master 3S Mouse', type: 'mouse', connected: true, battery: 64 },
  { id: 'bt-3', name: 'Xbox Wireless Controller', type: 'controller', connected: false, battery: 45 },
];

const AUDIO_OUTPUTS = [
  { id: 'speakers', name: 'Speakers (Realtek(R) Audio)', sub: 'Default Device', icon: 'speaker' as const },
  { id: 'headphones', name: 'Headphones (Surface Audio Stereo)', sub: 'Bluetooth Audio', icon: 'headphones' as const },
  { id: 'hdmi', name: 'DELL U2723QE (NVIDIA High Definition Audio)', sub: 'DisplayPort', icon: 'monitor' as const },
];

/** Authentic Windows 11 Fluent Sun (Brightness) glyph */
const Win11BrightnessGlyph: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="3.1" stroke="currentColor" strokeWidth="1.25" />
    <path
      d="M8 1.25V2.85M8 13.15V14.75M1.25 8H2.85M13.15 8H14.75M3.22 3.22L4.35 4.35M11.65 11.65L12.78 12.78M12.78 3.22L11.65 4.35M4.35 11.65L3.22 12.78"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
  </svg>
);

/** Authentic Windows 11 "Select a sound output" / Volume Mixer icon next to the volume slider */
const Win11SoundOutputGlyph: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M1.6 6.25C1.6 5.84 1.94 5.5 2.35 5.5H3.75L5.85 3.55C6.18 3.24 6.72 3.47 6.72 3.92V12.08C6.72 12.53 6.18 12.76 5.85 12.45L3.75 10.5H2.35C1.94 10.5 1.6 10.16 1.6 9.75V6.25Z"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M8.8 5.2H14.5M8.8 8H14.5M8.8 10.8H14.5"
      stroke="currentColor"
      strokeWidth="1.22"
      strokeLinecap="round"
    />
  </svg>
);

/** Authentic Windows 11 Wi-Fi Signal icon with optional corner lock badge */
const Win11WifiNetworkGlyph: React.FC<{ signal: number; secured: boolean; active?: boolean }> = ({
  signal,
  secured,
  active,
}) => (
  <div className={`relative w-5 h-5 flex items-center justify-center shrink-0 ${active ? 'text-[var(--win-accent)]' : ''}`}>
    <Win11WifiIcon size={17} connected signal={signal} />
    {secured && (
      <svg
        width="8"
        height="9"
        viewBox="0 0 8 9"
        fill="none"
        aria-hidden="true"
        className="absolute -right-0.5 bottom-0 text-neutral-700 dark:text-neutral-200"
      >
        <rect x="1" y="4" width="6" height="4.4" rx="1" fill="currentColor" />
        <path
          d="M2.3 4V2.7C2.3 1.75 3.05 1 4 1C4.95 1 5.7 1.75 5.7 2.7V4"
          stroke="currentColor"
          strokeWidth="1.1"
        />
      </svg>
    )}
  </div>
);

/** Authentic Windows 11 pill toggle switch */
const Win11ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onChange}
    style={checked ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
    className={`w-[40px] h-[20px] rounded-full transition-colors relative shrink-0 cursor-default border ${
      checked
        ? 'hover:brightness-110'
        : 'bg-transparent border-neutral-500 dark:border-neutral-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
    }`}
  >
    <span
      className={`absolute top-1/2 -translate-y-1/2 w-[12px] h-[12px] rounded-full transition-all duration-150 ${
        checked
          ? 'left-[23px] bg-white'
          : 'left-[3px] bg-neutral-600 dark:bg-neutral-300'
      }`}
    />
  </button>
);

export const QuickSettings: React.FC<QuickSettingsProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onOpenSettings,
  liveCaptionsEnabled,
  onToggleLiveCaptions,
  projectMode: externalProjectMode,
  onOpenProjectFlyout,
  activeMediaSession = null,
  onMediaCommand,
  magnifierOpen = false,
  onToggleMagnifier,
  onOpenGameBar,
}) => {
  const [subPanel, setSubPanel] = useState<SubPanel>('main');
  const [tilePage, setTilePage] = useState<0 | 1>(0);
  const [mediaPaused, setMediaPaused] = useState(false);
  const [networks, setNetworks] = useState<WifiNetwork[]>(INITIAL_WIFI_NETWORKS);
  const [selectedWifiId, setSelectedWifiId] = useState<string>('wifi-1');
  const [autoConnectMap, setAutoConnectMap] = useState<Record<string, boolean>>({
    'wifi-1': true,
    'wifi-2': true,
    'wifi-3': true,
    'wifi-4': false,
  });
  const [connectingWifiId, setConnectingWifiId] = useState<string | null>(null);
  const [scanningWifi, setScanningWifi] = useState(false);

  const [bluetoothEnabled, setBluetoothEnabled] = useState<boolean>(true);
  const [energySaver, setEnergySaver] = useState<boolean>(false);
  const [btDevices, setBtDevices] = useState<BluetoothDevice[]>(INITIAL_BT_DEVICES);
  const [nearbyShare, setNearbyShare] = useState(false);
  const [localLiveCaptions, setLocalLiveCaptions] = useState(false);
  const [castActive, setCastActive] = useState(false);
  const [localProjectMode, setLocalProjectMode] = useState<'PC screen only' | 'Duplicate' | 'Extend'>('PC screen only');
  const [audioOutput, setAudioOutput] = useState(AUDIO_OUTPUTS[0].id);
  const [appVolumes, setAppVolumes] = useState({ system: 100, chrome: 85, music: 70 });
  const prevVolumeRef = useRef<number>(settings.volume > 0 ? settings.volume : 65);
  const wifiConnectTimerRef = useRef<number | null>(null);
  const wifiScanTimerRef = useRef<number | null>(null);

  const liveCaptions = liveCaptionsEnabled ?? localLiveCaptions;
  const battery = useDeviceBattery();
  const batteryTooltip = formatBatteryStatusTooltip(battery);
  const toggleLiveCaptions = () => {
    if (onToggleLiveCaptions) onToggleLiveCaptions();
    else setLocalLiveCaptions((v) => !v);
  };
  const isProjectExtended = externalProjectMode ? externalProjectMode !== 'pc-only' : localProjectMode !== 'PC screen only';

  useEffect(() => {
    return () => {
      if (wifiConnectTimerRef.current) window.clearTimeout(wifiConnectTimerRef.current);
      if (wifiScanTimerRef.current) window.clearTimeout(wifiScanTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSubPanel('main');
      setTilePage(0);
      setConnectingWifiId(null);
      setScanningWifi(false);
      if (wifiConnectTimerRef.current) {
        window.clearTimeout(wifiConnectTimerRef.current);
        wifiConnectTimerRef.current = null;
      }
      if (wifiScanTimerRef.current) {
        window.clearTimeout(wifiScanTimerRef.current);
        wifiScanTimerRef.current = null;
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isWifiOn = settings.wifiEnabled !== false && !settings.airplaneMode;
  const isAirplaneOn = Boolean(settings.airplaneMode);
  const connectedWifi = networks.find((n) => n.connected);
  const connectedBtCount = btDevices.filter((d) => d.connected).length;

  const handleToggleWifi = () => {
    const next = !isWifiOn;
    onUpdateSettings({ wifiEnabled: next, ...(next ? { airplaneMode: false } : {}) });
  };

  const handleToggleAirplane = () => {
    const next = !isAirplaneOn;
    onUpdateSettings({
      airplaneMode: next,
      wifiEnabled: next ? false : true,
    });
    if (next) setBluetoothEnabled(false);
  };

  const handleConnectWifi = (id: string) => {
    const target = networks.find((n) => n.id === id);
    if (!target) return;
    if (target.connected) {
      setNetworks((prev) => prev.map((n) => (n.id === id ? { ...n, connected: false } : n)));
      return;
    }
    if (wifiConnectTimerRef.current) window.clearTimeout(wifiConnectTimerRef.current);
    setConnectingWifiId(id);
    wifiConnectTimerRef.current = window.setTimeout(() => {
      wifiConnectTimerRef.current = null;
      setNetworks((prev) => prev.map((n) => ({ ...n, connected: n.id === id })));
      setConnectingWifiId(null);
      if (!isWifiOn) onUpdateSettings({ wifiEnabled: true, airplaneMode: false });
    }, 360);
  };

  const handleScanWifi = () => {
    if (wifiScanTimerRef.current) window.clearTimeout(wifiScanTimerRef.current);
    setScanningWifi(true);
    wifiScanTimerRef.current = window.setTimeout(() => {
      wifiScanTimerRef.current = null;
      setScanningWifi(false);
    }, 550);
  };

  const handleToggleBtDevice = (id: string) => {
    setBtDevices((prev) =>
      prev.map((d) => (d.id === id ? { ...d, connected: !d.connected } : d))
    );
  };

  const handleToggleMute = () => {
    if (settings.volume > 0) {
      prevVolumeRef.current = settings.volume;
      onUpdateSettings({ volume: 0 });
    } else {
      onUpdateSettings({ volume: prevVolumeRef.current || 65 });
    }
  };

  const brightnessPct = Math.round(((settings.brightness - 30) / 70) * 100);
  const volumePct = Math.round(settings.volume);

  const isDarkTheme = settings.theme === 'dark';
  const activeTileStyle: React.CSSProperties = {
    backgroundColor: isDarkTheme ? '#4CC2FF' : 'var(--win-accent)',
    borderColor: isDarkTheme ? '#4CC2FF' : 'var(--win-accent)',
  };
  const activeTileBtn = isDarkTheme
    ? 'text-[#111111] hover:brightness-[1.07] active:scale-[0.985] shadow-[0_1px_2px_rgba(0,0,0,0.22)]'
    : 'text-white hover:brightness-[1.08] active:scale-[0.985] shadow-[0_1px_2px_rgba(0,103,192,0.26)]';
  const inactiveTileBtn =
    'bg-white/82 dark:bg-white/[0.065] text-neutral-900 dark:text-neutral-100 border-black/[0.075] border-b-black/[0.13] dark:border-white/[0.075] dark:border-t-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-white/96 hover:border-black/[0.11] hover:shadow-[0_2px_6px_rgba(0,0,0,0.07)] dark:hover:bg-white/[0.10] dark:hover:border-white/[0.14] active:scale-[0.985]';

  return (
    <div
      data-flyout="true"
      data-testid="win11-quick-settings"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDragStart={(e) => e.preventDefault()}
      style={{ bottom: 'var(--win-flyout-bottom, 56px)' }}
      className="fixed right-3 w-[360px] z-50 flex flex-col gap-2.5 select-none win11-flyout-up text-neutral-900 dark:text-neutral-100"
    >
      {/* Windows 11 24H2 System Media Transport Controls (SMTC) Acrylic Card */}
      {activeMediaSession && (
        <div
          data-testid="qs-media-card"
          className="rounded-[8px] border border-black/[0.085] dark:border-white/[0.10] win11-acrylic px-4 py-3 shadow-[0_18px_42px_rgba(0,0,0,0.18)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)]"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-400 truncate">
              <Music2 size={12} style={{ color: 'var(--win-accent)' }} className="shrink-0" />
              <span className="truncate">{activeMediaSession.sourceApp}</span>
            </div>
            <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 shrink-0">Now Playing</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold leading-tight truncate text-neutral-900 dark:text-white">
                {activeMediaSession.title}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                Speakers (Realtek Audio)
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onMediaCommand?.('prev')}
                className="w-8 h-8 rounded-[5px] win11-tile-hover flex items-center justify-center text-neutral-800 dark:text-neutral-100 cursor-pointer"
                title="Previous track"
                aria-label="Previous track"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaPaused((p) => !p);
                  onMediaCommand?.('play-pause');
                }}
                className="w-8 h-8 rounded-[5px] bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.1] dark:hover:bg-white/[0.16] flex items-center justify-center text-neutral-900 dark:text-white cursor-pointer"
                title={mediaPaused ? 'Play' : 'Pause'}
                aria-label={mediaPaused ? 'Play' : 'Pause'}
              >
                {mediaPaused ? <Play size={14} className="fill-current" /> : <Pause size={14} className="fill-current" />}
              </button>
              <button
                type="button"
                onClick={() => onMediaCommand?.('next')}
                className="w-8 h-8 rounded-[5px] win11-tile-hover flex items-center justify-center text-neutral-800 dark:text-neutral-100 cursor-pointer"
                title="Next track"
                aria-label="Next track"
              >
                <SkipForward size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Windows 11 Quick Settings Acrylic Panel */}
      <div
        data-testid="qs-main-panel"
        className="rounded-[8px] border border-black/[0.085] dark:border-white/[0.10] win11-acrylic shadow-[0_24px_56px_rgba(0,0,0,0.20),0_4px_14px_rgba(0,0,0,0.08)] dark:shadow-[0_26px_60px_rgba(0,0,0,0.68)] overflow-hidden"
      >
      {subPanel === 'main' ? (
        <>
          {/* 1. Authentic Windows 11 2x3 Quick Tile Grid + subtle 24H2 page switcher */}
          <div className="px-5 pt-5 pb-3 relative">
            {tilePage === 0 ? (
              <div key="qs-page-0" className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 win11-slide-in-left">
                {/* Wi-Fi Split Tile */}
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    style={isWifiOn ? activeTileStyle : undefined}
                    className={`w-full h-[48px] flex rounded-[5px] overflow-hidden border transition-[background-color,border-color,box-shadow] duration-120 ${
                      isWifiOn
                        ? 'shadow-[0_1px_2px_rgba(0,103,192,0.22)]'
                        : 'border-black/[0.075] border-b-black/[0.13] dark:border-white/[0.075] dark:border-t-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-black/[0.11] dark:hover:border-white/[0.14]'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid="qs-wifi-toggle"
                      onMouseMove={handleFluentRevealMove}
                      onClick={handleToggleWifi}
                      className={`flex-1 flex items-center justify-center transition-colors cursor-default win11-reveal ${
                        isWifiOn
                          ? isDarkTheme
                            ? 'text-[#111111] hover:bg-black/10'
                            : 'text-white hover:bg-white/14'
                          : 'bg-white/82 dark:bg-white/[0.065] text-neutral-900 dark:text-neutral-100 hover:bg-white/96 dark:hover:bg-white/[0.10]'
                      }`}
                      title="Toggle Wi-Fi"
                    >
                      <Win11WifiIcon connected={isWifiOn && Boolean(connectedWifi)} size={16} />
                    </button>
                    <button
                      type="button"
                      data-testid="qs-wifi-open"
                      onMouseMove={handleFluentRevealMove}
                      onClick={() => setSubPanel('wifi')}
                      className={`w-[30px] flex items-center justify-center border-l transition-colors cursor-default win11-reveal ${
                        isWifiOn
                          ? isDarkTheme
                            ? 'text-[#111111] border-black/15 hover:bg-black/10'
                            : 'text-white border-white/25 hover:bg-white/16'
                          : 'bg-white/82 dark:bg-white/[0.065] text-neutral-700 dark:text-neutral-300 border-black/[0.07] dark:border-white/[0.08] hover:bg-white/96 dark:hover:bg-white/[0.10]'
                      }`}
                      title="Manage Wi-Fi connections"
                    >
                      <ChevronRight size={13} strokeWidth={1.9} />
                    </button>
                  </div>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full text-neutral-900 dark:text-neutral-100">
                    {isWifiOn && connectedWifi ? connectedWifi.ssid : 'Wi-Fi'}
                  </span>
                </div>

                {/* Bluetooth Split Tile */}
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    style={bluetoothEnabled ? activeTileStyle : undefined}
                    className={`w-full h-[48px] flex rounded-[5px] overflow-hidden border transition-[background-color,border-color,box-shadow] duration-120 ${
                      bluetoothEnabled
                        ? 'shadow-[0_1px_2px_rgba(0,103,192,0.22)]'
                        : 'border-black/[0.075] border-b-black/[0.13] dark:border-white/[0.075] dark:border-t-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-black/[0.11] dark:hover:border-white/[0.14]'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid="qs-bluetooth-toggle"
                      onMouseMove={handleFluentRevealMove}
                      onClick={() => setBluetoothEnabled((v) => !v)}
                      className={`flex-1 flex items-center justify-center transition-colors cursor-default win11-reveal ${
                        bluetoothEnabled
                          ? isDarkTheme
                            ? 'text-[#111111] hover:bg-black/10'
                            : 'text-white hover:bg-white/14'
                          : 'bg-white/82 dark:bg-white/[0.065] text-neutral-900 dark:text-neutral-100 hover:bg-white/96 dark:hover:bg-white/[0.10]'
                      }`}
                      title="Toggle Bluetooth"
                    >
                      <FluentBluetoothGlyph size={16} />
                    </button>
                    <button
                      type="button"
                      data-testid="qs-bluetooth-open"
                      onMouseMove={handleFluentRevealMove}
                      onClick={() => setSubPanel('bluetooth')}
                      className={`w-[30px] flex items-center justify-center border-l transition-colors cursor-default win11-reveal ${
                        bluetoothEnabled
                          ? isDarkTheme
                            ? 'text-[#111111] border-black/15 hover:bg-black/10'
                            : 'text-white border-white/25 hover:bg-white/16'
                          : 'bg-white/82 dark:bg-white/[0.065] text-neutral-700 dark:text-neutral-300 border-black/[0.07] dark:border-white/[0.08] hover:bg-white/96 dark:hover:bg-white/[0.10]'
                      }`}
                      title="Manage Bluetooth devices"
                    >
                      <ChevronRight size={13} strokeWidth={1.65} />
                    </button>
                  </div>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full text-neutral-900 dark:text-neutral-100">
                    {bluetoothEnabled && connectedBtCount > 0 ? 'Connected' : 'Bluetooth'}
                  </span>
                </div>

                {/* Dark Mode (Direct Page 1 Quick Toggle) */}
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="qs-dark-mode-toggle"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() =>
                      onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
                    }
                    style={settings.theme === 'dark' ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      settings.theme === 'dark' ? activeTileBtn : inactiveTileBtn
                    }`}
                    title="Toggle Dark mode"
                  >
                    <FluentDarkModeGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full text-neutral-900 dark:text-neutral-100">
                    Dark mode
                  </span>
                </div>

                {/* Energy saver */}
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() => setEnergySaver((v) => !v)}
                    style={energySaver ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      energySaver ? activeTileBtn : inactiveTileBtn
                    }`}
                    title="Toggle Energy saver"
                  >
                    <FluentEnergySaverGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full text-neutral-900 dark:text-neutral-100">
                    Energy saver
                  </span>
                </div>

                {/* Night light */}
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() => onUpdateSettings({ nightLight: !settings.nightLight })}
                    style={settings.nightLight ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      settings.nightLight ? activeTileBtn : inactiveTileBtn
                    }`}
                    title="Toggle Night light"
                  >
                    <FluentNightLightGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full text-neutral-900 dark:text-neutral-100">
                    Night light
                  </span>
                </div>

                {/* Accessibility */}
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() => setSubPanel('accessibility')}
                    style={liveCaptions ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center gap-2 transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      liveCaptions ? activeTileBtn : inactiveTileBtn
                    }`}
                    title="Accessibility options"
                  >
                    <FluentAccessibilityGlyph size={16} />
                    <ChevronRight size={13} strokeWidth={1.65} className="opacity-70" />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full text-neutral-900 dark:text-neutral-100">
                    Accessibility
                  </span>
                </div>
              </div>
            ) : (
              /* Windows 11 24H2 Page 2 of Quick Settings tiles */
              <div key="qs-page-1" className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 win11-slide-in-right">
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() => setNearbyShare((v) => !v)}
                    style={nearbyShare ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      nearbyShare ? activeTileBtn : inactiveTileBtn
                    }`}
                  >
                    <FluentNearbyShareGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full">Nearby sharing</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onMouseMove={handleFluentRevealMove}
                    onClick={handleToggleAirplane}
                    style={isAirplaneOn ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      isAirplaneOn ? activeTileBtn : inactiveTileBtn
                    }`}
                  >
                    <FluentAirplaneGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full">Airplane mode</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="qs-live-captions-toggle"
                    onMouseMove={handleFluentRevealMove}
                    onClick={toggleLiveCaptions}
                    style={liveCaptions ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      liveCaptions ? activeTileBtn : inactiveTileBtn
                    }`}
                  >
                    <FluentLiveCaptionsGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full">Live captions</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() => onUpdateSettings({ fpsBoost: !settings.fpsBoost })}
                    style={settings.fpsBoost ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      settings.fpsBoost ? activeTileBtn : inactiveTileBtn
                    }`}
                  >
                    <Zap size={16} strokeWidth={1.45} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full">FPS Boost</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() => setCastActive((v) => !v)}
                    style={castActive ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      castActive ? activeTileBtn : inactiveTileBtn
                    }`}
                  >
                    <FluentCastGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full">Cast</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="qs-project-open"
                    onMouseMove={handleFluentRevealMove}
                    onClick={() => {
                      if (onOpenProjectFlyout) {
                        onOpenProjectFlyout();
                      } else {
                        setLocalProjectMode((m) =>
                          m === 'PC screen only' ? 'Duplicate' : m === 'Duplicate' ? 'Extend' : 'PC screen only'
                        );
                      }
                    }}
                    style={isProjectExtended ? activeTileStyle : undefined}
                    className={`w-full h-[48px] rounded-[5px] border flex items-center justify-center transition-[background-color,border-color,box-shadow,transform,filter] duration-120 cursor-default win11-reveal ${
                      isProjectExtended ? activeTileBtn : inactiveTileBtn
                    }`}
                  >
                    <FluentProjectGlyph size={16} />
                  </button>
                  <span className="text-[11px] leading-[14px] text-center truncate w-full">Project</span>
                </div>
              </div>
            )}

            {/* Authentic Windows 11 24H2 subtle 2-dot page indicator */}
            <div className="flex items-center justify-center gap-1.5 mt-3">
              <button
                type="button"
                aria-label="Quick settings page 1"
                onClick={() => setTilePage(0)}
                className={`h-[4px] rounded-full transition-all cursor-default ${
                  tilePage === 0
                    ? 'w-3.5 bg-neutral-700 dark:bg-neutral-200'
                    : 'w-[4px] bg-neutral-400/70 dark:bg-neutral-600 hover:bg-neutral-500'
                }`}
              />
              <button
                type="button"
                aria-label="Quick settings page 2"
                onClick={() => setTilePage(1)}
                className={`h-[4px] rounded-full transition-all cursor-default ${
                  tilePage === 1
                    ? 'w-3.5 bg-neutral-700 dark:bg-neutral-200'
                    : 'w-[4px] bg-neutral-400/70 dark:bg-neutral-600 hover:bg-neutral-500'
                }`}
              />
            </div>
          </div>

          {/* 2. Authentic Windows 11 Brightness & Volume Bars */}
          <div className="px-5 pt-2 pb-4 space-y-2.5">
            {/* Brightness Bar (full-width track like real Windows 11) */}
            <div className="flex items-center gap-3 h-[34px]">
              <button
                type="button"
                onMouseMove={handleFluentRevealMove}
                onClick={() =>
                  onUpdateSettings({ brightness: settings.brightness > 65 ? 50 : 100 })
                }
                className="w-8 h-8 rounded-[5px] win11-taskbar-hover win11-reveal flex items-center justify-center shrink-0 text-neutral-800 dark:text-neutral-100 cursor-default"
                title={`Brightness: ${brightnessPct}%`}
              >
                <Win11BrightnessGlyph />
              </button>
              <SmoothFluentSlider
                value={settings.brightness}
                min={30}
                max={100}
                step={1}
                ariaLabel="Screen brightness"
                dataTestId="qs-brightness-slider"
                formatTooltip={(v) => String(Math.round(((v - 30) / 70) * 100))}
                onChange={(val) => onUpdateSettings({ brightness: val })}
              />
            </div>

            {/* Volume Bar (left mute speaker + slim Fluent slider + right Sound Output/Mixer button) */}
            <div className="flex items-center gap-3 h-[34px]">
              <button
                type="button"
                data-testid="qs-volume-mute"
                onMouseMove={handleFluentRevealMove}
                onClick={handleToggleMute}
                className="w-8 h-8 rounded-[5px] win11-taskbar-hover win11-reveal flex items-center justify-center shrink-0 text-neutral-800 dark:text-neutral-100 cursor-default"
                title={volumePct === 0 ? 'Unmute speakers' : `Mute speakers (${volumePct}%)`}
              >
                <Win11SpeakerIcon volume={settings.volume} size={16} />
              </button>
              <SmoothFluentSlider
                value={settings.volume}
                min={0}
                max={100}
                step={1}
                ariaLabel="System volume"
                dataTestId="qs-volume-slider"
                formatTooltip={(v) => String(Math.round(v))}
                onChange={(val) => onUpdateSettings({ volume: val })}
              />
              <button
                type="button"
                data-testid="qs-sound-output-btn"
                onMouseMove={handleFluentRevealMove}
                onClick={() => setSubPanel('sound')}
                className="w-8 h-8 rounded-[5px] win11-taskbar-hover win11-reveal flex items-center justify-center shrink-0 text-neutral-800 dark:text-neutral-100 cursor-default"
                title="Select a sound output"
              >
                <Win11SoundOutputGlyph />
              </button>
            </div>
          </div>

          {/* 3. Authentic Windows 11 Footer Bar (Live Battery % on laptops/portable devices, omitted on Desktop PCs) */}
          <div className="h-[48px] px-4 win11-flyout-footer border-t border-black/[0.065] dark:border-white/[0.07] flex items-center justify-between">
            {battery.hasBattery && battery.levelPercent !== null ? (
              <button
                type="button"
                data-testid="qs-battery-indicator"
                onMouseMove={handleFluentRevealMove}
                onClick={() => {
                  onOpenSettings();
                  onClose();
                }}
                className="flex items-center gap-2 px-2 h-8 rounded-[4px] win11-tile-hover win11-reveal text-[12px] text-neutral-800 dark:text-neutral-200 cursor-default"
                title={batteryTooltip ?? `Battery status: ${battery.levelPercent}%`}
              >
                <Win11BatteryIcon
                  size={16}
                  level={battery.levelPercent}
                  charging={battery.charging}
                />
                <span className="tabular-nums font-medium">{battery.levelPercent}%</span>
              </button>
            ) : (
              <div aria-hidden="true" />
            )}
            <div className="flex items-center gap-1">
              {onOpenGameBar && (
                <button
                  type="button"
                  onMouseMove={handleFluentRevealMove}
                  onClick={() => {
                    onClose();
                    onOpenGameBar();
                  }}
                  className="w-8 h-8 rounded-[4px] win11-tile-hover win11-reveal flex items-center justify-center text-neutral-700 dark:text-neutral-200 cursor-default"
                  title="Xbox Game Bar (Win+G)"
                  aria-label="Open Game Bar"
                >
                  <Gamepad2 size={15} strokeWidth={1.4} />
                </button>
              )}
              <button
                type="button"
                onMouseMove={handleFluentRevealMove}
                onClick={() => setTilePage((p) => (p === 0 ? 1 : 0))}
                className="w-8 h-8 rounded-[4px] win11-tile-hover win11-reveal flex items-center justify-center text-neutral-700 dark:text-neutral-200 cursor-default"
                title="More quick settings"
                aria-label="More quick settings"
              >
                <FluentEditGlyph size={14} />
              </button>
              <button
                type="button"
                onMouseMove={handleFluentRevealMove}
                onClick={() => {
                  onOpenSettings();
                  onClose();
                }}
                className="w-8 h-8 rounded-[4px] win11-tile-hover win11-reveal flex items-center justify-center text-neutral-700 dark:text-neutral-200 cursor-default"
                title="All settings"
                aria-label="All settings"
              >
                <FluentSettingsGearGlyph size={15} />
              </button>
            </div>
          </div>
        </>
      ) : subPanel === 'wifi' ? (
        /* Authentic Windows 11 Wi-Fi Network Flyout ("Network bar") */
        <div data-testid="qs-wifi-panel" className="flex flex-col h-[412px] win11-slide-in-right">
          <div className="px-4 pt-4 pb-3 flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.07]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSubPanel('main')}
                className="w-8 h-8 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-default"
                title="Back"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-[14px] font-semibold">Wi-Fi</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleScanWifi}
                className="w-7 h-7 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-default"
                title="Refresh networks"
              >
                <RefreshCw size={13} className={scanningWifi ? 'animate-spin' : ''} />
              </button>
              <Win11ToggleSwitch
                checked={isWifiOn}
                onChange={handleToggleWifi}
                ariaLabel="Toggle Wi-Fi"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
            {!isWifiOn ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
                <Win11WifiIcon connected={false} size={32} className="text-neutral-400 mb-3" />
                <div className="text-[13px] font-semibold">Wi-Fi is turned off</div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                  Turn on Wi-Fi to view and connect to available networks.
                </div>
              </div>
            ) : (
              networks.map((net) => {
                const isSelected = selectedWifiId === net.id;
                const isConnecting = connectingWifiId === net.id;
                const autoConn = autoConnectMap[net.id] ?? true;
                return (
                  <div
                    key={net.id}
                    onClick={() => setSelectedWifiId(net.id)}
                    className={`rounded-[6px] transition-colors cursor-default ${
                      isSelected
                        ? 'bg-white dark:bg-[#2f2f2f] border border-black/[0.08] dark:border-white/[0.08] shadow-[0_1px_3px_rgba(0,0,0,0.06)] p-3'
                        : 'px-3 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 text-neutral-800 dark:text-neutral-100">
                        <Win11WifiNetworkGlyph
                          signal={net.signal}
                          secured={net.secured}
                          active={net.connected}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[13px] font-medium truncate">{net.ssid}</div>
                          {isSelected && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenSettings();
                                onClose();
                              }}
                              className="w-6 h-6 rounded-[4px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-neutral-500 dark:text-neutral-400 cursor-default"
                              title="Network properties"
                            >
                              <Info size={13} />
                            </button>
                          )}
                        </div>
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                          {isConnecting
                            ? 'Connecting...'
                            : net.connected
                            ? `Connected, ${net.secured ? 'secured' : 'open'}`
                            : isSelected
                            ? net.secured
                              ? 'Secured'
                              : 'Open'
                            : net.secured
                            ? `${net.band}`
                            : `Open • ${net.band}`}
                        </div>

                        {isSelected && (
                          <div className="mt-3 flex items-center justify-between gap-2">
                            {!net.connected ? (
                              <label
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center gap-2 text-[11px] text-neutral-700 dark:text-neutral-300 cursor-default"
                              >
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={autoConn}
                                  onClick={() =>
                                    setAutoConnectMap((prev) => ({ ...prev, [net.id]: !autoConn }))
                                  }
                                  className={`w-4 h-4 rounded-[3px] border flex items-center justify-center cursor-default ${
                                    autoConn
                                      ? 'bg-[#0067c0] dark:bg-[#60cdff] border-[#0067c0] dark:border-[#60cdff] text-white dark:text-black'
                                      : 'border-neutral-400 dark:border-neutral-500'
                                  }`}
                                >
                                  {autoConn && <Check size={11} strokeWidth={2.5} />}
                                </button>
                                <span>Connect automatically</span>
                              </label>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              disabled={isConnecting}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleConnectWifi(net.id);
                              }}
                              className={`px-4 py-1.5 rounded-[4px] text-[12px] font-medium transition-colors cursor-default ${
                                net.connected
                                  ? 'bg-[#f6f6f6] dark:bg-[#3a3a3a] border border-black/[0.12] dark:border-white/[0.12] hover:bg-[#ededed] dark:hover:bg-[#444444] text-neutral-900 dark:text-neutral-100'
                                  : 'bg-[#0067c0] dark:bg-[#60cdff] text-white dark:text-[#111111] hover:brightness-[1.06]'
                              }`}
                            >
                              {net.connected ? 'Disconnect' : isConnecting ? 'Connecting' : 'Connect'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="h-[46px] px-4 bg-black/[0.032] dark:bg-black/26 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center">
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onClose();
              }}
              className="text-[12px] text-neutral-800 dark:text-neutral-200 hover:underline cursor-default"
            >
              More Wi-Fi settings
            </button>
          </div>
        </div>
      ) : subPanel === 'bluetooth' ? (
        /* Authentic Windows 11 Bluetooth Sub-Panel */
        <div className="flex flex-col h-[380px] win11-slide-in-right">
          <div className="px-4 pt-4 pb-3 flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.07]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSubPanel('main')}
                className="w-8 h-8 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-default"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-[14px] font-semibold">Bluetooth</span>
            </div>
            <Win11ToggleSwitch
              checked={bluetoothEnabled}
              onChange={() => setBluetoothEnabled((v) => !v)}
              ariaLabel="Toggle Bluetooth"
            />
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
            {!bluetoothEnabled ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
                <Bluetooth size={30} className="text-neutral-400 mb-3" />
                <div className="text-[13px] font-semibold">Bluetooth is turned off</div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                  Turn on Bluetooth to connect to paired devices.
                </div>
              </div>
            ) : (
              btDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="p-2.5 rounded-[6px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-[6px] bg-black/[0.05] dark:bg-white/[0.08] flex items-center justify-center shrink-0">
                      <Bluetooth size={15} className={dev.connected ? 'text-[#0067c0] dark:text-[#60cdff]' : 'text-neutral-500'} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium truncate">{dev.name}</div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {dev.connected ? 'Connected' : 'Paired'}
                        {dev.battery !== undefined ? ` • ${dev.battery}%` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleBtDevice(dev.id)}
                    className={`px-3 py-1 rounded-[4px] text-[11.5px] font-medium shrink-0 cursor-default border ${
                      dev.connected
                        ? 'bg-[#fbfbfb] dark:bg-[#383838] border-black/[0.1] dark:border-white/[0.1] hover:bg-white dark:hover:bg-[#444]'
                        : 'bg-[#0067c0] dark:bg-[#60cdff] text-white dark:text-[#111111] border-transparent hover:brightness-[1.06]'
                    }`}
                  >
                    {dev.connected ? 'Disconnect' : 'Connect'}
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="h-[46px] px-4 bg-black/[0.032] dark:bg-black/26 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center">
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onClose();
              }}
              className="text-[12px] text-neutral-800 dark:text-neutral-200 hover:underline cursor-default"
            >
              More Bluetooth settings
            </button>
          </div>
        </div>
      ) : subPanel === 'sound' ? (
        /* Authentic Windows 11 Sound Output & Volume Mixer Sub-Panel */
        <div data-testid="qs-sound-panel" className="flex flex-col h-[412px] win11-slide-in-right">
          <div className="px-4 pt-4 pb-3 flex items-center gap-2 border-b border-black/[0.07] dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setSubPanel('main')}
              className="w-8 h-8 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-default"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-[14px] font-semibold">Select a sound output</span>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-4">
            <div>
              <div className="px-2 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">
                Output device
              </div>
              <div className="space-y-1">
                {AUDIO_OUTPUTS.map((out) => {
                  const selected = audioOutput === out.id;
                  return (
                    <button
                      key={out.id}
                      type="button"
                      onClick={() => setAudioOutput(out.id)}
                      className={`w-full p-2.5 rounded-[6px] flex items-center gap-3 text-left transition-colors relative cursor-default ${
                        selected
                          ? 'bg-white dark:bg-[#2f2f2f] border border-black/[0.08] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border border-transparent'
                      }`}
                    >
                      {selected && (
                        <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[#0067c0] dark:bg-[#60cdff]" />
                      )}
                      {out.icon === 'speaker' ? (
                        <Speaker size={16} className="shrink-0 text-neutral-700 dark:text-neutral-200" />
                      ) : out.icon === 'headphones' ? (
                        <Headphones size={16} className="shrink-0 text-neutral-700 dark:text-neutral-200" />
                      ) : (
                        <Monitor size={16} className="shrink-0 text-neutral-700 dark:text-neutral-200" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium truncate">{out.name}</div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{out.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-black/[0.07] dark:border-white/[0.07] px-2">
              <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-2">
                Volume mixer
              </div>
              <div className="space-y-2">
                {[
                  { key: 'system' as const, label: 'System sounds' },
                  { key: 'chrome' as const, label: 'Google Chrome' },
                  { key: 'music' as const, label: 'Media Player' },
                ].map((ch) => (
                  <div key={ch.key} className="space-y-0.5">
                    <div className="text-[11.5px] text-neutral-700 dark:text-neutral-300">
                      {ch.label}
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Win11SpeakerIcon volume={appVolumes[ch.key]} size={14} className="text-neutral-600 dark:text-neutral-300 shrink-0" />
                      <SmoothFluentSlider
                        value={appVolumes[ch.key]}
                        min={0}
                        max={100}
                        step={1}
                        ariaLabel={`${ch.label} volume`}
                        onChange={(val) =>
                          setAppVolumes((prev) => ({ ...prev, [ch.key]: Math.round(val) }))
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="h-[46px] px-4 bg-black/[0.032] dark:bg-black/26 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center">
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onClose();
              }}
              className="text-[12px] text-neutral-800 dark:text-neutral-200 hover:underline cursor-default"
            >
              More volume settings
            </button>
          </div>
        </div>
      ) : (
        /* Accessibility Sub-Panel */
        <div className="flex flex-col h-[340px] win11-slide-in-right">
          <div className="px-4 pt-4 pb-3 flex items-center gap-2 border-b border-black/[0.07] dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setSubPanel('main')}
              className="w-8 h-8 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-default"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-[14px] font-semibold">Accessibility</span>
          </div>

          <div className="flex-1 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">Live captions</div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Transcribe spoken audio automatically
                </div>
              </div>
              <Win11ToggleSwitch
                checked={liveCaptions}
                onChange={toggleLiveCaptions}
                ariaLabel="Live captions"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">Dark theme</div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  High-comfort dark Mica appearance
                </div>
              </div>
              <Win11ToggleSwitch
                checked={settings.theme === 'dark'}
                onChange={() =>
                  onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
                }
                ariaLabel="Dark theme"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">Magnifier</div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Zoom screen cleanly (Win + / Win -)
                </div>
              </div>
              <Win11ToggleSwitch
                checked={magnifierOpen}
                onChange={() => onToggleMagnifier?.()}
                ariaLabel="Magnifier"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">FPS Boost</div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Reduce transparency and animations
                </div>
              </div>
              <Win11ToggleSwitch
                checked={Boolean(settings.fpsBoost)}
                onChange={() => onUpdateSettings({ fpsBoost: !settings.fpsBoost })}
                ariaLabel="FPS Boost"
              />
            </div>
          </div>

          <div className="h-[46px] px-4 bg-black/[0.032] dark:bg-black/26 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center">
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onClose();
              }}
              className="text-[12px] text-neutral-800 dark:text-neutral-200 hover:underline cursor-default"
            >
              More accessibility settings
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
