/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BUILTIN_AUTO_MOD_BURST_LIMIT,
  BUILTIN_AUTO_MOD_BURST_WINDOW_MS,
  buildCustomRoleId,
  buildDmRoomId,
  canAccessRoom,
  canDeleteMessage,
  canEditMessage,
  canManageCustomRoles,
  canModerateTarget,
  checkBuiltInAutoMod,
  computeOnlineUserKeysFromPresenceMap,
  DEFAULT_CHAT_ROOMS,
  DEFAULT_MODERATION_SETTINGS,
  isModeratorRole,
  isUserMuted,
  LOCAL_CHAT_PRESENCE_TTL_MS,
  MAX_CHAT_ROOMS,
  MAX_CUSTOM_ROLES,
  MAX_MESSAGES_PER_ROOM,
  normalizeUsernameKey,
  removeMessageById,
  sanitizeAvatarColor,
  sanitizeCustomRoleIds,
  sanitizeOptionalRoleColor,
  sanitizeRoleAnimation,
  sanitizeRoleColor,
  sanitizeRoleIcon,
  updateMessageInList,
  upsertMessageIdempotent,
  upsertRoomIdempotent,
  validateChatMessageText,
  validateChatPassword,
  validateChatRoomName,
  validateChatUsername,
  validateCustomRoleInput,
  type ChatAuthSession,
  type ChatCustomRole,
  type ChatMessage,
  type ChatModerationSettings,
  type ChatRoleAnimation,
  type ChatRoleIcon,
  type ChatRoom,
  type ChatStatePayload,
  type ChatUserPublic,
  type ChatUserRole,
  type LocalChatPresenceEntry,
} from './localChatLogic';

const STORAGE_KEY = 'win11_local_chat_static_store_v1';
const PRESENCE_STORAGE_KEY = 'win11_local_chat_presence_v1';
const BROADCAST_CHANNEL_NAME = 'win11_local_chat_bc_v1';

interface LocalStoredAccount {
  username: string;
  usernameKey: string;
  saltHex: string;
  hashHex: string;
  avatarColor: string;
  createdAt: number;
  role: ChatUserRole;
  mutedUntil: number | null;
  banned: boolean;
  customRoleIds?: string[];
}

interface LocalStaticStore {
  accounts: LocalStoredAccount[];
  rooms: ChatRoom[];
  messagesByRoom: Record<string, ChatMessage[]>;
  moderation: ChatModerationSettings;
  customRoles: ChatCustomRole[];
}

