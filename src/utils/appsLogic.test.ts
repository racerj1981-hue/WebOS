/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TASKBAR_HEIGHT,
  computeDefaultShortcutPositions,
  clampShortcutPosition,
  snapPositionToGrid,
  resolveDesktopDropPositions,
  reorderArrayItem,
  computeClosestSlotIndex,
  detectEdgeSnapZone,
  getSnapBounds,
} from './desktopLayout';
import {
  resolveBrowserDestination,
  pushTabNavigation,
  stepTabHistory,
  toLinwizeProxyPath,
  buildFaviconProxyUrl,
  splitSrcsetCandidates,
  sanitizeWikipediaHtml,
  normalizeYouTubeUrl,
  isYouTubeUrl,
  parseYouTubeRoute,
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  buildYouTubeEmbedUrl,
  buildSearchDestinationUrl,
  TAB_CLOAK_PRESETS,
  BrowserTabState,
} from './browserNavigation';
import { encodeStealthProxyUrl } from './stealthTransport';
import {
  extractBalancedJsonVar,
  parseYouTubeVideosFromInitialData,
  parseYouTubeWatchMetadata,
  decodeBingTargetUrl,
  parseBingSearchResults,
  parseGoogleNewsRss,
} from './searchParsers';
import {
  getYouTubeExtraQueriesForFeed,
  sanitizeVideoRendererForHome,
  buildYouTubeHomeFilterChipBar,
  extractShortsLockupsFromInitialData,
  buildYouTubeHomeShortsShelf,
  parseYouTubeHomeCategoryToken,
  extractRawVideoRenderersFromInitialData,
  mergeAndDedupeVideoRenderers,
  buildYouTubeRichGridItems,
  injectVideosIntoYouTubeHomeInitialData,
  buildYouTubeHomeContinuationBrowseResponse,
  replaceBalancedJsonVarInHtml,
} from './youtubeHomeFeed';
import {
  isAppBuiltInProtected,
  canUninstallShortcut,
  isAppInstalled,
  getVisibleDesktopShortcuts,
  getDefaultInstalledAppsMap,
  findManagedAppById,
  getStoreCatalogEntries,
} from './appManagement';
import { VirtualFileSystem, INITIAL_FS_ITEMS } from './fileSystem';
import {
  buildCalendarMonthGrid,
  formatFocusTime,
  addClipboardEntry,
  toggleClipboardPin,
  clearUnpinnedClipboard,
  createNextVirtualDesktop,
  removeVirtualDesktop,
  resolveShortcutName,
  commitShortcutRename,
  clearShortcutCustomNamePure,
  computeBrightnessOverlayOpacity,
  clampSettingPercent,
  stepWheelSetting,
  interpolateSliderValue,
  getSpeakerWaveCount,
  formatTaskbarClockParts,
  resolvePerformanceProfile,
  evaluateCalcExpression,
  evaluateScientificExpression,
  formatProgrammerBases,
  convertUnitValue,
  sortDesktopShortcutsList,
  can2048Move,
} from './win11Features';

test('Desktop shortcut positions compute cleanly and clamp above taskbar', () => {
  const sampleShortcuts = Array.from({ length: 10 }, (_, idx) => ({
    id: `sc-${idx}`,
    appId: 'explorer' as const,
    name: `App ${idx}`,
    iconName: 'explorer',
  }));

  const positions = computeDefaultShortcutPositions(sampleShortcuts, 900, 'medium');
  assert.equal(Object.keys(positions).length, 10);
  // First icon at (12, 12)
  assert.deepEqual(positions['sc-0'], { x: 12, y: 12 });
  // Must wrap into second column before hitting taskbar
  const maxAllowedY = 900 - TASKBAR_HEIGHT - 88;
  for (const pos of Object.values(positions)) {
    assert.ok(pos.y <= maxAllowedY, `Shortcut y=${pos.y} exceeded safe height ${maxAllowedY}`);
  }

  // Clamp out-of-bounds drag coordinates
  const clamped = clampShortcutPosition(5000, 5000, 1440, 900, 84, 88);
  assert.equal(clamped.x, 1440 - 84 - 4);
  assert.equal(clamped.y, 900 - TASKBAR_HEIGHT - 88 - 4);

  const clampedNegative = clampShortcutPosition(-50, -30, 1440, 900, 84, 88);
  assert.deepEqual(clampedNegative, { x: 4, y: 4 });

  const snapped = snapPositionToGrid({ x: 112, y: 115 }, 'medium');
  assert.deepEqual(snapped, { x: 108, y: 112 });
});

test('Desktop drop resolution snaps to grid and avoids overlapping occupied cells', () => {
  const current = {
    a: { x: 12, y: 12 },   // col 0, row 0
    b: { x: 108, y: 12 },  // col 1, row 0
  };

  // Drop "a" directly on top of "b"'s cell (108, 12) -> must pick nearest free grid cell, not overlap b!
  const resolved = resolveDesktopDropPositions(
    current,
    { a: { x: 110, y: 14 } },
    ['a', 'b'],
    1440,
    900,
    'medium',
    true
  );

  assert.deepEqual(resolved.b, { x: 108, y: 12 });
  assert.notDeepEqual(resolved.a, resolved.b);
  assert.equal((resolved.a.x - 12) % 96, 0);
  assert.equal((resolved.a.y - 12) % 100, 0);

  // Reorder helper moves app icons cleanly
  assert.deepEqual(reorderArrayItem(['explorer', 'browser', 'cmd'], 2, 0), ['cmd', 'explorer', 'browser']);
  assert.deepEqual(reorderArrayItem(['explorer', 'browser', 'cmd'], 0, 2), ['browser', 'cmd', 'explorer']);
});

test('Browser navigation and Back/Forward history preserve forward stack cleanly', () => {
  let tab: BrowserTabState = {
    id: 'tab-1',
    title: 'New Tab',
    url: 'chrome://newtab',
    type: 'home',
    historyStack: ['chrome://newtab'],
    historyIndex: 0,
  };

  // Search for blender -> opens real search engine website via Linwize
  const searchDest = resolveBrowserDestination('blender');
  assert.ok(searchDest);
  assert.equal(searchDest.type, 'web');
  assert.equal(searchDest.searchQuery, 'blender');
  assert.equal(searchDest.url, 'https://www.google.com/search?q=blender');
  tab = pushTabNavigation(tab, searchDest);
  assert.equal(tab.historyStack.length, 2);
  assert.equal(tab.historyIndex, 1);

  // Navigate to hacker news
  const webDest = resolveBrowserDestination('https://news.ycombinator.com');
  assert.ok(webDest);
  assert.equal(webDest.type, 'web');
  tab = pushTabNavigation(tab, webDest);
  assert.equal(tab.historyStack.length, 3);
  assert.equal(tab.historyIndex, 2);

  // Step Back -> should be on real search page without mutating stack length!
  tab = stepTabHistory(tab, -1);
  assert.equal(tab.historyIndex, 1);
  assert.equal(tab.historyStack.length, 3);
  assert.equal(tab.type, 'web');
  assert.equal(tab.url, 'https://www.google.com/search?q=blender');

  // Step Forward -> should return to hacker news
  tab = stepTabHistory(tab, 1);
  assert.equal(tab.historyIndex, 2);
  assert.equal(tab.historyStack.length, 3);
  assert.equal(tab.url, 'https://news.ycombinator.com');

  // Step Back twice -> New Tab home, then navigate somewhere new -> truncates forward stack
  tab = stepTabHistory(tab, -1);
  tab = stepTabHistory(tab, -1);
  assert.equal(tab.historyIndex, 0);
  assert.equal(tab.type, 'home');

  const wikiDest = resolveBrowserDestination('https://en.wikipedia.org/wiki/Windows_11');
  assert.ok(wikiDest);
  tab = pushTabNavigation(tab, wikiDest);
  assert.equal(tab.historyStack.length, 2);
  assert.equal(tab.historyIndex, 1);
  assert.equal(tab.type, 'web');
});

