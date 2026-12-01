/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PerformancePreset, SystemSettings } from '../types';

export interface PerformanceReductionFlags {
  reduceBlur: boolean;
  reduceAnimations: boolean;
  reduceShadows: boolean;
  suspendBackgroundTabs: boolean;
  reduceWallpaperEffects: boolean;
  reduceBackgroundRefresh: boolean;
}

export interface LagReductionEstimate {
  gpuSavingsPct: number;
  ramSavingsPct: number;
  activeReductionsCount: number;
  totalReductionsCount: number;
  preset: PerformancePreset;
  summaryLabel: string;
}

export const PERFORMANCE_PRESET_FLAGS: Record<
  Exclude<PerformancePreset, 'custom'>,
  PerformanceReductionFlags
> = {
  balanced: {
    reduceBlur: false,
    reduceAnimations: false,
    reduceShadows: false,
    suspendBackgroundTabs: false,
    reduceWallpaperEffects: false,
    reduceBackgroundRefresh: false,
  },
  boost: {
    reduceBlur: true,
    reduceAnimations: false,
    reduceShadows: true,
    suspendBackgroundTabs: true,
    reduceWallpaperEffects: false,
    reduceBackgroundRefresh: true,
  },
  ultra: {
    reduceBlur: true,
    reduceAnimations: true,
    reduceShadows: true,
    suspendBackgroundTabs: true,
    reduceWallpaperEffects: true,
    reduceBackgroundRefresh: true,
  },
};

export function resolvePerformanceFlags(
  settings: Partial<SystemSettings>
): PerformanceReductionFlags {
  const fpsBoost = Boolean(settings.fpsBoost);
  return {
    reduceBlur: Boolean(
      settings.reduceBlur ?? (fpsBoost || settings.transparencyEnabled === false)
    ),
    reduceAnimations: Boolean(
      settings.reduceAnimations ?? (fpsBoost || settings.animationsEnabled === false)
    ),
    reduceShadows: Boolean(settings.reduceShadows ?? fpsBoost),
    suspendBackgroundTabs: Boolean(settings.suspendBackgroundTabs ?? fpsBoost),
    reduceWallpaperEffects: Boolean(settings.reduceWallpaperEffects ?? fpsBoost),
    reduceBackgroundRefresh: Boolean(settings.reduceBackgroundRefresh ?? fpsBoost),
  };
}

export function detectPerformancePreset(
  settings: Partial<SystemSettings>
): PerformancePreset {
  const flags = resolvePerformanceFlags(settings);
  const presets: Array<Exclude<PerformancePreset, 'custom'>> = ['balanced', 'boost', 'ultra'];
  for (const preset of presets) {
    const target = PERFORMANCE_PRESET_FLAGS[preset];
    if (
      flags.reduceBlur === target.reduceBlur &&
      flags.reduceAnimations === target.reduceAnimations &&
      flags.reduceShadows === target.reduceShadows &&
      flags.suspendBackgroundTabs === target.suspendBackgroundTabs &&
      flags.reduceWallpaperEffects === target.reduceWallpaperEffects &&
      flags.reduceBackgroundRefresh === target.reduceBackgroundRefresh
    ) {
      return preset;
    }
  }
  return 'custom';
}

export function buildPerformancePresetPatch(
  preset: Exclude<PerformancePreset, 'custom'>
): Partial<SystemSettings> {
  const flags = PERFORMANCE_PRESET_FLAGS[preset];
  const isBoosted = preset !== 'balanced';
  return {
    performancePreset: preset,
    ...flags,
    fpsBoost: preset === 'ultra',
    transparencyEnabled: !flags.reduceBlur,
    animationsEnabled: !flags.reduceAnimations,
  };
}

export function buildReductionTogglePatch(
  currentSettings: Partial<SystemSettings>,
  key: keyof PerformanceReductionFlags,
  nextValue: boolean
): Partial<SystemSettings> {
  const currentFlags = resolvePerformanceFlags(currentSettings);
  const nextFlags: PerformanceReductionFlags = {
    ...currentFlags,
    [key]: nextValue,
  };
  const nextPreset = detectPerformancePreset(nextFlags);
  return {
    ...nextFlags,
    performancePreset: nextPreset,
    fpsBoost: nextPreset === 'ultra',
    transparencyEnabled: !nextFlags.reduceBlur,
    animationsEnabled: !nextFlags.reduceAnimations,
  };
}

export function computeEstimatedLagReduction(
  settings: Partial<SystemSettings>
): LagReductionEstimate {
  const flags = resolvePerformanceFlags(settings);
  let gpu = 0;
  let ram = 0;
  let count = 0;

  if (flags.reduceBlur) {
    gpu += 34;
    ram += 6;
    count++;
  }
  if (flags.reduceAnimations) {
    gpu += 18;
    ram += 4;
    count++;
  }
  if (flags.reduceShadows) {
    gpu += 16;
    ram += 4;
    count++;
  }
  if (flags.suspendBackgroundTabs) {
    gpu += 10;
    ram += 48;
    count++;
  }
  if (flags.reduceWallpaperEffects) {
    gpu += 16;
    ram += 14;
    count++;
  }
  if (flags.reduceBackgroundRefresh) {
    gpu += 6;
    ram += 12;
    count++;
  }

  const preset = detectPerformancePreset(flags);
  const summaryLabel =
    count === 0
      ? 'Full Windows 11 visual quality'
      : preset === 'ultra'
      ? 'Maximum speed — all lag reducers active'
      : preset === 'boost'
      ? 'Smooth boost — heavy blur, shadows & idle tabs reduced'
      : `${count} of 6 lag reducers active`;

  return {
    gpuSavingsPct: Math.min(95, gpu),
    ramSavingsPct: Math.min(88, ram),
    activeReductionsCount: count,
    totalReductionsCount: 6,
    preset,
    summaryLabel,
  };
}

export function shouldKeepWebTabMounted(options: {
  isActiveTab: boolean;
  isSplitTab: boolean;
  isWindowMinimized: boolean;
  suspendBackgroundTabs: boolean;
}): boolean {
  if (!options.suspendBackgroundTabs) {
    return true;
  }
  if (options.isWindowMinimized) {
    return false;
  }
  return options.isActiveTab || options.isSplitTab;
}
