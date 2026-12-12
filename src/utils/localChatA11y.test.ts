/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCAL_CHAT_A11Y_SETTINGS,
  QUICK_EMOJI_ACCESSIBLE_ENTRIES,
  countActiveA11yEnhancements,
  formatMessageAnnouncement,
  getA11yFontSizePx,
  getNextRoomIdByOffset,
  loadLocalChatA11ySettings,
  sanitizeLocalChatA11ySettings,
  saveLocalChatA11ySettings,
} from './localChatA11y';

test('sanitizeLocalChatA11ySettings validates fields and falls back safely on malformed input', () => {
  assert.deepEqual(sanitizeLocalChatA11ySettings(null), DEFAULT_LOCAL_CHAT_A11Y_SETTINGS);
  assert.deepEqual(sanitizeLocalChatA11ySettings('bad'), DEFAULT_LOCAL_CHAT_A11Y_SETTINGS);

  const sanitized = sanitizeLocalChatA11ySettings({
    fontSize: 'xlarge',
    highContrast: true,
    reduceMotion: true,
    relaxedSpacing: 'yes',
    dyslexiaSpacing: true,
    screenReaderAnnouncements: false,
    soundAlerts: true,
  });

  assert.equal(sanitized.fontSize, 'xlarge');
  assert.equal(sanitized.highContrast, true);
  assert.equal(sanitized.reduceMotion, true);
  assert.equal(sanitized.relaxedSpacing, false);
  assert.equal(sanitized.dyslexiaSpacing, true);
  assert.equal(sanitized.screenReaderAnnouncements, false);
  assert.equal(sanitized.soundAlerts, true);

  assert.equal(sanitizeLocalChatA11ySettings({ fontSize: 'giant' }).fontSize, 'default');
});

test('loadLocalChatA11ySettings and saveLocalChatA11ySettings round-trip cleanly via storage', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  assert.deepEqual(loadLocalChatA11ySettings(mockStorage), DEFAULT_LOCAL_CHAT_A11Y_SETTINGS);

  const custom = {
    ...DEFAULT_LOCAL_CHAT_A11Y_SETTINGS,
    fontSize: 'large' as const,
    highContrast: true,
    reduceMotion: true,
  };
  saveLocalChatA11ySettings(custom, mockStorage);
  assert.deepEqual(loadLocalChatA11ySettings(mockStorage), custom);
  assert.equal(countActiveA11yEnhancements(custom), 3);
  assert.equal(countActiveA11yEnhancements(DEFAULT_LOCAL_CHAT_A11Y_SETTINGS), 0);
});

test('getNextRoomIdByOffset cycles forward and backward across rooms cleanly', () => {
  const rooms = ['general', 'random', 'projects', 'dm_a_b'];
  assert.equal(getNextRoomIdByOffset(rooms, 'general', 1), 'random');
  assert.equal(getNextRoomIdByOffset(rooms, 'general', -1), 'dm_a_b');
  assert.equal(getNextRoomIdByOffset(rooms, 'dm_a_b', 1), 'general');
  assert.equal(getNextRoomIdByOffset(rooms, 'missing', 1), 'general');
  assert.equal(getNextRoomIdByOffset(rooms, 'missing', -1), 'dm_a_b');
  assert.equal(getNextRoomIdByOffset([], 'general', 1), null);
});

test('formatMessageAnnouncement, font sizing, and accessible emoji labels produce clean output', () => {
  assert.equal(
    formatMessageAnnouncement('Alex', '#general', 'Hello   world!'),
    'New message from Alex in #general: Hello world!'
  );

  const longMsg = 'A'.repeat(200);
  const announced = formatMessageAnnouncement('Sam', 'DM', longMsg);
  assert.ok(announced.endsWith('...'));
  assert.ok(announced.length < 180);

  assert.equal(getA11yFontSizePx('compact') < getA11yFontSizePx('default'), true);
  assert.equal(getA11yFontSizePx('large') > getA11yFontSizePx('default'), true);
  assert.equal(getA11yFontSizePx('xlarge') > getA11yFontSizePx('large'), true);

  assert.equal(QUICK_EMOJI_ACCESSIBLE_ENTRIES.length >= 16, true);
  for (const entry of QUICK_EMOJI_ACCESSIBLE_ENTRIES) {
    assert.ok(entry.emoji.length > 0);
    assert.ok(entry.label.length >= 3);
  }
});