test('Linwize proxy paths and real YouTube navigation resolve cleanly without mock Video Hub', () => {
  const ytFromKeyword = resolveBrowserDestination('youtube');
  assert.ok(ytFromKeyword);
  assert.equal(ytFromKeyword.type, 'web');
  assert.equal(ytFromKeyword.url, 'https://www.youtube.com');

  const ytFromScheme = resolveBrowserDestination('chrome://youtube');
  assert.ok(ytFromScheme);
  assert.equal(ytFromScheme.type, 'web');
  assert.equal(ytFromScheme.url, 'https://www.youtube.com');

  assert.equal(
    toLinwizeProxyPath('https://www.youtube.com/watch?v=aqz-KE-bpKQ'),
    '/proxy/https/www.youtube.com/watch?v=aqz-KE-bpKQ'
  );

  let tab: BrowserTabState = {
    id: 'tab-yt',
    title: 'YouTube',
    url: 'https://www.youtube.com',
    type: 'web',
    historyStack: ['https://www.youtube.com'],
    historyIndex: 0,
    navVersion: 1,
  };

  // SPA pushState softSync should update URL & history without bumping navVersion
  const watchDest = resolveBrowserDestination('https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'Big Buck Bunny - YouTube');
  assert.ok(watchDest);
  tab = pushTabNavigation(tab, watchDest, { softSync: true });
  assert.equal(tab.url, 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert.equal(tab.navVersion, 1);
  assert.equal(tab.historyStack.length, 2);
});

test('Browser tab reordering logic moves tabs correctly', () => {
  interface MockTab {
    id: string;
    title: string;
  }

  const tabs: MockTab[] = [
    { id: 'tab-1', title: 'Google' },
    { id: 'tab-2', title: 'Wikipedia' },
    { id: 'tab-3', title: 'YouTube' },
  ];

  // Move tab-3 to index of tab-1
  const moveTab = (sourceId: string, targetId: string, list: MockTab[]) => {
    const srcIndex = list.findIndex((t) => t.id === sourceId);
    const tgtIndex = list.findIndex((t) => t.id === targetId);
    if (srcIndex === -1 || tgtIndex === -1) return list;
    const updated = [...list];
    const [moved] = updated.splice(srcIndex, 1);
    updated.splice(tgtIndex, 0, moved);
    return updated;
  };

  const reordered = moveTab('tab-3', 'tab-1', tabs);
  assert.equal(reordered[0].id, 'tab-3');
  assert.equal(reordered[1].id, 'tab-1');
  assert.equal(reordered[2].id, 'tab-2');

  // Move relative left
  const moveRelative = (tabId: string, direction: 'left' | 'right', list: MockTab[]) => {
    const idx = list.findIndex((t) => t.id === tabId);
    if (idx === -1) return list;
    const newIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= list.length) return list;
    const updated = [...list];
    const [moved] = updated.splice(idx, 1);
    updated.splice(newIdx, 0, moved);
    return updated;
  };

  const movedLeft = moveRelative('tab-2', 'left', reordered);
  assert.equal(movedLeft[1].id, 'tab-2');
  assert.equal(movedLeft[2].id, 'tab-1');
});

test('Task Manager filtering and termination logic', () => {
  const processes = [
    { id: 'win-chrome', name: 'Google Chrome', status: 'Running' },
    { id: 'win-blender', name: 'Blender 4.2 LTS', status: 'Running' },
    { id: 'proc-dwm', name: 'Desktop Window Manager', status: 'Running' },
  ];

  const filter = (term: string) =>
    processes.filter((p) => p.name.toLowerCase().includes(term.toLowerCase()));

  assert.equal(filter('blender').length, 1);
  assert.equal(filter('blender')[0].id, 'win-blender');
  assert.equal(filter('window').length, 1);

  // Terminate process
  const terminate = (id: string, list: typeof processes) =>
    list.filter((p) => p.id !== id);

  const afterKill = terminate('win-blender', processes);
  assert.equal(afterKill.length, 2);
  assert.equal(afterKill.some((p) => p.id === 'win-blender'), false);
});

test('Blender 3D scene primitive and transform calculations', () => {
  const obj = {
    id: 'mesh-1',
    name: 'Suzanne',
    type: 'monkey',
    position: [0, 0, 0] as [number, number, number],
    rotation: [0, 45, 0] as [number, number, number],
    scale: [1, 1, 1] as [number, number, number],
    subdivisionLevel: 0,
  };

  // Subdivision levels clamp
  const setSubdivision = (level: number) => Math.max(0, Math.min(3, level));
  assert.equal(setSubdivision(2), 2);
  assert.equal(setSubdivision(5), 3);
  assert.equal(setSubdivision(-1), 0);

  // Animation angle calculation at frame 125 of 250
  const calcAngle = (frame: number, start: number, end: number) =>
    ((frame - start) / (end - start)) * 360;

  const angleAtHalf = calcAngle(125, 1, 249);
  assert.equal(Math.round(angleAtHalf), 180);
});

test('Windows 11 Aero Snap edge/corner detection and snap bounds calculate accurately', () => {
  assert.equal(detectEdgeSnapZone(4, 400, 1440, 900), 'left');
  assert.equal(detectEdgeSnapZone(1436, 400, 1440, 900), 'right');
  assert.equal(detectEdgeSnapZone(700, 4, 1440, 900), 'max');
  assert.equal(detectEdgeSnapZone(10, 10, 1440, 900), 'top-left');
  assert.equal(detectEdgeSnapZone(1430, 10, 1440, 900), 'top-right');
  assert.equal(detectEdgeSnapZone(10, 830, 1440, 900), 'bottom-left');
  assert.equal(detectEdgeSnapZone(1430, 830, 1440, 900), 'bottom-right');
  assert.equal(detectEdgeSnapZone(500, 300, 1440, 900), null);

  assert.equal(TASKBAR_HEIGHT, 48);
  assert.deepEqual(getSnapBounds('left', 1440, 900), { x: 0, y: 0, width: 720, height: 852 });
  assert.deepEqual(getSnapBounds('right', 1440, 900), { x: 720, y: 0, width: 720, height: 852 });
  assert.deepEqual(getSnapBounds('bottom-right', 1440, 900), { x: 720, y: 426, width: 720, height: 426 });
  assert.deepEqual(getSnapBounds('left-wide', 1440, 900), { x: 0, y: 0, width: 964, height: 852 });
  assert.deepEqual(getSnapBounds('right-narrow', 1440, 900), { x: 964, y: 0, width: 476, height: 852 });
  assert.deepEqual(getSnapBounds('left-third', 1440, 900), { x: 0, y: 0, width: 480, height: 852 });
  assert.deepEqual(getSnapBounds('center-third', 1440, 900), { x: 480, y: 0, width: 480, height: 852 });
  assert.deepEqual(getSnapBounds('right-third', 1440, 900), { x: 960, y: 0, width: 480, height: 852 });
});

test('Calendar month grid handles leap years, rollovers, and today highlighting', () => {
  const fakeToday = new Date(2024, 1, 29); // Feb 29, 2024
  const febLeap = buildCalendarMonthGrid(2024, 1, fakeToday);
  assert.equal(febLeap.monthLabel, 'February');
  assert.equal(febLeap.year, 2024);
  assert.equal(febLeap.cells.length, 42);
  const currentMonthDays = febLeap.cells.filter((c) => c.inCurrentMonth);
  assert.equal(currentMonthDays.length, 29);
  assert.equal(currentMonthDays.find((c) => c.day === 29)?.isToday, true);

  // Month rollover: month 12 -> Jan 2025
  const janNext = buildCalendarMonthGrid(2024, 12, fakeToday);
  assert.equal(janNext.monthLabel, 'January');
  assert.equal(janNext.year, 2025);
  assert.equal(janNext.cells.some((c) => c.isToday), false);

  // Focus timer formatting
  assert.equal(formatFocusTime(1500), '25:00');
  assert.equal(formatFocusTime(65), '01:05');
  assert.equal(formatFocusTime(-5), '00:00');
});

test('Clipboard history dedupes, pins, and preserves pinned clips on clear', () => {
  let items = addClipboardEntry([], 'First clip', '1m ago');
  items = addClipboardEntry(items, 'Second clip', 'Just now');
  assert.equal(items.length, 2);
  assert.equal(items[0].text, 'Second clip');

  // Re-adding existing text promotes it to top without duplicate
  items = addClipboardEntry(items, 'First clip', 'Just now');
  assert.equal(items.length, 2);
  assert.equal(items[0].text, 'First clip');

  // Pin First clip and clear unpinned
  items = toggleClipboardPin(items, items[0].id);
  const remaining = clearUnpinnedClipboard(items);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].text, 'First clip');
  assert.equal(remaining[0].pinned, true);
});

