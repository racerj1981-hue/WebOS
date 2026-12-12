/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import { WebSocketServer, WebSocket } from 'ws';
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
  DEFAULT_CHAT_ROOMS,
  DEFAULT_MODERATION_SETTINGS,
  isModeratorRole,
  isUserMuted,
  MAX_CHAT_ROOMS,
  MAX_CUSTOM_ROLES,
  MAX_MESSAGES_PER_ROOM,
  ROLES_STUDIO_PASSCODE_SALT,
  ROLES_STUDIO_PASSCODE_SCRYPT,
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
  type ChatWsClientEvent,
  type ChatWsServerEvent,
} from './localChatLogic';

interface StoredChatAccount {
  username: string;
  usernameKey: string;
  salt: string;
  passwordHash: string;
  avatarColor: string;
  createdAt: number;
  role: ChatUserRole;
  mutedUntil: number | null;
  banned: boolean;
  customRoleIds?: string[];
}

interface PersistedChatStore {
  accounts: StoredChatAccount[];
  rooms: ChatRoom[];
  messagesByRoom: Record<string, ChatMessage[]>;
  moderation?: ChatModerationSettings;
  customRoles?: ChatCustomRole[];
}

interface ActiveSession {
  token: string;
  usernameKey: string;
  createdAt: number;
  expiresAt: number;
}

