/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BUILTIN_AUTO_MOD_BURST_LIMIT,
  BUILTIN_AUTO_MOD_BURST_WINDOW_MS,
  DEFAULT_CHAT_ROOMS,
  DEFAULT_MODERATION_SETTINGS,
  MAX_CUSTOM_ROLES,
  buildCustomRoleId,
  buildDmRoomId,
  canAccessRoom,
  canDeleteMessage,
  canEditMessage,
  canManageCustomRoles,
  canModerateTarget,
  checkBuiltInAutoMod,
  computeOnlineUserKeysFromPresenceMap,
  isModeratorRole,
  isUserMuted,
  normalizeUsernameKey,
  sanitizeAvatarColor,
  sanitizeCustomRoleIds,
  sanitizeOptionalRoleColor,
  sanitizeRoleAnimation,
  sanitizeRoleColor,
  sanitizeRoleIcon,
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
  type ChatUserPublic,
  type ChatUserRole,
  type LocalChatPresenceEntry,
} from './localChatLogic';

const PBKDF2_ITERATIONS = 120_000;
const FIREBASE_PRESENCE_TTL_MS = 18_000;

interface FirebasePresenceDoc extends LocalChatPresenceEntry {
  sessionId: string;
  username: string;
  typingRoomId?: string | null;
  typingUntil?: number | null;
}

const burstSendTimestamps = new Map<string, number[]>();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomHex(byteLen: number): string {
  const bytes = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLen; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

async function hashPasswordPbkdf2(password: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const saltBytes = hexToBytes(saltHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomHex(5)}`;
}

function normalizeAccountDoc(data: Record<string, unknown>, onlineKeys: Set<string>): ChatUserPublic {
  const usernameKey = normalizeUsernameKey(String(data.usernameKey || ''));
  const rawRole = String(data.role || 'member');
  const role: ChatUserRole =
    rawRole === 'owner' || rawRole === 'moderator' ? rawRole : 'member';
  const customRoleIds = Array.isArray(data.customRoleIds)
    ? data.customRoleIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 8)
    : [];
  return {
    username: String(data.username || usernameKey),
    usernameKey,
    avatarColor: sanitizeAvatarColor(String(data.avatarColor || '')),
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
    online: onlineKeys.has(usernameKey),
    role,
    mutedUntil: typeof data.mutedUntil === 'number' ? data.mutedUntil : null,
    banned: Boolean(data.banned),
    customRoleIds,
  };
}

function normalizeCustomRoleDoc(data: Record<string, unknown>): ChatCustomRole {
  return {
    id: String(data.id || ''),
    name: String(data.name || 'Role').slice(0, 24),
    color: sanitizeRoleColor(data.color, '#0078D4'),
    secondaryColor: sanitizeOptionalRoleColor(data.secondaryColor),
    animation: sanitizeRoleAnimation(data.animation),
    icon: sanitizeRoleIcon(data.icon),
    createdBy: String(data.createdBy || 'Owner'),
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : undefined,
  };
}

function normalizeRoomDoc(data: Record<string, unknown>): ChatRoom {
  return {
    id: String(data.id || ''),
    name: String(data.name || ''),
    topic: String(data.topic || ''),
    type: data.type === 'dm' ? 'dm' : 'channel',
    members: Array.isArray(data.members) ? data.members.map(String) : [],
    createdBy: String(data.createdBy || 'system'),
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
  };
}

function normalizeMessageDoc(data: Record<string, unknown>): ChatMessage {
  return {
    id: String(data.id || ''),
    roomId: String(data.roomId || 'general'),
    authorUsername: String(data.authorUsername || ''),
    authorKey: normalizeUsernameKey(String(data.authorKey || '')),
    authorColor: sanitizeAvatarColor(String(data.authorColor || '')),
    text: String(data.text || ''),
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
    editedAt: typeof data.editedAt === 'number' ? data.editedAt : undefined,
  };
}

async function ensureDefaultRoomsSeeded(): Promise<void> {
  try {
    const generalSnap = await getDoc(doc(db, 'chat_rooms', 'general'));
    if (generalSnap.exists()) return;
    await Promise.all(
      DEFAULT_CHAT_ROOMS.map(async (room) => {
        const ref = doc(db, 'chat_rooms', room.id);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            id: room.id,
            name: room.name,
            topic: room.topic,
            type: room.type,
            members: room.members,
            createdBy: room.createdBy,
            createdAt: room.createdAt,
          });
        }
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'chat_rooms');
  }
}

export async function firebaseRegister(input: {
  username: string;
  password: string;
  avatarColor?: string;
}): Promise<{ ok: true; session: ChatAuthSession } | { ok: false; error: string; networkError?: boolean }> {
  const userCheck = validateChatUsername(input.username);
  if (!userCheck.ok) return { ok: false, error: userCheck.error };

  const pwdCheck = validateChatPassword(input.password);
  if (!pwdCheck.ok) return { ok: false, error: pwdCheck.error };

  const key = userCheck.key;
  try {
    const accountRef = doc(db, 'chat_accounts', key);
    const existingSnap = await getDoc(accountRef);
    if (existingSnap.exists()) {
      return { ok: false, error: 'That username is already taken. Sign in or pick another.' };
    }

    const modRef = doc(db, 'chat_meta', 'moderation');
    const modSnap = await getDoc(modRef);
    const isBootstrap = !modSnap.exists();
    const role: ChatUserRole = isBootstrap ? 'owner' : 'member';

    const now = Date.now();
    const saltHex = randomHex(16);
    const hashHex = await hashPasswordPbkdf2(input.password, saltHex);
    const avatarColor = sanitizeAvatarColor(input.avatarColor);

    const accountDoc = {
      username: userCheck.username,
      usernameKey: key,
      avatarColor,
      role,
      mutedUntil: null,
      banned: false,
      customRoleIds: [] as string[],
      createdAt: now,
    };

    const credDoc = {
      usernameKey: key,
      passwordSalt: saltHex,
      passwordHash: hashHex,
      createdAt: now,
    };

    await setDoc(accountRef, accountDoc);
    await setDoc(doc(db, 'chat_credentials', key), credDoc);

    if (isBootstrap) {
      await setDoc(modRef, {
        lockedRoomIds: [],
        updatedAt: now,
      });
    }

    await ensureDefaultRoomsSeeded();

    return {
      ok: true,
      session: {
        token: `fb_${randomHex(16)}`,
        user: {
          ...accountDoc,
          online: true,
        },
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_accounts/${key}`);
    return {
      ok: false,
      error: 'Could not reach cloud chat right now. Please try again.',
      networkError: true,
    };
  }
}

