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

export type ChatRoleAnimation =
  | 'none'
  | 'shimmer'
  | 'rainbow'
  | 'glow'
  | 'pulse'
  | 'wave'
  | 'sparkle';

export type ChatRoleIcon =
  | 'none'
  | 'crown'
  | 'shield'
  | 'star'
  | 'zap'
  | 'flame'
  | 'sparkles'
  | 'code'
  | 'palette'
  | 'heart'
  | 'gem'
  | 'rocket';

export interface ChatCustomRole {
  id: string;
  name: string;
  color: string;
  secondaryColor?: string;
  animation: ChatRoleAnimation;
  icon: ChatRoleIcon;
  createdBy: string;
  createdAt: number;
  updatedAt?: number;
}

export interface ChatUserPublic {
  username: string;
  usernameKey: string;
  avatarColor: string;
  createdAt: number;
  online: boolean;
  role: ChatUserRole;
  mutedUntil: number | null;
  banned: boolean;
  customRoleIds?: string[];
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
  | 'report_resolve'
  | 'custom_role_create'
  | 'custom_role_update'
  | 'custom_role_delete'
  | 'custom_role_assign';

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
  customRoles?: ChatCustomRole[];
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
  | { type: 'roles:update'; customRoles: ChatCustomRole[]; users?: ChatUserPublic[] }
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

export function formatChatDateDivider(timestampMs: number, nowMs = Date.now()): string {
  if (!Number.isFinite(timestampMs)) return '';
  try {
    const d = new Date(timestampMs);
    const now = new Date(nowMs);
    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();
    if (sameDay(d, now)) return 'Today';
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (sameDay(d, yesterday)) return 'Yesterday';
    return d.toLocaleDateString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export const CHAT_ROLE_COLOR_PRESETS = [
  '#0078D4',
  '#06B6D4',
  '#10B981',
  '#84CC16',
  '#F59E0B',
  '#F97316',
  '#EF4444',
  '#E11D48',
  '#EC4899',
  '#D946EF',
  '#8B5CF6',
  '#6366F1',
  '#38BDF8',
  '#14B8A6',
] as const;

export const CHAT_ROLE_ANIMATIONS: ReadonlyArray<{
  id: ChatRoleAnimation;
  label: string;
  description: string;
}> = [
  { id: 'none', label: 'Solid', description: 'Clean static color' },
  { id: 'shimmer', label: 'Shimmer', description: 'Metallic light sweep' },
  { id: 'rainbow', label: 'Rainbow', description: 'Flowing prism' },
  { id: 'glow', label: 'Neon Glow', description: 'Luminous aura' },
  { id: 'pulse', label: 'Pulse', description: 'Rhythmic beat' },
  { id: 'wave', label: 'Wave', description: 'Floating glide' },
  { id: 'sparkle', label: 'Sparkle', description: 'Starlight glint' },
];

export const CHAT_ROLE_ICONS: ReadonlyArray<{ id: ChatRoleIcon; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'crown', label: 'Crown' },
  { id: 'shield', label: 'Shield' },
  { id: 'star', label: 'Star' },
  { id: 'zap', label: 'Bolt' },
  { id: 'flame', label: 'Flame' },
  { id: 'sparkles', label: 'Sparkles' },
  { id: 'code', label: 'Code' },
  { id: 'palette', label: 'Palette' },
  { id: 'heart', label: 'Heart' },
  { id: 'gem', label: 'Gem' },
  { id: 'rocket', label: 'Rocket' },
];

export const CHAT_ROLE_TEMPLATES: ReadonlyArray<{
  name: string;
  color: string;
  secondaryColor?: string;
  animation: ChatRoleAnimation;
  icon: ChatRoleIcon;
}> = [
  { name: 'VIP', color: '#F59E0B', secondaryColor: '#EF4444', animation: 'shimmer', icon: 'crown' },
  { name: 'Developer', color: '#06B6D4', secondaryColor: '#3B82F6', animation: 'glow', icon: 'code' },
  { name: 'Artist', color: '#EC4899', secondaryColor: '#8B5CF6', animation: 'rainbow', icon: 'palette' },
  { name: 'Legend', color: '#F97316', secondaryColor: '#E11D48', animation: 'sparkle', icon: 'flame' },
  { name: 'Founder', color: '#6366F1', secondaryColor: '#38BDF8', animation: 'wave', icon: 'gem' },
  { name: 'Supporter', color: '#10B981', secondaryColor: '#14B8A6', animation: 'pulse', icon: 'heart' },
];

export const MAX_CUSTOM_ROLES = 30;
export const MAX_ROLES_PER_USER = 8;
export const MAX_ROLE_NAME_LENGTH = 24;

const VALID_ROLE_ANIMATIONS = new Set<ChatRoleAnimation>(
  CHAT_ROLE_ANIMATIONS.map((a) => a.id)
);

const VALID_ROLE_ICONS = new Set<ChatRoleIcon>(CHAT_ROLE_ICONS.map((i) => i.id));

export function sanitizeRoleColor(color: unknown, fallback = '#0078D4'): string {
  if (typeof color !== 'string') return fallback;
  const trimmed = color.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9A-F]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return fallback;
}

export function sanitizeOptionalRoleColor(color: unknown): string | undefined {
  if (typeof color !== 'string' || !color.trim()) return undefined;
  const trimmed = color.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9A-F]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return undefined;
}

