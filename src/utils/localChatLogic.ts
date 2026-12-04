/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { containsSensitivePersonalInfo } from './securityGuards';

export const CHAT_AVATAR_COLORS = [
  '#0078D4', // Fluent Blue
  '#0E7A6D', // Deep Teal
  '#6B4CE6', // Iris Indigo
  '#C2410C', // Warm Rust
  '#BE185D', // Berry Rose
  '#334155', // Slate Graphite
] as const;

export type ChatAvatarColor = (typeof CHAT_AVATAR_COLORS)[number];

export type ChatUserRole = 'owner' | 'moderator' | 'member';

export interface ChatUserPublic {
  username: string;
  usernameKey: string;
  avatarColor: string;
  createdAt: number;
  online: boolean;
  role: ChatUserRole;
  mutedUntil: number | null;
  banned: boolean;
}

export interface ChatRoom {
  id: string;
  name: string;
  topic: string;
  type: 'channel' | 'dm';
  members: string[]; // usernameKeys for DM rooms; empty array means public channel
  createdBy: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  authorUsername: string;
  authorKey: string;
  authorColor: string;
  text: string;
  createdAt: number;
  editedAt?: number;
}

export interface ChatModerationSettings {
  blockedWords: string[];
  slowModeSeconds: number;
  lockedRoomIds: string[];
  autoModLocked?: boolean;
}

export const BUILTIN_AUTO_MOD_BLOCKED_WORDS: readonly string[] = Object.freeze([
  'fuck',
  'fucking',
  'fucker',
  'shit',
  'bullshit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'pussy',
  'slut',
  'whore',
  'faggot',
  'nigger',
  'retard',
  'kys',
  'kill yourself',
  'free robux',
  'free nitro',
  'steal password',
  'give me your password',
  'send your password',
  'phishing',
  'scamlink',
  'malware',
]);

export const BUILTIN_AUTO_MOD_BURST_LIMIT = 6;
export const BUILTIN_AUTO_MOD_BURST_WINDOW_MS = 6000;
export const BUILTIN_AUTO_MOD_MAX_REPEATED_CHAR = 16;

export interface ChatReport {
  id: string;
  roomId: string;
  messageId: string;
  messageText: string;
  messageAuthor: string;
  reporterUsername: string;
  reporterKey: string;
  reason: string;
  createdAt: number;
  status: 'open' | 'resolved' | 'dismissed';
  resolvedBy?: string;
  resolvedAt?: number;
}

export type ChatModerationAction =
  | 'delete_message'
  | 'mute'
  | 'unmute'
  | 'ban'
  | 'unban'
  | 'role_change'
  | 'filter_update'
  | 'room_lock'
  | 'room_clear'
  | 'report_resolve';

export interface ChatModerationLogEntry {
  id: string;
  actorUsername: string;
  action: ChatModerationAction;
  target: string;
  detail: string;
  createdAt: number;
}

export interface ChatAuthSession {
  token: string;
  user: ChatUserPublic;
}

export interface ChatStatePayload {
  user: ChatUserPublic;
  users: ChatUserPublic[];
  rooms: ChatRoom[];
  messagesByRoom: Record<string, ChatMessage[]>;
  moderation: ChatModerationSettings;
  reports: ChatReport[];
  modLog: ChatModerationLogEntry[];
}

export type ChatWsClientEvent =
  | { type: 'auth'; token: string }
  | { type: 'message:send'; roomId: string; text: string }
  | { type: 'message:edit'; messageId: string; text: string }
  | { type: 'message:delete'; messageId: string }
  | { type: 'typing'; roomId: string; isTyping: boolean }
  | { type: 'ping' };

export type ChatWsServerEvent =
  | { type: 'auth:ok'; state: ChatStatePayload }
  | { type: 'auth:error'; error: string }
  | { type: 'message:created'; message: ChatMessage }
  | { type: 'message:updated'; message: ChatMessage }
  | { type: 'message:deleted'; roomId: string; messageId: string }
  | { type: 'room:created'; room: ChatRoom }
  | { type: 'room:cleared'; roomId: string }
  | { type: 'presence:update'; users: ChatUserPublic[] }
  | {
      type: 'moderation:update';
      moderation: ChatModerationSettings;
      reports?: ChatReport[];
      modLog?: ChatModerationLogEntry[];
    }
  | { type: 'user:kicked'; reason: string }
  | { type: 'typing:update'; roomId: string; username: string; usernameKey: string; isTyping: boolean }
  | { type: 'error'; error: string }
  | { type: 'pong' };