export async function firebaseLogin(input: {
  username: string;
  password: string;
}): Promise<{ ok: true; session: ChatAuthSession } | { ok: false; error: string; networkError?: boolean }> {
  const userCheck = validateChatUsername(input.username);
  if (!userCheck.ok) return { ok: false, error: userCheck.error };

  const pwdCheck = validateChatPassword(input.password);
  if (!pwdCheck.ok) return { ok: false, error: pwdCheck.error };

  const key = userCheck.key;
  try {
    const [accountSnap, credSnap] = await Promise.all([
      getDoc(doc(db, 'chat_accounts', key)),
      getDoc(doc(db, 'chat_credentials', key)),
    ]);

    if (!accountSnap.exists() || !credSnap.exists()) {
      return { ok: false, error: 'Invalid username or password.' };
    }

    const credData = credSnap.data();
    const expectedHash = String(credData.passwordHash || '');
    const saltHex = String(credData.passwordSalt || '');
    if (!expectedHash || !saltHex) {
      return { ok: false, error: 'Invalid username or password.' };
    }

    const actualHash = await hashPasswordPbkdf2(input.password, saltHex);
    if (!constantTimeEqualHex(actualHash, expectedHash)) {
      return { ok: false, error: 'Invalid username or password.' };
    }

    const account = normalizeAccountDoc(accountSnap.data(), new Set([key]));
    if (account.banned) {
      return { ok: false, error: 'This account has been banned by a moderator.' };
    }

    await ensureDefaultRoomsSeeded();

    return {
      ok: true,
      session: {
        token: `fb_${randomHex(16)}`,
        user: account,
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `chat_accounts/${key}`);
    return {
      ok: false,
      error: 'Could not reach cloud chat right now. Please try again.',
      networkError: true,
    };
  }
}

export async function firebaseUpsertPresence(params: {
  sessionId: string;
  usernameKey: string;
  username: string;
  typingRoomId?: string | null;
  typingUntil?: number | null;
}): Promise<void> {
  const key = normalizeUsernameKey(params.usernameKey);
  if (!params.sessionId || !key) return;
  try {
    await setDoc(doc(db, 'chat_presence', params.sessionId), {
      sessionId: params.sessionId,
      usernameKey: key,
      username: params.username,
      lastSeenAt: Date.now(),
      typingRoomId: params.typingRoomId ?? null,
      typingUntil: params.typingUntil ?? null,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chat_presence/${params.sessionId}`);
  }
}

export async function firebaseRemovePresence(sessionId: string): Promise<void> {
  if (!sessionId) return;
  try {
    await deleteDoc(doc(db, 'chat_presence', sessionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chat_presence/${sessionId}`);
  }
}

export interface FirebaseChatSyncCallbacks {
  onState: (payload: {
    users: ChatUserPublic[];
    rooms: ChatRoom[];
    messagesByRoom: Record<string, ChatMessage[]>;
    moderation: ChatModerationSettings;
    typingByRoom: Record<string, Record<string, string>>;
    currentUser: ChatUserPublic | null;
    customRoles: ChatCustomRole[];
  }) => void;
  onConnectionChange: (connected: boolean) => void;
  onBanned: () => void;
}

export function subscribeFirebaseChat(
  currentUserKey: string,
  callbacks: FirebaseChatSyncCallbacks
): Unsubscribe {
  const normalizedSelf = normalizeUsernameKey(currentUserKey);

  let rawAccounts: Record<string, unknown>[] = [];
  let rawRooms: ChatRoom[] = [];
  let rawMessages: ChatMessage[] = [];
  let rawCustomRoles: ChatCustomRole[] = [];
  let presenceDocs: Record<string, FirebasePresenceDoc> = {};
  let lockedRoomIds: string[] = [];
  let connected = false;

  const emitCombined = () => {
    const now = Date.now();
    const onlineKeys = computeOnlineUserKeysFromPresenceMap(
      presenceDocs,
      now,
      FIREBASE_PRESENCE_TTL_MS
    );

    const users = rawAccounts
      .map((a) => normalizeAccountDoc(a, onlineKeys))
      .sort((a, b) => a.username.localeCompare(b.username));

    const selfUser = users.find((u) => u.usernameKey === normalizedSelf) || null;
    if (selfUser?.banned) {
      callbacks.onBanned();
      return;
    }

    const visibleRooms = (rawRooms.length > 0 ? rawRooms : DEFAULT_CHAT_ROOMS)
      .filter((r) => canAccessRoom(r, normalizedSelf))
      .sort((a, b) => a.createdAt - b.createdAt);

    const visibleRoomSet = new Set(visibleRooms.map((r) => r.id));
    const messagesByRoom: Record<string, ChatMessage[]> = {};
    for (const r of visibleRooms) {
      messagesByRoom[r.id] = [];
    }

    const ascMessages = [...rawMessages].sort((a, b) => a.createdAt - b.createdAt);
    for (const m of ascMessages) {
      if (!visibleRoomSet.has(m.roomId)) continue;
      if (!messagesByRoom[m.roomId]) messagesByRoom[m.roomId] = [];
      messagesByRoom[m.roomId].push(m);
    }

    const typingByRoom: Record<string, Record<string, string>> = {};
    for (const p of Object.values(presenceDocs)) {
      if (
        p.usernameKey !== normalizedSelf &&
        p.typingRoomId &&
        typeof p.typingUntil === 'number' &&
        p.typingUntil > now &&
        now - p.lastSeenAt <= FIREBASE_PRESENCE_TTL_MS
      ) {
        if (!typingByRoom[p.typingRoomId]) typingByRoom[p.typingRoomId] = {};
        typingByRoom[p.typingRoomId][p.usernameKey] = p.username;
      }
    }

    const customRoles = [...rawCustomRoles].sort((a, b) => a.createdAt - b.createdAt);

    callbacks.onState({
      users,
      rooms: visibleRooms,
      messagesByRoom,
      moderation: {
        ...DEFAULT_MODERATION_SETTINGS,
        lockedRoomIds,
        autoModLocked: true,
      },
      typingByRoom,
      currentUser: selfUser,
      customRoles,
    });
  };

  const markConnected = () => {
    if (!connected) {
      connected = true;
      callbacks.onConnectionChange(true);
    }
  };

  const unsubAccounts = onSnapshot(
    query(collection(db, 'chat_accounts'), limit(300)),
    (snap) => {
      markConnected();
      rawAccounts = snap.docs.map((d) => d.data() as Record<string, unknown>);
      emitCombined();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'chat_accounts');
      callbacks.onConnectionChange(false);
    }
  );

  const unsubRooms = onSnapshot(
    query(collection(db, 'chat_rooms'), limit(100)),
    (snap) => {
      markConnected();
      rawRooms = snap.docs.map((d) => normalizeRoomDoc(d.data() as Record<string, unknown>));
      emitCombined();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'chat_rooms');
    }
  );

  const unsubMessages = onSnapshot(
    query(collection(db, 'chat_messages'), orderBy('createdAt', 'desc'), limit(400)),
    (snap) => {
      markConnected();
      rawMessages = snap.docs.map((d) => normalizeMessageDoc(d.data() as Record<string, unknown>));
      emitCombined();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'chat_messages');
    }
  );

  const unsubPresence = onSnapshot(
    query(collection(db, 'chat_presence'), limit(200)),
    (snap) => {
      markConnected();
      const next: Record<string, FirebasePresenceDoc> = {};
      for (const d of snap.docs) {
        const data = d.data();
        if (typeof data.usernameKey === 'string' && typeof data.lastSeenAt === 'number') {
          next[d.id] = {
            sessionId: d.id,
            usernameKey: normalizeUsernameKey(data.usernameKey),
            username: String(data.username || data.usernameKey),
            lastSeenAt: data.lastSeenAt,
            typingRoomId: typeof data.typingRoomId === 'string' ? data.typingRoomId : null,
            typingUntil: typeof data.typingUntil === 'number' ? data.typingUntil : null,
          };
        }
      }
      presenceDocs = next;
      emitCombined();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'chat_presence');
    }
  );

  const unsubMod = onSnapshot(
    doc(db, 'chat_meta', 'moderation'),
    (snap) => {
      markConnected();
      if (snap.exists()) {
        const data = snap.data();
        lockedRoomIds = Array.isArray(data.lockedRoomIds) ? data.lockedRoomIds.map(String) : [];
      } else {
        lockedRoomIds = [];
      }
      emitCombined();
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, 'chat_meta/moderation');
    }
  );

  const unsubRoles = onSnapshot(
    query(collection(db, 'chat_roles'), limit(50)),
    (snap) => {
      markConnected();
      rawCustomRoles = snap.docs
        .map((d) => normalizeCustomRoleDoc(d.data() as Record<string, unknown>))
        .filter((r) => Boolean(r.id));
      emitCombined();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'chat_roles');
    }
  );

  // Re-evaluate presence TTL every 4s so abruptly closed remote tabs transition to Offline promptly
  const sweepTimer = window.setInterval(() => {
    emitCombined();
  }, 4000);

  return () => {
    window.clearInterval(sweepTimer);
    unsubAccounts();
    unsubRooms();
    unsubMessages();
    unsubPresence();
    unsubMod();
    unsubRoles();
  };
}

