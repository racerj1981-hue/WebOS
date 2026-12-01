import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPerformancePresetPatch,
  buildReductionTogglePatch,
  computeEstimatedLagReduction,
  detectPerformancePreset,
  resolvePerformanceFlags,
  shouldKeepWebTabMounted,
} from './performanceProfile';

test('balanced, boost, and ultra presets resolve deterministically', () => {
  const balanced = buildPerformancePresetPatch('balanced');
  assert.equal(detectPerformancePreset(balanced), 'balanced');
  assert.equal(balanced.fpsBoost, false);
  assert.equal(balanced.transparencyEnabled, true);
  assert.equal(balanced.animationsEnabled, true);

  const boost = buildPerformancePresetPatch('boost');
  assert.equal(detectPerformancePreset(boost), 'boost');
  assert.equal(boost.reduceBlur, true);
  assert.equal(boost.reduceShadows, true);
  assert.equal(boost.suspendBackgroundTabs, true);
  assert.equal(boost.reduceAnimations, false);
  assert.equal(boost.animationsEnabled, true);

  const ultra = buildPerformancePresetPatch('ultra');
  assert.equal(detectPerformancePreset(ultra), 'ultra');
  assert.equal(ultra.fpsBoost, true);
  assert.equal(ultra.reduceBlur, true);
  assert.equal(ultra.reduceAnimations, true);
  assert.equal(ultra.reduceShadows, true);
  assert.equal(ultra.suspendBackgroundTabs, true);
  assert.equal(ultra.reduceWallpaperEffects, true);
  assert.equal(ultra.reduceBackgroundRefresh, true);
});

test('toggling a single reduction switch produces custom preset and updates savings', () => {
  const base = buildPerformancePresetPatch('balanced');
  const patch = buildReductionTogglePatch(base, 'reduceBlur', true);
  assert.equal(patch.performancePreset, 'custom');
  assert.equal(patch.reduceBlur, true);
  assert.equal(patch.transparencyEnabled, false);
  assert.equal(patch.animationsEnabled, true);

  const est = computeEstimatedLagReduction(patch);
  assert.equal(est.activeReductionsCount, 1);
  assert.ok(est.gpuSavingsPct >= 30);
});

test('legacy fpsBoost=true implies all performance reductions active', () => {
  const flags = resolvePerformanceFlags({ fpsBoost: true });
  assert.equal(flags.reduceBlur, true);
  assert.equal(flags.reduceAnimations, true);
  assert.equal(flags.reduceShadows, true);
  assert.equal(flags.suspendBackgroundTabs, true);
  assert.equal(flags.reduceWallpaperEffects, true);
  assert.equal(flags.reduceBackgroundRefresh, true);
  assert.equal(detectPerformancePreset({ fpsBoost: true }), 'ultra');
});

test('shouldKeepWebTabMounted suspends inactive tabs and minimized windows when enabled', () => {
  assert.equal(
    shouldKeepWebTabMounted({
      isActiveTab: false,
      isSplitTab: false,
      isWindowMinimized: false,
      suspendBackgroundTabs: false,
    }),
    true
  );
  assert.equal(
    shouldKeepWebTabMounted({
      isActiveTab: false,
      isSplitTab: false,
      isWindowMinimized: false,
      suspendBackgroundTabs: true,
    }),
    false
  );
  assert.equal(
    shouldKeepWebTabMounted({
      isActiveTab: true,
      isSplitTab: false,
      isWindowMinimized: false,
      suspendBackgroundTabs: true,
    }),
    true
  );
  assert.equal(
    shouldKeepWebTabMounted({
      isActiveTab: false,
      isSplitTab: true,
      isWindowMinimized: false,
      suspendBackgroundTabs: true,
    }),
    true
  );
  assert.equal(
    shouldKeepWebTabMounted({
      isActiveTab: true,
      isSplitTab: false,
      isWindowMinimized: true,
      suspendBackgroundTabs: true,
    }),
    false
  );
});
