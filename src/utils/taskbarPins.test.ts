/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PINNED_APP_IDS,
  normalizePinnedAppIds,
  pinAppToTaskbar,
  unpinAppFromTaskbar,
  toggleTaskbarPin,
  movePinnedAppOnTaskbar,
  partitionTaskbarApps,
  isCustomAppPinId,
  getWindowPinId,
} from './taskbarPins';

test('normalizePinnedAppIds deduplicates and filters invalid app ids while preserving custom-app-* pins', () => {
  const normalized = normalizePinnedAppIds([
    'explorer',
    'invalid_app',
    'browser',
    'custom-app-roblox',
    'explorer',
    'custom-app-roblox',
    'cmd',
  ]);
  assert.deepEqual(normalized, ['explorer', 'browser', 'custom-app-roblox', 'cmd']);
  assert.deepEqual(normalizePinnedAppIds(null), DEFAULT_PINNED_APP_IDS);
  assert.equal(isCustomAppPinId('custom-app-roblox'), true);
  assert.equal(isCustomAppPinId('custom-app-'), false);
  assert.equal(isCustomAppPinId('browser'), false);
});

test('pinAppToTaskbar, unpinAppFromTaskbar, and toggleTaskbarPin mutate cleanly for built-in and custom apps', () => {
  const base = ['explorer', 'browser'] as const;
  const pinned = pinAppToTaskbar([...base], 'notepad');
  assert.deepEqual(pinned, ['explorer', 'browser', 'notepad']);
  assert.deepEqual(pinAppToTaskbar(pinned, 'notepad'), pinned);

  const withCustom = pinAppToTaskbar(pinned, 'custom-app-roblox');
  assert.deepEqual(withCustom, ['explorer', 'browser', 'notepad', 'custom-app-roblox']);

  const unpinned = unpinAppFromTaskbar(withCustom, 'browser');
  assert.deepEqual(unpinned, ['explorer', 'notepad', 'custom-app-roblox']);

  assert.deepEqual(toggleTaskbarPin(unpinned, 'custom-app-roblox'), ['explorer', 'notepad']);
  assert.deepEqual(toggleTaskbarPin(['explorer', 'notepad'], 'explorer'), ['notepad']);
});

test('movePinnedAppOnTaskbar, partitionTaskbarApps, and getWindowPinId handle custom and built-in windows', () => {
  const moved = movePinnedAppOnTaskbar(['explorer', 'browser', 'cmd', 'settings'], 0, 2);
  assert.deepEqual(moved, ['browser', 'cmd', 'explorer', 'settings']);

  assert.equal(getWindowPinId({ appId: 'browser' }), 'browser');
  assert.equal(
    getWindowPinId({ appId: 'webapp', params: { customAppId: 'custom-app-roblox' } }),
    'custom-app-roblox'
  );
  assert.equal(getWindowPinId({ appId: 'webapp', params: {} }), 'webapp');

  const { pinned, unpinnedOpen, all } = partitionTaskbarApps(
    ['explorer', 'browser', 'custom-app-roblox'],
    ['browser', 'taskmgr', 'custom-app-roblox', 'notepad', 'taskmgr']
  );
  assert.deepEqual(pinned, ['explorer', 'browser', 'custom-app-roblox']);
  assert.deepEqual(unpinnedOpen, ['taskmgr', 'notepad']);
  assert.deepEqual(all, ['explorer', 'browser', 'custom-app-roblox', 'taskmgr', 'notepad']);
});

test('taskbar only displays default pinned apps when closed and dynamically adds/removes unpinned open apps', () => {
  assert.deepEqual(DEFAULT_PINNED_APP_IDS, ['browser', 'invisiproxy', 'explorer', 'store']);

  // Nothing open -> only pinned apps appear
  const idle = partitionTaskbarApps(DEFAULT_PINNED_APP_IDS, []);
  assert.deepEqual(idle.all, ['browser', 'invisiproxy', 'explorer', 'store']);
  assert.deepEqual(idle.unpinnedOpen, []);

  // Open an unpinned app -> it appears alongside pinned apps
  const withNotepadOpen = partitionTaskbarApps(DEFAULT_PINNED_APP_IDS, ['notepad']);
  assert.deepEqual(withNotepadOpen.all, ['browser', 'invisiproxy', 'explorer', 'store', 'notepad']);
  assert.deepEqual(withNotepadOpen.unpinnedOpen, ['notepad']);

  // Close the unpinned app -> it disappears from the taskbar
  const afterClose = partitionTaskbarApps(DEFAULT_PINNED_APP_IDS, []);
  assert.deepEqual(afterClose.all, ['browser', 'invisiproxy', 'explorer', 'store']);

  // Unpin all apps -> taskbar shows strictly open apps (or empty when none open)
  assert.deepEqual(normalizePinnedAppIds([]), []);
  assert.deepEqual(partitionTaskbarApps([], []).all, []);
  assert.deepEqual(partitionTaskbarApps([], ['calc', 'paint']).all, ['calc', 'paint']);
});