export const DEFAULT_CHAT_ROOMS: ChatRoom[] = [
  {
    id: 'general',
    name: 'general',
    topic: 'Local workspace chat for everyone signed in',
    type: 'channel',
    members: [],
    createdBy: 'system',
    createdAt: 1700000000000,
  },
  {
    id: 'random',
    name: 'random',
    topic: 'Casual topics, links, and quick updates',
    type: 'channel',
    members: [],
    createdBy: 'system',
    createdAt: 1700000001000,
  },
  {
    id: 'projects',
    name: 'projects',
    topic: 'Collaborate on ideas, tasks, and notes',
    type: 'channel',
    members: [],
    createdBy: 'system',
    createdAt: 1700000002000,
  },
];

export const DEFAULT_MODERATION_SETTINGS: ChatModerationSettings = {
  blockedWords: [],
  slowModeSeconds: 0,
  lockedRoomIds: [],
  autoModLocked: true,
};

export const MAX_MESSAGES_PER_ROOM = 500;
export const MAX_CHAT_ROOMS = 60;
export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_BLOCKED_WORDS = 80;
export const MAX_MOD_LOG_ENTRIES = 150;
export const MAX_REPORTS = 100;

export function normalizeUsernameKey(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function validateChatUsername(
  raw: string
): { ok: true; username: string; key: string } | { ok: false; error: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a username.' };
  }
  if (trimmed.includes('@')) {
    return { ok: false, error: 'Use a username only — email addresses are not needed.' };
  }
  if (trimmed.length < 3) {
    return { ok: false, error: 'Username must be at least 3 characters.' };
  }
  if (trimmed.length > 24) {
    return { ok: false, error: 'Username must be 24 characters or fewer.' };
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Username can only contain letters, numbers, hyphens, and underscores.',
    };
  }
  return { ok: true, username: trimmed, key: trimmed.toLowerCase() };
}