test('Virtual desktop creation and removal selects valid fallback desktop', () => {
  const initial = [{ id: 'desktop-1', name: 'Desktop 1' }];
  const { desktops: two, created } = createNextVirtualDesktop(initial);
  assert.equal(two.length, 2);
  assert.equal(created.name, 'Desktop 2');

  const removed = removeVirtualDesktop(two, created.id, created.id);
  assert.equal(removed.desktops.length, 1);
  assert.equal(removed.nextActiveId, 'desktop-1');
  assert.equal(removed.fallbackDesktopId, 'desktop-1');
});

test('App shortcut renaming and brightness light curve behave accurately', () => {
  let map: Record<string, string> = {};
  assert.equal(resolveShortcutName('sc-browser', 'Google Chrome', map), 'Google Chrome');

  map = commitShortcutRename(map, 'sc-browser', '  Work Browser  ', 'Google Chrome');
  assert.equal(resolveShortcutName('sc-browser', 'Google Chrome', map), 'Work Browser');

  // Blank string cancels/keeps previous
  const unchanged = commitShortcutRename(map, 'sc-browser', '   ', 'Google Chrome');
  assert.equal(unchanged, map);

  // Resetting to default removes custom override cleanly
  map = commitShortcutRename(map, 'sc-browser', 'Google Chrome', 'Google Chrome');
  assert.equal('sc-browser' in map, false);

  // Brightness curve covers 0..100 cleanly
  assert.equal(computeBrightnessOverlayOpacity(100), 0);
  assert.equal(computeBrightnessOverlayOpacity(0), 0.85);
  assert.equal(computeBrightnessOverlayOpacity(50), 0.425);
});

test('FPS Boost performance profile disables blur, animations, shadows, and caps pixel ratio', () => {
  const boosted = resolvePerformanceProfile({
    fpsBoost: true,
    animationsEnabled: true,
    transparencyEnabled: true,
  });
  assert.equal(boosted.fpsBoost, true);
  assert.equal(boosted.blurEnabled, false);
  assert.equal(boosted.animationsEnabled, false);
  assert.equal(boosted.shadowMapEnabled, false);
  assert.equal(boosted.maxPixelRatio, 1);
  assert.ok(boosted.softwareGlPollMs > 60);

  const normal = resolvePerformanceProfile({
    fpsBoost: false,
    animationsEnabled: true,
    transparencyEnabled: true,
  });
  assert.equal(normal.fpsBoost, false);
  assert.equal(normal.blurEnabled, true);
  assert.equal(normal.animationsEnabled, true);
  assert.equal(normal.shadowMapEnabled, true);
  assert.equal(normal.maxPixelRatio, 2);
});

test('Calculator expression evaluator and 2048 move checker handle edge cases safely', () => {
  assert.equal(evaluateCalcExpression('12 + 8 × 2'), '28');
  assert.equal(evaluateCalcExpression('10 ÷ 0'), 'Cannot divide by zero');
  assert.equal(evaluateCalcExpression('0 ÷ 0'), 'Invalid input');
  assert.equal(evaluateCalcExpression('bad_input()'), 'Error');

  assert.equal(
    can2048Move([
      [2, 4, 8, 16],
      [16, 8, 4, 2],
      [2, 4, 8, 16],
      [16, 8, 4, 2],
    ]),
    false
  );
  assert.equal(
    can2048Move([
      [2, 4, 8, 16],
      [16, 8, 4, 2],
      [2, 4, 8, 16],
      [16, 8, 4, 4],
    ]),
    true
  );
});

test('App uninstall protection blocks built-in Windows apps and allows optional/Store apps', () => {
  // Built-in apps must be protected everywhere
  for (const protectedId of [
    'sc-browser',
    'sc-explorer',
    'sc-recycle',
    'sc-taskmgr',
    'sc-settings',
    'sc-cmd',
    'sc-notepad',
    'sc-calc',
    'sc-store',
    'browser',
    'explorer',
    'taskmgr',
    'recycle',
    'cmd',
    'settings',
    'notepad',
    'calc',
    'store',
  ]) {
    assert.equal(isAppBuiltInProtected(protectedId), true, `Expected ${protectedId} to be protected`);
  }

  for (const protectedShortcut of [
    'sc-browser',
    'sc-explorer',
    'sc-recycle',
    'sc-taskmgr',
    'sc-settings',
    'sc-cmd',
    'sc-notepad',
    'sc-calc',
    'sc-store',
  ]) {
    assert.equal(canUninstallShortcut(protectedShortcut), false);
  }

  // Optional and Store apps can be uninstalled
  for (const removableShortcut of ['sc-blender', 'sc-three3d', 'sc-onedrive', 'sc-welcome', 'sc-spotify', 'sc-vscode']) {
    assert.equal(isAppBuiltInProtected(removableShortcut), false);
    assert.equal(canUninstallShortcut(removableShortcut), true);
  }

  // Even if someone tampers installed map for a built-in app, isAppInstalled treats built-in apps as installed
  const map = { ...getDefaultInstalledAppsMap(), browser: false, blender: false, spotify: true };
  assert.equal(isAppInstalled(map, 'browser'), true);
  assert.equal(isAppInstalled(map, 'blender'), false);
  assert.equal(isAppInstalled(map, 'spotify'), true);

  const visible = getVisibleDesktopShortcuts(map);
  assert.equal(visible.some((s) => s.id === 'sc-thispc'), false);
  assert.equal(visible.some((s) => s.id === 'sc-browser'), true);
  assert.equal(visible.some((s) => s.id === 'sc-blender'), false);
  assert.equal(visible.some((s) => s.id === 'sc-spotify'), true);

  const spotify = findManagedAppById('sc-spotify');
  assert.ok(spotify);
  assert.equal(spotify.launchParams?.url, 'https://open.spotify.com');
});

test('VirtualFileSystem trashManagedApp moves uninstalled app to Recycle Bin and restores cleanly', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const initialBinCount = fs.getChildren('recyclebin').length;

  const entry = fs.trashManagedApp({
    id: 'blender',
    name: 'Blender 4.2',
    sizeBytes: 184 * 1024 * 1024,
    iconName: 'blender',
    originalPath: 'C:\\Program Files',
  });

  assert.equal(entry.id, 'rb-app-blender');
  assert.equal(entry.itemKind, 'app');
  assert.equal(entry.managedAppId, 'blender');
  assert.equal(fs.getChildren('recyclebin').length, initialBinCount + 1);
  assert.ok(fs.getItem('rb-app-blender'));

  const restored = fs.restoreFromRecycleBin('rb-app-blender');
  assert.equal(restored, true);
  assert.equal(fs.getItem('rb-app-blender'), null);
  assert.equal(fs.getChildren('recyclebin').length, initialBinCount);
});

