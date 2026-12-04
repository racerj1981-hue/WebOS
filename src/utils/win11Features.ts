/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CalendarCell {
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  key: string;
  dateKey: string;
}

export interface ClipboardItem {
  id: string;
  text: string;
  pinned: boolean;
  timestamp: string;
}

export interface VirtualDesktop {
  id: string;
  name: string;
}

export interface SystemNotification {
  id: string;
  title: string;
  time: string;
  content: string;
}

/**
 * Generates a 42-cell (6x7) Windows 11 month calendar grid including trailing/leading days.
 */
export function buildCalendarMonthGrid(
  viewYear: number,
  viewMonth: number,
  today: Date = new Date()
): {
  monthLabel: string;
  year: number;
  month: number;
  cells: CalendarCell[];
} {
  const normalized = new Date(viewYear, viewMonth, 1);
  const year = normalized.getFullYear();
  const month = normalized.getMonth();
  const monthLabel = normalized.toLocaleString('en-US', { month: 'long' });

  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const todayY = today.getFullYear();
  const todayM = today.getMonth();
  const todayD = today.getDate();

  const cells: CalendarCell[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const prevDate = new Date(year, month - 1, day);
    cells.push({
      day,
      inCurrentMonth: false,
      isToday: false,
      key: `prev-${year}-${month}-${day}`,
      dateKey: formatCalendarDateKey(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const isToday = year === todayY && month === todayM && day === todayD;
    cells.push({
      day,
      inCurrentMonth: true,
      isToday,
      key: `cur-${year}-${month}-${day}`,
      dateKey: formatCalendarDateKey(year, month, day),
    });
  }

  const remaining = 42 - cells.length;
  for (let day = 1; day <= remaining; day++) {
    const nextDate = new Date(year, month + 1, day);
    cells.push({
      day,
      inCurrentMonth: false,
      isToday: false,
      key: `next-${year}-${month}-${day}`,
      dateKey: formatCalendarDateKey(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
    });
  }

  return { monthLabel, year, month, cells };
}

export function formatFocusTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function addClipboardEntry(
  entries: ClipboardItem[],
  text: string,
  timestamp = 'Just now'
): ClipboardItem[] {
  const clean = text.trim();
  if (!clean) return entries;
  const existing = entries.find((item) => item.text === clean);
  if (existing) {
    return [
      { ...existing, timestamp },
      ...entries.filter((item) => item.id !== existing.id),
    ];
  }
  const newItem: ClipboardItem = {
    id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: clean,
    pinned: false,
    timestamp,
  };
  const pinned = entries.filter((e) => e.pinned);
  const unpinned = entries.filter((e) => !e.pinned);
  return [newItem, ...pinned, ...unpinned].slice(0, 20);
}

export function toggleClipboardPin(entries: ClipboardItem[], id: string): ClipboardItem[] {
  return entries.map((item) =>
    item.id === id ? { ...item, pinned: !item.pinned } : item
  );
}

export function clearUnpinnedClipboard(entries: ClipboardItem[]): ClipboardItem[] {
  return entries.filter((item) => item.pinned);
}

export function createNextVirtualDesktop(desktops: VirtualDesktop[]): {
  desktops: VirtualDesktop[];
  created: VirtualDesktop;
} {
  const maxNum = desktops.reduce((max, d) => {
    const match = d.name.match(/Desktop\s+(\d+)/i);
    return match ? Math.max(max, Number(match[1])) : max;
  }, desktops.length);
  const created: VirtualDesktop = {
    id: `desktop-${Date.now()}-${desktops.length + 1}`,
    name: `Desktop ${maxNum + 1}`,
  };
  return {
    desktops: [...desktops, created],
    created,
  };
}

export function removeVirtualDesktop(
  desktops: VirtualDesktop[],
  removeId: string,
  activeDesktopId: string
): {
  desktops: VirtualDesktop[];
  nextActiveId: string;
  fallbackDesktopId: string;
} {
  if (desktops.length <= 1) {
    return {
      desktops,
      nextActiveId: desktops[0].id,
      fallbackDesktopId: desktops[0].id,
    };
  }
  const idx = desktops.findIndex((d) => d.id === removeId);
  const remaining = desktops.filter((d) => d.id !== removeId);
  const fallbackDesktopId = remaining[Math.max(0, idx - 1)]?.id ?? remaining[0].id;
  const nextActiveId = activeDesktopId === removeId ? fallbackDesktopId : activeDesktopId;
  return {
    desktops: remaining,
    nextActiveId,
    fallbackDesktopId,
  };
}

export const SHORTCUT_NAMES_STORAGE_KEY = 'win11_shortcut_names_v1';

export function resolveShortcutName(
  id: string,
  defaultName: string,
  customNames: Record<string, string>
): string {
  const custom = customNames[id]?.trim();
  return custom ? custom : defaultName;
}

export function commitShortcutRename(
  customNames: Record<string, string>,
  id: string,
  draftName: string,
  defaultName: string
): Record<string, string> {
  const clean = draftName.trim();
  if (!clean) return customNames;
  if (clean === defaultName) {
    if (!(id in customNames)) return customNames;
    const copy = { ...customNames };
    delete copy[id];
    return copy;
  }
  return {
    ...customNames,
    [id]: clean.slice(0, 48),
  };
}

export function loadCustomShortcutNames(): Record<string, string> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const saved = window.localStorage.getItem(SHORTCUT_NAMES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, string>;
    }
  } catch {}
  return {};
}

export function clearShortcutCustomNamePure(
  customNames: Record<string, string>,
  idOrIds: string | string[]
): Record<string, string> {
  const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
  let changed = false;
  const copy = { ...customNames };
  for (const rawId of ids) {
    const id = rawId.trim();
    if (!id) continue;
    if (id in copy) {
      delete copy[id];
      changed = true;
    }
    const bareId = id.startsWith('sc-') ? id.slice(3) : id;
    const scId = id.startsWith('sc-') ? id : `sc-${id}`;
    if (bareId in copy) {
      delete copy[bareId];
      changed = true;
    }
    if (scId in copy) {
      delete copy[scId];
      changed = true;
    }
  }
  return changed ? copy : customNames;
}

export function saveCustomShortcutNames(next: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage) {
      window.localStorage.setItem(SHORTCUT_NAMES_STORAGE_KEY, JSON.stringify(next));
    }
    window.dispatchEvent(new CustomEvent('win11-shortcut-names-changed', { detail: next }));
  } catch {}
}

