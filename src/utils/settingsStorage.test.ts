/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS } from './constants';
import {
  DEFAULT_BLUETOOTH_DEVICES,
  SETTINGS_STORAGE_KEY,
  deepCloneDefaultSettings,
  loadSavedSystemSettings,
  mergeSavedSettings,
  resetSystemSettingsToDefault,
  sanitizeWallpaperUrl,
  saveSystemSettings,
  type StorageLike,
} from './settingsStorage';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string) {
      data[key] = String(value);
    },
    removeItem(key: string) {
      delete data[key];
    },
  };
}

test('saveSystemSettings and loadSavedSystemSettings round-trip all Windows 11 settings accurately', () => {
  const storage = createMemoryStorage();
  const customized = {
    ...deepCloneDefaultSettings(),
    theme: 'dark' as const,
    accentColor: '#8764B8',
    wallpaper: '/assets/bloom_dark.jpg',
    taskbarAlignment: 'left' as const,
    taskbarStyle: 'floating' as const,
    glassMaterial: 'crystal' as const,
    volume: 42,
    brightness: 78,
    nightLight: true,
    nightLightStrength: 85,
    doNotDisturb: true,
    deviceName: 'MY-GAMING-RIG',
    accountName: 'Alex Rivera',
    accountEmail: 'alex@win11.local',
    lockPin: '4829',
    wifiNetworkName: 'Office-Mesh',
    proxyEnabled: true,
    proxyAddress: 'http://127.0.0.1:9090',
    bluetoothEnabled: true,
    bluetoothDevices: {
      mouse: false,
      headphones: true,
      controller: true,
    },
    startupApps: {
      onedrive: false,
      security: true,
      chat: true,
      clock: true,
    },
    use24HourFormat: true,
    showSecondsInClock: true,
    highContrast: true,
    textSizeScale: 125,
    lastUpdateCheckTime: '11:42:05 AM',
  };

  assert.equal(saveSystemSettings(customized, storage), true);
  assert.ok(storage.data[SETTINGS_STORAGE_KEY], 'settings JSON must be written immediately');

  const reloaded = loadSavedSystemSettings(storage);
  assert.equal(reloaded.theme, 'dark');
  assert.equal(reloaded.accentColor, '#8764B8');
  assert.equal(reloaded.taskbarAlignment, 'left');
  assert.equal(reloaded.taskbarStyle, 'floating');
  assert.equal(reloaded.glassMaterial, 'crystal');
  assert.equal(reloaded.volume, 42);
  assert.equal(reloaded.brightness, 78);
  assert.equal(reloaded.nightLight, true);
  assert.equal(reloaded.nightLightStrength, 85);
  assert.equal(reloaded.doNotDisturb, true);
  assert.equal(reloaded.deviceName, 'MY-GAMING-RIG');
  assert.equal(reloaded.accountName, 'Alex Rivera');
  assert.equal(reloaded.lockPin, '4829');
  assert.equal(reloaded.wifiNetworkName, 'Office-Mesh');
  assert.equal(reloaded.proxyEnabled, true);
  assert.equal(reloaded.proxyAddress, 'http://127.0.0.1:9090');
  assert.deepEqual(reloaded.bluetoothDevices, {
    mouse: false,
    headphones: true,
    controller: true,
  });
  assert.deepEqual(reloaded.startupApps, {
    onedrive: false,
    security: true,
    chat: true,
    clock: true,
  });
  assert.equal(reloaded.use24HourFormat, true);
  assert.equal(reloaded.showSecondsInClock, true);
  assert.equal(reloaded.highContrast, true);
  assert.equal(reloaded.textSizeScale, 125);
  assert.equal(reloaded.lastUpdateCheckTime, '11:42:05 AM');
});

test('mergeSavedSettings deep-merges partial nested maps and clamps out-of-range numbers', () => {
  const merged = mergeSavedSettings({
    volume: 150,
    brightness: 5,
    nightLightStrength: -20,
    bluetoothDevices: { controller: true },
    startupApps: { chat: true },
  });

  assert.equal(merged.volume, 100);
  assert.equal(merged.brightness, 20);
  assert.equal(merged.nightLightStrength, 0);
  assert.deepEqual(merged.bluetoothDevices, {
    ...DEFAULT_BLUETOOTH_DEVICES,
    controller: true,
  });
  assert.equal(merged.startupApps?.onedrive, true);
  assert.equal(merged.startupApps?.chat, true);
});