export function sanitizeRoleAnimation(value: unknown): ChatRoleAnimation {
  if (typeof value === 'string' && VALID_ROLE_ANIMATIONS.has(value as ChatRoleAnimation)) {
    return value as ChatRoleAnimation;
  }
  return 'none';
}

export function sanitizeRoleIcon(value: unknown): ChatRoleIcon {
  if (typeof value === 'string' && VALID_ROLE_ICONS.has(value as ChatRoleIcon)) {
    return value as ChatRoleIcon;
  }
  return 'none';
}

export function canManageCustomRoles(actorRole: ChatUserRole | undefined): boolean {
  return actorRole === 'owner' || actorRole === 'moderator';
}

export function buildCustomRoleId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `role_${slug || 'custom'}_${suffix}`;
}

export function validateCustomRoleInput(input: {
  name?: unknown;
  color?: unknown;
  secondaryColor?: unknown;
  animation?: unknown;
  icon?: unknown;
}):
  | {
      ok: true;
      name: string;
      color: string;
      secondaryColor?: string;
      animation: ChatRoleAnimation;
      icon: ChatRoleIcon;
    }
  | { ok: false; error: string } {
  const rawName = typeof input.name === 'string' ? input.name : '';
  const cleanedName = rawName.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleanedName) {
    return { ok: false, error: 'Role name is required.' };
  }
  if (cleanedName.length > MAX_ROLE_NAME_LENGTH) {
    return {
      ok: false,
      error: `Role name must be ${MAX_ROLE_NAME_LENGTH} characters or fewer.`,
    };
  }
  const autoModCheck = checkBuiltInAutoMod(cleanedName);
  if (!autoModCheck.ok) {
    return { ok: false, error: 'That role name is not allowed by Built-in Auto-Mod.' };
  }
  return {
    ok: true,
    name: cleanedName,
    color: sanitizeRoleColor(input.color, '#0078D4'),
    secondaryColor: sanitizeOptionalRoleColor(input.secondaryColor),
    animation: sanitizeRoleAnimation(input.animation),
    icon: sanitizeRoleIcon(input.icon),
  };
}

export function sanitizeCustomRoleIds(
  roleIds: unknown,
  availableRoles: ChatCustomRole[]
): string[] {
  if (!Array.isArray(roleIds)) return [];
  const validSet = new Set(availableRoles.map((r) => r.id));
  const out: string[] = [];
  for (const id of roleIds) {
    if (typeof id !== 'string') continue;
    const clean = id.trim();
    if (!clean || !validSet.has(clean) || out.includes(clean)) continue;
    out.push(clean);
    if (out.length >= MAX_ROLES_PER_USER) break;
  }
  return out;
}

export function resolveUserCustomRoles(
  user: Pick<ChatUserPublic, 'customRoleIds'> | null | undefined,
  customRoles: ChatCustomRole[]
): ChatCustomRole[] {
  if (!user || !Array.isArray(user.customRoleIds) || user.customRoleIds.length === 0) {
    return [];
  }
  const byId = new Map(customRoles.map((r) => [r.id, r]));
  const result: ChatCustomRole[] = [];
  for (const id of user.customRoleIds) {
    const found = byId.get(id);
    if (found) result.push(found);
  }
  return result;
}

export function resolvePrimaryCustomRole(
  user: Pick<ChatUserPublic, 'customRoleIds'> | null | undefined,
  customRoles: ChatCustomRole[]
): ChatCustomRole | null {
  const roles = resolveUserCustomRoles(user, customRoles);
  return roles.length > 0 ? roles[0] : null;
}

export function getRoleBadgeAnimationClass(animation: ChatRoleAnimation): string {
  switch (animation) {
    case 'shimmer':
      return 'chat-role-badge-shimmer';
    case 'rainbow':
      return 'chat-role-badge-rainbow';
    case 'glow':
      return 'chat-role-badge-glow';
    case 'pulse':
      return 'chat-role-badge-pulse';
    case 'wave':
      return 'chat-role-badge-wave';
    case 'sparkle':
      return 'chat-role-badge-sparkle';
    default:
      return '';
  }
}

export function getRoleNameAnimationClass(animation: ChatRoleAnimation): string {
  switch (animation) {
    case 'shimmer':
      return 'chat-role-name-shimmer';
    case 'rainbow':
      return 'chat-role-name-rainbow';
    case 'glow':
      return 'chat-role-name-glow';
    case 'pulse':
      return 'chat-role-name-pulse';
    case 'wave':
      return 'chat-role-name-wave';
    case 'sparkle':
      return 'chat-role-name-sparkle';
    default:
      return '';
  }
}

export const ROLES_STUDIO_PASSCODE_SALT = 'win11-localchat-roles-v1';
export const ROLES_STUDIO_PASSCODE_SCRYPT =
  'a9e2888713c33ddd45e7907e2b72dd7beacb662db867fa54c1d317de9bab1475';
export const ROLES_STUDIO_PASSCODE_SHA256 =
  '904225ca9475ead0d44f85f5627c3d9400dfa5f9abdcca7357d90ecff2198158';

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyRolesStudioPasscodeOffline(input: string): Promise<boolean> {
  if (typeof input !== 'string' || input.length === 0 || input.length > 128) {
    return false;
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return false;
  }
  try {
    const encoded = new TextEncoder().encode(`${ROLES_STUDIO_PASSCODE_SALT}:${input}`);
    const digest = await subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    return timingSafeHexEqual(hex, ROLES_STUDIO_PASSCODE_SHA256);
  } catch {
    return false;
  }
}