export function clearShortcutCustomName(idOrIds: string | string[]): Record<string, string> {
  const current = loadCustomShortcutNames();
  const next = clearShortcutCustomNamePure(current, idOrIds);
  if (next !== current) {
    saveCustomShortcutNames(next);
  }
  return next;
}

export function clampSettingPercent(value: number, step = 0.5): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(0, Math.min(100, value));
  if (step <= 0) return clamped;
  const inv = 1 / step;
  return Math.round(clamped * inv) / inv;
}

export function stepWheelSetting(
  current: number,
  deltaY: number,
  minStep = 2,
  maxStep = 6
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return clampSettingPercent(current);
  const absDelta = Math.abs(deltaY);
  const magnitude = Math.max(minStep, Math.min(maxStep, Math.round(absDelta / 45) || minStep));
  const delta = deltaY < 0 ? magnitude : -magnitude;
  return clampSettingPercent(current + delta, 1);
}

export function interpolateSliderValue(
  current: number,
  target: number,
  factor = 0.28
): number {
  if (!Number.isFinite(current) || !Number.isFinite(target)) return clampSettingPercent(target);
  const diff = target - current;
  if (Math.abs(diff) <= 0.15) return target;
  return current + diff * Math.max(0.05, Math.min(1, factor));
}

export function getSpeakerWaveCount(volume: number): 0 | 1 | 2 | 3 {
  const v = Math.max(0, Math.min(100, Math.round(volume)));
  if (v <= 0) return 0;
  if (v <= 33) return 1;
  if (v <= 66) return 2;
  return 3;
}

export function getWifiVisualState(
  wifiEnabled: boolean,
  airplaneMode: boolean
): 'connected' | 'disconnected' | 'airplane' {
  if (airplaneMode) return 'airplane';
  return wifiEnabled ? 'connected' : 'disconnected';
}

