/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Bluetooth,
  Check,
  Clock,
  Gamepad2,
  Globe,
  HardDrive,
  Headphones,
  KeyRound,
  Lock,
  Mouse,
  PauseCircle,
  Pencil,
  Plane,
  RefreshCw,
  RotateCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Volume2,
  Wifi,
  WifiOff,
  Accessibility,
  Camera,
  Mic,
  MapPin,
} from 'lucide-react';
import { SystemSettings } from '../../types';

export interface Win11ToggleProps {
  checked: boolean;
  label: string;
  description?: string;
  onChange: (next: boolean) => void;
  testId?: string;
  divider?: boolean;
}

export const Win11ToggleRow: React.FC<Win11ToggleProps> = ({
  checked,
  label,
  description,
  onChange,
  testId,
  divider = true,
}) => (
  <div
    className={`flex items-center justify-between gap-4 py-2.5 ${
      divider ? 'border-b border-black/[0.06] dark:border-white/[0.08]' : ''
    }`}
  >
    <div className="min-w-0">
      <div className="font-medium text-xs">{label}</div>
      {description && (
        <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400 mt-0.5">
          {description}
        </div>
      )}
    </div>
    <div className="flex items-center gap-2.5 shrink-0">
      <span className="text-[11px] text-neutral-500 dark:text-neutral-400 w-6 text-right">
        {checked ? 'On' : 'Off'}
      </span>
      <button
        type="button"
        role="switch"
        data-testid={testId}
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        style={
          checked
            ? { backgroundColor: 'var(--win-accent-adaptive)', borderColor: 'var(--win-accent-adaptive)' }
            : undefined
        }
        className={`group relative w-10 h-5 rounded-full border transition-colors duration-150 flex items-center px-[3px] cursor-pointer ${
          checked
            ? 'hover:brightness-108 active:brightness-92'
            : 'bg-transparent border-[#5f5f5f]/70 dark:border-white/50 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
        }`}
      >
        <span
          style={checked ? { backgroundColor: 'var(--win-accent-fg)' } : undefined}
          className={`w-3 h-3 rounded-full transition-all duration-150 ${
            checked
              ? 'translate-x-5 group-hover:scale-110'
              : 'translate-x-0 bg-[#5f5f5f] dark:bg-white/80 group-hover:scale-110'
          }`}
        />
      </button>
    </div>
  </div>
);

interface SectionProps {
  settings: SystemSettings;
  onUpdateSettings: (patch: Partial<SystemSettings>) => void;
  cardBg: string;
}

const WIFI_NETWORKS = [
  { name: 'Home-WiFi-5G', signal: 'Excellent', band: '5 GHz · WPA3' },
  { name: 'Office-Mesh', signal: 'Strong', band: '6 GHz · WPA3' },
  { name: 'Guest-WiFi', signal: 'Good', band: '2.4 GHz · Open' },
];