const recentSentByUser = new Map<string, number[]>();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const len = Math.floor(hex.length / 2);
  const out = new Uint8Array(new ArrayBuffer(len));
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hashPasswordWebCrypto(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function readStaticStore(): LocalStaticStore {
  const fallback: LocalStaticStore = {
    accounts: [],
    rooms: DEFAULT_CHAT_ROOMS.map((r) => ({ ...r, members: [...r.members] })),
    messagesByRoom: Object.fromEntries(DEFAULT_CHAT_ROOMS.map((r) => [r.id, []])),
    moderation: {
      blockedWords: [],
      slowModeSeconds: 0,
      lockedRoomIds: [...DEFAULT_MODERATION_SETTINGS.lockedRoomIds],
      autoModLocked: true,
    },
    customRoles: [],
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LocalStaticStore>;
    const rooms =
      Array.isArray(parsed.rooms) && parsed.rooms.length > 0
        ? parsed.rooms
        : fallback.rooms;
    const customRoles: ChatCustomRole[] = Array.isArray(parsed.customRoles)
      ? parsed.customRoles
          .filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string')
          .slice(0, MAX_CUSTOM_ROLES)
          .map((r) => ({
            id: r.id,
            name: r.name.slice(0, 24),
            color: sanitizeRoleColor(r.color, '#0078D4'),
            secondaryColor: sanitizeOptionalRoleColor(r.secondaryColor),
            animation: sanitizeRoleAnimation(r.animation),
            icon: sanitizeRoleIcon(r.icon),
            createdBy: typeof r.createdBy === 'string' ? r.createdBy : 'Owner',
            createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
            updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : undefined,
          }))
      : [];
    const accounts: LocalStoredAccount[] = Array.isArray(parsed.accounts)
      ? parsed.accounts.map((a) => ({
          ...a,
          role: a.role === 'owner' || a.role === 'moderator' ? a.role : 'member',
          mutedUntil: typeof a.mutedUntil === 'number' ? a.mutedUntil : null,
          banned: Boolean(a.banned),
          customRoleIds: sanitizeCustomRoleIds(a.customRoleIds || [], customRoles),
        }))
      : [];
    if (accounts.length > 0 && !accounts.some((a) => a.role === 'owner')) {
      accounts[0].role = 'owner';
    }
    const moderation: ChatModerationSettings =
      parsed.moderation && typeof parsed.moderation === 'object'
        ? {
            blockedWords: [],
            slowModeSeconds: 0,
            lockedRoomIds: Array.isArray(parsed.moderation.lockedRoomIds)
              ? parsed.moderation.lockedRoomIds.filter((x): x is string => typeof x === 'string')
              : [],
            autoModLocked: true,
          }
        : fallback.moderation;
    return {
      accounts,
      rooms,
      messagesByRoom:
        parsed.messagesByRoom && typeof parsed.messagesByRoom === 'object'
          ? parsed.messagesByRoom
          : fallback.messagesByRoom,
      moderation,
      customRoles,
    };
  } catch {
    return fallback;
  }
}

function writeStaticStore(store: LocalStaticStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {}
}

function readPresenceMap(): Record<string, LocalChatPresenceEntry> {
  try {
    const raw = localStorage.getItem(PRESENCE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalChatPresenceEntry>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function writePresenceMap(map: Record<string, LocalChatPresenceEntry>) {
  try {
    localStorage.setItem(PRESENCE_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export function offlineSetPresenceOnline(windowId: string, usernameKey: string): void {
  const key = normalizeUsernameKey(usernameKey);
  if (!windowId || !key) return;
  const now = Date.now();
  const prev = readPresenceMap();
  const next: Record<string, LocalChatPresenceEntry> = {};
  for (const [id, entry] of Object.entries(prev)) {
    if (
      entry &&
      typeof entry.lastSeenAt === 'number' &&
      now - entry.lastSeenAt <= LOCAL_CHAT_PRESENCE_TTL_MS
    ) {
      next[id] = entry;
    }
  }
  next[windowId] = { usernameKey: key, lastSeenAt: now };
  writePresenceMap(next);
}

export function offlineSetPresenceOffline(windowId: string): void {
  if (!windowId) return;
  const prev = readPresenceMap();
  if (!(windowId in prev)) return;
  delete prev[windowId];
  writePresenceMap(prev);
}

function getOfflineOnlineKeys(fallbackActiveKey?: string): Set<string> {
  const onlineSet = computeOnlineUserKeysFromPresenceMap(
    readPresenceMap(),
    Date.now(),
    LOCAL_CHAT_PRESENCE_TTL_MS
  );
  if (fallbackActiveKey) {
    onlineSet.add(normalizeUsernameKey(fallbackActiveKey));
  }
  return onlineSet;
}

function toPublicOfflineUser(acct: LocalStoredAccount, onlineKeys: Set<string>): ChatUserPublic {
  const now = Date.now();
  const mutedUntil =
    acct.mutedUntil !== null && acct.mutedUntil > 0 && acct.mutedUntil <= now
      ? null
      : acct.mutedUntil;
  return {
    username: acct.username,
    usernameKey: acct.usernameKey,
    avatarColor: acct.avatarColor,
    createdAt: acct.createdAt,
    online: onlineKeys.has(acct.usernameKey),
    role: acct.role,
    mutedUntil,
    banned: acct.banned,
    customRoleIds: Array.isArray(acct.customRoleIds) ? [...acct.customRoleIds] : [],
  };
}

export type OfflineBroadcastPayload =
  | { type: 'sync' }
  | { type: 'typing'; roomId: string; username: string; usernameKey: string; isTyping: boolean };

export function createOfflineBroadcastChannel(
  onMessage: (payload: OfflineBroadcastPayload) => void
): { post: (payload: OfflineBroadcastPayload) => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') {
    return { post: () => {}, close: () => {} };
  }
  const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  bc.onmessage = (ev) => {
    if (ev.data && typeof ev.data === 'object') {
      onMessage(ev.data as OfflineBroadcastPayload);
    }
  };
  return {
    post: (payload) => {
      try {
        bc.postMessage(payload);
      } catch {}
    },
    close: () => {
      try {
        bc.close();
      } catch {}
    },
  };
}

export async function offlineRegister(input: {
  username: string;
  password: string;
  avatarColor?: string;
}): Promise<{ ok: true; session: ChatAuthSession } | { ok: false; error: string }> {
  const userCheck = validateChatUsername(input.username);
  if (!userCheck.ok) return { ok: false, error: userCheck.error };
  const pwdCheck = validateChatPassword(input.password);
  if (!pwdCheck.ok) return { ok: false, error: pwdCheck.error };

  const store = readStaticStore();
  if (store.accounts.some((a) => a.usernameKey === userCheck.key)) {
    return {
      ok: false,
      error: 'That username is already taken. Sign in or pick a different username.',
    };
  }

  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await hashPasswordWebCrypto(input.password, saltHex);

  const acct: LocalStoredAccount = {
    username: userCheck.username,
    usernameKey: userCheck.key,
    saltHex,
    hashHex,
    avatarColor: sanitizeAvatarColor(input.avatarColor),
    createdAt: Date.now(),
    role: store.accounts.length === 0 ? 'owner' : 'member',
    mutedUntil: null,
    banned: false,
    customRoleIds: [],
  };
  store.accounts.push(acct);
  writeStaticStore(store);

  const tokenBytes = new Uint8Array(24);
  crypto.getRandomValues(tokenBytes);
  return {
    ok: true,
    session: {
      token: `local_${bytesToHex(tokenBytes)}`,
      user: toPublicOfflineUser(acct, getOfflineOnlineKeys(acct.usernameKey)),
    },
  };
}

export async function offlineLogin(input: {
  username: string;
  password: string;
}): Promise<{ ok: true; session: ChatAuthSession } | { ok: false; error: string }> {
  const userCheck = validateChatUsername(input.username);
  if (!userCheck.ok) return { ok: false, error: userCheck.error };
  if (!input.password) return { ok: false, error: 'Please enter your password.' };

  const store = readStaticStore();
  const acct = store.accounts.find((a) => a.usernameKey === userCheck.key);
  if (!acct) {
    return { ok: false, error: 'Invalid username or password.' };
  }
  const computed = await hashPasswordWebCrypto(input.password, acct.saltHex);
  if (computed !== acct.hashHex) {
    return { ok: false, error: 'Invalid username or password.' };
  }
  if (acct.banned) {
    return { ok: false, error: 'This account has been banned by a moderator.' };
  }

  const tokenBytes = new Uint8Array(24);
  crypto.getRandomValues(tokenBytes);
  return {
    ok: true,
    session: {
      token: `local_${bytesToHex(tokenBytes)}`,
      user: toPublicOfflineUser(acct, getOfflineOnlineKeys(acct.usernameKey)),
    },
  };
}

export function offlineGetState(usernameKey: string): ChatStatePayload | null {
  const store = readStaticStore();
  const key = normalizeUsernameKey(usernameKey);
  const acct = store.accounts.find((a) => a.usernameKey === key);
  if (!acct || acct.banned) return null;

  const onlineKeys = getOfflineOnlineKeys();
  const users: ChatUserPublic[] = store.accounts.map((a) => toPublicOfflineUser(a, onlineKeys));
  const visibleRooms = store.rooms.filter((r) => canAccessRoom(r, key));
  const messagesByRoom: Record<string, ChatMessage[]> = {};
  for (const r of visibleRooms) {
    messagesByRoom[r.id] = [...(store.messagesByRoom[r.id] || [])];
  }
  return {
    user: toPublicOfflineUser(acct, onlineKeys),
    users,
    rooms: visibleRooms,
    messagesByRoom,
    moderation: {
      blockedWords: [],
      slowModeSeconds: 0,
      lockedRoomIds: [...store.moderation.lockedRoomIds],
      autoModLocked: true,
    },
    reports: [],
    modLog: [],
    customRoles: [...store.customRoles],
  };
}

export function offlineCreateChannel(
  usernameKey: string,
  input: { name: string; topic?: string }
): { ok: true; room: ChatRoom } | { ok: false; error: string } {
  const store = readStaticStore();
  const acct = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(usernameKey));
  if (!acct || acct.banned) return { ok: false, error: 'Sign in required.' };
  if (isUserMuted(acct)) {
    return { ok: false, error: 'You are currently muted and cannot create channels.' };
  }
  const nameCheck = validateChatRoomName(input.name);
  if (!nameCheck.ok) return { ok: false, error: nameCheck.error };
  if (store.rooms.some((r) => r.id === nameCheck.slug)) {
    return { ok: false, error: `Channel #${nameCheck.slug} already exists.` };
  }
  if (store.rooms.length >= MAX_CHAT_ROOMS) {
    return { ok: false, error: 'Channel limit reached.' };
  }

  const room: ChatRoom = {
    id: nameCheck.slug,
    name: nameCheck.name,
    topic: String(input.topic || '').trim().slice(0, 120) || `Created by ${acct.username}`,
    type: 'channel',
    members: [],
    createdBy: acct.username,
    createdAt: Date.now(),
  };
  store.rooms = upsertRoomIdempotent(store.rooms, room);
  store.messagesByRoom[room.id] = [];
  writeStaticStore(store);
  return { ok: true, room };
}

export function offlineOpenOrCreateDm(
  usernameKey: string,
  targetUsername: string
): { ok: true; room: ChatRoom } | { ok: false; error: string } {
  const store = readStaticStore();
  const acct = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(usernameKey));
  const target = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(targetUsername));
  if (!acct || acct.banned) return { ok: false, error: 'Sign in required.' };
  if (!target) return { ok: false, error: 'User not found.' };
  if (acct.usernameKey === target.usernameKey) {
    return { ok: false, error: 'Choose another person to start a direct message.' };
  }
  const dmId = buildDmRoomId(acct.usernameKey, target.usernameKey);
  const existing = store.rooms.find((r) => r.id === dmId);
  if (existing) return { ok: true, room: existing };

  const room: ChatRoom = {
    id: dmId,
    name: `${acct.username} & ${target.username}`,
    topic: 'Private direct message',
    type: 'dm',
    members: [acct.usernameKey, target.usernameKey].sort(),
    createdBy: acct.username,
    createdAt: Date.now(),
  };
  store.rooms = upsertRoomIdempotent(store.rooms, room);
  store.messagesByRoom[room.id] = [];
  writeStaticStore(store);
  return { ok: true, room };
}

export function offlineSendMessage(
  usernameKey: string,
  input: { roomId: string; text: string }
): { ok: true; message: ChatMessage } | { ok: false; error: string } {
  const store = readStaticStore();
  const acct = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(usernameKey));
  if (!acct || acct.banned) return { ok: false, error: 'Sign in required.' };
  const now = Date.now();
  if (isUserMuted(acct, now)) {
    return { ok: false, error: 'You are currently muted by a moderator and cannot send messages.' };
  }
  const room = store.rooms.find((r) => r.id === input.roomId);
  if (!room || !canAccessRoom(room, acct.usernameKey)) {
    return { ok: false, error: 'Room not found or access denied.' };
  }
  if (
    room.type === 'channel' &&
    store.moderation.lockedRoomIds.includes(room.id) &&
    !isModeratorRole(acct.role)
  ) {
    return { ok: false, error: `Channel #${room.name} is locked by a moderator.` };
  }
  const recent = (recentSentByUser.get(acct.usernameKey) || []).filter(
    (ts) => now - ts < BUILTIN_AUTO_MOD_BURST_WINDOW_MS
  );
  if (recent.length >= BUILTIN_AUTO_MOD_BURST_LIMIT) {
    return {
      ok: false,
      error: 'Built-in Auto-Mod: you are sending messages too fast. Please wait a moment.',
    };
  }

  const textCheck = validateChatMessageText(input.text);
  if (!textCheck.ok) return { ok: false, error: textCheck.error };

  const autoModCheck = checkBuiltInAutoMod(textCheck.text);
  if (!autoModCheck.ok) {
    return { ok: false, error: autoModCheck.error };
  }

  const message: ChatMessage = {
    id: `local_msg_${now}_${Math.random().toString(36).slice(2, 8)}`,
    roomId: room.id,
    authorUsername: acct.username,
    authorKey: acct.usernameKey,
    authorColor: acct.avatarColor,
    text: textCheck.text,
    createdAt: now,
  };
  store.messagesByRoom[room.id] = upsertMessageIdempotent(
    store.messagesByRoom[room.id] || [],
    message,
    MAX_MESSAGES_PER_ROOM
  );
  recent.push(now);
  recentSentByUser.set(acct.usernameKey, recent);
  writeStaticStore(store);
  return { ok: true, message };
}

export function offlineEditMessage(
  usernameKey: string,
  input: { messageId: string; text: string }
): { ok: true; message: ChatMessage } | { ok: false; error: string } {
  const store = readStaticStore();
  const key = normalizeUsernameKey(usernameKey);
  const acct = store.accounts.find((a) => a.usernameKey === key);
  if (!acct || acct.banned) return { ok: false, error: 'Sign in required.' };
  const now = Date.now();
  if (isUserMuted(acct, now)) {
    return { ok: false, error: 'You are currently muted and cannot edit messages.' };
  }
  const textCheck = validateChatMessageText(input.text);
  if (!textCheck.ok) return { ok: false, error: textCheck.error };
  const autoModCheck = checkBuiltInAutoMod(textCheck.text);
  if (!autoModCheck.ok) {
    return { ok: false, error: autoModCheck.error };
  }

  for (const room of store.rooms) {
    const list = store.messagesByRoom[room.id] || [];
    const found = list.find((m) => m.id === input.messageId);
    if (!found) continue;
    if (!canAccessRoom(room, key)) return { ok: false, error: 'Message not found.' };
    if (!canEditMessage(found, key)) {
      return { ok: false, error: 'You can only edit your own messages.' };
    }
    const updated: ChatMessage = { ...found, text: textCheck.text, editedAt: now };
    store.messagesByRoom[room.id] = updateMessageInList(list, updated);
    writeStaticStore(store);
    return { ok: true, message: updated };
  }
  return { ok: false, error: 'Message not found.' };
}

export function offlineDeleteMessage(
  usernameKey: string,
  messageId: string
): { ok: true; roomId: string } | { ok: false; error: string } {
  const store = readStaticStore();
  const key = normalizeUsernameKey(usernameKey);
  const acct = store.accounts.find((a) => a.usernameKey === key);
  if (!acct || acct.banned) return { ok: false, error: 'Sign in required.' };
  for (const room of store.rooms) {
    const list = store.messagesByRoom[room.id] || [];
    const found = list.find((m) => m.id === messageId);
    if (!found) continue;
    if (!canAccessRoom(room, key)) return { ok: false, error: 'Message not found.' };
    if (!canDeleteMessage(found, room, key, acct.role)) {
      return { ok: false, error: 'You can only delete your own messages.' };
    }
    store.messagesByRoom[room.id] = removeMessageById(list, messageId);
    writeStaticStore(store);
    return { ok: true, roomId: room.id };
  }
  return { ok: false, error: 'Message not found.' };
}

export function offlineSetUserRole(
  actorKey: string,
  targetUsername: string,
  role: 'moderator' | 'member'
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || actor.role !== 'owner') {
    return { ok: false, error: 'Only the workspace owner can manage moderator roles.' };
  }
  const target = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(targetUsername));
  if (!target || target.role === 'owner') return { ok: false, error: 'User not found.' };
  target.role = role;
  writeStaticStore(store);
  return { ok: true };
}

