import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWin11RelativeTime,
  formatWin11ExplorerDate,
  getSpeakerWaveCount,
  getWifiVisualState,
  formatTaskbarClockParts,
  buildCalendarMonthGrid,
  formatCalendarDateKey,
  formatCalendarDateLabel,
  addCalendarAgendaEvent,
  removeCalendarAgendaEvent,
  convertFahrenheit,
  searchStartSettings,
  resolveTaskbarAppIndicator,
} from './win11Features';

test('formatWin11RelativeTime formats recent, same-day, yesterday, and older dates like Windows 11 Start', () => {
  const now = new Date('2026-11-27T14:30:00');
  assert.equal(formatWin11RelativeTime('2026-11-27 14:29:40', now), 'Just now');
  assert.equal(formatWin11RelativeTime('2026-11-27 14:12:00', now), '18m ago');
  assert.equal(formatWin11RelativeTime('2026-11-27 11:15:00', now), '3h ago');
  assert.equal(formatWin11RelativeTime('2026-11-26 09:30:00', now), 'Yesterday at 9:30 AM');
  assert.equal(formatWin11RelativeTime('2026-11-23 10:00:00', now), '4d ago');
  assert.equal(formatWin11RelativeTime('2026-11-10 09:15:00', now), 'Nov 10');
  assert.equal(formatWin11RelativeTime('', now), 'Recently added');
  assert.equal(formatWin11RelativeTime('Recently added', now), 'Recently added');
});

test('formatWin11ExplorerDate formats timestamps in authentic Windows 11 File Explorer locale format', () => {
  assert.equal(formatWin11ExplorerDate('2026-11-10 09:15'), '11/10/2026 9:15 AM');
  assert.equal(formatWin11ExplorerDate('2026-11-09 14:20'), '11/9/2026 2:20 PM');
  assert.equal(formatWin11ExplorerDate('2026-11-09 00:05'), '11/9/2026 12:05 AM');
  assert.equal(formatWin11ExplorerDate(''), '');
});

test('system tray helpers return authentic wave and wifi states', () => {
  assert.equal(getSpeakerWaveCount(0), 0);
  assert.equal(getSpeakerWaveCount(25), 1);
  assert.equal(getSpeakerWaveCount(55), 2);
  assert.equal(getSpeakerWaveCount(85), 3);
  assert.equal(getWifiVisualState(true, false), 'connected');
  assert.equal(getWifiVisualState(false, false), 'disconnected');
  assert.equal(getWifiVisualState(true, true), 'airplane');
  const clock = formatTaskbarClockParts(new Date('2026-11-27T09:05:00'));
  assert.match(clock.time, /9:05/);
  assert.match(clock.date, /11\/27\/2026/);
});

test('calendar grid assigns canonical dateKey and agenda CRUD manages events immutably', () => {
  const grid = buildCalendarMonthGrid(2026, 10, new Date(2026, 10, 30));
  assert.equal(grid.cells.length, 42);
  const todayCell = grid.cells.find((c) => c.isToday);
  assert.equal(todayCell?.dateKey, '2026-11-30');
  assert.equal(formatCalendarDateKey(2026, 0, 5), '2026-01-05');
  assert.match(formatCalendarDateLabel('2026-11-30'), /Nov 30/);

  let store = addCalendarAgendaEvent({}, '2026-11-30', 'Team design review', '2:00 PM');
  assert.equal(store['2026-11-30']?.length, 1);
  assert.equal(store['2026-11-30'][0].title, 'Team design review');
  assert.equal(store['2026-11-30'][0].time, '2:00 PM');

  // Blank title should be a no-op
  const unchanged = addCalendarAgendaEvent(store, '2026-11-30', '   ');
  assert.equal(unchanged, store);

  // Removing the only event cleans up the date key
  const eventId = store['2026-11-30'][0].id;
  store = removeCalendarAgendaEvent(store, '2026-11-30', eventId);
  assert.equal(store['2026-11-30'], undefined);
});

test('convertFahrenheit converts between Fahrenheit and Celsius accurately', () => {
  assert.equal(convertFahrenheit(72, 'F'), 72);
  assert.equal(convertFahrenheit(72, 'C'), 22);
  assert.equal(convertFahrenheit(32, 'C'), 0);
  assert.equal(convertFahrenheit(212, 'C'), 100);
});

test('searchStartSettings returns matching Settings sections for multi-word queries', () => {
  const darkMatches = searchStartSettings('dark mode');
  assert.equal(darkMatches[0]?.section, 'personalization');

  const wifiMatches = searchStartSettings('wifi');
  assert.equal(wifiMatches[0]?.section, 'network');

  const updateMatches = searchStartSettings('24h2');
  assert.equal(updateMatches[0]?.section, 'update');

  assert.deepEqual(searchStartSettings('   '), []);
  assert.deepEqual(searchStartSettings('zzzznonexistent'), []);
});

test('resolveTaskbarAppIndicator models Windows 11 24H2 closed, inactive, active, and stacked multi-window indicators', () => {
  assert.deepEqual(resolveTaskbarAppIndicator(0, false), {
    hasRunningPill: false,
    isMultiWindowStack: false,
    pillWidthClass: 'w-0',
    isAccentPill: false,
  });
  assert.deepEqual(resolveTaskbarAppIndicator(1, false), {
    hasRunningPill: true,
    isMultiWindowStack: false,
    pillWidthClass: 'w-[6px]',
    isAccentPill: false,
  });
  assert.deepEqual(resolveTaskbarAppIndicator(1, true), {
    hasRunningPill: true,
    isMultiWindowStack: false,
    pillWidthClass: 'w-4',
    isAccentPill: true,
  });
  assert.deepEqual(resolveTaskbarAppIndicator(2, true), {
    hasRunningPill: true,
    isMultiWindowStack: true,
    pillWidthClass: 'w-4',
    isAccentPill: true,
  });
  assert.deepEqual(resolveTaskbarAppIndicator(3, false), {
    hasRunningPill: true,
    isMultiWindowStack: true,
    pillWidthClass: 'w-[6px]',
    isAccentPill: false,
  });
});