export async function firebaseSendMessage(
  actor: ChatUserPublic,
  room: ChatRoom,
  moderation: ChatModerationSettings,
  rawText: string
): Promise<{ ok: true; message: ChatMessage } | { ok: false; error: string }> {
  if (actor.banned) {
    return { ok: false, error: 'Your account is banned.' };
  }
  if (isUserMuted(actor)) {
    return { ok: false, error: 'You are currently muted by a moderator.' };
  }
  if (!canAccessRoom(room, actor.usernameKey)) {
    return { ok: false, error: 'You do not have access to this room.' };
  }
  if (
    room.type === 'channel' &&
    moderation.lockedRoomIds.includes(room.id) &&
    !isModeratorRole(actor.role)
  ) {
    return { ok: false, error: 'This channel is currently locked by a moderator.' };
  }

  const check = validateChatMessageText(rawText);
  if (!check.ok) return { ok: false, error: check.error };

  // Built-in immutable Auto-Mod safety filter
  const autoModCheck = checkBuiltInAutoMod(check.text);
  if (!autoModCheck.ok) {
    return { ok: false, error: autoModCheck.error };
  }

  // Built-in burst spam protection
  const now = Date.now();
  const prevTimes = (burstSendTimestamps.get(actor.usernameKey) || []).filter(
    (t) => now - t < BUILTIN_AUTO_MOD_BURST_WINDOW_MS
  );
  if (prevTimes.length >= BUILTIN_AUTO_MOD_BURST_LIMIT) {
    return { ok: false, error: 'Slow down — built-in Auto-Mod detected rapid message spam.' };
  }
  prevTimes.push(now);
  burstSendTimestamps.set(actor.usernameKey, prevTimes);

  const id = createId('msg');
  const message: ChatMessage = {
    id,
    roomId: room.id,
    authorUsername: actor.username,
    authorKey: actor.usernameKey,
    authorColor: actor.avatarColor,
    text: check.text,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'chat_messages', id), {
      ...message,
      editedAt: null,
    });
    return { ok: true, message };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_messages/${id}`);
    return { ok: false, error: 'Could not send message. Please try again.' };
  }
}

export async function firebaseEditMessage(
  actor: ChatUserPublic,
  message: ChatMessage,
  rawText: string
): Promise<{ ok: true; message: ChatMessage } | { ok: false; error: string }> {
  if (actor.banned) return { ok: false, error: 'Your account is banned.' };
  if (isUserMuted(actor)) return { ok: false, error: 'You are currently muted.' };
  if (!canEditMessage(message, actor.usernameKey)) {
    return { ok: false, error: 'You can only edit your own messages.' };
  }
  const check = validateChatMessageText(rawText);
  if (!check.ok) return { ok: false, error: check.error };

  const autoModCheck = checkBuiltInAutoMod(check.text);
  if (!autoModCheck.ok) return { ok: false, error: autoModCheck.error };

  const editedAt = Math.max(Date.now(), message.createdAt);
  try {
    await updateDoc(doc(db, 'chat_messages', message.id), {
      text: check.text,
      editedAt,
    });
    return { ok: true, message: { ...message, text: check.text, editedAt } };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_messages/${message.id}`);
    return { ok: false, error: 'Could not save edit. Please try again.' };
  }
}