export function offlineSetUserMute(
  actorKey: string,
  targetUsername: string,
  durationMinutes: number | null
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || !isModeratorRole(actor.role)) {
    return { ok: false, error: 'Moderator permission required.' };
  }
  const target = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(targetUsername));
  if (!target || !canModerateTarget(actor.role, target.role, actor.usernameKey, target.usernameKey)) {
    return { ok: false, error: 'You cannot mute this user.' };
  }
  if (durationMinutes === null) {
    target.mutedUntil = null;
  } else if (durationMinutes === 0) {
    target.mutedUntil = 0;
  } else {
    const mins = Math.max(1, Math.min(1440, Math.floor(durationMinutes)));
    target.mutedUntil = Date.now() + mins * 60 * 1000;
  }
  writeStaticStore(store);
  return { ok: true };
}

export function offlineSetUserBan(
  actorKey: string,
  targetUsername: string,
  banned: boolean
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || !isModeratorRole(actor.role)) {
    return { ok: false, error: 'Moderator permission required.' };
  }
  const target = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(targetUsername));
  if (!target || !canModerateTarget(actor.role, target.role, actor.usernameKey, target.usernameKey)) {
    return { ok: false, error: 'You cannot ban this user.' };
  }
  target.banned = banned;
  writeStaticStore(store);
  return { ok: true };
}