export function formatTaskbarClockParts(
  date: Date = new Date(),
  options?: { use24Hour?: boolean; showSeconds?: boolean }
): {
  time: string;
  date: string;
  fullTooltip: string;
} {
  const use24Hour = Boolean(options?.use24Hour);
  const showSeconds = Boolean(options?.showSeconds);
  const time = date.toLocaleTimeString('en-US', {
    hour: use24Hour ? '2-digit' : 'numeric',
    minute: '2-digit',
    ...(showSeconds ? { second: '2-digit' } : {}),
    hour12: !use24Hour,
  });
  const dateStr = date.toLocaleDateString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  });
  const fullTooltip = date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return { time, date: dateStr, fullTooltip };
}

export function computeBrightnessOverlayOpacity(brightness: number): number {
  const clamped = Math.max(0, Math.min(100, brightness));
  if (clamped >= 100) return 0;
  return Number((((100 - clamped) / 100) * 0.85).toFixed(4));
}

export interface PerformanceProfile {
  fpsBoost: boolean;
  blurEnabled: boolean;
  animationsEnabled: boolean;
  shadowMapEnabled: boolean;
  maxPixelRatio: number;
  softwareGlPollMs: number;
  marqueeThrottleMs: number;
}

export function resolvePerformanceProfile(settings: {
  fpsBoost?: boolean;
  animationsEnabled?: boolean;
  transparencyEnabled?: boolean;
}): PerformanceProfile {
  const fpsBoost = Boolean(settings.fpsBoost);
  if (fpsBoost) {
    return {
      fpsBoost: true,
      blurEnabled: false,
      animationsEnabled: false,
      shadowMapEnabled: false,
      maxPixelRatio: 1,
      softwareGlPollMs: 120,
      marqueeThrottleMs: 32,
    };
  }
  return {
    fpsBoost: false,
    blurEnabled: settings.transparencyEnabled !== false,
    animationsEnabled: settings.animationsEnabled !== false,
    shadowMapEnabled: true,
    maxPixelRatio: 2,
    softwareGlPollMs: 60,
    marqueeThrottleMs: 16,
  };
}

export function evaluateCalcExpression(rawExpr: string): string {
  const cleaned = rawExpr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
  if (!cleaned) return '0';
  // Allow only numbers, whitespace, parentheses, and arithmetic operators
  if (!/^[0-9+\-*/().\s]+$/.test(cleaned)) {
    return 'Error';
  }
  try {
    const result = Function(`'use strict'; return (${cleaned})`)();
    if (typeof result !== 'number' || Number.isNaN(result)) {
      return 'Invalid input';
    }
    if (!Number.isFinite(result)) {
      return 'Cannot divide by zero';
    }
    return String(Number(result.toFixed(10)));
  } catch {
    return 'Error';
  }
}

export function can2048Move(board: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const val = board[r][c];
      if (val === 0) return true;
      if (c < 3 && board[r][c + 1] === val) return true;
      if (r < 3 && board[r + 1][c] === val) return true;
    }
  }
  return false;
}

export function factorialNumber(n: number): number {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n) || n > 170) return NaN;
  let acc = 1;
  for (let i = 2; i <= n; i++) acc *= i;
  return acc;
}