export async function firebaseDeleteMessage(
  actor: ChatUserPublic,
  room: ChatRoom,
  message: ChatMessage
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!canDeleteMessage(message, room, actor.usernameKey, actor.role)) {
    return { ok: false, error: 'You do not have permission to delete this message.' };
  }
  try {
    await deleteDoc(doc(db, 'chat_messages', message.id));
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chat_messages/${message.id}`);
    return { ok: false, error: 'Could not delete message.' };
  }
}

export async function firebaseCreateChannel(
  actor: ChatUserPublic,
  input: { name: string; topic?: string }
): Promise<{ ok: true; room: ChatRoom } | { ok: false; error: string }> {
  if (actor.banned || isUserMuted(actor)) {
    return { ok: false, error: 'You cannot create channels right now.' };
  }
  const check = validateChatRoomName(input.name);
  if (!check.ok) return { ok: false, error: check.error };

  const roomRef = doc(db, 'chat_rooms', check.slug);
  try {
    const existing = await getDoc(roomRef);
    if (existing.exists()) {
      return { ok: false, error: `Channel #${check.name} already exists.` };
    }
    const room: ChatRoom = {
      id: check.slug,
      name: check.name,
      topic: String(input.topic || '').trim().slice(0, 120),
      type: 'channel',
      members: [],
      createdBy: actor.username,
      createdAt: Date.now(),
    };
    await setDoc(roomRef, room);
    return { ok: true, room };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_rooms/${check.slug}`);
    return { ok: false, error: 'Could not create channel.' };
  }
}

export async function firebaseOpenOrCreateDm(
  actor: ChatUserPublic,
  targetUser: ChatUserPublic
): Promise<{ ok: true; room: ChatRoom } | { ok: false; error: string }> {
  if (actor.usernameKey === targetUser.usernameKey) {
    return { ok: false, error: 'Cannot start a direct message with yourself.' };
  }
  const dmId = buildDmRoomId(actor.usernameKey, targetUser.usernameKey);
  const roomRef = doc(db, 'chat_rooms', dmId);
  try {
    const snap = await getDoc(roomRef);
    if (snap.exists()) {
      return { ok: true, room: normalizeRoomDoc(snap.data() as Record<string, unknown>) };
    }
    const members = [actor.usernameKey, targetUser.usernameKey].sort();
    const room: ChatRoom = {
      id: dmId,
      name: `${actor.username} & ${targetUser.username}`,
      topic: 'Direct message',
      type: 'dm',
      members,
      createdBy: actor.username,
      createdAt: Date.now(),
    };
    await setDoc(roomRef, room);
    return { ok: true, room };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_rooms/${dmId}`);
    return { ok: false, error: 'Could not open direct message.' };
  }
}