export function offlineUpdateModerationSettings(
  actorKey: string,
  patch: Partial<ChatModerationSettings>
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || !isModeratorRole(actor.role)) {
    return { ok: false, error: 'Moderator permission required.' };
  }
  if (patch.blockedWords !== undefined || patch.slowModeSeconds !== undefined) {
    return {
      ok: false,
      error: 'Built-in Auto-Mod is integrated into the app and cannot be edited.',
    };
  }
  if (Array.isArray(patch.lockedRoomIds)) {
    store.moderation.lockedRoomIds = Array.from(new Set(patch.lockedRoomIds));
  }
  writeStaticStore(store);
  return { ok: true };
}

export function offlineClearRoomMessages(
  actorKey: string,
  roomId: string
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || !isModeratorRole(actor.role)) {
    return { ok: false, error: 'Moderator permission required.' };
  }
  const room = store.rooms.find((r) => r.id === roomId && r.type === 'channel');
  if (!room) return { ok: false, error: 'Channel not found.' };
  store.messagesByRoom[room.id] = [];
  writeStaticStore(store);
  return { ok: true };
}

export function offlineSaveCustomRole(
  actorKey: string,
  input: {
    id?: string;
    name: string;
    color: string;
    secondaryColor?: string;
    animation: ChatRoleAnimation;
    icon: ChatRoleIcon;
  },
  passcodeUnlocked = false
): { ok: true; role: ChatCustomRole } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || (!passcodeUnlocked && !canManageCustomRoles(actor.role))) {
    return { ok: false, error: 'Unlock Roles & Effects with the password first.' };
  }
  const check = validateCustomRoleInput(input);
  if (!check.ok) return { ok: false, error: check.error };
  const existingIdx = input.id ? store.customRoles.findIndex((r) => r.id === input.id) : -1;
  const duplicate = store.customRoles.find(
    (r, i) => i !== existingIdx && r.name.toLowerCase() === check.name.toLowerCase()
  );
  if (duplicate) {
    return { ok: false, error: `A role named "${duplicate.name}" already exists.` };
  }
  if (existingIdx < 0 && store.customRoles.length >= MAX_CUSTOM_ROLES) {
    return { ok: false, error: `Maximum of ${MAX_CUSTOM_ROLES} custom roles reached.` };
  }
  const now = Date.now();
  const existing = existingIdx >= 0 ? store.customRoles[existingIdx] : null;
  const saved: ChatCustomRole = {
    id: existing ? existing.id : buildCustomRoleId(check.name),
    name: check.name,
    color: check.color,
    secondaryColor: check.secondaryColor,
    animation: check.animation,
    icon: check.icon,
    createdBy: existing ? existing.createdBy : actor.username,
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) {
    store.customRoles[existingIdx] = saved;
  } else {
    store.customRoles.push(saved);
  }
  writeStaticStore(store);
  return { ok: true, role: saved };
}