test('Browser search engines, youtu.be normalization, and Tab Cloak presets resolve accurately', () => {
  assert.equal(
    normalizeYouTubeUrl('https://youtu.be/aqz-KE-bpKQ?t=5'),
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ'
  );
  assert.equal(
    normalizeYouTubeUrl('https://m.youtube.com/watch?v=aqz-KE-bpKQ'),
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ'
  );

  const shortYt = resolveBrowserDestination('https://youtu.be/aqz-KE-bpKQ');
  assert.ok(shortYt);
  assert.equal(shortYt.url, 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');

  const ddg = buildSearchDestinationUrl('windows 11', 'DuckDuckGo');
  assert.equal(ddg.url, 'https://duckduckgo.com/?q=windows%2011');
  const bing = resolveBrowserDestination('react hooks', undefined, 'Bing');
  assert.ok(bing);
  assert.equal(bing.url, 'https://www.bing.com/search?q=react%20hooks');
  const brave = resolveBrowserDestination('google://search?q=linwize', undefined, 'Brave');
  assert.ok(brave);
  assert.equal(brave.url, 'https://search.brave.com/search?q=linwize');

  assert.equal(toLinwizeProxyPath('/api/yt-video?v=aqz-KE-bpKQ'), '/api/yt-video?v=aqz-KE-bpKQ');
  assert.ok(TAB_CLOAK_PRESETS.some((p) => p.id === 'drive' && p.pageTitle.includes('Drive')));
  assert.ok(TAB_CLOAK_PRESETS.some((p) => p.id === 'classroom'));
});

test('sanitizeWikipediaHtml rewrites all Wikimedia and external image URLs through stealth proxy', () => {
  const raw = [
    '<a href="/wiki/Windows_11">Windows 11</a>',
    '<img src="//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Logo.png/220px-Logo.png" srcset="//upload.wikimedia.org/1.5x.png 1.5x, https://thumb.wikimedia.org/2x.png 2x" />',
    '<img src="https://upload.wikimedia.org/wikipedia/commons/direct.jpg" />',
    '<img src="/static/images/icon.svg" />',
  ].join('');
  const sanitized = sanitizeWikipediaHtml(raw);
  assert.ok(sanitized.includes('data-wikilink="Windows_11"'));
  assert.ok(
    sanitized.includes(
      `src="${encodeStealthProxyUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Logo.png/220px-Logo.png')}"`
    )
  );
  assert.ok(
    sanitized.includes(
      `${encodeStealthProxyUrl('https://upload.wikimedia.org/1.5x.png')} 1.5x, ${encodeStealthProxyUrl('https://thumb.wikimedia.org/2x.png')} 2x`
    )
  );
  assert.ok(
    sanitized.includes(
      `src="${encodeStealthProxyUrl('https://upload.wikimedia.org/wikipedia/commons/direct.jpg')}"`
    )
  );
  assert.ok(
    sanitized.includes(
      `src="${encodeStealthProxyUrl('https://en.wikipedia.org/static/images/icon.svg')}"`
    )
  );
  assert.equal(/src="https?:\/\//i.test(sanitized), false);
  assert.equal(/srcset="[^"]*https?:\/\//i.test(sanitized), false);
  assert.equal(sanitized.includes('/proxy/'), false);
});

test('toLinwizeProxyPath unwraps accidental local proxy URLs and avoids double proxying', () => {
  assert.equal(
    toLinwizeProxyPath('http://localhost:3000/proxy/https/www.tiktok.com/@user/video/123'),
    '/proxy/https/www.tiktok.com/@user/video/123'
  );
  assert.equal(
    toLinwizeProxyPath('https://127.0.0.1:3000/proxy/https/www.youtube.com/watch?v=aqz-KE-bpKQ'),
    '/proxy/https/www.youtube.com/watch?v=aqz-KE-bpKQ'
  );
  assert.equal(
    toLinwizeProxyPath('/proxy/https/example.com/page'),
    '/proxy/https/example.com/page'
  );
  assert.equal(
    toLinwizeProxyPath('https://www.tiktok.com/explore'),
    '/proxy/https/www.tiktok.com/explore'
  );
});

test('pushTabNavigation replace updates current history entry instead of duplicating Back stack', () => {
  const initialTab = {
    id: 't1',
    title: 'cats - YouTube',
    url: 'https://www.youtube.com/results?search_query=cats',
    type: 'web' as const,
    historyStack: ['https://www.youtube.com/results?search_query=cats'],
    historyIndex: 0,
    navVersion: 1,
  };
  const watchDest = resolveBrowserDestination('https://www.youtube.com/watch?v=aqz-KE-bpKQ&pp=abc', 'Cat Video')!;
  const afterWatch = pushTabNavigation(initialTab, watchDest);
  assert.equal(afterWatch.historyStack.length, 2);
  assert.equal(afterWatch.historyIndex, 1);
  assert.equal(afterWatch.navVersion, 2);

  const canonicalDest = resolveBrowserDestination('https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'Cat Video')!;
  const afterReplace = pushTabNavigation(afterWatch, canonicalDest, { softSync: true, replace: true });
  assert.equal(afterReplace.historyStack.length, 2);
  assert.equal(afterReplace.historyIndex, 1);
  assert.equal(afterReplace.url, 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert.equal(afterReplace.navVersion, 2);

  const backToSearch = stepTabHistory(afterReplace, -1);
  assert.equal(backToSearch.url, 'https://www.youtube.com/results?search_query=cats');

  const softSyncedSameVideo = pushTabNavigation(afterWatch, canonicalDest, { softSync: true });
  assert.equal(softSyncedSameVideo.historyStack.length, 2);
  assert.equal(stepTabHistory(softSyncedSameVideo, -1).url, 'https://www.youtube.com/results?search_query=cats');
});

test('Store catalog includes all uninstallable pre-installed apps and getVisibleDesktopShortcuts never duplicates', () => {
  const storeEntries = getStoreCatalogEntries();
  for (const id of ['blender', 'three3d', 'onedrive', 'spotify', 'vscode', 'paint', 'solitaire']) {
    assert.ok(
      storeEntries.some((entry) => entry.id === id),
      `Expected Store catalog to include ${id} so recycled apps can be redownloaded`
    );
  }
  for (const webStoreId of ['spotify', 'vscode', 'solitaire']) {
    const entry = storeEntries.find((item) => item.id === webStoreId);
    assert.ok(
      typeof entry?.launchParams?.url === 'string' && /^https:\/\//i.test(entry.launchParams.url),
      `Expected Store app ${webStoreId} to launch a real https:// website, got ${entry?.launchParams?.url}`
    );
  }
  for (const webStoreId of ['spotify', 'vscode', 'solitaire']) {
    const entry = storeEntries.find((item) => item.id === webStoreId);
    assert.ok(
      typeof entry?.launchParams?.url === 'string' && /^https:\/\//i.test(entry.launchParams.url),
      `Expected Store app ${webStoreId} to launch a real https:// website, got ${entry?.launchParams?.url}`
    );
  }

  // Restored Windows 11 desktop includes all built-in apps + default pre-installed apps + installed Store apps with zero duplicates
  const allInstalled = { ...getDefaultInstalledAppsMap(), spotify: true, vscode: true };
  const visibleDefault = getVisibleDesktopShortcuts(allInstalled);
  const defaultIds = visibleDefault.map((s) => s.id);
  assert.equal(defaultIds.length, new Set(defaultIds).size, 'Duplicate default desktop shortcut IDs detected');
  for (const expectedId of [
    'sc-recycle',
    'sc-explorer',
    'sc-browser',
    'sc-store',
    'sc-settings',
    'sc-notepad',
    'sc-paint',
    'sc-photos',
    'sc-calc',
    'sc-clock',
    'sc-stickynotes',
    'sc-chat',
    'sc-cmd',
    'sc-taskmgr',
    'sc-blender',
    'sc-three3d',
    'sc-onedrive',
    'sc-welcome',
    'sc-spotify',
    'sc-vscode',
  ]) {
    assert.ok(defaultIds.includes(expectedId), `Expected ${expectedId} on Desktop`);
  }

  // Uninstalling an optional app hides its desktop shortcut cleanly
  const withoutBlender = getVisibleDesktopShortcuts({ ...allInstalled, blender: false });
  assert.equal(withoutBlender.some((s) => s.id === 'sc-blender'), false);

  const visibleWithUserPins = getVisibleDesktopShortcuts(allInstalled, ['blender', 'paint', 'spotify', 'browser']);
  const ids = visibleWithUserPins.map((s) => s.id);
  assert.equal(ids.length, new Set(ids).size, 'Duplicate desktop shortcut IDs detected');
  assert.equal(visibleWithUserPins.filter((s) => s.id === 'sc-blender').length, 1);
  assert.equal(visibleWithUserPins.filter((s) => s.id === 'sc-paint').length, 1);
  assert.equal(visibleWithUserPins.filter((s) => s.id === 'sc-spotify').length, 1);
});

test('Scientific, Programmer, Unit Converter, and Desktop Sort helpers compute accurately', () => {
  assert.equal(evaluateScientificExpression('sin(30)', 'deg'), '0.5');
  assert.equal(evaluateScientificExpression('cos(0)', 'rad'), '1');
  assert.equal(evaluateScientificExpression('fact(5)', 'deg'), '120');
  assert.equal(evaluateScientificExpression('sqrt(144) + 2^3', 'deg'), '20');

  assert.deepEqual(formatProgrammerBases(255), {
    hex: 'FF',
    dec: '255',
    oct: '377',
    bin: '11111111',
  });

  assert.equal(convertUnitValue('temperature', 'C', 'F', 100), 212);
  assert.equal(convertUnitValue('length', 'km', 'm', 2.5), 2500);
  assert.equal(convertUnitValue('data', 'GB', 'MB', 2), 2048);

  const sortedByName = sortDesktopShortcutsList(
    [
      { id: 'sc-cmd', name: 'Command Prompt', appId: 'cmd' },
      { id: 'sc-browser', name: 'Google Chrome', appId: 'browser' },
      { id: 'sc-calc', name: 'Calculator', appId: 'calc' },
    ],
    'name',
    { 'sc-cmd': 'Alpha Terminal' }
  );
  assert.deepEqual(
    sortedByName.map((s) => s.id),
    ['sc-cmd', 'sc-calc', 'sc-browser']
  );

  const sortedByType = sortDesktopShortcutsList(
    [
      { id: 'sc-cmd', name: 'Command Prompt', appId: 'cmd' },
      { id: 'sc-browser', name: 'Google Chrome', appId: 'browser' },
      { id: 'sc-recycle', name: 'Recycle Bin', appId: 'explorer' },
    ],
    'type'
  );
  assert.deepEqual(
    sortedByType.map((s) => s.id),
    ['sc-recycle', 'sc-browser', 'sc-cmd']
  );
});

test('computeClosestSlotIndex applies hysteresis to avoid boundary jitter', () => {
  const slots = [
    { x: 100, y: 100 },
    { x: 200, y: 100 },
    { x: 300, y: 100 },
  ];
  // Point at x=153 is 53px from slot 0 and 47px from slot 1 (difference = 6 < hysteresis 8) -> stays at 0
  assert.equal(computeClosestSlotIndex({ x: 153, y: 100 }, slots, 0, 8), 0);
  // Point at x=155 is 55px from slot 0 and 45px from slot 1 (difference = 10 > 8) -> switches to 1
  assert.equal(computeClosestSlotIndex({ x: 155, y: 100 }, slots, 0, 8), 1);
  // Point near slot 2 -> switches cleanly to 2
  assert.equal(computeClosestSlotIndex({ x: 295, y: 100 }, slots, 1, 8), 2);
});

test('YouTube URL detection, route parsing, and embed builders handle home/search/watch/shorts', () => {
  assert.equal(isYouTubeUrl('https://www.youtube.com'), true);
  assert.equal(isYouTubeUrl('https://youtu.be/aqz-KE-bpKQ'), true);
  assert.equal(isYouTubeUrl('https://m.youtube.com/results?search_query=music'), true);
  assert.equal(isYouTubeUrl('https://en.wikipedia.org/wiki/YouTube'), false);

  assert.deepEqual(parseYouTubeRoute('https://www.youtube.com/'), { mode: 'home' });
  assert.deepEqual(parseYouTubeRoute(buildYouTubeSearchUrl('blender 4.2')), {
    mode: 'search',
    query: 'blender 4.2',
  });
  assert.deepEqual(parseYouTubeRoute(buildYouTubeWatchUrl('aqz-KE-bpKQ')), {
    mode: 'watch',
    videoId: 'aqz-KE-bpKQ',
  });
  assert.deepEqual(parseYouTubeRoute('https://www.youtube.com/shorts/abcdefghijk'), {
    mode: 'shorts',
    videoId: 'abcdefghijk',
  });

  const nocookieEmbed = buildYouTubeEmbedUrl('aqz-KE-bpKQ', { nocookie: true, autoplay: true, mute: true });
  assert.ok(nocookieEmbed.startsWith('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?'));
  assert.ok(nocookieEmbed.includes('autoplay=1'));
  assert.ok(nocookieEmbed.includes('mute=1'));
});

test('searchParsers extracts balanced ytInitialData, watch metadata, Bing URLs, and Google News RSS', () => {
  const sampleHtml = `
    <html><script>
      var ytInitialData = {"title":"a; b } test","contents":{"twoColumnWatchNextResults":{"results":{"results":{"contents":[
        {"videoPrimaryInfoRenderer":{"title":{"runs":[{"text":"Big Buck Bunny 4K"}]},"viewCount":{"videoViewCountRenderer":{"shortViewCount":{"simpleText":"1.2M views"}}},"dateText":{"simpleText":"Jan 1, 2024"}}},
        {"videoSecondaryInfoRenderer":{"owner":{"videoOwnerRenderer":{"title":{"runs":[{"text":"Blender Foundation"}]},"subscriberCountText":{"simpleText":"900K subscribers"}}},"attributedDescription":{"content":"Open movie test description."}}}
      ]}},"secondaryResults":{"secondaryResults":{"results":[
        {"compactVideoRenderer":{"videoId":"aqz-KE-bpKQ","title":{"simpleText":"Excluded Self"}}},
        {"lockupViewModel":{"contentId":"YE7VzlLtp-4","contentType":"LOCKUP_CONTENT_TYPE_VIDEO","contentImage":{"thumbnailViewModel":{"overlays":[{"thumbnailOverlayBadgeViewModel":{"thumbnailBadges":[{"thumbnailBadgeViewModel":{"text":"9:56"}}]}}]}},"metadata":{"lockupMetadataViewModel":{"title":{"content":"Next Adventure"},"metadata":{"contentMetadataViewModel":{"metadataRows":[{"metadataParts":[{"text":{"content":"Open Studio"}}]},{"metadataParts":[{"text":{"content":"500K views"}},{"text":{"content":"2 years ago"}}]}]}}}}}},
        {"shortsLockupViewModel":{"onTap":{"innertubeCommand":{"commandMetadata":{"webCommandMetadata":{"url":"/shorts/dQw4w9WgXcQ"}}}},"overlayMetadata":{"primaryText":{"content":"Short Clip"},"secondaryText":{"content":"2M views"}}}}
      ]}}}}};
    </script></html>
  `;
  const parsed = extractBalancedJsonVar(sampleHtml, 'ytInitialData');
  assert.ok(parsed);
  assert.equal(parsed.title, 'a; b } test');

  const videos = parseYouTubeVideosFromInitialData(parsed, { excludeVideoId: 'aqz-KE-bpKQ' });
  assert.equal(videos.length, 2);
  assert.equal(videos[0].videoId, 'YE7VzlLtp-4');
  assert.equal(videos[0].title, 'Next Adventure');
  assert.equal(videos[0].channel, 'Open Studio');
  assert.equal(videos[0].duration, '9:56');
  assert.equal(videos[1].videoId, 'dQw4w9WgXcQ');
  assert.equal(videos[1].isShort, true);

  const watchMeta = parseYouTubeWatchMetadata('aqz-KE-bpKQ', parsed);
  assert.equal(watchMeta.title, 'Big Buck Bunny 4K');
  assert.equal(watchMeta.channel, 'Blender Foundation');
  assert.equal(watchMeta.subscribers, '900K subscribers');
  assert.equal(watchMeta.views, '1.2M views');
  assert.equal(watchMeta.description, 'Open movie test description.');
  assert.equal(watchMeta.relatedVideos.length, 2);

  const b64Target = Buffer.from('https://www.nasa.gov/missions/', 'utf8').toString('base64');
  const bingHref = `https://www.bing.com/ck/a?u=a1${b64Target}&ntb=1`;
  assert.equal(decodeBingTargetUrl(bingHref), 'https://www.nasa.gov/missions/');

  const bingHtml = `
    <ul>
      <li class="b_algo"><h2><a href="${bingHref}">NASA Missions &amp; Space</a></h2><div class="b_caption"><p>Explore live spaceflight news.</p></div></li>
    </ul>
  `;
  const bingResults = parseBingSearchResults(bingHtml);
  assert.equal(bingResults.length, 1);
  assert.equal(bingResults[0].url, 'https://www.nasa.gov/missions/');
  assert.equal(bingResults[0].title, 'NASA Missions & Space');

  const rssXml = `
    <rss><channel>
      <item>
        <title>Artemis Launch Confirmed - Space News</title>
        <link>https://example.com/artemis</link>
        <pubDate>Mon, 01 Jan 2026 12:00:00 GMT</pubDate>
        <source url="https://spacenews.com">Space News</source>
        <description>&lt;a href="https://example.com/artemis"&gt;Artemis Launch Confirmed&lt;/a&gt; &lt;font color="#6f6f6f"&gt;Space News&lt;/font&gt;</description>
      </item>
    </channel></rss>
  `;
  const newsItems = parseGoogleNewsRss(rssXml);
  assert.equal(newsItems.length, 1);
  assert.equal(newsItems[0].title, 'Artemis Launch Confirmed');
  assert.equal(newsItems[0].source, 'Space News');
  assert.equal(newsItems[0].url, 'https://example.com/artemis');
  assert.equal(newsItems[0].snippet.includes('<a '), false);
  assert.equal(newsItems[0].snippet, 'Latest coverage from Space News.');
});

test('clearShortcutCustomNamePure clears custom name variants when an app is uninstalled or re-added', () => {
  let customNames = commitShortcutRename({}, 'sc-blender', 'My 3D Studio', 'Blender 4.2');
  customNames = commitShortcutRename(customNames, 'sc-spotify', 'Chill Beats', 'Spotify Music');
  assert.equal(resolveShortcutName('sc-blender', 'Blender 4.2', customNames), 'My 3D Studio');

  // Re-adding or uninstalling "blender" must clear both sc-blender and bare blender keys
  const afterClear = clearShortcutCustomNamePure(customNames, 'blender');
  assert.equal(resolveShortcutName('sc-blender', 'Blender 4.2', afterClear), 'Blender 4.2');
  assert.equal(resolveShortcutName('sc-spotify', 'Spotify Music', afterClear), 'Chill Beats');

  // No-op when key is absent preserves reference equality
  assert.equal(clearShortcutCustomNamePure(afterClear, 'nonexistent'), afterClear);
});

test('smooth volume/brightness helpers clamp, step wheel, ease sliders, map speaker waves, and format Win11 clock', () => {
  assert.equal(clampSettingPercent(-12), 0);
  assert.equal(clampSettingPercent(145), 100);
  assert.equal(clampSettingPercent(42.37, 0.25), 42.25);
  assert.equal(clampSettingPercent(NaN), 0);

  // Wheel up (negative deltaY) increases smoothly, wheel down decreases
  assert.equal(stepWheelSetting(50, -120), 53);
  assert.equal(stepWheelSetting(50, 120), 47);
  assert.equal(stepWheelSetting(99, -200), 100);
  assert.equal(stepWheelSetting(1, 200), 0);
  assert.equal(stepWheelSetting(64, 0), 64);

  // Slider easing converges cleanly and snaps within epsilon
  const step1 = interpolateSliderValue(20, 80, 0.25);
  assert.ok(step1 > 20 && step1 < 80);
  assert.equal(step1, 35);
  assert.equal(interpolateSliderValue(79.9, 80, 0.25), 80);

  // Dynamic Fluent speaker wave thresholds (0, 1..33, 34..66, 67..100)
  assert.equal(getSpeakerWaveCount(0), 0);
  assert.equal(getSpeakerWaveCount(1), 1);
  assert.equal(getSpeakerWaveCount(33), 1);
  assert.equal(getSpeakerWaveCount(34), 2);
  assert.equal(getSpeakerWaveCount(66), 2);
  assert.equal(getSpeakerWaveCount(67), 3);
  assert.equal(getSpeakerWaveCount(100), 3);

  // Windows 11 taskbar clock parts match 2-line format & tooltip
  const sampleDate = new Date(2026, 2, 14, 15, 5, 0); // Mar 14, 2026, 3:05 PM
  const clock = formatTaskbarClockParts(sampleDate);
  assert.ok(/3:05\s*PM/i.test(clock.time));
  assert.equal(clock.date, '3/14/2026');
  assert.ok(clock.fullTooltip.includes('March') && clock.fullTooltip.includes('2026'));

  // Brightness overlay opacity reaches 0 smoothly at 100 and caps at 0.85
  assert.equal(computeBrightnessOverlayOpacity(100), 0);
  assert.equal(computeBrightnessOverlayOpacity(0), 0.85);
  assert.ok(computeBrightnessOverlayOpacity(50) > 0.4 && computeBrightnessOverlayOpacity(50) < 0.45);
});

test('youtubeHomeFeed extracts videoRenderers, merges without duplicates, injects richGridRenderer, and splices HTML safely', () => {
  const searchInitialDataA = {
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    { promotedSparklesWebRenderer: { videoId: 'ADVIDEO1234' } },
                    {
                      videoRenderer: {
                        videoId: 'aqz-KE-bpKQ',
                        title: { runs: [{ text: 'Big Buck Bunny 4K' }] },
                        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg' }] },
                        trackingParams: 'tpA1',
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: 'YE7VzlLtp-4',
                        title: { runs: [{ text: 'Big Buck Bunny Classic' }] },
                        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/YE7VzlLtp-4/hqdefault.jpg' }] },
                        trackingParams: 'tpA2',
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  };
  const searchInitialDataB = {
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    {
                      videoRenderer: {
                        videoId: 'aqz-KE-bpKQ',
                        title: { runs: [{ text: 'Duplicate should be deduped' }] },
                        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg' }] },
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: 'dQw4w9WgXcQ',
                        title: { runs: [{ text: 'Music Video </script> Safe' }] },
                        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] },
                        trackingParams: 'tpB1',
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  };

  const listA = extractRawVideoRenderersFromInitialData(searchInitialDataA, 10);
  const listB = extractRawVideoRenderersFromInitialData(searchInitialDataB, 10);
  assert.equal(listA.length, 2);
  assert.equal(listB.length, 2);

  const merged = mergeAndDedupeVideoRenderers([listA, listB], 10);
  assert.deepEqual(
    merged.map((v) => v.videoId),
    ['aqz-KE-bpKQ', 'YE7VzlLtp-4', 'dQw4w9WgXcQ']
  );

  const gridItems = buildYouTubeRichGridItems(merged, 10);
  assert.equal(gridItems.length, 3);
  assert.equal(gridItems[0].richItemRenderer.content.videoRenderer.videoId, 'aqz-KE-bpKQ');
  assert.equal(gridItems[0].richItemRenderer.trackingParams, 'tpA1');

  const emptyHomeData = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: {
                richGridRenderer: {
                  contents: [
                    {
                      richSectionRenderer: {
                        content: {
                          feedNudgeRenderer: { title: { runs: [{ text: 'Try searching to get started' }] } },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  };

  const injected = injectVideosIntoYouTubeHomeInitialData(emptyHomeData, merged, 10);
  assert.equal(injected.injected, true);
  assert.equal(injected.itemCount, 3);
  const updatedContents = injected.data.contents.twoColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.richGridRenderer.contents;
  assert.equal(updatedContents.length, 3);
  assert.equal(updatedContents.some((c: any) => Boolean(c.richSectionRenderer)), false);

  const sampleHtml = '<html><head><title>YouTube</title></head><body><script nonce="abc">var ytInitialData = {"old":{"nested":"} ; ok"},"list":[1]};</script></body></html>';
  const spliced = replaceBalancedJsonVarInHtml(sampleHtml, 'ytInitialData', injected.data);
  assert.equal(spliced.includes('</script> Safe'), false, 'Closing script tag must be escaped');
  assert.ok(spliced.includes('<\\/script> Safe'));
  const reExtracted = extractBalancedJsonVar(spliced, 'ytInitialData');
  assert.equal(reExtracted?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.richGridRenderer?.contents?.length, 3);

  // Verify continuation pagination appends continuationItemRenderer when total > limit
  const withContinuation = injectVideosIntoYouTubeHomeInitialData(
    JSON.parse(JSON.stringify(emptyHomeData)),
    merged,
    2,
    'LINWIZE_HOME_PAGE_1'
  );
  const contContents = withContinuation.data.contents.twoColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.richGridRenderer.contents;
  assert.equal(contContents.length, 3);
  assert.equal(
    contContents[2]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token,
    'LINWIZE_HOME_PAGE_1'
  );

  const page1Resp = buildYouTubeHomeContinuationBrowseResponse(merged, 'LINWIZE_HOME_PAGE_1', 2, 1);
  const action1 = page1Resp.onResponseReceivedActions[0].appendContinuationItemsAction;
  assert.ok(action1);
  assert.equal(action1.targetId, 'browse-feedFEwhat_to_watch');
  assert.equal(action1.continuationItems.length, 1);
  assert.equal(action1.continuationItems[0].richItemRenderer.content.videoRenderer.videoId, 'dQw4w9WgXcQ');
});

test('buildFaviconProxyUrl maps public HTTP(S) sites to cached /api/favicon and skips internal chrome:// URLs', () => {
  assert.equal(buildFaviconProxyUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ'), '/api/favicon?domain=www.youtube.com');
  assert.equal(
    buildFaviconProxyUrl('https://github.com/blender/blender', 'https://github.githubassets.com/favicons/favicon.svg'),
    '/api/favicon?domain=github.com&icon=https%3A%2F%2Fgithub.githubassets.com%2Ffavicons%2Ffavicon.svg'
  );
  assert.equal(buildFaviconProxyUrl('chrome://games/2048'), null);
  assert.equal(buildFaviconProxyUrl('chrome://code/editor'), null);
});

test('pushTabNavigation and stepTabHistory clear stale favicon across hostnames', () => {
  const initial = {
    id: 'tab-1',
    title: 'YouTube',
    url: 'https://www.youtube.com/',
    favicon: 'https://www.youtube.com/s/desktop/bf021a32/img/favicon_96x96.png',
    type: 'web' as const,
    historyStack: ['https://www.youtube.com/'],
    historyIndex: 0,
  };
  const sameHostDest = resolveBrowserDestination('https://www.youtube.com/watch?v=aqz-KE-bpKQ')!;
  const sameHostTab = pushTabNavigation(initial, sameHostDest);
  assert.equal(sameHostTab.favicon, initial.favicon);

  const otherHostDest = resolveBrowserDestination('https://github.com/torvalds/linux')!;
  const otherHostTab = pushTabNavigation(sameHostTab, otherHostDest);
  assert.equal(otherHostTab.favicon, undefined);

  const steppedBack = stepTabHistory({ ...otherHostTab, favicon: 'https://github.githubassets.com/favicons/favicon.svg' }, -1);
  assert.equal(steppedBack.favicon, undefined);
});

test('splitSrcsetCandidates preserves commas inside CDN transform URLs and data URIs while splitting candidate separators', () => {
  const cdnSrcset =
    'https://substackcdn.com/image/fetch/w_424,c_limit,f_auto/https%3A%2F%2Fa.png 424w, https://substackcdn.com/image/fetch/w_848,c_limit,f_auto/https%3A%2F%2Fa.png 848w';
  assert.deepEqual(splitSrcsetCandidates(cdnSrcset), [
    'https://substackcdn.com/image/fetch/w_424,c_limit,f_auto/https%3A%2F%2Fa.png 424w',
    'https://substackcdn.com/image/fetch/w_848,c_limit,f_auto/https%3A%2F%2Fa.png 848w',
  ]);

  const unspacedDescriptor =
    '/cdn-cgi/image/width=400,quality=80/img.jpg 400w,/cdn-cgi/image/width=800,quality=80/img.jpg 800w';
  assert.deepEqual(splitSrcsetCandidates(unspacedDescriptor), [
    '/cdn-cgi/image/width=400,quality=80/img.jpg 400w',
    '/cdn-cgi/image/width=800,quality=80/img.jpg 800w',
  ]);

  const dataAndRemote =
    'data:image/gif;base64,R0lGODlhAQABAAAAACw= 1x, https://cdn.example.com/hero.webp 2x';
  assert.deepEqual(splitSrcsetCandidates(dataAndRemote), [
    'data:image/gif;base64,R0lGODlhAQABAAAAACw= 1x',
    'https://cdn.example.com/hero.webp 2x',
  ]);

  const wikified = sanitizeWikipediaHtml(
    '<img srcset="https://substackcdn.com/image/fetch/w_424,f_auto/a.png 424w, //upload.wikimedia.org/b.png 848w" />'
  );
  assert.ok(
    wikified.includes(
      `${encodeStealthProxyUrl('https://substackcdn.com/image/fetch/w_424,f_auto/a.png')} 424w`
    )
  );
  assert.ok(
    wikified.includes(
      `${encodeStealthProxyUrl('https://upload.wikimedia.org/b.png')} 848w`
    )
  );
  assert.equal(wikified.includes('/proxy/'), false);
});

test('youtubeHomeFeed sanitizes search clutter, builds Home filter chips and Shorts shelf, and serves category reload responses', () => {
  const dirtyVr = {
    videoId: 'P7yRYiBiV3g',
    title: {
      runs: [
        {
          text: 'Clean Home Video',
          navigationEndpoint: {
            commandMetadata: { webCommandMetadata: { url: '/watch?v=P7yRYiBiV3g&list=RDP7yRYiBiV3g&start_radio=1&pp=oAcB' } },
            watchEndpoint: { videoId: 'P7yRYiBiV3g', playlistId: 'RDP7yRYiBiV3g', params: 'oAcB', playerParams: 'xyz' },
          },
        },
      ],
    },
    thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/P7yRYiBiV3g/hqdefault.jpg' }] },
    badges: [
      { metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_SIMPLE', label: '1 product' } },
      { metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_MEDIA', label: '8K' } },
      { metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_LIVE_NOW', label: 'LIVE' } },
    ],
    ownerBadges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_VERIFIED', tooltip: 'Verified' } }],
    expandableMetadata: { expandableMetadataRenderer: { header: {} } },
    detailedMetadataSnippets: [{ snippetText: { runs: [{ text: '16 products Earns commission' }] } }],
    searchVideoResultEntityKey: 'search-key',
    navigationEndpoint: {
      commandMetadata: { webCommandMetadata: { url: '/watch?v=P7yRYiBiV3g&list=RDP7yRYiBiV3g&start_radio=1&pp=abc' } },
      watchEndpoint: { videoId: 'P7yRYiBiV3g', playlistId: 'RDP7yRYiBiV3g', startRadio: true },
    },
    inlinePlaybackEndpoint: {
      commandMetadata: { webCommandMetadata: { url: '/watch?v=P7yRYiBiV3g&pp=abc' } },
      watchEndpoint: { videoId: 'P7yRYiBiV3g', playerParams: 'abc' },
    },
  };

  const cleanVr = sanitizeVideoRendererForHome(dirtyVr);
  assert.equal(cleanVr.expandableMetadata, undefined);
  assert.equal(cleanVr.detailedMetadataSnippets, undefined);
  assert.equal(cleanVr.searchVideoResultEntityKey, undefined);
  assert.equal(cleanVr.badges.length, 1);
  assert.equal(cleanVr.badges[0].metadataBadgeRenderer.label, 'LIVE');
  assert.equal(cleanVr.ownerBadges.length, 1);
  assert.equal(cleanVr.navigationEndpoint.commandMetadata.webCommandMetadata.url, '/watch?v=P7yRYiBiV3g');
  assert.deepEqual(cleanVr.navigationEndpoint.watchEndpoint, { videoId: 'P7yRYiBiV3g' });
  assert.equal(cleanVr.inlinePlaybackEndpoint.commandMetadata.webCommandMetadata.url, '/watch?v=P7yRYiBiV3g');
  assert.equal(cleanVr.title.runs[0].navigationEndpoint.commandMetadata.webCommandMetadata.url, '/watch?v=P7yRYiBiV3g');

  // Filter chips bar
  const chipBar = buildYouTubeHomeFilterChipBar('gaming');
  const chips = chipBar.feedFilterChipBarRenderer.contents;
  assert.ok(chips.length >= 8);
  const allChip = chips.find((c: any) => c.chipCloudChipRenderer.text.simpleText === 'All');
  const gamingChip = chips.find((c: any) => c.chipCloudChipRenderer.text.simpleText === 'Gaming');
  assert.equal(allChip?.chipCloudChipRenderer?.isSelected, false);
  assert.equal(gamingChip?.chipCloudChipRenderer?.isSelected, true);
  assert.equal(gamingChip?.chipCloudChipRenderer?.navigationEndpoint?.continuationCommand?.token, 'LINWIZE_HOME_CHIP_gaming');

  // Shorts lockup extraction + shelf wrapper
  const shortsSearchData = {
    contents: {
      gridShelfViewModel: {
        contents: [
          {
            shortsLockupViewModel: {
              entityId: 'shorts-lockup-abcdEFGH123',
              onTap: {
                innertubeCommand: {
                  commandMetadata: { webCommandMetadata: { url: '/shorts/abcdEFGH123' } },
                  reelWatchEndpoint: { videoId: 'abcdEFGH123' },
                },
              },
            },
          },
          {
            shortsLockupViewModel: {
              entityId: 'shorts-lockup-dup-abcdEFGH123',
              onTap: { innertubeCommand: { reelWatchEndpoint: { videoId: 'abcdEFGH123' } } },
            },
          },
          {
            shortsLockupViewModel: {
              entityId: 'shorts-lockup-xyz12345678',
              onTap: {
                innertubeCommand: {
                  commandMetadata: { webCommandMetadata: { url: '/shorts/xyz12345678' } },
                  reelWatchEndpoint: { videoId: 'xyz12345678' },
                },
              },
            },
          },
        ],
      },
    },
  };
  const lockups = extractShortsLockupsFromInitialData(shortsSearchData, 10);
  assert.equal(lockups.length, 2);
  const shelf = buildYouTubeHomeShortsShelf(lockups);
  assert.equal(shelf?.richSectionRenderer?.content?.richShelfRenderer?.title?.runs?.[0]?.text, 'Shorts');
  assert.equal(shelf?.richSectionRenderer?.content?.richShelfRenderer?.contents?.length, 2);

  // Inject with header chips + Shorts shelf
  const emptyHomeData = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [{ tabRenderer: { content: { richGridRenderer: { contents: [] } } } }],
      },
    },
  };
  const videos = [
    cleanVr,
    { videoId: 'aqz-KE-bpKQ', title: { runs: [{ text: 'V2' }] }, thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg' }] } },
    { videoId: 'dQw4w9WgXcQ', title: { runs: [{ text: 'V3' }] }, thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] } },
  ];
  const homeInjected = injectVideosIntoYouTubeHomeInitialData(emptyHomeData, videos, {
    limit: 2,
    continuationToken: 'LINWIZE_HOME_PAGE_1',
    selectedCategorySlug: 'all',
    shortsLockups: lockups,
    shortsInsertAfterIndex: 1,
  });
  assert.equal(homeInjected.injected, true);
  const rg = homeInjected.data.contents.twoColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.richGridRenderer;
  assert.ok(rg.header?.feedFilterChipBarRenderer);
  assert.equal(rg.contents[0]?.richItemRenderer?.content?.videoRenderer?.videoId, 'P7yRYiBiV3g');
  assert.ok(rg.contents[1]?.richSectionRenderer?.content?.richShelfRenderer);
  assert.equal(rg.contents[2]?.richItemRenderer?.content?.videoRenderer?.videoId, 'aqz-KE-bpKQ');
  assert.equal(rg.contents[3]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token, 'LINWIZE_HOME_PAGE_1');

  // Parse category tokens & reload response
  assert.deepEqual(parseYouTubeHomeCategoryToken('LINWIZE_HOME_CHIP_music'), { kind: 'chip', slug: 'music', page: 1 });
  assert.deepEqual(parseYouTubeHomeCategoryToken('LINWIZE_HOME_CAT_music_PAGE_2'), { kind: 'cat-page', slug: 'music', page: 2 });

  const chipReload = buildYouTubeHomeContinuationBrowseResponse(videos, 'LINWIZE_HOME_CHIP_music', 2, 1, 'browse-feedFEwhat_to_watch');
  const reloadCmd = chipReload.onResponseReceivedActions[0].reloadContinuationItemsCommand;
  assert.equal(reloadCmd?.targetId, 'browse-feedFEwhat_to_watch');
  assert.equal(reloadCmd?.slot, 'RELOAD_CONTINUATION_SLOT_BODY');
  assert.equal(reloadCmd?.continuationItems?.length, 3);
  assert.equal(
    reloadCmd?.continuationItems?.[2]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token,
    'LINWIZE_HOME_CAT_music_PAGE_1'
  );
});

test('youtubeHomeFeed sets richGrid.targetId and supports multi-page dynamic infinite scroll queries & tokens', () => {
  const batch0 = getYouTubeExtraQueriesForFeed('all', 0);
  const batch1 = getYouTubeExtraQueriesForFeed('all', 1);
  assert.equal(batch0.length, 4);
  assert.equal(batch1.length, 4);
  assert.notDeepEqual(batch0, batch1);

  const gamingBatch0 = getYouTubeExtraQueriesForFeed('gaming', 0);
  const gamingBatch1 = getYouTubeExtraQueriesForFeed('gaming', 1);
  assert.equal(gamingBatch0.length, 2);
  assert.notDeepEqual(gamingBatch0, gamingBatch1);
  assert.ok(gamingBatch0[0].toLowerCase().includes('gaming'));

  const mockVideos = Array.from({ length: 12 }, (_, idx) => ({
    videoId: `vid000000${String(idx).padStart(2, '0')}`,
    title: { runs: [{ text: `Video ${idx}` }] },
    thumbnail: { thumbnails: [{ url: `https://i.ytimg.com/vi/vid000000${String(idx).padStart(2, '0')}/hqdefault.jpg` }] },
  }));

  const homeShell = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [{ tabRenderer: { content: { richGridRenderer: { contents: [] } } } }],
      },
    },
  };
  const injected = injectVideosIntoYouTubeHomeInitialData(homeShell, mockVideos.slice(0, 4), {
    limit: 4,
    continuationToken: 'LINWIZE_HOME_PAGE_1',
    hasMore: true,
    targetId: 'browse-feedFEwhat_to_watch',
  });
  assert.equal(injected.injected, true);
  const rg = injected.data.contents.twoColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.richGridRenderer;
  assert.equal(rg.targetId, 'browse-feedFEwhat_to_watch');
  assert.equal(
    rg.contents[rg.contents.length - 1]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token,
    'LINWIZE_HOME_PAGE_1'
  );

  // Page 1 returns items 4..7 and chains to LINWIZE_HOME_PAGE_2
  const page1 = buildYouTubeHomeContinuationBrowseResponse(
    mockVideos,
    'LINWIZE_HOME_PAGE_1',
    4,
    4,
    'browse-feedFEwhat_to_watch',
    undefined,
    true
  );
  const append1 = page1.onResponseReceivedActions[0].appendContinuationItemsAction;
  assert.equal(append1?.targetId, 'browse-feedFEwhat_to_watch');
  assert.equal(append1?.continuationItems.length, 5);
  assert.equal(
    append1?.continuationItems[4]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token,
    'LINWIZE_HOME_PAGE_2'
  );

  // Page 2 returns items 8..11 and still emits LINWIZE_HOME_PAGE_3 when hasMoreOverride is true
  const page2 = buildYouTubeHomeContinuationBrowseResponse(
    mockVideos,
    'LINWIZE_HOME_PAGE_2',
    4,
    4,
    'browse-feedFEwhat_to_watch',
    undefined,
    true
  );
  const append2 = page2.onResponseReceivedActions[0].appendContinuationItemsAction;
  assert.equal(append2?.continuationItems.length, 5);
  assert.equal(
    append2?.continuationItems[4]?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token,
    'LINWIZE_HOME_PAGE_3'
  );
});

test('getVisibleDesktopShortcuts preserves real launchUrl for installed Microsoft Store web apps', () => {
  const installed = { ...getDefaultInstalledAppsMap(), spotify: true, vscode: true, solitaire: true };
  const shortcuts = getVisibleDesktopShortcuts(installed);
  const byId = new Map(shortcuts.map((sc) => [sc.id, sc]));
  assert.equal(byId.get('sc-spotify')?.launchUrl, 'https://open.spotify.com');
  assert.equal(byId.get('sc-vscode')?.launchUrl, 'https://vscode.dev');
  assert.equal(
    byId.get('sc-solitaire')?.launchUrl,
    'https://www.google.com/logos/fnbx/solitaire/standalone.html'
  );
});