export async function firebaseSetUserRole(
  actor: ChatUserPublic,
  target: ChatUserPublic,
  role: 'moderator' | 'member'
): Promise<boolean> {
  if (!canModerateTarget(actor.role, target.role, actor.usernameKey, target.usernameKey)) {
    return false;
  }
  try {
    await updateDoc(doc(db, 'chat_accounts', target.usernameKey), { role });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_accounts/${target.usernameKey}`);
    return false;
  }
}

export async function firebaseSetUserMute(
  actor: ChatUserPublic,
  target: ChatUserPublic,
  durationMinutes: number | null
): Promise<boolean> {
  if (!canModerateTarget(actor.role, target.role, actor.usernameKey, target.usernameKey)) {
    return false;
  }
  const mutedUntil =
    durationMinutes === null
      ? null
      : durationMinutes === 0
      ? 0
      : Date.now() + Math.max(1, durationMinutes) * 60_000;
  try {
    await updateDoc(doc(db, 'chat_accounts', target.usernameKey), { mutedUntil });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_accounts/${target.usernameKey}`);
    return false;
  }
}

export async function firebaseSetUserBan(
  actor: ChatUserPublic,
  target: ChatUserPublic,
  banned: boolean
): Promise<boolean> {
  if (!canModerateTarget(actor.role, target.role, actor.usernameKey, target.usernameKey)) {
    return false;
  }
  try {
    await updateDoc(doc(db, 'chat_accounts', target.usernameKey), { banned });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_accounts/${target.usernameKey}`);
    return false;
  }
}

export async function firebaseUpdateModerationLocks(
  actor: ChatUserPublic,
  lockedRoomIds: string[]
): Promise<boolean> {
  if (!isModeratorRole(actor.role)) return false;
  try {
    await setDoc(doc(db, 'chat_meta', 'moderation'), {
      lockedRoomIds: Array.from(new Set(lockedRoomIds)).slice(0, 60),
      updatedAt: Date.now(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'chat_meta/moderation');
    return false;
  }
}

export async function firebaseClearRoomMessages(
  actor: ChatUserPublic,
  room: ChatRoom
): Promise<boolean> {
  if (!isModeratorRole(actor.role) || room.type !== 'channel') return false;
  try {
    const snap = await getDocs(
      query(collection(db, 'chat_messages'), where('roomId', '==', room.id), limit(450))
    );
    if (snap.empty) return true;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'chat_messages');
    return false;
  }
}

export async function firebaseSaveCustomRole(
  actor: ChatUserPublic,
  input: {
    id?: string;
    name: string;
    color: string;
    secondaryColor?: string;
    animation: ChatRoleAnimation;
    icon: ChatRoleIcon;
  },
  existingRoles: ChatCustomRole[],
  passcodeUnlocked = false
): Promise<{ ok: true; role: ChatCustomRole } | { ok: false; error: string }> {
  if (!passcodeUnlocked && !canManageCustomRoles(actor.role)) {
    return { ok: false, error: 'Unlock Roles & Effects with the password first.' };
  }
  const check = validateCustomRoleInput(input);
  if (!check.ok) return { ok: false, error: check.error };

  const existing = input.id ? existingRoles.find((r) => r.id === input.id) : undefined;
  if (!existing && existingRoles.length >= MAX_CUSTOM_ROLES) {
    return { ok: false, error: `You can create up to ${MAX_CUSTOM_ROLES} custom roles.` };
  }

  const now = Date.now();
  const roleId = existing ? existing.id : buildCustomRoleId(check.name);
  const role: ChatCustomRole = {
    id: roleId,
    name: check.name,
    color: check.color,
    secondaryColor: check.secondaryColor,
    animation: check.animation,
    icon: check.icon,
    createdBy: existing ? existing.createdBy : actor.username,
    createdAt: existing ? existing.createdAt : now,
    updatedAt: existing ? Math.max(now, existing.createdAt) : now,
  };

  try {
    await setDoc(doc(db, 'chat_roles', roleId), {
      id: role.id,
      name: role.name,
      color: role.color,
      secondaryColor: role.secondaryColor ?? null,
      animation: role.animation,
      icon: role.icon,
      createdBy: role.createdBy,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt ?? now,
    });
    return { ok: true, role };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chat_roles/${roleId}`);
    return { ok: false, error: 'Could not save role. Please try again.' };
  }
}