export function offlineDeleteCustomRole(
  actorKey: string,
  roleId: string,
  passcodeUnlocked = false
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || (!passcodeUnlocked && !canManageCustomRoles(actor.role))) {
    return { ok: false, error: 'Unlock Roles & Effects with the password first.' };
  }
  store.customRoles = store.customRoles.filter((r) => r.id !== roleId);
  for (const acct of store.accounts) {
    if (Array.isArray(acct.customRoleIds)) {
      acct.customRoleIds = acct.customRoleIds.filter((id) => id !== roleId);
    }
  }
  writeStaticStore(store);
  return { ok: true };
}

export function offlineAssignUserCustomRoles(
  actorKey: string,
  targetUsername: string,
  roleIds: string[],
  passcodeUnlocked = false
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor || (!passcodeUnlocked && !canManageCustomRoles(actor.role))) {
    return { ok: false, error: 'Unlock Roles & Effects with the password first.' };
  }
  const target = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(targetUsername));
  if (!target) return { ok: false, error: 'User not found.' };
  target.customRoleIds = sanitizeCustomRoleIds(roleIds, store.customRoles);
  writeStaticStore(store);
  return { ok: true };
}

export function offlineUpdateAvatarColor(
  actorKey: string,
  avatarColor: string
): { ok: true } | { ok: false; error: string } {
  const store = readStaticStore();
  const actor = store.accounts.find((a) => a.usernameKey === normalizeUsernameKey(actorKey));
  if (!actor) return { ok: false, error: 'Account not found.' };
  actor.avatarColor = sanitizeRoleColor(avatarColor, actor.avatarColor);
  writeStaticStore(store);
  return { ok: true };
}

