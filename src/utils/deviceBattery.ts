/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RawBatteryReading {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
}

export interface DeviceEnvironmentHints {
  userAgent?: string;
  platform?: string;
  isMobileHint?: boolean;
  hasCoarsePointer?: boolean;
  maxTouchPoints?: number;
}

export interface DeviceBatteryState {
  /** True only when a physical battery is detected (false on desktop PCs without a battery). */
  hasBattery: boolean;
  /** True when running on a desktop PC with no detected battery. */
  isDesktopPc: boolean;
  /** Live integer battery percentage (0-100) when hasBattery is true; otherwise null. */
  levelPercent: number | null;
  /** True when the battery is plugged in / charging. */
  charging: boolean;
  /** Estimated remaining seconds on battery when discharging, or null. */
  dischargingTimeSec: number | null;
  /** Estimated seconds until full when charging, or null. */
  chargingTimeSec: number | null;
  /** True if navigator.getBattery() resolved successfully. */
  supported: boolean;
}

/**
 * Determines whether the current browser environment is a portable form factor
 * (phone, tablet, or Chromebook) that almost certainly contains a physical battery.
 */
export function isPortableFormFactor(hints: DeviceEnvironmentHints = {}): boolean {
  if (hints.isMobileHint === true) return true;
  if (hints.hasCoarsePointer === true) return true;

  const ua = hints.userAgent ?? '';
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet|CrOS/i.test(ua)) {
    return true;
  }

  // iPadOS Safari reports "Macintosh" in UA while exposing multi-touch points.
  if (/Macintosh/i.test(ua) && (hints.maxTouchPoints ?? 0) > 1) {
    return true;
  }

  return false;
}

/**
 * Returns true when a BatteryManager snapshot contains real battery telemetry
 * rather than the W3C Battery API spec default returned by Desktop PCs with no battery
 * ({ level: 1, charging: true, chargingTime: 0, dischargingTime: Infinity }).
 */
export function hasActiveBatteryTelemetry(reading: RawBatteryReading): boolean {
  const safeLevel = Number.isFinite(reading.level)
    ? Math.max(0, Math.min(1, reading.level))
    : 1;

  if (safeLevel < 1) return true;
  if (!reading.charging) return true;
  if (Number.isFinite(reading.dischargingTime) && reading.dischargingTime > 0) return true;
  if (Number.isFinite(reading.chargingTime) && reading.chargingTime > 0) return true;

  return false;
}

/**
 * Resolves live Battery Status API readings + device environment hints into a
 * normalized Windows 11 battery state.
 *
 * - On desktop PCs (where Chromium returns the W3C no-battery default tuple
 *   { level: 1, charging: true, chargingTime: 0, dischargingTime: Infinity },
 *   or where Battery API is unavailable), hasBattery is false and no battery
 *   percentage or icon is shown.
 * - On laptops, tablets, phones, or Chromebooks with a real battery, hasBattery
 *   is true and levelPercent reflects the real system battery level (0-100).
 */
export function resolveDeviceBatteryState(
  reading: RawBatteryReading | null,
  hints: DeviceEnvironmentHints = {},
  observedRealBatteryPreviously = false
): DeviceBatteryState {
  const portable = isPortableFormFactor(hints);

  if (!reading) {
    return {
      hasBattery: false,
      isDesktopPc: !portable,
      levelPercent: null,
      charging: false,
      dischargingTimeSec: null,
      chargingTimeSec: null,
      supported: false,
    };
  }

  const clampedLevel = Number.isFinite(reading.level)
    ? Math.max(0, Math.min(1, reading.level))
    : 1;
  const levelPercent = Math.round(clampedLevel * 100);
  const activeTelemetry = hasActiveBatteryTelemetry(reading);
  const hasBattery = activeTelemetry || observedRealBatteryPreviously || portable;

  if (!hasBattery) {
    return {
      hasBattery: false,
      isDesktopPc: true,
      levelPercent: null,
      charging: false,
      dischargingTimeSec: null,
      chargingTimeSec: null,
      supported: true,
    };
  }

  const dischargingTimeSec =
    !reading.charging && Number.isFinite(reading.dischargingTime) && reading.dischargingTime > 0
      ? Math.round(reading.dischargingTime)
      : null;

  const chargingTimeSec =
    reading.charging && Number.isFinite(reading.chargingTime) && reading.chargingTime > 0
      ? Math.round(reading.chargingTime)
      : null;

  return {
    hasBattery: true,
    isDesktopPc: false,
    levelPercent,
    charging: Boolean(reading.charging),
    dischargingTimeSec,
    chargingTimeSec,
    supported: true,
  };
}

/**
 * Formats seconds into Windows 11 style duration (e.g. "3 hr 15 min", "42 min").
 */
export function formatBatteryTimeRemaining(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }
  if (minutes === 0) {
    return `${hours} hr`;
  }
  return `${hours} hr ${minutes} min`;
}

/**
 * Formats the Taskbar / Quick Settings hover tooltip line for battery status.
 * Returns null on desktop PCs with no battery.
 */
export function formatBatteryStatusTooltip(state: DeviceBatteryState): string | null {
  if (!state.hasBattery || state.levelPercent === null) {
    return null;
  }

  if (state.charging) {
    if (state.levelPercent >= 100) {
      return 'Battery: 100% (Fully charged)';
    }
    const timeUntilFull = formatBatteryTimeRemaining(state.chargingTimeSec);
    if (timeUntilFull) {
      return `Battery: ${state.levelPercent}% (Plugged in, ${timeUntilFull} until full)`;
    }
    return `Battery: ${state.levelPercent}% (Plugged in, charging)`;
  }

  const timeRemaining = formatBatteryTimeRemaining(state.dischargingTimeSec);
  if (timeRemaining) {
    return `Battery: ${state.levelPercent}% remaining (${timeRemaining})`;
  }
  return `Battery: ${state.levelPercent}% remaining`;
}

/**
 * Formats a concise human-readable battery status subtitle for Settings.
 */
export function formatBatteryShortStatus(state: DeviceBatteryState): string | null {
  if (!state.hasBattery || state.levelPercent === null) {
    return null;
  }

  if (state.charging) {
    if (state.levelPercent >= 100) {
      return 'Fully charged';
    }
    const timeUntilFull = formatBatteryTimeRemaining(state.chargingTimeSec);
    return timeUntilFull ? `Plugged in · ${timeUntilFull} until full` : 'Plugged in, charging';
  }

  const timeRemaining = formatBatteryTimeRemaining(state.dischargingTimeSec);
  return timeRemaining ? `${timeRemaining} remaining` : 'On battery power';
}