export async function firebaseDeleteCustomRole(
  actor: ChatUserPublic,
  roleId: string,
  users: ChatUserPublic[],
  passcodeUnlocked = false
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!passcodeUnlocked && !canManageCustomRoles(actor.role)) {
    return { ok: false, error: 'Unlock Roles & Effects with the password first.' };
  }
  const cleanId = String(roleId || '').trim();
  if (!cleanId) return { ok: false, error: 'Role ID required.' };

  try {
    await deleteDoc(doc(db, 'chat_roles', cleanId));
    // Clean up deleted role ID from any members holding it
    const affected = users.filter((u) => (u.customRoleIds || []).includes(cleanId));
    if (affected.length > 0) {
      await Promise.all(
        affected.map((u) =>
          updateDoc(doc(db, 'chat_accounts', u.usernameKey), {
            customRoleIds: (u.customRoleIds || []).filter((id) => id !== cleanId),
          })
        )
      );
    }
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chat_roles/${cleanId}`);
    return { ok: false, error: 'Could not delete role.' };
  }
}

export async function firebaseAssignUserCustomRoles(
  actor: ChatUserPublic,
  target: ChatUserPublic,
  roleIds: string[],
  availableRoles: ChatCustomRole[],
  passcodeUnlocked = false
): Promise<{ ok: true; customRoleIds: string[] } | { ok: false; error: string }> {
  if (!passcodeUnlocked && !canManageCustomRoles(actor.role)) {
    return { ok: false, error: 'Unlock Roles & Effects with the password first.' };
  }
  const nextIds = sanitizeCustomRoleIds(roleIds, availableRoles);
  try {
    await updateDoc(doc(db, 'chat_accounts', target.usernameKey), {
      customRoleIds: nextIds,
    });
    return { ok: true, customRoleIds: nextIds };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_accounts/${target.usernameKey}`);
    return { ok: false, error: 'Could not update member roles.' };
  }
}

export async function firebaseUpdateAvatarColor(
  actor: ChatUserPublic,
  color: string
): Promise<{ ok: true; avatarColor: string } | { ok: false; error: string }> {
  const cleanColor = sanitizeRoleColor(color, actor.avatarColor);
  try {
    await updateDoc(doc(db, 'chat_accounts', actor.usernameKey), {
      avatarColor: cleanColor,
    });
    return { ok: true, avatarColor: cleanColor };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `chat_accounts/${actor.usernameKey}`);
    return { ok: false, error: 'Could not update avatar color.' };
  }
}

