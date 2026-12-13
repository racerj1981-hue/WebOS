/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  DeviceBatteryState,
  DeviceEnvironmentHints,
  RawBatteryReading,
  hasActiveBatteryTelemetry,
  resolveDeviceBatteryState,
} from './deviceBattery';

interface BrowserBatteryManager extends EventTarget {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BrowserBatteryManager>;
  userAgentData?: { mobile?: boolean };
}

function collectEnvironmentHints(): DeviceEnvironmentHints {
  if (typeof navigator === 'undefined') return {};
  const nav = navigator as NavigatorWithBattery;
  const hasCoarsePointer =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return {
    userAgent: nav.userAgent,
    platform: nav.platform,
    isMobileHint: nav.userAgentData?.mobile,
    hasCoarsePointer,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
  };
}

const DEFAULT_BATTERY_STATE: DeviceBatteryState = resolveDeviceBatteryState(
  null,
  collectEnvironmentHints(),
  false
);

// Shared module-level subscription so Taskbar, Quick Settings, and Settings stay in lockstep
let currentState: DeviceBatteryState = DEFAULT_BATTERY_STATE;
let observedRealBattery = false;
let initialized = false;
const subscribers = new Set<(state: DeviceBatteryState) => void>();

function notifyAll(next: DeviceBatteryState) {
  currentState = next;
  subscribers.forEach((fn) => fn(next));
}

function initBatteryMonitor() {
  if (initialized || typeof navigator === 'undefined') return;
  initialized = true;

  const nav = navigator as NavigatorWithBattery;
  const hints = collectEnvironmentHints();

  if (typeof nav.getBattery !== 'function') {
    notifyAll(resolveDeviceBatteryState(null, hints, false));
    return;
  }

  nav
    .getBattery()
    .then((manager) => {
      const updateFromManager = () => {
        const reading: RawBatteryReading = {
          level: manager.level,
          charging: manager.charging,
          chargingTime: manager.chargingTime,
          dischargingTime: manager.dischargingTime,
        };
        if (hasActiveBatteryTelemetry(reading)) {
          observedRealBattery = true;
        }
        notifyAll(resolveDeviceBatteryState(reading, collectEnvironmentHints(), observedRealBattery));
      };

      updateFromManager();

      manager.addEventListener('levelchange', updateFromManager);
      manager.addEventListener('chargingchange', updateFromManager);
      manager.addEventListener('chargingtimechange', updateFromManager);
      manager.addEventListener('dischargingtimechange', updateFromManager);
    })
    .catch(() => {
      notifyAll(resolveDeviceBatteryState(null, hints, false));
    });
}

export function useDeviceBattery(): DeviceBatteryState {
  const [battery, setBattery] = useState<DeviceBatteryState>(() => {
    initBatteryMonitor();
    return currentState;
  });

  useEffect(() => {
    initBatteryMonitor();
    setBattery(currentState);
    subscribers.add(setBattery);
    return () => {
      subscribers.delete(setBattery);
    };
  }, []);

  return battery;
}