export function validateChatPassword(
  raw: string
): { ok: true } | { ok: false; error: string } {
  const pwd = String(raw || '');
  if (!pwd) {
    return { ok: false, error: 'Please enter a password.' };
  }
  if (pwd.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (pwd.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  return { ok: true };
}

export function validateChatRoomName(
  raw: string
): { ok: true; name: string; slug: string } | { ok: false; error: string } {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .toLowerCase();
  if (cleaned.length < 2) {
    return { ok: false, error: 'Channel name must be at least 2 characters.' };
  }
  if (cleaned.length > 28) {
    return { ok: false, error: 'Channel name must be 28 characters or fewer.' };
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Channel name can only contain letters, numbers, hyphens, and underscores.',
    };
  }
  return { ok: true, name: cleaned, slug: cleaned };
}

export function validateChatMessageText(
  raw: string
): { ok: true; text: string } | { ok: false; error: string } {
  const text = String(raw || '').trim();
  if (!text) {
    return { ok: false, error: 'Message cannot be empty.' };
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, text };
}

export function sanitizeAvatarColor(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if ((CHAT_AVATAR_COLORS as readonly string[]).includes(trimmed)) {
    return trimmed;
  }
  return CHAT_AVATAR_COLORS[0];
}

export function buildDmRoomId(userKeyA: string, userKeyB: string): string {
  const sorted = [normalizeUsernameKey(userKeyA), normalizeUsernameKey(userKeyB)].sort();
  return `dm:${sorted[0]}:${sorted[1]}`;
}

export function canAccessRoom(room: ChatRoom, userKey: string): boolean {
  if (room.type === 'channel') return true;
  const key = normalizeUsernameKey(userKey);
  return Array.isArray(room.members) && room.members.includes(key);
}

export function getRoomDisplayName(
  room: ChatRoom,
  currentUserKey: string,
  users: ChatUserPublic[]
): string {
  if (room.type === 'channel') {
    return room.name;
  }
  const me = normalizeUsernameKey(currentUserKey);
  const otherKey = room.members.find((m) => m !== me) || me;
  const matched = users.find((u) => u.usernameKey === otherKey);
  return matched ? matched.username : otherKey;
}

export function upsertMessageIdempotent(
  existing: ChatMessage[],
  incoming: ChatMessage,
  maxMessages = MAX_MESSAGES_PER_ROOM
): ChatMessage[] {
  if (existing.some((m) => m.id === incoming.id)) {
    return existing;
  }
  const merged = [...existing, incoming].sort((a, b) => a.createdAt - b.createdAt);
  if (merged.length > maxMessages) {
    return merged.slice(merged.length - maxMessages);
  }
  return merged;
}

export function removeMessageById(
  existing: ChatMessage[],
  messageId: string
): ChatMessage[] {
  const next = existing.filter((m) => m.id !== messageId);
  return next.length === existing.length ? existing : next;
}

export function upsertRoomIdempotent(
  existing: ChatRoom[],
  incoming: ChatRoom
): ChatRoom[] {
  if (existing.some((r) => r.id === incoming.id)) {
    return existing.map((r) => (r.id === incoming.id ? incoming : r));
  }
  return [...existing, incoming];
}

export function filterRoomMessages(
  messages: ChatMessage[],
  searchQuery: string
): ChatMessage[] {
  const q = String(searchQuery || '').trim().toLowerCase();
  if (!q) return messages;
  return messages.filter(
    (m) =>
      m.text.toLowerCase().includes(q) ||
      m.authorUsername.toLowerCase().includes(q)
  );
}

export function getInitials(username: string): string {
  const clean = String(username || '').trim();
  if (!clean) return '?';
  const parts = clean.split(/[_-\s]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function updateMessageInList(
  existing: ChatMessage[],
  updated: ChatMessage
): ChatMessage[] {
  let changed = false;
  const next = existing.map((m) => {
    if (m.id === updated.id) {
      changed = true;
      return updated;
    }
    return m;
  });
  return changed ? next : existing;
}

export function isModeratorRole(role: ChatUserRole | undefined): boolean {
  return role === 'owner' || role === 'moderator';
}

export function canEditMessage(message: ChatMessage, userKey: string): boolean {
  return normalizeUsernameKey(message.authorKey) === normalizeUsernameKey(userKey);
}

export function canDeleteMessage(
  message: ChatMessage,
  room: ChatRoom,
  actorKey: string,
  actorRole: ChatUserRole
): boolean {
  const key = normalizeUsernameKey(actorKey);
  if (normalizeUsernameKey(message.authorKey) === key) {
    return true;
  }
  // Moderators & owners can remove unsafe messages in public channels (never private DMs they aren't in)
  if (room.type === 'channel' && isModeratorRole(actorRole)) {
    return true;
  }
  return false;
}

export function canModerateTarget(
  actorRole: ChatUserRole,
  targetRole: ChatUserRole,
  actorKey: string,
  targetKey: string
): boolean {
  if (normalizeUsernameKey(actorKey) === normalizeUsernameKey(targetKey)) {
    return false;
  }
  if (actorRole === 'owner') {
    return targetRole !== 'owner';
  }
  if (actorRole === 'moderator') {
    return targetRole === 'member';
  }
  return false;
}

export function isUserMuted(
  user: Pick<ChatUserPublic, 'mutedUntil'>,
  now = Date.now()
): boolean {
  if (user.mutedUntil === null || user.mutedUntil === undefined) return false;
  if (user.mutedUntil === 0) return true; // 0 indicates indefinite mute
  return user.mutedUntil > now;
}

export function normalizeBlockedWords(rawList: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = String(item || '')
      .trim()
      .toLowerCase()
      .slice(0, 40);
    if (clean.length < 2 || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_BLOCKED_WORDS) break;
  }
  return out;
}

export function findBlockedWordMatch(
  text: string,
  blockedWords: readonly string[]
): string | null {
  const normalizedText = String(text || '').toLowerCase();
  if (!normalizedText || !Array.isArray(blockedWords) || blockedWords.length === 0) {
    return null;
  }
  for (const rawWord of blockedWords) {
    const word = String(rawWord || '').trim().toLowerCase();
    if (word.length < 2) continue;
    // Escape regex special characters safely to prevent regex injection or ReDoS
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isAlphaNumWord = /^[a-z0-9_-]+$/.test(word);
    const pattern = isAlphaNumWord ? new RegExp(`\\b${escaped}\\b`, 'i') : new RegExp(escaped, 'i');
    if (pattern.test(normalizedText)) {
      return word;
    }
  }
  return null;
}

export function checkBuiltInAutoMod(
  text: string
): { ok: true } | { ok: false; error: string } {
  const raw = String(text || '');
  if (!raw.trim()) return { ok: true };

  // 1. Built-in blocked word / harassment / scam filter (applies to every account, cannot be edited)
  if (findBlockedWordMatch(raw, BUILTIN_AUTO_MOD_BLOCKED_WORDS)) {
    return {
      ok: false,
      error: 'Message blocked by built-in Auto-Mod safety filter.',
    };
  }

  // 2. Simple leetspeak normalization check for single-word evasion (e.g. sh1t, b!tch, a$$hole)
  const deLeeted = raw
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's');
  if (findBlockedWordMatch(deLeeted, BUILTIN_AUTO_MOD_BLOCKED_WORDS)) {
    return {
      ok: false,
      error: 'Message blocked by built-in Auto-Mod safety filter.',
    };
  }

  // 2b. Catch asterisk/symbol-censored profanity evasion (e.g. f*ck, sh*t, b*tch, a**hole)
  if (/\b(?:f[*_@#]+c?k|sh[*_@#]+t|b[*_@#]+tch|a[*_@#]{2,}h?o?l?e?|c[*_@#]+nt)\b/i.test(raw)) {
    return {
      ok: false,
      error: 'Message blocked by built-in Auto-Mod safety filter.',
    };
  }

  // 3. Block unsafe script/data URI payloads
  if (/(?:javascript:|data:text\/html|vbscript:)/i.test(raw)) {
    return {
      ok: false,
      error: 'Unsafe links are blocked by built-in Auto-Mod.',
    };
  }

  // 4. Block extreme repeated-character spam floods (16+ identical consecutive non-space characters)
  const repeatRegex = new RegExp(`(\\S)\\1{${BUILTIN_AUTO_MOD_MAX_REPEATED_CHAR - 1},}`);
  if (repeatRegex.test(raw)) {
    return {
      ok: false,
      error: 'Spam message blocked by built-in Auto-Mod.',
    };
  }

  // 5. Block personal identifying info (emails, phone numbers, SSNs, payment cards) to prevent doxxing/harvesting
  const piiCheck = containsSensitivePersonalInfo(raw);
  if (piiCheck.matched) {
    return {
      ok: false,
      error: piiCheck.reason || 'Personal information is blocked by built-in Auto-Mod.',
    };
  }

  return { ok: true };
}

export interface LocalChatPresenceEntry {
  usernameKey: string;
  lastSeenAt: number;
}

export const LOCAL_CHAT_PRESENCE_TTL_MS = 12_000;

/**
 * Computes the set of usernameKeys that currently have at least one open,
 * signed-in Local Chat window with a fresh heartbeat within ttlMs.
 */
export function computeOnlineUserKeysFromPresenceMap(
  entries: Record<string, LocalChatPresenceEntry> | null | undefined,
  now = Date.now(),
  ttlMs = LOCAL_CHAT_PRESENCE_TTL_MS
): Set<string> {
  const onlineKeys = new Set<string>();
  if (!entries || typeof entries !== 'object') return onlineKeys;
  for (const entry of Object.values(entries)) {
    if (
      entry &&
      typeof entry.usernameKey === 'string' &&
      typeof entry.lastSeenAt === 'number' &&
      Number.isFinite(entry.lastSeenAt) &&
      now - entry.lastSeenAt <= ttlMs
    ) {
      const key = normalizeUsernameKey(entry.usernameKey);
      if (key) onlineKeys.add(key);
    }
  }
  return onlineKeys;
}

export function partitionActiveInactiveUsers(users: ChatUserPublic[]): {
  activeUsers: ChatUserPublic[];
  inactiveUsers: ChatUserPublic[];
} {
  const activeUsers: ChatUserPublic[] = [];
  const inactiveUsers: ChatUserPublic[] = [];
  for (const user of users) {
    if (user.online) {
      activeUsers.push(user);
    } else {
      inactiveUsers.push(user);
    }
  }
  activeUsers.sort((a, b) => a.username.localeCompare(b.username));
  inactiveUsers.sort((a, b) => a.username.localeCompare(b.username));
  return { activeUsers, inactiveUsers };
}

export function formatChatTimestamp(timestampMs: number): string {
  if (!Number.isFinite(timestampMs)) return '';
  try {
    return new Date(timestampMs).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
