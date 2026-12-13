/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPortableFormFactor,
  hasActiveBatteryTelemetry,
  resolveDeviceBatteryState,
  formatBatteryTimeRemaining,
  formatBatteryStatusTooltip,
  formatBatteryShortStatus,
} from './deviceBattery';

test('isPortableFormFactor distinguishes desktop PCs from phones, tablets, and Chromebooks', () => {
  assert.equal(
    isPortableFormFactor({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0',
      isMobileHint: false,
      hasCoarsePointer: false,
      maxTouchPoints: 0,
    }),
    false
  );

  assert.equal(
    isPortableFormFactor({
      userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131.0.0.0',
      isMobileHint: false,
      hasCoarsePointer: false,
    }),
    true
  );

  assert.equal(
    isPortableFormFactor({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
      maxTouchPoints: 5,
    }),
    true
  );

  assert.equal(isPortableFormFactor({ isMobileHint: true }), true);
  assert.equal(isPortableFormFactor({ hasCoarsePointer: true }), true);
});

test('hasActiveBatteryTelemetry flags W3C no-battery desktop default as inactive and real batteries as active', () => {
  // Desktop PC W3C default
  assert.equal(
    hasActiveBatteryTelemetry({
      level: 1,
      charging: true,
      chargingTime: 0,
      dischargingTime: Infinity,
    }),
    false
  );

  // Laptop discharging
  assert.equal(
    hasActiveBatteryTelemetry({
      level: 0.78,
      charging: false,
      chargingTime: Infinity,
      dischargingTime: 10800,
    }),
    true
  );

  // Laptop plugged in and charging
  assert.equal(
    hasActiveBatteryTelemetry({
      level: 0.64,
      charging: true,
      chargingTime: 2700,
      dischargingTime: Infinity,
    }),
    true
  );

  // Laptop unplugged at 100%
  assert.equal(
    hasActiveBatteryTelemetry({
      level: 1,
      charging: false,
      chargingTime: Infinity,
      dischargingTime: Infinity,
    }),
    true
  );
});

test('resolveDeviceBatteryState hides battery on desktop PCs (default tuple or unsupported API)', () => {
  const desktopHints = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
    isMobileHint: false,
    hasCoarsePointer: false,
    maxTouchPoints: 0,
  };

  // Chromium on Desktop PC with no physical battery
  const desktopDefault = resolveDeviceBatteryState(
    { level: 1, charging: true, chargingTime: 0, dischargingTime: Infinity },
    desktopHints
  );
  assert.equal(desktopDefault.hasBattery, false);
  assert.equal(desktopDefault.isDesktopPc, true);
  assert.equal(desktopDefault.levelPercent, null);
  assert.equal(formatBatteryStatusTooltip(desktopDefault), null);

  // Firefox / Safari on Desktop PC (no getBattery)
  const unsupportedDesktop = resolveDeviceBatteryState(null, desktopHints);
  assert.equal(unsupportedDesktop.hasBattery, false);
  assert.equal(unsupportedDesktop.isDesktopPc, true);
  assert.equal(unsupportedDesktop.levelPercent, null);
  assert.equal(unsupportedDesktop.supported, false);
});

test('resolveDeviceBatteryState reports live real percentage on laptops and remembers laptop after reaching 100%', () => {
  const laptopHints = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
    isMobileHint: false,
    hasCoarsePointer: false,
  };

  const discharging = resolveDeviceBatteryState(
    { level: 0.742, charging: false, chargingTime: Infinity, dischargingTime: 8100 },
    laptopHints
  );
  assert.equal(discharging.hasBattery, true);
  assert.equal(discharging.isDesktopPc, false);
  assert.equal(discharging.levelPercent, 74);
  assert.equal(discharging.charging, false);
  assert.equal(discharging.dischargingTimeSec, 8100);
  assert.equal(
    formatBatteryStatusTooltip(discharging),
    'Battery: 74% remaining (2 hr 15 min)'
  );
  assert.equal(formatBatteryShortStatus(discharging), '2 hr 15 min remaining');

  // Once a real battery was observed in this session, plugging in at 100% stays visible
  const fullAfterObserved = resolveDeviceBatteryState(
    { level: 1, charging: true, chargingTime: 0, dischargingTime: Infinity },
    laptopHints,
    true
  );
  assert.equal(fullAfterObserved.hasBattery, true);
  assert.equal(fullAfterObserved.levelPercent, 100);
  assert.equal(fullAfterObserved.charging, true);
  assert.equal(formatBatteryStatusTooltip(fullAfterObserved), 'Battery: 100% (Fully charged)');
  assert.equal(formatBatteryShortStatus(fullAfterObserved), 'Fully charged');
});

test('resolveDeviceBatteryState keeps 100% plugged-in battery visible on mobile/tablet/Chromebook', () => {
  const mobileFull = resolveDeviceBatteryState(
    { level: 1, charging: true, chargingTime: 0, dischargingTime: Infinity },
    { userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile Chrome/131.0', isMobileHint: true }
  );
  assert.equal(mobileFull.hasBattery, true);
  assert.equal(mobileFull.levelPercent, 100);
  assert.equal(mobileFull.charging, true);
});

test('formatBatteryTimeRemaining and charging tooltip format durations cleanly', () => {
  assert.equal(formatBatteryTimeRemaining(null), null);
  assert.equal(formatBatteryTimeRemaining(Infinity), null);
  assert.equal(formatBatteryTimeRemaining(0), null);
  assert.equal(formatBatteryTimeRemaining(45), '1 min');
  assert.equal(formatBatteryTimeRemaining(2520), '42 min');
  assert.equal(formatBatteryTimeRemaining(7200), '2 hr');
  assert.equal(formatBatteryTimeRemaining(11700), '3 hr 15 min');

  const chargingState = resolveDeviceBatteryState(
    { level: 0.52, charging: true, chargingTime: 2520, dischargingTime: Infinity },
    {}
  );
  assert.equal(
    formatBatteryStatusTooltip(chargingState),
    'Battery: 52% (Plugged in, 42 min until full)'
  );
  assert.equal(formatBatteryShortStatus(chargingState), 'Plugged in · 42 min until full');
});