export function evaluateScientificExpression(
  rawExpr: string,
  angleMode: 'deg' | 'rad' = 'deg'
): string {
  const toRad = (x: number) => (angleMode === 'deg' ? (x * Math.PI) / 180 : x);
  const replaced = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'Math.PI')
    .replace(/\be\b/g, 'Math.E')
    .replace(/\^/g, '**')
    .trim();

  if (!replaced) return '0';
  // Allow only safe tokens: numbers, math operators, parens, Math.*, trig/log/sqrt/abs helpers
  const stripped = replaced.replace(
    /Math\.PI|Math\.E|sin\(|cos\(|tan\(|sqrt\(|log\(|ln\(|abs\(|fact\(/g,
    ''
  );
  if (!/^[0-9+\-*/().\s,]+$/.test(stripped)) {
    return 'Error';
  }
  try {
    const sin = (x: number) => Math.sin(toRad(x));
    const cos = (x: number) => Math.cos(toRad(x));
    const tan = (x: number) => Math.tan(toRad(x));
    const sqrt = (x: number) => Math.sqrt(x);
    const log = (x: number) => Math.log10(x);
    const ln = (x: number) => Math.log(x);
    const abs = (x: number) => Math.abs(x);
    const fact = (x: number) => factorialNumber(x);
    const result = Function(
      'sin',
      'cos',
      'tan',
      'sqrt',
      'log',
      'ln',
      'abs',
      'fact',
      `'use strict'; return (${replaced});`
    )(sin, cos, tan, sqrt, log, ln, abs, fact);
    if (typeof result !== 'number' || Number.isNaN(result)) return 'Invalid input';
    if (!Number.isFinite(result)) return 'Cannot divide by zero';
    return String(Number(result.toFixed(10)));
  } catch {
    return 'Error';
  }
}

export function formatProgrammerBases(rawValue: number): {
  hex: string;
  dec: string;
  oct: string;
  bin: string;
} {
  const intVal = Number.isFinite(rawValue) ? Math.trunc(rawValue) : 0;
  const unsigned = intVal >>> 0;
  return {
    hex: (intVal < 0 ? unsigned.toString(16) : intVal.toString(16)).toUpperCase(),
    dec: String(intVal),
    oct: intVal < 0 ? unsigned.toString(8) : intVal.toString(8),
    bin: intVal < 0 ? unsigned.toString(2) : intVal.toString(2),
  };
}

export type UnitCategory = 'length' | 'temperature' | 'data';

const LENGTH_TO_METERS: Record<string, number> = {
  m: 1,
  km: 1000,
  cm: 0.01,
  mm: 0.001,
  mi: 1609.344,
  ft: 0.3048,
  in: 0.0254,
};

const DATA_TO_BYTES: Record<string, number> = {
  B: 1,
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
};

export function convertUnitValue(
  category: UnitCategory,
  fromUnit: string,
  toUnit: string,
  value: number
): number {
  if (!Number.isFinite(value)) return 0;
  if (fromUnit === toUnit) return value;

  if (category === 'length') {
    const fromFactor = LENGTH_TO_METERS[fromUnit] ?? 1;
    const toFactor = LENGTH_TO_METERS[toUnit] ?? 1;
    return Number(((value * fromFactor) / toFactor).toFixed(6));
  }

  if (category === 'data') {
    const fromFactor = DATA_TO_BYTES[fromUnit] ?? 1;
    const toFactor = DATA_TO_BYTES[toUnit] ?? 1;
    return Number(((value * fromFactor) / toFactor).toFixed(6));
  }

  // Temperature
  let celsius = value;
  if (fromUnit === 'F') celsius = ((value - 32) * 5) / 9;
  else if (fromUnit === 'K') celsius = value - 273.15;

  let out = celsius;
  if (toUnit === 'F') out = (celsius * 9) / 5 + 32;
  else if (toUnit === 'K') out = celsius + 273.15;
  return Number(out.toFixed(4));
}

export function sortDesktopShortcutsList<T extends { id: string; name: string; appId: string }>(
  shortcuts: T[],
  sortBy: 'name' | 'type',
  customNames: Record<string, string> = {}
): T[] {
  const rankSystem = (id: string) => {
    if (id === 'sc-recycle') return 0;
    return 1;
  };
  return [...shortcuts].sort((a, b) => {
    if (sortBy === 'type') {
      const ra = rankSystem(a.id);
      const rb = rankSystem(b.id);
      if (ra !== rb) return ra - rb;
      const typeCmp = a.appId.localeCompare(b.appId);
      if (typeCmp !== 0) return typeCmp;
    }
    const na = resolveShortcutName(a.id, a.name, customNames);
    const nb = resolveShortcutName(b.id, b.name, customNames);
    return na.localeCompare(nb);
  });
}

/**
 * Formats a file/document timestamp into authentic Windows 11 Start Menu
 * Recommended copy (e.g., "Just now", "15m ago", "2h ago", "Yesterday at 9:30 AM", "Nov 10").
 */
export function formatWin11RelativeTime(rawTimestamp: string | undefined, now: Date = new Date()): string {
  if (!rawTimestamp || !rawTimestamp.trim()) return 'Recently added';
  const trimmed = rawTimestamp.trim();
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }

  const diffMs = now.getTime() - parsed.getTime();
  if (diffMs < 0) {
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  const sameDay =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();
  if (sameDay && diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const isYesterday =
    parsed.getFullYear() === yesterday.getFullYear() &&
    parsed.getMonth() === yesterday.getMonth() &&
    parsed.getDate() === yesterday.getDate();
  if (isYesterday) {
    const timeStr = parsed.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `Yesterday at ${timeStr}`;
  }

  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }

  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Formats an ISO-like file timestamp ("2026-11-10 09:15") into authentic
 * Windows 11 File Explorer US locale format ("11/10/2026 9:15 AM").
 */
export function formatWin11ExplorerDate(rawTimestamp: string | undefined): string {
  if (!rawTimestamp || !rawTimestamp.trim()) return '';
  const trimmed = rawTimestamp.trim();
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  const month = parsed.getMonth() + 1;
  const day = parsed.getDate();
  const year = parsed.getFullYear();
  const hours24 = parsed.getHours();
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${month}/${day}/${year} ${hours12}:${minutes} ${ampm}`;
}

export interface CalendarAgendaEvent {
  id: string;
  dateKey: string;
  title: string;
  time?: string;
}

export const CALENDAR_EVENTS_STORAGE_KEY = 'win11_calendar_events_v1';

export function formatCalendarDateKey(year: number, monthIndex: number, day: number): string {
  const normalized = new Date(year, monthIndex, day);
  const y = normalized.getFullYear();
  const m = String(normalized.getMonth() + 1).padStart(2, '0');
  const d = String(normalized.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCalendarDateLabel(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function addCalendarAgendaEvent(
  eventsByDate: Record<string, CalendarAgendaEvent[]>,
  dateKey: string,
  title: string,
  time?: string
): Record<string, CalendarAgendaEvent[]> {
  const cleanTitle = title.trim();
  if (!cleanTitle || !dateKey.trim()) return eventsByDate;
  const existing = eventsByDate[dateKey] ?? [];
  const nextEvent: CalendarAgendaEvent = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dateKey,
    title: cleanTitle.slice(0, 80),
    time: time?.trim() ? time.trim().slice(0, 16) : undefined,
  };
  return {
    ...eventsByDate,
    [dateKey]: [...existing, nextEvent],
  };
}

export function removeCalendarAgendaEvent(
  eventsByDate: Record<string, CalendarAgendaEvent[]>,
  dateKey: string,
  eventId: string
): Record<string, CalendarAgendaEvent[]> {
  const existing = eventsByDate[dateKey];
  if (!existing || existing.length === 0) return eventsByDate;
  const filtered = existing.filter((e) => e.id !== eventId);
  if (filtered.length === existing.length) return eventsByDate;
  const copy = { ...eventsByDate };
  if (filtered.length === 0) {
    delete copy[dateKey];
  } else {
    copy[dateKey] = filtered;
  }
  return copy;
}

export function loadCalendarAgendaEvents(): Record<string, CalendarAgendaEvent[]> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(CALENDAR_EVENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, CalendarAgendaEvent[]>;
    }
  } catch {}
  return {};
}

export function saveCalendarAgendaEvents(eventsByDate: Record<string, CalendarAgendaEvent[]>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CALENDAR_EVENTS_STORAGE_KEY, JSON.stringify(eventsByDate));
  } catch {}
}

export type WeatherTempUnit = 'F' | 'C';
export const WEATHER_UNIT_STORAGE_KEY = 'win11_weather_unit_v1';
export const WEATHER_UNIT_CHANGED_EVENT = 'win11-weather-unit-changed';

export function convertFahrenheit(tempF: number, unit: WeatherTempUnit): number {
  if (!Number.isFinite(tempF)) return 0;
  return unit === 'F' ? Math.round(tempF) : Math.round(((tempF - 32) * 5) / 9);
}

export function loadWeatherUnit(): WeatherTempUnit {
  if (typeof window === 'undefined' || !window.localStorage) return 'F';
  try {
    const saved = window.localStorage.getItem(WEATHER_UNIT_STORAGE_KEY);
    return saved === 'C' ? 'C' : 'F';
  } catch {
    return 'F';
  }
}

export function saveWeatherUnit(unit: WeatherTempUnit): WeatherTempUnit {
  const normalized: WeatherTempUnit = unit === 'C' ? 'C' : 'F';
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(WEATHER_UNIT_STORAGE_KEY, normalized);
      }
      window.dispatchEvent(new CustomEvent(WEATHER_UNIT_CHANGED_EVENT, { detail: normalized }));
    } catch {}
  }
  return normalized;
}

export type StartSettingsSectionId =
  | 'home'
  | 'system'
  | 'performance'
  | 'personalization'
  | 'network'
  | 'apps'
  | 'accounts'
  | 'time'
  | 'update';

export interface StartSettingQuickResult {
  id: string;
  title: string;
  subtitle: string;
  section: StartSettingsSectionId;
  keywords: string;
}

export const START_SETTINGS_CATALOG: StartSettingQuickResult[] = [
  {
    id: 'set-theme',
    title: 'Dark mode & theme colors',
    subtitle: 'Settings · Personalization',
    section: 'personalization',
    keywords: 'dark mode light theme accent color colors appearance studio mica acrylic',
  },
  {
    id: 'set-wallpaper',
    title: 'Background & wallpaper',
    subtitle: 'Settings · Personalization',
    section: 'personalization',
    keywords: 'wallpaper background bloom desktop picture image lock screen',
  },
  {
    id: 'set-taskbar',
    title: 'Taskbar alignment & widgets',
    subtitle: 'Settings · Personalization',
    section: 'personalization',
    keywords: 'taskbar center left floating widgets search pin auto hide',
  },
  {
    id: 'set-display',
    title: 'Display, brightness & night light',
    subtitle: 'Settings · System',
    section: 'system',
    keywords: 'display brightness night light screen monitor resolution scale',
  },
  {
    id: 'set-sound',
    title: 'Sound, volume & system audio',
    subtitle: 'Settings · System',
    section: 'system',
    keywords: 'sound volume audio mute speaker chimes',
  },
  {
    id: 'set-performance',
    title: 'Performance & Lag Boost',
    subtitle: 'Settings · Performance & Boost',
    section: 'performance',
    keywords: 'performance lag boost fps speed blur shadow animations memory',
  },
  {
    id: 'set-network',
    title: 'Wi-Fi, Ethernet & proxy status',
    subtitle: 'Settings · Network & internet',
    section: 'network',
    keywords: 'wifi wi-fi internet network ethernet proxy airplane connection',
  },
  {
    id: 'set-apps',
    title: 'Installed apps & uninstall',
    subtitle: 'Settings · Apps',
    section: 'apps',
    keywords: 'apps installed uninstall remove software programs store',
  },
  {
    id: 'set-accounts',
    title: 'Your account & OneDrive storage',
    subtitle: 'Settings · Accounts',
    section: 'accounts',
    keywords: 'account user profile sign in onedrive cloud storage sync',
  },
  {
    id: 'set-time',
    title: 'Date, time & 24-hour clock',
    subtitle: 'Settings · Time & language',
    section: 'time',
    keywords: 'time date clock timezone language region 24 hour',
  },
  {
    id: 'set-update',
    title: 'Check for Windows updates',
    subtitle: 'Settings · Windows Update',
    section: 'update',
    keywords: 'windows update security patch 24h2 build version',
  },
];

export function searchStartSettings(query: string, limit = 4): StartSettingQuickResult[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return [];
  const terms = clean.split(/\s+/).filter(Boolean);
  return START_SETTINGS_CATALOG.filter((entry) => {
    const haystack = `${entry.title} ${entry.subtitle} ${entry.keywords}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  }).slice(0, Math.max(1, limit));
}

export interface TaskbarAppIndicatorState {
  hasRunningPill: boolean;
  isMultiWindowStack: boolean;
  pillWidthClass: 'w-4' | 'w-[6px]' | 'w-0';
  isAccentPill: boolean;
}

/**
 * Computes official Windows 11 24H2 taskbar running-app indicator state:
 * - 0 open windows: no indicator pill
 * - 1+ open windows, inactive/minimized: compact 6px neutral pill
 * - 1+ open windows, active focused: 16px accent pill
 * - 2+ open windows: shows subtle stacked multi-window backplate edge
 */
export function resolveTaskbarAppIndicator(
  openWindowCount: number,
  isActiveFocused: boolean
): TaskbarAppIndicatorState {
  const count = Math.max(0, Math.floor(openWindowCount));
  if (count === 0) {
    return {
      hasRunningPill: false,
      isMultiWindowStack: false,
      pillWidthClass: 'w-0',
      isAccentPill: false,
    };
  }
  return {
    hasRunningPill: true,
    isMultiWindowStack: count > 1,
    pillWidthClass: isActiveFocused ? 'w-4' : 'w-[6px]',
    isAccentPill: isActiveFocused,
  };
}


