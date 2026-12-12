/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type LocalChatFontSize = 'compact' | 'default' | 'large' | 'xlarge';

export interface LocalChatA11ySettings {
  fontSize: LocalChatFontSize;
  highContrast: boolean;
  reduceMotion: boolean;
  relaxedSpacing: boolean;
  dyslexiaSpacing: boolean;
  screenReaderAnnouncements: boolean;
  soundAlerts: boolean;
}

export const LOCAL_CHAT_A11Y_STORAGE_KEY = 'win11_local_chat_a11y_v1';

export const DEFAULT_LOCAL_CHAT_A11Y_SETTINGS: LocalChatA11ySettings = {
  fontSize: 'default',
  highContrast: false,
  reduceMotion: false,
  relaxedSpacing: false,
  dyslexiaSpacing: false,
  screenReaderAnnouncements: true,
  soundAlerts: false,
};

export const LOCAL_CHAT_FONT_SIZE_OPTIONS: ReadonlyArray<{
  id: LocalChatFontSize;
  label: string;
  shortLabel: string;
  px: number;
}> = [
  { id: 'compact', label: 'Compact', shortLabel: 'S', px: 13 },
  { id: 'default', label: 'Standard', shortLabel: 'M', px: 14.5 },
  { id: 'large', label: 'Large', shortLabel: 'L', px: 16.5 },
  { id: 'xlarge', label: 'Extra Large', shortLabel: 'XL', px: 18.5 },
];

export const QUICK_EMOJI_ACCESSIBLE_ENTRIES: ReadonlyArray<{
  emoji: string;
  label: string;
}> = [
  { emoji: '😀', label: 'Grinning face' },
  { emoji: '😂', label: 'Face with tears of joy' },
  { emoji: '🥳', label: 'Partying face' },
  { emoji: '😎', label: 'Smiling face with sunglasses' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '✨', label: 'Sparkles' },
  { emoji: '❤️', label: 'Red heart' },
  { emoji: '👍', label: 'Thumbs up' },
  { emoji: '🎉', label: 'Party popper' },
  { emoji: '🚀', label: 'Rocket' },
  { emoji: '👏', label: 'Clapping hands' },
  { emoji: '🙌', label: 'Raising hands' },
  { emoji: '💡', label: 'Light bulb' },
  { emoji: '⚡', label: 'Lightning bolt' },
  { emoji: '👑', label: 'Crown' },
  { emoji: '🌈', label: 'Rainbow' },
];

const VALID_FONT_SIZES = new Set<LocalChatFontSize>(['compact', 'default', 'large', 'xlarge']);

export function sanitizeLocalChatA11ySettings(raw: unknown): LocalChatA11ySettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LOCAL_CHAT_A11Y_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const fontSize =
    typeof obj.fontSize === 'string' && VALID_FONT_SIZES.has(obj.fontSize as LocalChatFontSize)
      ? (obj.fontSize as LocalChatFontSize)
      : DEFAULT_LOCAL_CHAT_A11Y_SETTINGS.fontSize;

  return {
    fontSize,
    highContrast:
      typeof obj.highContrast === 'boolean'
        ? obj.highContrast
        : DEFAULT_LOCAL_CHAT_A11Y_SETTINGS.highContrast,
    reduceMotion:
      typeof obj.reduceMotion === 'boolean'
        ? obj.reduceMotion
        : DEFAULT_LOCAL_CHAT_A11Y_SETTINGS.reduceMotion,
    relaxedSpacing:
      typeof obj.relaxedSpacing === 'boolean'
        ? obj.relaxedSpacing
        : DEFAULT_LOCAL_CHAT_A11Y_SETTINGS.relaxedSpacing,
    dyslexiaSpacing:
      typeof obj.dyslexiaSpacing === 'boolean'
        ? obj.dyslexiaSpacing
        : DEFAULT_LOCAL_CHAT_A11Y_SETTINGS.dyslexiaSpacing,
    screenReaderAnnouncements:
      typeof obj.screenReaderAnnouncements === 'boolean'
        ? obj.screenReaderAnnouncements
        : DEFAULT_LOCAL_CHAT_A11Y_SETTINGS.screenReaderAnnouncements,
    soundAlerts:
      typeof obj.soundAlerts === 'boolean'
        ? obj.soundAlerts
        : DEFAULT_LOCAL_CHAT_A11Y_SETTINGS.soundAlerts,
  };
}

export function loadLocalChatA11ySettings(
  storage?: Pick<Storage, 'getItem'> | null
): LocalChatA11ySettings {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return { ...DEFAULT_LOCAL_CHAT_A11Y_SETTINGS };
    const raw = store.getItem(LOCAL_CHAT_A11Y_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_CHAT_A11Y_SETTINGS };
    return sanitizeLocalChatA11ySettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LOCAL_CHAT_A11Y_SETTINGS };
  }
}

export function saveLocalChatA11ySettings(
  settings: LocalChatA11ySettings,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return;
    store.setItem(LOCAL_CHAT_A11Y_STORAGE_KEY, JSON.stringify(sanitizeLocalChatA11ySettings(settings)));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function getA11yFontSizePx(size: LocalChatFontSize): number {
  const found = LOCAL_CHAT_FONT_SIZE_OPTIONS.find((opt) => opt.id === size);
  return found ? found.px : 14.5;
}

export function getNextRoomIdByOffset(
  orderedRoomIds: string[],
  currentRoomId: string,
  delta: -1 | 1
): string | null {
  if (!Array.isArray(orderedRoomIds) || orderedRoomIds.length === 0) return null;
  const idx = orderedRoomIds.indexOf(currentRoomId);
  if (idx < 0) {
    return delta > 0 ? orderedRoomIds[0] : orderedRoomIds[orderedRoomIds.length - 1];
  }
  const nextIdx = (idx + delta + orderedRoomIds.length) % orderedRoomIds.length;
  return orderedRoomIds[nextIdx];
}

export function formatMessageAnnouncement(
  authorUsername: string,
  roomLabel: string,
  text: string
): string {
  const cleanAuthor = String(authorUsername || 'Someone').trim();
  const cleanRoom = String(roomLabel || 'chat').trim();
  const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
  const truncated = cleanText.length > 140 ? `${cleanText.slice(0, 137)}...` : cleanText;
  return `New message from ${cleanAuthor} in ${cleanRoom}: ${truncated}`;
}

export function countActiveA11yEnhancements(settings: LocalChatA11ySettings): number {
  let count = 0;
  if (settings.fontSize !== 'default') count++;
  if (settings.highContrast) count++;
  if (settings.reduceMotion) count++;
  if (settings.relaxedSpacing) count++;
  if (settings.dyslexiaSpacing) count++;
  if (settings.soundAlerts) count++;
  return count;
}