export const NetworkSettingsSection: React.FC<SectionProps> = ({
  settings,
  onUpdateSettings,
  cardBg,
}) => {
  const wifiOn = settings.wifiEnabled !== false && !settings.airplaneMode;
  const airplaneOn = Boolean(settings.airplaneMode);
  const currentSsid = settings.wifiNetworkName || 'Home-WiFi-5G';
  const [proxyDraft, setProxyDraft] = useState(settings.proxyAddress || 'http://127.0.0.1:8080');

  useEffect(() => {
    setProxyDraft(settings.proxyAddress || 'http://127.0.0.1:8080');
  }, [settings.proxyAddress]);

  return (
    <div className="flex flex-col gap-5" data-testid="settings-network-section">
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.015em] mb-1">Network &amp; internet</h2>
        <p className="text-neutral-500 dark:text-neutral-400 text-xs">
          Wi-Fi, Airplane mode, network profile, metered connections, and proxy settings
        </p>
      </div>

      {/* Live Status Hero Card */}
      <div className={`p-4 rounded-[8px] border flex flex-wrap items-center justify-between gap-4 ${cardBg}`}>
        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
              airplaneOn
                ? 'bg-amber-500/15 text-amber-500'
                : wifiOn
                ? 'bg-emerald-500/15 text-emerald-500'
                : 'bg-neutral-500/15 text-neutral-500'
            }`}
          >
            {airplaneOn ? <Plane size={20} /> : wifiOn ? <Wifi size={20} /> : <WifiOff size={20} />}
          </div>
          <div>
            <h3 className="font-semibold text-sm">
              {airplaneOn ? 'Airplane mode' : wifiOn ? currentSsid : 'Wi-Fi turned off'}
            </h3>
            <p className="text-neutral-500 dark:text-neutral-400 text-xs">
              {airplaneOn
                ? 'All wireless radios disabled'
                : wifiOn
                ? `${settings.networkProfile === 'public' ? 'Public' : 'Private'} network · Connected, secured`
                : 'Not connected'}
            </p>
          </div>
        </div>
        <span
          className={`text-xs font-semibold ${
            wifiOn ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          {wifiOn ? 'Internet access' : 'Disconnected'}
        </span>
      </div>

      {/* Primary Radios */}
      <div className={`p-4 rounded-[8px] border flex flex-col ${cardBg}`}>
        <Win11ToggleRow
          label="Wi-Fi"
          description="Connect, manage known networks, and view adapter properties"
          checked={settings.wifiEnabled !== false}
          testId="settings-wifi-switch"
          onChange={(next) =>
            onUpdateSettings({
              wifiEnabled: next,
              ...(next ? { airplaneMode: false } : {}),
            })
          }
        />
        <Win11ToggleRow
          label="Airplane mode"
          description="Stop all wireless communication across Wi-Fi and Bluetooth"
          checked={airplaneOn}
          testId="settings-airplane-switch"
          onChange={(next) =>
            onUpdateSettings({
              airplaneMode: next,
              ...(next ? { wifiEnabled: false, bluetoothEnabled: false } : { wifiEnabled: true }),
            })
          }
        />
        <Win11ToggleRow
          label="Metered connection"
          description="Set a data limit to help control background downloads"
          checked={Boolean(settings.meteredConnection)}
          onChange={(next) => onUpdateSettings({ meteredConnection: next })}
          divider={false}
        />
      </div>

      {/* Available Wi-Fi Networks */}
      {wifiOn && (
        <div className={`p-4 rounded-[8px] border flex flex-col gap-2.5 ${cardBg}`}>
          <h3 className="font-semibold text-sm">Available Wi-Fi networks</h3>
          <div className="flex flex-col gap-1.5">
            {WIFI_NETWORKS.map((net) => {
              const selected = currentSsid === net.name;
              return (
                <button
                  key={net.name}
                  type="button"
                  onClick={() => onUpdateSettings({ wifiNetworkName: net.name })}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-[6px] border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--win-accent)] bg-[color-mix(in_srgb,var(--win-accent)_8%,transparent)]'
                      : 'border-black/[0.08] dark:border-white/[0.08] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Wifi size={15} style={selected ? { color: 'var(--win-accent)' } : undefined} />
                    <div>
                      <div className="font-medium text-xs">{net.name}</div>
                      <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">
                        {net.band} · {net.signal}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium">
                    {selected ? 'Connected' : 'Connect'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Network Profile & Proxy */}
      <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`}>
        <div className="flex items-center justify-between gap-4 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div>
            <div className="font-medium text-xs">Network profile type</div>
            <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">
              Private networks allow device discovery on trusted home/work networks
            </div>
          </div>
          <select
            aria-label="Network profile type"
            value={settings.networkProfile || 'private'}
            onChange={(e) =>
              onUpdateSettings({
                networkProfile: e.target.value === 'public' ? 'public' : 'private',
              })
            }
            className="px-2.5 py-1.5 rounded-[5px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs outline-none win11-input-focus cursor-pointer"
          >
            <option value="private">Private network</option>
            <option value="public">Public network (Recommended)</option>
          </select>
        </div>

        <Win11ToggleRow
          label="Use a manual proxy server"
          description="Route system HTTP/HTTPS requests through a custom proxy endpoint"
          checked={Boolean(settings.proxyEnabled)}
          onChange={(next) => onUpdateSettings({ proxyEnabled: next })}
          divider={Boolean(settings.proxyEnabled)}
        />

        {settings.proxyEnabled && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              aria-label="Proxy server address"
              value={proxyDraft}
              onChange={(e) => setProxyDraft(e.target.value)}
              placeholder="http://127.0.0.1:8080"
              className="flex-1 px-3 py-1.5 rounded-[5px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs outline-none win11-input-focus"
            />
            <button
              type="button"
              onClick={() => onUpdateSettings({ proxyAddress: proxyDraft.trim() })}
              style={{ backgroundColor: 'var(--win-accent)' }}
              className="px-3 py-1.5 rounded-[5px] text-white text-xs font-medium hover:brightness-110 cursor-pointer"
            >
              Save
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const BluetoothDevicesSection: React.FC<SectionProps> = ({
  settings,
  onUpdateSettings,
  cardBg,
}) => {
  const btOn = settings.bluetoothEnabled !== false && !settings.airplaneMode;
  const btMap = settings.bluetoothDevices || {};
  const pairedDevices = [
    { id: 'mouse', name: 'Surface Precision Mouse', type: 'Input', battery: '86%', connected: btMap.mouse !== false },
    { id: 'headphones', name: 'Studio Wireless Headphones', type: 'Audio', battery: '74%', connected: btMap.headphones !== false },
    { id: 'controller', name: 'Xbox Wireless Controller', type: 'Gaming', battery: '92%', connected: Boolean(btMap.controller) },
  ];

  const toggleDevice = (id: string) => {
    const current = pairedDevices.find((d) => d.id === id)?.connected ?? false;
    onUpdateSettings({
      bluetoothDevices: {
        mouse: btMap.mouse !== false,
        headphones: btMap.headphones !== false,
        controller: Boolean(btMap.controller),
        [id]: !current,
      },
    });
  };

  return (
    <div className="flex flex-col gap-5" data-testid="settings-bluetooth-section">
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.015em] mb-1">Bluetooth &amp; devices</h2>
        <p className="text-neutral-500 dark:text-neutral-400 text-xs">
          Manage Bluetooth accessories, mouse pointer speed, and touchpad gestures
        </p>
      </div>

      <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`}>
        <Win11ToggleRow
          label="Bluetooth"
          description="Discoverable as your PC name when Bluetooth is enabled"
          checked={btOn}
          testId="settings-bluetooth-switch"
          onChange={(next) =>
            onUpdateSettings({
              bluetoothEnabled: next,
              ...(next ? { airplaneMode: false } : {}),
            })
          }
          divider={btOn}
        />

        {btOn && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {pairedDevices.map((dev) => (
              <div
                key={dev.id}
                className="p-3 rounded-[6px] border border-black/[0.08] dark:border-white/[0.09] flex flex-col gap-2"
              >
                <div className="flex items-center gap-2">
                  {dev.type === 'Audio' ? (
                    <Headphones size={15} style={{ color: 'var(--win-accent)' }} />
                  ) : dev.type === 'Gaming' ? (
                    <Gamepad2 size={15} style={{ color: 'var(--win-accent)' }} />
                  ) : (
                    <Mouse size={15} style={{ color: 'var(--win-accent)' }} />
                  )}
                  <span className="font-medium text-xs truncate">{dev.name}</span>
                </div>
                <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">
                  {dev.connected ? `Connected · Battery ${dev.battery}` : 'Paired'}
                </div>
                <button
                  type="button"
                  onClick={() => toggleDevice(dev.id)}
                  className="mt-auto px-2.5 py-1 rounded-[4px] win11-control text-[11px] font-medium cursor-pointer"
                >
                  {dev.connected ? 'Disconnect' : 'Connect'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mouse & Touchpad */}
      <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`}>
        <h3 className="font-semibold text-sm flex items-center gap-2">
          <Mouse size={15} style={{ color: 'var(--win-accent)' }} />
          <span>Mouse &amp; Touchpad</span>
        </h3>

        <div className="flex items-center justify-between gap-4 py-2 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div>
            <div className="font-medium text-xs">Primary mouse button</div>
            <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">
              Choose which button selects and opens items
            </div>
          </div>
          <select
            aria-label="Primary mouse button"
            value={settings.mousePrimaryButton || 'left'}
            onChange={(e) =>
              onUpdateSettings({
                mousePrimaryButton: e.target.value === 'right' ? 'right' : 'left',
              })
            }
            className="px-2.5 py-1.5 rounded-[5px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs outline-none cursor-pointer"
          >
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </div>

        <div className="py-2 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium">Mouse pointer speed</span>
            <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
              {settings.mouseSpeed ?? 10} / 20
            </span>
          </div>
          <input
            type="range"
            aria-label="Mouse pointer speed"
            min={1}
            max={20}
            value={settings.mouseSpeed ?? 10}
            onChange={(e) => onUpdateSettings({ mouseSpeed: Number(e.target.value) })}
            className="w-full accent-[var(--win-accent)] cursor-pointer"
          />
        </div>

        <Win11ToggleRow
          label="Tap with a single finger to single-click"
          description="Enable touchpad tap-to-click gestures"
          checked={settings.touchpadTapToClick !== false}
          onChange={(next) => onUpdateSettings({ touchpadTapToClick: next })}
          divider={false}
        />
      </div>
    </div>
  );
};

export const EditableAccountsSection: React.FC<SectionProps> = ({
  settings,
  onUpdateSettings,
  cardBg,
}) => {
  const [nameDraft, setNameDraft] = useState(settings.accountName || 'User');
  const [emailDraft, setEmailDraft] = useState(settings.accountEmail || 'user@windows11.local');
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingPin, setEditingPin] = useState(false);
  const [pinDraft, setPinDraft] = useState(settings.lockPin || '1234');
  const [pinSavedMsg, setPinSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setNameDraft(settings.accountName || 'User');
    setEmailDraft(settings.accountEmail || 'user@windows11.local');
    setPinDraft(settings.lockPin || '1234');
  }, [settings.accountName, settings.accountEmail, settings.lockPin]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameDraft.trim() || 'User';
    const cleanEmail = emailDraft.trim() || 'user@windows11.local';
    onUpdateSettings({ accountName: cleanName, accountEmail: cleanEmail });
    setEditingProfile(false);
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinDraft.replace(/\D/g, '').slice(0, 8);
    if (clean.length < 4) return;
    onUpdateSettings({ lockPin: clean });
    setEditingPin(false);
    setPinSavedMsg('Windows Hello PIN updated');
    window.setTimeout(() => setPinSavedMsg(null), 2500);
  };

  return (
    <div className="flex flex-col gap-5" data-testid="settings-accounts-section">
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.015em] mb-1">Accounts</h2>
        <p className="text-neutral-500 dark:text-neutral-400 text-xs">
          Edit your Windows 11 profile name, Windows Hello PIN, and OneDrive backup settings
        </p>
      </div>

      {/* Profile Header Card */}
      <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`}>
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#2b9cf4] via-[#0078d4] to-[#005a9e] text-white flex items-center justify-center shadow-sm ring-1 ring-white/25 shrink-0">
              <User size={26} />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-base truncate" data-testid="settings-account-display-name">
                {settings.accountName || 'User'}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                {settings.accountEmail || 'user@windows11.local'} · Local Administrator
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="settings-edit-profile-btn"
            onClick={() => {
              setNameDraft(settings.accountName || 'User');
              setEmailDraft(settings.accountEmail || 'user@windows11.local');
              setEditingProfile((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] win11-control text-xs font-medium cursor-pointer"
          >
            <Pencil size={12} />
            <span>{editingProfile ? 'Cancel' : 'Edit profile'}</span>
          </button>
        </div>

        {editingProfile && (
          <form
            onSubmit={handleSaveProfile}
            className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            <div className="flex flex-col gap-1">
              <label htmlFor="settings-account-name-input" className="text-[11px] font-medium">
                Account display name
              </label>
              <input
                id="settings-account-name-input"
                type="text"
                value={nameDraft}
                maxLength={32}
                onChange={(e) => setNameDraft(e.target.value)}
                className="px-3 py-1.5 rounded-[5px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs outline-none win11-input-focus"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="settings-account-email-input" className="text-[11px] font-medium">
                Account label / email
              </label>
              <input
                id="settings-account-email-input"
                type="text"
                value={emailDraft}
                maxLength={64}
                onChange={(e) => setEmailDraft(e.target.value)}
                className="px-3 py-1.5 rounded-[5px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs outline-none win11-input-focus"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                style={{ backgroundColor: 'var(--win-accent)' }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[5px] text-white text-xs font-medium hover:brightness-110 cursor-pointer"
              >
                <Check size={13} />
                <span>Save profile</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Sign-in options & OneDrive */}
      <div className={`p-4 rounded-[8px] border flex flex-col gap-2 ${cardBg}`}>
        <h3 className="font-semibold text-sm mb-1">Sign-in options &amp; sync</h3>

        <div className="py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <KeyRound size={15} style={{ color: 'var(--win-accent)' }} />
              <div>
                <div className="font-medium text-xs">PIN (Windows Hello)</div>
                <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">
                  {pinSavedMsg || `Active ${(settings.lockPin || '1234').length}-digit lock screen PIN`}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPinDraft(settings.lockPin || '1234');
                setEditingPin((v) => !v);
              }}
              className="px-3 py-1.5 rounded-[5px] win11-control text-xs font-medium cursor-pointer"
            >
              {editingPin ? 'Cancel' : 'Change PIN'}
            </button>
          </div>

          {editingPin && (
            <form onSubmit={handleSavePin} className="flex items-center gap-2 pl-6">
              <input
                type="password"
                aria-label="New Windows Hello PIN"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Enter 4–8 digit PIN"
                className="w-48 px-3 py-1.5 rounded-[5px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs outline-none win11-input-focus"
              />
              <button
                type="submit"
                disabled={pinDraft.replace(/\D/g, '').length < 4}
                style={{ backgroundColor: 'var(--win-accent)' }}
                className="px-3 py-1.5 rounded-[5px] text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
              >
                Save PIN
              </button>
            </form>
          )}
        </div>

        <Win11ToggleRow
          label="Windows Backup & OneDrive sync"
          description="Automatically back up desktop preferences, wallpaper, and personalization"
          checked={settings.oneDriveSync !== false}
          onChange={(next) => onUpdateSettings({ oneDriveSync: next })}
          divider={false}
        />
      </div>
    </div>
  );
};

export const GamingSettingsSection: React.FC<SectionProps> = ({
  settings,
  onUpdateSettings,
  cardBg,
}) => (
  <div className="flex flex-col gap-5" data-testid="settings-gaming-section">
    <div>
      <h2 className="text-[22px] font-semibold tracking-[-0.015em] mb-1">Gaming</h2>
      <p className="text-neutral-500 dark:text-neutral-400 text-xs">
        Xbox Game Bar overlay, Game Mode optimization, and screen capture preferences
      </p>
    </div>

    <div className={`p-4 rounded-[8px] border flex flex-col ${cardBg}`}>
      <Win11ToggleRow
        label="Game Mode"
        description="Optimize your PC for play by prioritizing foreground games and reducing background notifications"
        checked={settings.gameModeEnabled !== false}
        testId="settings-gamemode-switch"
        onChange={(next) => onUpdateSettings({ gameModeEnabled: next })}
      />
      <Win11ToggleRow
        label="Xbox Game Bar (Win + G)"
        description="Allow opening the Windows 11 Game Bar overlay for FPS, audio, and quick capture"
        checked={settings.gameBarEnabled !== false}
        onChange={(next) => onUpdateSettings({ gameBarEnabled: next })}
      />
      <Win11ToggleRow
        label="Record in the background while playing"
        description="Keep a rolling replay buffer ready for instant clips"
        checked={Boolean(settings.capturesBackground)}
        onChange={(next) => onUpdateSettings({ capturesBackground: next })}
        divider={false}
      />
    </div>
  </div>
);

export const AccessibilitySettingsSection: React.FC<SectionProps> = ({
  settings,
  onUpdateSettings,
  cardBg,
}) => (
  <div className="flex flex-col gap-5" data-testid="settings-accessibility-section">
    <div>
      <h2 className="text-[22px] font-semibold tracking-[-0.015em] mb-1">Accessibility</h2>
      <p className="text-neutral-500 dark:text-neutral-400 text-xs">
        Vision, text scaling, contrast themes, transparency, and motion preferences
      </p>
    </div>

    <div className={`p-4 rounded-[8px] border flex flex-col gap-3 ${cardBg}`}>
      <div className="flex items-center gap-2">
        <Accessibility size={16} style={{ color: 'var(--win-accent)' }} />
        <h3 className="font-semibold text-sm">Vision &amp; visual effects</h3>
      </div>

      <div className="py-2 border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="font-medium">Text size</span>
          <span className="tabular-nums font-semibold" style={{ color: 'var(--win-accent)' }}>
            {settings.textSizeScale ?? 100}%
          </span>
        </div>
        <input
          type="range"
          aria-label="Text size"
          min={90}
          max={130}
          step={5}
          value={settings.textSizeScale ?? 100}
          onChange={(e) => onUpdateSettings({ textSizeScale: Number(e.target.value) })}
          className="w-full accent-[var(--win-accent)] cursor-pointer"
        />
      </div>

      <Win11ToggleRow
        label="Transparency effects"
        description="Enable Windows 11 Acrylic and Mica translucent glass surfaces"
        checked={settings.transparencyEnabled !== false}
        onChange={(next) => onUpdateSettings({ transparencyEnabled: next })}
      />
      <Win11ToggleRow
        label="Animation effects"
        description="Play smooth window open, minimize, snap, and flyout animations"
        checked={settings.animationsEnabled !== false}
        onChange={(next) => onUpdateSettings({ animationsEnabled: next })}
      />
      <Win11ToggleRow
        label="High contrast enhancement"
        description="Strengthen borders and focus indicators for easier readability"
        checked={Boolean(settings.highContrast)}
        onChange={(next) => onUpdateSettings({ highContrast: next })}
        divider={false}
      />
    </div>
  </div>
);

export const PrivacySecuritySettingsSection: React.FC<SectionProps> = ({
  settings,
  onUpdateSettings,
  cardBg,
}) => (
  <div className="flex flex-col gap-5" data-testid="settings-privacy-section">
    <div>
      <h2 className="text-[22px] font-semibold tracking-[-0.015em] mb-1">Privacy &amp; security</h2>
      <p className="text-neutral-500 dark:text-neutral-400 text-xs">
        Windows Security protection, firewall, and app permissions for location, camera, and microphone
      </p>
    </div>

    <div className={`p-4 rounded-[8px] border flex flex-col ${cardBg}`}>
      <div className="flex items-center gap-2 mb-2">
        <ShieldCheck size={16} className="text-emerald-500" />
        <h3 className="font-semibold text-sm">Windows Security</h3>
      </div>
      <Win11ToggleRow
        label="Real-time threat protection"
        description="Windows Defender actively monitors apps and downloads"
        checked={settings.defenderRealTime !== false}
        onChange={(next) => onUpdateSettings({ defenderRealTime: next })}
      />
      <Win11ToggleRow
        label="Windows Defender Firewall"
        description="Block unauthorized incoming connections on private and public networks"
        checked={settings.firewallEnabled !== false}
        onChange={(next) => onUpdateSettings({ firewallEnabled: next })}
      />
      <Win11ToggleRow
        label="Find my device"
        description="Track this Windows 11 device if it is lost"
        checked={settings.findMyDevice !== false}
        onChange={(next) => onUpdateSettings({ findMyDevice: next })}
        divider={false}
      />
    </div>

    <div className={`p-4 rounded-[8px] border flex flex-col ${cardBg}`}>
      <h3 className="font-semibold text-sm mb-2">App permissions</h3>
      <Win11ToggleRow
        label="Location services"
        description="Allow weather widgets and maps apps to read approximate location"
        checked={Boolean(settings.locationServices)}
        onChange={(next) => onUpdateSettings({ locationServices: next })}
      />
      <Win11ToggleRow
        label="Camera access"
        description="Allow installed apps to access your camera"
        checked={settings.cameraAccess !== false}
        onChange={(next) => onUpdateSettings({ cameraAccess: next })}
      />
      <Win11ToggleRow
        label="Microphone access"
        description="Allow voice and communication apps to use your microphone"
        checked={settings.micAccess !== false}
        onChange={(next) => onUpdateSettings({ micAccess: next })}
        divider={false}
      />
    </div>
  </div>
);

export const WindowsUpdateSection: React.FC<
  SectionProps & {
    isCheckingUpdates: boolean;
    updateStatus: string;
    lastCheckedTime: string;
    onCheckUpdates: () => void;
  }
> = ({
  settings,
  onUpdateSettings,
  cardBg,
  isCheckingUpdates,
  updateStatus,
  lastCheckedTime,
  onCheckUpdates,
}) => {
  const isPaused = Boolean(settings.updatesPausedUntil);

  const handleTogglePause = () => {
    if (isPaused) {
      onUpdateSettings({ updatesPausedUntil: null });
    } else {
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString();
      onUpdateSettings({ updatesPausedUntil: nextWeek });
    }
  };

  return (
    <div className="flex flex-col gap-5" data-testid="settings-update-section">
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.015em] mb-1">Windows Update</h2>
        <p className="text-neutral-500 dark:text-neutral-400 text-xs">
          Keep Windows 11 24H2 secure with automatic updates, active hours, and pause controls
        </p>
      </div>

      <div className={`p-4 rounded-[8px] border flex flex-wrap items-center justify-between gap-4 ${cardBg}`}>
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <RotateCw size={20} className={isCheckingUpdates ? 'animate-spin' : ''} />
          </div>
          <div>
            <div className="font-semibold text-sm">
              {isPaused ? `Updates paused until ${settings.updatesPausedUntil}` : updateStatus}
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Last checked: Today, {lastCheckedTime} · OS Build 26100.2894
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={isCheckingUpdates}
          onClick={onCheckUpdates}
          style={{ backgroundColor: 'var(--win-accent)' }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[5px] text-white text-xs font-medium hover:brightness-110 disabled:opacity-55 cursor-pointer"
        >
          <RefreshCw size={13} className={isCheckingUpdates ? 'animate-spin' : ''} />
          <span>{isCheckingUpdates ? 'Checking...' : 'Check for updates'}</span>
        </button>
      </div>

      <div className={`p-4 rounded-[8px] border flex flex-col gap-1 ${cardBg}`}>
        <Win11ToggleRow
          label="Get the latest updates as soon as they're available"
          description="Automatically download cumulative quality & security updates for Windows 11"
          checked={settings.autoUpdatesEnabled !== false}
          onChange={(next) => onUpdateSettings({ autoUpdatesEnabled: next })}
        />

        <div className="flex items-center justify-between gap-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <PauseCircle size={15} className="text-neutral-500 dark:text-neutral-400" />
            <div>
              <div className="font-medium text-xs">Pause updates</div>
              <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">
                Temporarily pause updates from installing for 1 week
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleTogglePause}
            className="px-3 py-1.5 rounded-[5px] win11-control text-xs font-medium cursor-pointer"
          >
            {isPaused ? 'Resume updates' : 'Pause for 1 week'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 pt-2.5 flex-wrap">
          <div className="flex items-center gap-2.5">
            <Clock size={15} className="text-neutral-500 dark:text-neutral-400" />
            <div>
              <div className="font-medium text-xs">Active hours</div>
              <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">
                Windows won&apos;t automatically restart your PC during these hours
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input
              type="time"
              aria-label="Active hours start"
              value={settings.activeHoursStart || '08:00'}
              onChange={(e) => onUpdateSettings({ activeHoursStart: e.target.value })}
              className="px-2 py-1 rounded-[4px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs"
            />
            <span className="opacity-60">to</span>
            <input
              type="time"
              aria-label="Active hours end"
              value={settings.activeHoursEnd || '17:00'}
              onChange={(e) => onUpdateSettings({ activeHoursEnd: e.target.value })}
              className="px-2 py-1 rounded-[4px] border border-black/[0.14] dark:border-white/[0.15] bg-white dark:bg-[#1f1f1f] text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