interface AuthedSocketMeta {
  ws: WebSocket;
  usernameKey: string;
  username: string;
  token: string;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const ROLES_UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;
const ROLES_UNLOCK_WINDOW_MS = 60 * 1000;
const MAX_ROLES_UNLOCK_FAILURES = 8;
const LOGIN_WINDOW_MS = 2 * 60 * 1000;
const MAX_LOGIN_FAILURES = 8;
const MAX_ACCOUNTS = 200;

function verifyRolesStudioPasscodeServer(password: string): boolean {
  if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
    return false;
  }
  try {
    const envOverride = (process.env.LOCAL_CHAT_ROLES_PASSWORD || '').trim();
    const computed = crypto.scryptSync(password, ROLES_STUDIO_PASSCODE_SALT, 32);
    const expected = envOverride
      ? crypto.scryptSync(envOverride, ROLES_STUDIO_PASSCODE_SALT, 32)
      : Buffer.from(ROLES_STUDIO_PASSCODE_SCRYPT, 'hex');
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPasswordScrypt(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const computed = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

export interface LocalChatService {
  register(input: {
    username: string;
    password: string;
    avatarColor?: string;
  }): { ok: true; session: ChatAuthSession } | { ok: false; status: number; error: string };
  login(input: {
    username: string;
    password: string;
  }): { ok: true; session: ChatAuthSession } | { ok: false; status: number; error: string };
  logout(token: string): void;
  verifyToken(token: string): StoredChatAccount | null;
  getStateForUser(usernameKey: string): ChatStatePayload | null;
  createChannel(
    usernameKey: string,
    input: { name: string; topic?: string }
  ): { ok: true; room: ChatRoom } | { ok: false; status: number; error: string };
  openOrCreateDm(
    usernameKey: string,
    targetUsername: string
  ): { ok: true; room: ChatRoom } | { ok: false; status: number; error: string };
  sendMessage(
    usernameKey: string,
    input: { roomId: string; text: string }
  ): { ok: true; message: ChatMessage; room: ChatRoom } | { ok: false; status: number; error: string };
  editMessage(
    usernameKey: string,
    input: { messageId: string; text: string }
  ): { ok: true; message: ChatMessage; room: ChatRoom } | { ok: false; status: number; error: string };
  deleteMessage(
    usernameKey: string,
    messageId: string
  ): { ok: true; roomId: string; messageId: string; room: ChatRoom } | { ok: false; status: number; error: string };
  setUserRole(
    actorKey: string,
    targetUsername: string,
    role: 'moderator' | 'member'
  ): { ok: true; user: ChatUserPublic } | { ok: false; status: number; error: string };
  setUserMute(
    actorKey: string,
    targetUsername: string,
    durationMinutes: number | null
  ): { ok: true; user: ChatUserPublic } | { ok: false; status: number; error: string };
  setUserBan(
    actorKey: string,
    targetUsername: string,
    banned: boolean
  ): { ok: true; user: ChatUserPublic } | { ok: false; status: number; error: string };
  updateModerationSettings(
    actorKey: string,
    patch: Partial<ChatModerationSettings>
  ): { ok: true; moderation: ChatModerationSettings } | { ok: false; status: number; error: string };
  clearRoomMessages(
    actorKey: string,
    roomId: string
  ): { ok: true; roomId: string } | { ok: false; status: number; error: string };
  unlockRolesStudio(
    password: string,
    rateLimitKey: string,
    actorKey?: string | null
  ): { ok: true; unlockToken: string } | { ok: false; status: number; error: string };
  isRolesUnlockTokenValid(token: string | null | undefined, actorKey?: string | null): boolean;
  revokeRolesUnlockToken(token: string | null | undefined): void;
  saveCustomRole(
    actorKey: string,
    input: {
      id?: string;
      name: string;
      color: string;
      secondaryColor?: string;
      animation: ChatRoleAnimation;
      icon: ChatRoleIcon;
    },
    options?: { passcodeUnlocked?: boolean }
  ): { ok: true; role: ChatCustomRole; customRoles: ChatCustomRole[] } | { ok: false; status: number; error: string };
  deleteCustomRole(
    actorKey: string,
    roleId: string,
    options?: { passcodeUnlocked?: boolean }
  ): { ok: true; customRoles: ChatCustomRole[] } | { ok: false; status: number; error: string };
  assignUserCustomRoles(
    actorKey: string,
    targetUsername: string,
    roleIds: string[],
    options?: { passcodeUnlocked?: boolean }
  ): { ok: true; user: ChatUserPublic } | { ok: false; status: number; error: string };
  updateAvatarColor(
    actorKey: string,
    avatarColor: string
  ): { ok: true; user: ChatUserPublic } | { ok: false; status: number; error: string };
  mountExpressRoutes(app: Express): void;
  handleWebSocketUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void;
}

export function createLocalChatService(options?: { persistPath?: string | null }): LocalChatService {
  const persistPath =
    options?.persistPath === undefined
      ? path.resolve(process.cwd(), '.local-chat-data', 'chat-store.json')
      : options.persistPath;

  const accounts = new Map<string, StoredChatAccount>();
  let rooms: ChatRoom[] = DEFAULT_CHAT_ROOMS.map((r) => ({ ...r, members: [...r.members] }));
  const messagesByRoom = new Map<string, ChatMessage[]>();
  let customRoles: ChatCustomRole[] = [];
  let moderation: ChatModerationSettings = {
    blockedWords: [],
    slowModeSeconds: 0,
    lockedRoomIds: [...DEFAULT_MODERATION_SETTINGS.lockedRoomIds],
    autoModLocked: true,
  };

  const sessions = new Map<string, ActiveSession>();
  const loginFailures = new Map<string, { count: number; resetAt: number }>();
  const rolesUnlockTokens = new Map<string, { actorKey: string | null; expiresAt: number }>();
  const rolesUnlockFailures = new Map<string, { count: number; resetAt: number }>();
  const recentMessageTimestampsByUser = new Map<string, number[]>();
  const authedSockets = new Set<AuthedSocketMeta>();

  for (const room of rooms) {
    messagesByRoom.set(room.id, []);
  }

  // Hydrate persisted local store safely
  if (persistPath) {
    try {
      if (fs.existsSync(persistPath)) {
        const raw = fs.readFileSync(persistPath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedChatStore>;
        if (Array.isArray(parsed.accounts)) {
          for (const acct of parsed.accounts) {
            if (
              acct &&
              typeof acct.username === 'string' &&
              typeof acct.usernameKey === 'string' &&
              typeof acct.salt === 'string' &&
              typeof acct.passwordHash === 'string'
            ) {
              const role: ChatUserRole =
                acct.role === 'owner' || acct.role === 'moderator' ? acct.role : 'member';
              const mutedUntil =
                typeof acct.mutedUntil === 'number' && Number.isFinite(acct.mutedUntil)
                  ? acct.mutedUntil
                  : null;
              accounts.set(acct.usernameKey, {
                username: acct.username,
                usernameKey: acct.usernameKey,
                salt: acct.salt,
                passwordHash: acct.passwordHash,
                avatarColor: sanitizeRoleColor(acct.avatarColor, sanitizeAvatarColor(acct.avatarColor)),
                createdAt: typeof acct.createdAt === 'number' ? acct.createdAt : Date.now(),
                role,
                mutedUntil,
                banned: Boolean(acct.banned),
                customRoleIds: Array.isArray(acct.customRoleIds)
                  ? acct.customRoleIds.filter((id): id is string => typeof id === 'string').slice(0, 8)
                  : [],
              });
            }
          }
          // Migrate legacy stores without an owner so the earliest account gets owner role
          if (accounts.size > 0 && !Array.from(accounts.values()).some((a) => a.role === 'owner')) {
            const earliest = Array.from(accounts.values()).sort((a, b) => a.createdAt - b.createdAt)[0];
            if (earliest) earliest.role = 'owner';
          }
        }
        if (Array.isArray(parsed.rooms)) {
          for (const room of parsed.rooms) {
            if (room && typeof room.id === 'string' && typeof room.name === 'string') {
              rooms = upsertRoomIdempotent(rooms, {
                id: room.id,
                name: room.name,
                topic: typeof room.topic === 'string' ? room.topic : '',
                type: room.type === 'dm' ? 'dm' : 'channel',
                members: Array.isArray(room.members) ? room.members.map(normalizeUsernameKey) : [],
                createdBy: typeof room.createdBy === 'string' ? room.createdBy : 'system',
                createdAt: typeof room.createdAt === 'number' ? room.createdAt : Date.now(),
              });
              if (!messagesByRoom.has(room.id)) {
                messagesByRoom.set(room.id, []);
              }
            }
          }
        }
        if (parsed.messagesByRoom && typeof parsed.messagesByRoom === 'object') {
          for (const [roomId, msgs] of Object.entries(parsed.messagesByRoom)) {
            if (!Array.isArray(msgs)) continue;
            const validMsgs = msgs
              .filter(
                (m) =>
                  m &&
                  typeof m.id === 'string' &&
                  typeof m.text === 'string' &&
                  typeof m.authorUsername === 'string'
              )
              .slice(-MAX_MESSAGES_PER_ROOM);
            messagesByRoom.set(roomId, validMsgs);
          }
        }
        if (parsed.moderation && typeof parsed.moderation === 'object') {
          moderation = {
            blockedWords: [],
            slowModeSeconds: 0,
            lockedRoomIds: Array.isArray(parsed.moderation.lockedRoomIds)
              ? parsed.moderation.lockedRoomIds.filter((id): id is string => typeof id === 'string')
              : [],
            autoModLocked: true,
          };
        }
        if (Array.isArray(parsed.customRoles)) {
          customRoles = parsed.customRoles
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
            }));
        }
      }
    } catch {
      // Fall back cleanly to fresh defaults if local file is unreadable
    }
  }

  const persistStore = () => {
    if (!persistPath) return;
    try {
      const dir = path.dirname(persistPath);
      fs.mkdirSync(dir, { recursive: true });
      const payload: PersistedChatStore = {
        accounts: Array.from(accounts.values()),
        rooms,
        messagesByRoom: Object.fromEntries(messagesByRoom.entries()),
        moderation: {
          blockedWords: [],
          slowModeSeconds: 0,
          lockedRoomIds: [...moderation.lockedRoomIds],
          autoModLocked: true,
        },
        customRoles: [...customRoles],
      };
      const tmpPath = `${persistPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf-8', mode: 0o600 });
      fs.renameSync(tmpPath, persistPath);
    } catch {
      // Ignore write failures on read-only filesystems
    }
  };

  const getOnlineKeys = (): Set<string> => {
    const set = new Set<string>();
    for (const meta of authedSockets) {
      if (meta.ws.readyState === WebSocket.OPEN) {
        set.add(meta.usernameKey);
      }
    }
    return set;
  };

  const toPublicUser = (acct: StoredChatAccount, onlineSet: Set<string>): ChatUserPublic => {
    // Clear expired temporary mutes cleanly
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
      online: onlineSet.has(acct.usernameKey),
      role: acct.role,
      mutedUntil,
      banned: acct.banned,
      customRoleIds: sanitizeCustomRoleIds(acct.customRoleIds || [], customRoles),
    };
  };

  const listPublicUsers = (): ChatUserPublic[] => {
    const onlineSet = getOnlineKeys();
    return Array.from(accounts.values())
      .map((a) => toPublicUser(a, onlineSet))
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return a.username.localeCompare(b.username);
      });
  };

  const sendEvent = (ws: WebSocket, event: ChatWsServerEvent) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(event));
    } catch {}
  };

  const broadcastPresence = () => {
    const users = listPublicUsers();
    const payload: ChatWsServerEvent = { type: 'presence:update', users };
    for (const meta of authedSockets) {
      sendEvent(meta.ws, payload);
    }
  };

  const broadcastRolesUpdate = () => {
    const users = listPublicUsers();
    const payload: ChatWsServerEvent = {
      type: 'roles:update',
      customRoles: [...customRoles],
      users,
    };
    for (const meta of authedSockets) {
      sendEvent(meta.ws, payload);
    }
  };

  const broadcastModerationUpdate = () => {
    const payload: ChatWsServerEvent = {
      type: 'moderation:update',
      moderation: {
        blockedWords: [],
        slowModeSeconds: 0,
        lockedRoomIds: [...moderation.lockedRoomIds],
        autoModLocked: true,
      },
      reports: [],
      modLog: [],
    };
    for (const meta of authedSockets) {
      sendEvent(meta.ws, payload);
    }
  };

  const broadcastToRoom = (room: ChatRoom, event: ChatWsServerEvent, excludeWs?: WebSocket) => {
    for (const meta of authedSockets) {
      if (excludeWs && meta.ws === excludeWs) continue;
      if (canAccessRoom(room, meta.usernameKey)) {
        sendEvent(meta.ws, event);
      }
    }
  };

  const kickUserSessions = (usernameKey: string, reason: string) => {
    const key = normalizeUsernameKey(usernameKey);
    for (const [token, sess] of Array.from(sessions.entries())) {
      if (sess.usernameKey === key) {
        sessions.delete(token);
      }
    }
    for (const meta of Array.from(authedSockets)) {
      if (meta.usernameKey === key) {
        sendEvent(meta.ws, { type: 'user:kicked', reason });
        authedSockets.delete(meta);
        try {
          meta.ws.close(4003, reason);
        } catch {}
      }
    }
  };

  const issueSession = (acct: StoredChatAccount): ChatAuthSession => {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    sessions.set(token, {
      token,
      usernameKey: acct.usernameKey,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    });
    return {
      token,
      user: toPublicUser(acct, getOnlineKeys()),
    };
  };

  const verifyToken = (token: string): StoredChatAccount | null => {
    const clean = String(token || '').trim();
    if (!clean) return null;
    const sess = sessions.get(clean);
    if (!sess) return null;
    if (Date.now() > sess.expiresAt) {
      sessions.delete(clean);
      return null;
    }
    const acct = accounts.get(sess.usernameKey) || null;
    if (!acct || acct.banned) {
      sessions.delete(clean);
      return null;
    }
    return acct;
  };

  const extractBearerToken = (req: Request): string => {
    const header = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const match = header.match(/^Bearer\s+([A-Za-z0-9_-]{16,256})$/i);
    return match ? match[1] : '';
  };

  const getStateForUser = (usernameKey: string): ChatStatePayload | null => {
    const acct = accounts.get(normalizeUsernameKey(usernameKey));
    if (!acct || acct.banned) return null;
    const onlineSet = getOnlineKeys();
    const visibleRooms = rooms.filter((r) => canAccessRoom(r, acct.usernameKey));
    const visibleMessages: Record<string, ChatMessage[]> = {};
    for (const room of visibleRooms) {
      visibleMessages[room.id] = [...(messagesByRoom.get(room.id) || [])];
    }
    return {
      user: toPublicUser(acct, onlineSet),
      users: listPublicUsers(),
      rooms: visibleRooms,
      messagesByRoom: visibleMessages,
      moderation: {
        blockedWords: [],
        slowModeSeconds: 0,
        lockedRoomIds: [...moderation.lockedRoomIds],
        autoModLocked: true,
      },
      reports: [],
      modLog: [],
      customRoles: [...customRoles],
    };
  };

  const register: LocalChatService['register'] = (input) => {
    const userCheck = validateChatUsername(input?.username);
    if (!userCheck.ok) {
      return { ok: false, status: 400, error: userCheck.error };
    }
    const pwdCheck = validateChatPassword(input?.password);
    if (!pwdCheck.ok) {
      return { ok: false, status: 400, error: pwdCheck.error };
    }
    if (accounts.has(userCheck.key)) {
      return {
        ok: false,
        status: 409,
        error: 'That username is already taken. Sign in or pick a different username.',
      };
    }
    if (accounts.size >= MAX_ACCOUNTS) {
      return { ok: false, status: 400, error: 'Maximum number of local chat accounts reached.' };
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPasswordScrypt(input.password, salt);
    // First local account becomes the workspace Owner with full moderation access
    const role: ChatUserRole = accounts.size === 0 ? 'owner' : 'member';
    const acct: StoredChatAccount = {
      username: userCheck.username,
      usernameKey: userCheck.key,
      salt,
      passwordHash,
      avatarColor: sanitizeAvatarColor(input.avatarColor),
      createdAt: Date.now(),
      role,
      mutedUntil: null,
      banned: false,
      customRoleIds: [],
    };
    accounts.set(acct.usernameKey, acct);
    persistStore();
    broadcastPresence();

    return { ok: true, session: issueSession(acct) };
  };

  const login: LocalChatService['login'] = (input) => {
    const userCheck = validateChatUsername(input?.username);
    if (!userCheck.ok) {
      return { ok: false, status: 400, error: userCheck.error };
    }
    const pwd = String(input?.password || '');
    if (!pwd) {
      return { ok: false, status: 400, error: 'Please enter your password.' };
    }

    const now = Date.now();
    const failureState = loginFailures.get(userCheck.key);
    if (failureState && failureState.resetAt > now && failureState.count >= MAX_LOGIN_FAILURES) {
      return {
        ok: false,
        status: 429,
        error: 'Too many failed sign-in attempts. Please wait a moment and try again.',
      };
    }

    const acct = accounts.get(userCheck.key);
    if (!acct || !verifyPasswordScrypt(pwd, acct.salt, acct.passwordHash)) {
      const nextCount =
        failureState && failureState.resetAt > now ? failureState.count + 1 : 1;
      loginFailures.set(userCheck.key, { count: nextCount, resetAt: now + LOGIN_WINDOW_MS });
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }

    if (acct.banned) {
      return {
        ok: false,
        status: 403,
        error: 'This account has been banned by a moderator.',
      };
    }

    loginFailures.delete(userCheck.key);
    return { ok: true, session: issueSession(acct) };
  };

  const logout = (token: string) => {
    const clean = String(token || '').trim();
    if (!clean) return;
    sessions.delete(clean);
    for (const meta of Array.from(authedSockets)) {
      if (meta.token === clean) {
        authedSockets.delete(meta);
        try {
          meta.ws.close(1000, 'Signed out');
        } catch {}
      }
    }
    broadcastPresence();
  };

  const createChannel: LocalChatService['createChannel'] = (usernameKey, input) => {
    const acct = accounts.get(normalizeUsernameKey(usernameKey));
    if (!acct || acct.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (isUserMuted(acct)) {
      return { ok: false, status: 403, error: 'You are currently muted and cannot create channels.' };
    }

    const nameCheck = validateChatRoomName(input?.name);
    if (!nameCheck.ok) {
      return { ok: false, status: 400, error: nameCheck.error };
    }
    if (rooms.some((r) => r.id === nameCheck.slug)) {
      return { ok: false, status: 409, error: `Channel #${nameCheck.slug} already exists.` };
    }
    if (rooms.length >= MAX_CHAT_ROOMS) {
      return { ok: false, status: 400, error: 'Channel limit reached.' };
    }

    const topic = String(input?.topic || '').trim().slice(0, 120);
    const room: ChatRoom = {
      id: nameCheck.slug,
      name: nameCheck.name,
      topic: topic || `Created by ${acct.username}`,
      type: 'channel',
      members: [],
      createdBy: acct.username,
      createdAt: Date.now(),
    };
    rooms = upsertRoomIdempotent(rooms, room);
    messagesByRoom.set(room.id, []);
    persistStore();
    broadcastToRoom(room, { type: 'room:created', room });
    return { ok: true, room };
  };

  const openOrCreateDm: LocalChatService['openOrCreateDm'] = (usernameKey, targetUsername) => {
    const acct = accounts.get(normalizeUsernameKey(usernameKey));
    if (!acct || acct.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    const targetKey = normalizeUsernameKey(targetUsername);
    const targetAcct = accounts.get(targetKey);
    if (!targetAcct) {
      return { ok: false, status: 404, error: 'User not found.' };
    }
    if (targetAcct.usernameKey === acct.usernameKey) {
      return { ok: false, status: 400, error: 'Choose another person to start a direct message.' };
    }

    const dmId = buildDmRoomId(acct.usernameKey, targetAcct.usernameKey);
    const existing = rooms.find((r) => r.id === dmId);
    if (existing) {
      return { ok: true, room: existing };
    }

    const room: ChatRoom = {
      id: dmId,
      name: `${acct.username} & ${targetAcct.username}`,
      topic: 'Private direct message',
      type: 'dm',
      members: [acct.usernameKey, targetAcct.usernameKey].sort(),
      createdBy: acct.username,
      createdAt: Date.now(),
    };
    rooms = upsertRoomIdempotent(rooms, room);
    messagesByRoom.set(room.id, []);
    persistStore();
    broadcastToRoom(room, { type: 'room:created', room });
    return { ok: true, room };
  };

  const sendMessage: LocalChatService['sendMessage'] = (usernameKey, input) => {
    const acct = accounts.get(normalizeUsernameKey(usernameKey));
    if (!acct || acct.banned) return { ok: false, status: 401, error: 'Sign in required.' };

    const now = Date.now();
    if (isUserMuted(acct, now)) {
      return {
        ok: false,
        status: 403,
        error: 'You are currently muted by a moderator and cannot send messages.',
      };
    }

    const roomId = String(input?.roomId || '').trim();
    const room = rooms.find((r) => r.id === roomId);
    if (!room || !canAccessRoom(room, acct.usernameKey)) {
      return { ok: false, status: 404, error: 'Room not found or access denied.' };
    }

    if (
      room.type === 'channel' &&
      moderation.lockedRoomIds.includes(room.id) &&
      !isModeratorRole(acct.role)
    ) {
      return {
        ok: false,
        status: 403,
        error: `Channel #${room.name} is locked by a moderator.`,
      };
    }

    // Built-in anti-spam burst limiter (applies to every account, cannot be edited)
    const recentTimestamps = (recentMessageTimestampsByUser.get(acct.usernameKey) || []).filter(
      (ts) => now - ts < BUILTIN_AUTO_MOD_BURST_WINDOW_MS
    );
    if (recentTimestamps.length >= BUILTIN_AUTO_MOD_BURST_LIMIT) {
      return {
        ok: false,
        status: 429,
        error: 'Built-in Auto-Mod: you are sending messages too fast. Please wait a moment.',
      };
    }

    const textCheck = validateChatMessageText(input?.text);
    if (!textCheck.ok) {
      return { ok: false, status: 400, error: textCheck.error };
    }

    // Built-in immutable Auto-Mod safety filter applies to ALL accounts (including owner/mods)
    const autoModCheck = checkBuiltInAutoMod(textCheck.text);
    if (!autoModCheck.ok) {
      return {
        ok: false,
        status: 400,
        error: autoModCheck.error,
      };
    }

    const message: ChatMessage = {
      id: `msg_${now}_${crypto.randomBytes(4).toString('hex')}`,
      roomId: room.id,
      authorUsername: acct.username,
      authorKey: acct.usernameKey,
      authorColor: acct.avatarColor,
      text: textCheck.text,
      createdAt: now,
    };
    const nextList = upsertMessageIdempotent(
      messagesByRoom.get(room.id) || [],
      message,
      MAX_MESSAGES_PER_ROOM
    );
    messagesByRoom.set(room.id, nextList);
    recentTimestamps.push(now);
    recentMessageTimestampsByUser.set(acct.usernameKey, recentTimestamps);
    persistStore();
    broadcastToRoom(room, { type: 'message:created', message });
    return { ok: true, message, room };
  };

  const editMessage: LocalChatService['editMessage'] = (usernameKey, input) => {
    const acct = accounts.get(normalizeUsernameKey(usernameKey));
    if (!acct || acct.banned) return { ok: false, status: 401, error: 'Sign in required.' };

    const now = Date.now();
    if (isUserMuted(acct, now)) {
      return {
        ok: false,
        status: 403,
        error: 'You are currently muted and cannot edit messages.',
      };
    }

    const cleanId = String(input?.messageId || '').trim();
    if (!cleanId) return { ok: false, status: 400, error: 'Message ID required.' };

    const textCheck = validateChatMessageText(input?.text);
    if (!textCheck.ok) {
      return { ok: false, status: 400, error: textCheck.error };
    }

    // Built-in immutable Auto-Mod applies to ALL message edits as well
    const autoModCheck = checkBuiltInAutoMod(textCheck.text);
    if (!autoModCheck.ok) {
      return {
        ok: false,
        status: 400,
        error: autoModCheck.error,
      };
    }

    for (const room of rooms) {
      const list = messagesByRoom.get(room.id) || [];
      const found = list.find((m) => m.id === cleanId);
      if (!found) continue;
      if (!canAccessRoom(room, acct.usernameKey)) {
        return { ok: false, status: 404, error: 'Message not found.' };
      }
      // Strictly author-only editing — nobody (not even a moderator) can alter another person's words
      if (!canEditMessage(found, acct.usernameKey)) {
        return { ok: false, status: 403, error: 'You can only edit your own messages.' };
      }

      const updated: ChatMessage = {
        ...found,
        text: textCheck.text,
        editedAt: now,
      };
      messagesByRoom.set(room.id, updateMessageInList(list, updated));
      persistStore();
      broadcastToRoom(room, { type: 'message:updated', message: updated });
      return { ok: true, message: updated, room };
    }

    return { ok: false, status: 404, error: 'Message not found.' };
  };

  const deleteMessage: LocalChatService['deleteMessage'] = (usernameKey, messageId) => {
    const acct = accounts.get(normalizeUsernameKey(usernameKey));
    if (!acct || acct.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    const cleanId = String(messageId || '').trim();
    if (!cleanId) return { ok: false, status: 400, error: 'Message ID required.' };

    for (const room of rooms) {
      const list = messagesByRoom.get(room.id) || [];
      const found = list.find((m) => m.id === cleanId);
      if (!found) continue;
      if (!canAccessRoom(room, acct.usernameKey)) {
        return { ok: false, status: 404, error: 'Message not found.' };
      }
      if (!canDeleteMessage(found, room, acct.usernameKey, acct.role)) {
        return { ok: false, status: 403, error: 'You can only delete your own messages.' };
      }
      messagesByRoom.set(room.id, removeMessageById(list, cleanId));
      persistStore();
      broadcastToRoom(room, { type: 'message:deleted', roomId: room.id, messageId: cleanId });
      return { ok: true, roomId: room.id, messageId: cleanId, room };
    }
    return { ok: false, status: 404, error: 'Message not found.' };
  };

  const setUserRole: LocalChatService['setUserRole'] = (actorKey, targetUsername, role) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (actor.role !== 'owner') {
      return { ok: false, status: 403, error: 'Only the workspace owner can manage moderator roles.' };
    }
    const target = accounts.get(normalizeUsernameKey(targetUsername));
    if (!target) return { ok: false, status: 404, error: 'User not found.' };
    if (target.usernameKey === actor.usernameKey || target.role === 'owner') {
      return { ok: false, status: 400, error: 'Cannot change the workspace owner role.' };
    }
    if (role !== 'moderator' && role !== 'member') {
      return { ok: false, status: 400, error: 'Invalid role.' };
    }

    target.role = role;
    persistStore();
    broadcastPresence();
    broadcastModerationUpdate();
    return { ok: true, user: toPublicUser(target, getOnlineKeys()) };
  };

  const setUserMute: LocalChatService['setUserMute'] = (
    actorKey,
    targetUsername,
    durationMinutes
  ) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (!isModeratorRole(actor.role)) {
      return { ok: false, status: 403, error: 'Moderator permission required.' };
    }
    const target = accounts.get(normalizeUsernameKey(targetUsername));
    if (!target) return { ok: false, status: 404, error: 'User not found.' };
    if (!canModerateTarget(actor.role, target.role, actor.usernameKey, target.usernameKey)) {
      return { ok: false, status: 403, error: 'You cannot mute this user.' };
    }

    if (durationMinutes === null) {
      target.mutedUntil = null;
    } else if (durationMinutes === 0) {
      target.mutedUntil = 0; // Indefinite mute
    } else {
      const clamped = Math.max(1, Math.min(1440, Math.floor(durationMinutes)));
      target.mutedUntil = Date.now() + clamped * 60 * 1000;
    }

    persistStore();
    broadcastPresence();
    broadcastModerationUpdate();
    return { ok: true, user: toPublicUser(target, getOnlineKeys()) };
  };

  const setUserBan: LocalChatService['setUserBan'] = (actorKey, targetUsername, banned) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (!isModeratorRole(actor.role)) {
      return { ok: false, status: 403, error: 'Moderator permission required.' };
    }
    const target = accounts.get(normalizeUsernameKey(targetUsername));
    if (!target) return { ok: false, status: 404, error: 'User not found.' };
    if (!canModerateTarget(actor.role, target.role, actor.usernameKey, target.usernameKey)) {
      return { ok: false, status: 403, error: 'You cannot ban this user.' };
    }

    target.banned = Boolean(banned);
    if (target.banned) {
      kickUserSessions(target.usernameKey, 'Your account has been banned by a moderator.');
    }

    persistStore();
    broadcastPresence();
    broadcastModerationUpdate();
    return { ok: true, user: toPublicUser(target, getOnlineKeys()) };
  };