test('sanitizeWallpaperUrl allows safe assets, https URLs, and raster data images while blocking scripts/SVG', () => {
  assert.equal(sanitizeWallpaperUrl('/assets/bloom_dark.jpg'), '/assets/bloom_dark.jpg');
  assert.equal(
    sanitizeWallpaperUrl('https://images.example.com/bg.png'),
    'https://images.example.com/bg.png'
  );
  assert.equal(
    sanitizeWallpaperUrl('data:image/png;base64,iVBORw0KGgo='),
    'data:image/png;base64,iVBORw0KGgo='
  );
  assert.equal(
    sanitizeWallpaperUrl('javascript:alert(1)'),
    DEFAULT_SETTINGS.wallpaper
  );
  assert.equal(
    sanitizeWallpaperUrl('data:image/svg+xml;base64,PHN2Zz4='),
    DEFAULT_SETTINGS.wallpaper
  );
  assert.equal(
    sanitizeWallpaperUrl('/assets/../etc/passwd'),
    DEFAULT_SETTINGS.wallpaper
  );
});

test('resetSystemSettingsToDefault restores factory defaults and persists them across reload', () => {
  const storage = createMemoryStorage();
  saveSystemSettings(
    {
      ...deepCloneDefaultSettings(),
      theme: 'dark',
      accentColor: '#D13438',
      deviceName: 'CUSTOM-PC',
      doNotDisturb: true,
      volume: 15,
      bluetoothDevices: { mouse: false, headphones: false, controller: true },
    },
    storage
  );

  const reset = resetSystemSettingsToDefault(storage);
  assert.equal(reset.theme, DEFAULT_SETTINGS.theme);
  assert.equal(reset.accentColor, DEFAULT_SETTINGS.accentColor);
  assert.equal(reset.deviceName, DEFAULT_SETTINGS.deviceName);
  assert.equal(reset.doNotDisturb, false);
  assert.equal(reset.volume, DEFAULT_SETTINGS.volume);
  assert.deepEqual(reset.bluetoothDevices, DEFAULT_BLUETOOTH_DEVICES);

  const reloadedAfterReset = loadSavedSystemSettings(storage);
  assert.equal(reloadedAfterReset.theme, 'light');
  assert.equal(reloadedAfterReset.accentColor, '#0067C0');
  assert.equal(reloadedAfterReset.deviceName, 'WINDOWS11-DESKTOP');
  assert.equal(reloadedAfterReset.doNotDisturb, false);
  assert.deepEqual(reloadedAfterReset.bluetoothDevices, DEFAULT_BLUETOOTH_DEVICES);
});

test('mergeSavedSettings preserves 90% accessibility textSizeScale without clamping up to 100', () => {
  const merged = mergeSavedSettings({ textSizeScale: 90 });
  assert.equal(merged.textSizeScale, 90);
  const clampedLow = mergeSavedSettings({ textSizeScale: 50 });
  assert.equal(clampedLow.textSizeScale, 90);
  const clampedHigh = mergeSavedSettings({ textSizeScale: 200 });
  assert.equal(clampedHigh.textSizeScale, 150);
});

test('saveSystemSettings recovers from QuotaExceededError when an oversized inline data wallpaper exceeds localStorage quota', () => {
  const data: Record<string, string> = {};
  let writeAttempts = 0;
  const quotaLimitedStorage: StorageLike = {
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string) {
      writeAttempts += 1;
      if (value.length > 50_000) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      data[key] = value;
    },
    removeItem(key: string) {
      delete data[key];
    },
  };

  const hugeDataWallpaper = `data:image/png;base64,${'A'.repeat(260_000)}`;
  const ok = saveSystemSettings(
    {
      ...deepCloneDefaultSettings(),
      theme: 'dark',
      accentColor: '#D13438',
      deviceName: 'SCHOOL-CHROMEBOOK',
      textSizeScale: 90,
      wallpaper: hugeDataWallpaper,
    },
    quotaLimitedStorage
  );

  assert.equal(ok, true);
  assert.ok(writeAttempts >= 2, 'must retry with compact payload after QuotaExceededError');
  const reloaded = loadSavedSystemSettings(quotaLimitedStorage);
  assert.equal(reloaded.theme, 'dark');
  assert.equal(reloaded.accentColor, '#D13438');
  assert.equal(reloaded.deviceName, 'SCHOOL-CHROMEBOOK');
  assert.equal(reloaded.textSizeScale, 90);
  assert.equal(reloaded.wallpaper, '/assets/bloom_dark.jpg');
});

test('loadSavedSystemSettings and saveSystemSettings handle throwing SecurityError storage safely', () => {
  const blockedStorage: StorageLike = {
    getItem() {
      throw new Error('SecurityError: storage denied');
    },
    setItem() {
      throw new Error('SecurityError: storage denied');
    },
    removeItem() {
      throw new Error('SecurityError: storage denied');
    },
  };

  const loaded = loadSavedSystemSettings(blockedStorage);
  assert.equal(loaded.theme, DEFAULT_SETTINGS.theme);
  assert.equal(saveSystemSettings(loaded, blockedStorage), false);
});