  const updateModerationSettings: LocalChatService['updateModerationSettings'] = (
    actorKey,
    patch
  ) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (!isModeratorRole(actor.role)) {
      return { ok: false, status: 403, error: 'Moderator permission required.' };
    }

    // Built-in Auto-Mod cannot be edited or disabled by anyone (including owner/moderators)
    if (patch.blockedWords !== undefined || patch.slowModeSeconds !== undefined) {
      return {
        ok: false,
        status: 403,
        error: 'Built-in Auto-Mod is integrated into the app and cannot be edited.',
      };
    }

    if (Array.isArray(patch.lockedRoomIds)) {
      const validChannelIds = new Set(rooms.filter((r) => r.type === 'channel').map((r) => r.id));
      moderation.lockedRoomIds = Array.from(
        new Set(patch.lockedRoomIds.filter((id) => validChannelIds.has(id)))
      );
    }

    persistStore();
    broadcastModerationUpdate();
    return {
      ok: true,
      moderation: {
        blockedWords: [],
        slowModeSeconds: 0,
        lockedRoomIds: [...moderation.lockedRoomIds],
        autoModLocked: true,
      },
    };
  };

  const clearRoomMessages: LocalChatService['clearRoomMessages'] = (actorKey, roomId) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (!isModeratorRole(actor.role)) {
      return { ok: false, status: 403, error: 'Moderator permission required.' };
    }
    const room = rooms.find((r) => r.id === String(roomId || '').trim() && r.type === 'channel');
    if (!room) return { ok: false, status: 404, error: 'Channel not found.' };

    messagesByRoom.set(room.id, []);
    persistStore();
    broadcastToRoom(room, { type: 'room:cleared', roomId: room.id });
    broadcastModerationUpdate();
    return { ok: true, roomId: room.id };
  };

  const unlockRolesStudio: LocalChatService['unlockRolesStudio'] = (
    password,
    rateLimitKey,
    actorKey = null
  ) => {
    const key = String(rateLimitKey || 'anonymous').slice(0, 120);
    const now = Date.now();
    const failEntry = rolesUnlockFailures.get(key);
    if (failEntry && failEntry.resetAt > now && failEntry.count >= MAX_ROLES_UNLOCK_FAILURES) {
      return {
        ok: false,
        status: 429,
        error: 'Too many password attempts. Please wait a minute and try again.',
      };
    }
    if (typeof password !== 'string' || password.length === 0) {
      return { ok: false, status: 400, error: 'Please enter the password.' };
    }
    if (!verifyRolesStudioPasscodeServer(password)) {
      const nextCount =
        failEntry && failEntry.resetAt > now ? failEntry.count + 1 : 1;
      rolesUnlockFailures.set(key, {
        count: nextCount,
        resetAt: failEntry && failEntry.resetAt > now ? failEntry.resetAt : now + ROLES_UNLOCK_WINDOW_MS,
      });
      return { ok: false, status: 403, error: 'Incorrect password. Try again.' };
    }
    rolesUnlockFailures.delete(key);
    const unlockToken = crypto.randomBytes(32).toString('hex');
    const normalizedActor = actorKey ? normalizeUsernameKey(actorKey) : null;
    rolesUnlockTokens.set(unlockToken, {
      actorKey: normalizedActor,
      expiresAt: now + ROLES_UNLOCK_TTL_MS,
    });
    return { ok: true, unlockToken };
  };

  const isRolesUnlockTokenValid: LocalChatService['isRolesUnlockTokenValid'] = (
    token,
    actorKey = null
  ) => {
    if (typeof token !== 'string' || token.length < 16) return false;
    const entry = rolesUnlockTokens.get(token);
    if (!entry) return false;
    if (entry.expiresAt <= Date.now()) {
      rolesUnlockTokens.delete(token);
      return false;
    }
    if (entry.actorKey && actorKey) {
      return entry.actorKey === normalizeUsernameKey(actorKey);
    }
    return true;
  };

  const revokeRolesUnlockToken: LocalChatService['revokeRolesUnlockToken'] = (token) => {
    if (typeof token === 'string' && token.length > 0) {
      rolesUnlockTokens.delete(token);
    }
  };

  const saveCustomRole: LocalChatService['saveCustomRole'] = (actorKey, input, options) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (!options?.passcodeUnlocked && !canManageCustomRoles(actor.role)) {
      return { ok: false, status: 403, error: 'Moderator or owner permission required to manage roles.' };
    }
    const check = validateCustomRoleInput(input);
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }
    const now = Date.now();
    const existingIdx = input.id ? customRoles.findIndex((r) => r.id === input.id) : -1;
    const duplicate = customRoles.find(
      (r, i) => i !== existingIdx && r.name.toLowerCase() === check.name.toLowerCase()
    );
    if (duplicate) {
      return { ok: false, status: 409, error: `A role named "${duplicate.name}" already exists.` };
    }
    if (existingIdx < 0 && customRoles.length >= MAX_CUSTOM_ROLES) {
      return { ok: false, status: 400, error: `Maximum of ${MAX_CUSTOM_ROLES} custom roles reached.` };
    }
    const existing = existingIdx >= 0 ? customRoles[existingIdx] : null;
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
      customRoles = customRoles.map((r, i) => (i === existingIdx ? saved : r));
    } else {
      customRoles = [...customRoles, saved];
    }
    persistStore();
    broadcastRolesUpdate();
    return { ok: true, role: saved, customRoles: [...customRoles] };
  };

  const deleteCustomRole: LocalChatService['deleteCustomRole'] = (actorKey, roleId, options) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (!options?.passcodeUnlocked && !canManageCustomRoles(actor.role)) {
      return { ok: false, status: 403, error: 'Moderator or owner permission required to delete roles.' };
    }
    const cleanId = String(roleId || '').trim();
    if (!customRoles.some((r) => r.id === cleanId)) {
      return { ok: false, status: 404, error: 'Role not found.' };
    }
    customRoles = customRoles.filter((r) => r.id !== cleanId);
    for (const acct of accounts.values()) {
      if (Array.isArray(acct.customRoleIds) && acct.customRoleIds.includes(cleanId)) {
        acct.customRoleIds = acct.customRoleIds.filter((id) => id !== cleanId);
      }
    }
    persistStore();
    broadcastRolesUpdate();
    return { ok: true, customRoles: [...customRoles] };
  };

  const assignUserCustomRoles: LocalChatService['assignUserCustomRoles'] = (
    actorKey,
    targetUsername,
    roleIds,
    options
  ) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    if (!options?.passcodeUnlocked && !canManageCustomRoles(actor.role)) {
      return { ok: false, status: 403, error: 'Moderator or owner permission required to assign roles.' };
    }
    const target = accounts.get(normalizeUsernameKey(targetUsername));
    if (!target) return { ok: false, status: 404, error: 'User not found.' };
    target.customRoleIds = sanitizeCustomRoleIds(roleIds, customRoles);
    persistStore();
    broadcastRolesUpdate();
    return { ok: true, user: toPublicUser(target, getOnlineKeys()) };
  };

  const updateAvatarColor: LocalChatService['updateAvatarColor'] = (actorKey, avatarColor) => {
    const actor = accounts.get(normalizeUsernameKey(actorKey));
    if (!actor || actor.banned) return { ok: false, status: 401, error: 'Sign in required.' };
    actor.avatarColor = sanitizeRoleColor(avatarColor, actor.avatarColor);
    persistStore();
    broadcastPresence();
    return { ok: true, user: toPublicUser(actor, getOnlineKeys()) };
  };

  const requireAuth = (req: Request, res: Response): StoredChatAccount | null => {
    const token = extractBearerToken(req);
    const acct = verifyToken(token);
    if (!acct) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return null;
    }
    return acct;
  };

  const mountExpressRoutes = (app: Express) => {
    app.post('/api/local-chat/register', (req, res) => {
      const result = register({
        username: String(req.body?.username || ''),
        password: String(req.body?.password || ''),
        avatarColor: typeof req.body?.avatarColor === 'string' ? req.body.avatarColor : undefined,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json(result.session);
    });

    app.post('/api/local-chat/login', (req, res) => {
      const result = login({
        username: String(req.body?.username || ''),
        password: String(req.body?.password || ''),
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json(result.session);
    });

    app.post('/api/local-chat/logout', (req, res) => {
      const token = extractBearerToken(req);
      if (token) logout(token);
      res.json({ ok: true });
    });

    app.get('/api/local-chat/state', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const state = getStateForUser(acct.usernameKey);
      if (!state) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json(state);
    });

    app.post('/api/local-chat/rooms', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = createChannel(acct.usernameKey, {
        name: String(req.body?.name || ''),
        topic: typeof req.body?.topic === 'string' ? req.body.topic : '',
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ room: result.room });
    });

    app.post('/api/local-chat/dm', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = openOrCreateDm(acct.usernameKey, String(req.body?.targetUsername || ''));
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ room: result.room });
    });

    app.post('/api/local-chat/messages', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = sendMessage(acct.usernameKey, {
        roomId: String(req.body?.roomId || ''),
        text: String(req.body?.text || ''),
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ message: result.message });
    });

    app.patch('/api/local-chat/messages/:id', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = editMessage(acct.usernameKey, {
        messageId: String(req.params.id || ''),
        text: String(req.body?.text || ''),
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ message: result.message });
    });

    app.delete('/api/local-chat/messages/:id', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = deleteMessage(acct.usernameKey, String(req.params.id || ''));
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, roomId: result.roomId, messageId: result.messageId });
    });

    app.post('/api/local-chat/moderation/role', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const role = req.body?.role === 'moderator' ? 'moderator' : 'member';
      const result = setUserRole(acct.usernameKey, String(req.body?.targetUsername || ''), role);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ user: result.user });
    });

    app.post('/api/local-chat/moderation/mute', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const rawDuration = req.body?.durationMinutes;
      const durationMinutes =
        rawDuration === null || rawDuration === undefined
          ? null
          : Number(rawDuration);
      if (durationMinutes !== null && !Number.isFinite(durationMinutes)) {
        res.status(400).json({ error: 'Invalid mute duration.' });
        return;
      }
      const result = setUserMute(
        acct.usernameKey,
        String(req.body?.targetUsername || ''),
        durationMinutes
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ user: result.user });
    });

    app.post('/api/local-chat/moderation/ban', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = setUserBan(
        acct.usernameKey,
        String(req.body?.targetUsername || ''),
        Boolean(req.body?.banned)
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ user: result.user });
    });

    app.put('/api/local-chat/moderation/settings', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const patch: Partial<ChatModerationSettings> = {};
      if (Array.isArray(req.body?.blockedWords)) {
        patch.blockedWords = req.body.blockedWords.map((w: unknown) => String(w || ''));
      }
      if (typeof req.body?.slowModeSeconds === 'number') {
        patch.slowModeSeconds = req.body.slowModeSeconds;
      }
      if (Array.isArray(req.body?.lockedRoomIds)) {
        patch.lockedRoomIds = req.body.lockedRoomIds.map((id: unknown) => String(id || ''));
      }
      const result = updateModerationSettings(acct.usernameKey, patch);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ moderation: result.moderation });
    });

    app.post('/api/local-chat/moderation/clear-room', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = clearRoomMessages(acct.usernameKey, String(req.body?.roomId || ''));
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, roomId: result.roomId });
    });

    app.post('/api/local-chat/roles/unlock', (req, res) => {
      const token = extractBearerToken(req);
      const authedAcct = token ? verifyToken(token) : null;
      const rateLimitKey = authedAcct?.usernameKey || req.ip || 'anonymous';
      const result = unlockRolesStudio(
        String(req.body?.password || ''),
        rateLimitKey,
        authedAcct?.usernameKey || null
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, unlockToken: result.unlockToken });
    });

    app.post('/api/local-chat/roles/lock', (req, res) => {
      const unlockToken = req.header('x-roles-unlock-token');
      revokeRolesUnlockToken(unlockToken);
      res.json({ ok: true });
    });

    app.post('/api/local-chat/roles', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const unlockToken = req.header('x-roles-unlock-token');
      if (!isRolesUnlockTokenValid(unlockToken, acct.usernameKey)) {
        res.status(403).json({ error: 'Unlock Roles & Effects with the password first.' });
        return;
      }
      const result = saveCustomRole(
        acct.usernameKey,
        {
          id: typeof req.body?.id === 'string' ? req.body.id : undefined,
          name: String(req.body?.name || ''),
          color: String(req.body?.color || '#0078D4'),
          secondaryColor: typeof req.body?.secondaryColor === 'string' ? req.body.secondaryColor : undefined,
          animation: sanitizeRoleAnimation(req.body?.animation),
          icon: sanitizeRoleIcon(req.body?.icon),
        },
        { passcodeUnlocked: true }
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ role: result.role, customRoles: result.customRoles });
    });

    app.delete('/api/local-chat/roles/:id', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const unlockToken = req.header('x-roles-unlock-token');
      if (!isRolesUnlockTokenValid(unlockToken, acct.usernameKey)) {
        res.status(403).json({ error: 'Unlock Roles & Effects with the password first.' });
        return;
      }
      const result = deleteCustomRole(acct.usernameKey, String(req.params.id || ''), {
        passcodeUnlocked: true,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, customRoles: result.customRoles });
    });

    app.post('/api/local-chat/roles/assign', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const unlockToken = req.header('x-roles-unlock-token');
      if (!isRolesUnlockTokenValid(unlockToken, acct.usernameKey)) {
        res.status(403).json({ error: 'Unlock Roles & Effects with the password first.' });
        return;
      }
      const roleIds = Array.isArray(req.body?.roleIds)
        ? req.body.roleIds.map((id: unknown) => String(id || ''))
        : [];
      const result = assignUserCustomRoles(
        acct.usernameKey,
        String(req.body?.targetUsername || ''),
        roleIds,
        { passcodeUnlocked: true }
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ user: result.user });
    });

    app.patch('/api/local-chat/profile/color', (req, res) => {
      const acct = requireAuth(req, res);
      if (!acct) return;
      const result = updateAvatarColor(acct.usernameKey, String(req.body?.avatarColor || ''));
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ user: result.user });
    });
  };

  const chatWss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  // Server-side heartbeat keeps presence strictly accurate if a browser tab closes abruptly
  const heartbeatInterval = setInterval(() => {
    let pruned = false;
    for (const meta of Array.from(authedSockets)) {
      const sock = meta.ws as WebSocket & { __chatAlive?: boolean };
      if (sock.readyState !== WebSocket.OPEN || sock.__chatAlive === false) {
        authedSockets.delete(meta);
        pruned = true;
        try {
          sock.terminate();
        } catch {}
        continue;
      }
      sock.__chatAlive = false;
      try {
        sock.ping();
      } catch {}
    }
    if (pruned) {
      broadcastPresence();
    }
  }, 20_000);
  heartbeatInterval.unref?.();

  chatWss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  chatWss.on('connection', (ws: WebSocket) => {
    const trackedWs = ws as WebSocket & { __chatAlive?: boolean };
    trackedWs.__chatAlive = true;
    ws.on('pong', () => {
      trackedWs.__chatAlive = true;
    });

    let authedMeta: AuthedSocketMeta | null = null;
    const authTimeout = setTimeout(() => {
      if (!authedMeta && ws.readyState === WebSocket.OPEN) {
        sendEvent(ws, { type: 'auth:error', error: 'Authentication timeout.' });
        ws.close(4001, 'Auth timeout');
      }
    }, 8000);

    ws.on('message', (raw) => {
      trackedWs.__chatAlive = true;
      let evt: ChatWsClientEvent;
      try {
        evt = JSON.parse(String(raw)) as ChatWsClientEvent;
      } catch {
        return;
      }
      if (!evt || typeof evt !== 'object' || typeof evt.type !== 'string') return;

      if (evt.type === 'ping') {
        sendEvent(ws, { type: 'pong' });
        return;
      }

      if (evt.type === 'auth') {
        const acct = verifyToken(String(evt.token || ''));
        if (!acct) {
          sendEvent(ws, { type: 'auth:error', error: 'Invalid or expired session.' });
          ws.close(4003, 'Unauthorized');
          return;
        }
        clearTimeout(authTimeout);
        if (authedMeta) {
          authedSockets.delete(authedMeta);
        }
        authedMeta = {
          ws,
          usernameKey: acct.usernameKey,
          username: acct.username,
          token: String(evt.token || ''),
        };
        authedSockets.add(authedMeta);
        const state = getStateForUser(acct.usernameKey);
        if (state) {
          sendEvent(ws, { type: 'auth:ok', state });
        }
        broadcastPresence();
        return;
      }

      if (!authedMeta) {
        sendEvent(ws, { type: 'auth:error', error: 'Please sign in first.' });
        return;
      }

      if (evt.type === 'message:send') {
        const result = sendMessage(authedMeta.usernameKey, {
          roomId: String(evt.roomId || ''),
          text: String(evt.text || ''),
        });
        if (!result.ok) {
          sendEvent(ws, { type: 'error', error: result.error });
        }
        return;
      }

      if (evt.type === 'message:edit') {
        const result = editMessage(authedMeta.usernameKey, {
          messageId: String(evt.messageId || ''),
          text: String(evt.text || ''),
        });
        if (!result.ok) {
          sendEvent(ws, { type: 'error', error: result.error });
        }
        return;
      }

      if (evt.type === 'message:delete') {
        const result = deleteMessage(authedMeta.usernameKey, String(evt.messageId || ''));
        if (!result.ok) {
          sendEvent(ws, { type: 'error', error: result.error });
        }
        return;
      }

      if (evt.type === 'typing') {
        const acct = accounts.get(authedMeta.usernameKey);
        if (!acct || acct.banned || isUserMuted(acct)) return;
        const room = rooms.find((r) => r.id === String(evt.roomId || ''));
        if (!room || !canAccessRoom(room, authedMeta.usernameKey)) return;
        broadcastToRoom(
          room,
          {
            type: 'typing:update',
            roomId: room.id,
            username: authedMeta.username,
            usernameKey: authedMeta.usernameKey,
            isTyping: Boolean(evt.isTyping),
          },
          ws
        );
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (authedMeta) {
        authedSockets.delete(authedMeta);
        authedMeta = null;
        broadcastPresence();
      }
    });
  });

  const handleWebSocketUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    chatWss.handleUpgrade(req, socket, head, (ws) => {
      chatWss.emit('connection', ws, req);
    });
  };

  return {
    register,
    login,
    logout,
    verifyToken,
    getStateForUser,
    createChannel,
    openOrCreateDm,
    sendMessage,
    editMessage,
    deleteMessage,
    setUserRole,
    setUserMute,
    setUserBan,
    updateModerationSettings,
    clearRoomMessages,
    unlockRolesStudio,
    isRolesUnlockTokenValid,
    revokeRolesUnlockToken,
    saveCustomRole,
    deleteCustomRole,
    assignUserCustomRoles,
    updateAvatarColor,
    mountExpressRoutes,
    handleWebSocketUpgrade,
  };
}
