/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Hash,
  Lock,
  LogOut,
  MessageSquare,
  Palette,
  Pencil,
  Plus,
  Search,
  Send,
  Shield,
  Smile,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ChatIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';
import { LocalChatModerationPanel } from './LocalChatModerationPanel';
import { LocalChatRolesStudio } from './LocalChatRolesStudio';
import {
  ChatAvatar,
  ChatRoleBadge,
  ChatStyledUsername,
} from './LocalChatRoleBadge';
import {
  isStaticHostingWithoutBackend,
  resolveBackendUrl,
} from '../../utils/githubHosting';
import {
  CHAT_AVATAR_COLORS,
  CHAT_ROLE_COLOR_PRESETS,
  DEFAULT_MODERATION_SETTINGS,
  MAX_MESSAGE_LENGTH,
  canDeleteMessage,
  canEditMessage,
  canManageCustomRoles,
  filterRoomMessages,
  formatChatDateDivider,
  formatChatTimestamp,
  getInitials,
  getRoomDisplayName,
  isModeratorRole,
  isUserMuted,
  partitionActiveInactiveUsers,
  removeMessageById,
  resolvePrimaryCustomRole,
  resolveUserCustomRoles,
  updateMessageInList,
  upsertMessageIdempotent,
  upsertRoomIdempotent,
  validateChatMessageText,
  validateChatPassword,
  validateChatRoomName,
  validateChatUsername,
  type ChatAuthSession,
  type ChatCustomRole,
  type ChatMessage,
  type ChatModerationSettings,
  type ChatRoleAnimation,
  type ChatRoleIcon,
  type ChatRoom,
  type ChatStatePayload,
  type ChatUserPublic,
  type ChatWsServerEvent,
} from '../../utils/localChatLogic';
import {
  createOfflineBroadcastChannel,
  offlineAssignUserCustomRoles,
  offlineClearRoomMessages,
  offlineCreateChannel,
  offlineDeleteCustomRole,
  offlineDeleteMessage,
  offlineEditMessage,
  offlineGetState,
  offlineLogin,
  offlineOpenOrCreateDm,
  offlineRegister,
  offlineSaveCustomRole,
  offlineSendMessage,
  offlineSetPresenceOffline,
  offlineSetPresenceOnline,
  offlineSetUserBan,
  offlineSetUserMute,
  offlineSetUserRole,
  offlineUpdateAvatarColor,
  offlineUpdateModerationSettings,
} from '../../utils/localChatOfflineStore';
import {
  firebaseAssignUserCustomRoles,
  firebaseClearRoomMessages,
  firebaseCreateChannel,
  firebaseDeleteCustomRole,
  firebaseDeleteMessage,
  firebaseEditMessage,
  firebaseLogin,
  firebaseOpenOrCreateDm,
  firebaseRegister,
  firebaseRemovePresence,
  firebaseSaveCustomRole,
  firebaseSendMessage,
  firebaseSetUserBan,
  firebaseSetUserMute,
  firebaseSetUserRole,
  firebaseUpdateAvatarColor,
  firebaseUpdateModerationLocks,
  firebaseUpsertPresence,
  subscribeFirebaseChat,
} from '../../utils/localChatFirebaseStore';

interface LocalChatAppProps {
  isDark?: boolean;
  onNotify?: (title: string, message: string, icon?: string) => void;
}

type TransportMode = 'firebase' | 'server' | 'local';

const QUICK_EMOJIS = [
  '😀', '😂', '🔥', '✨', '🎉', '❤️', '👍', '🙌',
  '😎', '🤩', '🚀', '💎', '👑', '⚡', '🎨', '💯',
  '👋', '🤝', '💡', '🌟', '🥳', '🫶', '🎯', '🏆',
];

function buildChatWebSocketUrl(): string {
  const apiUrl = resolveBackendUrl('/ws/local-chat');
  if (/^https?:\/\//i.test(apiUrl)) {
    return apiUrl.replace(/^http/i, 'ws');
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${apiUrl}`;
}

export const LocalChatApp: React.FC<LocalChatAppProps> = ({ isDark = false, onNotify }) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;

  // Authentication state (username + password only — no email required)
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string>(CHAT_AVATAR_COLORS[0]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [session, setSession] = useState<ChatAuthSession | null>(null);
  const [transportMode, setTransportMode] = useState<TransportMode>('firebase');
  const [wsConnected, setWsConnected] = useState(false);

  // Workspace chat state
  const [users, setUsers] = useState<ChatUserPublic[]>([]);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [customRoles, setCustomRoles] = useState<ChatCustomRole[]>([]);
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, ChatMessage[]>>({});
  const [activeRoomId, setActiveRoomId] = useState<string>('general');
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [messageDraft, setMessageDraft] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [typingByRoom, setTypingByRoom] = useState<Record<string, Record<string, string>>>({});

  // Create channel inline form state
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelTopic, setNewChannelTopic] = useState('');
  const [channelError, setChannelError] = useState<string | null>(null);
  const [channelBusy, setChannelBusy] = useState(false);

  // Message editing, members panel, roles studio, & interactive popovers
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const [moderation, setModeration] = useState<ChatModerationSettings>(DEFAULT_MODERATION_SETTINGS);
  const [showMembersPanel, setShowMembersPanel] = useState(true);
  const [showModPanel, setShowModPanel] = useState(false);
  const [showRolesStudio, setShowRolesStudio] = useState(false);
  const [studioInitialRoleId, setStudioInitialRoleId] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showColorPopover, setShowColorPopover] = useState(false);
  const [inspectMemberKey, setInspectMemberKey] = useState<string | null>(null);
  const [quickAssignBusyId, setQuickAssignBusyId] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const offlineChannelRef = useRef<ReturnType<typeof createOfflineBroadcastChannel> | null>(null);
  const windowInstanceIdRef = useRef<string>(
    `chatwin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
  );
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const activeRoomIdRef = useRef<string>(activeRoomId);
  const typingTimerRef = useRef<number | null>(null);
  const isSendingTypingRef = useRef<boolean>(false);
  const prevMessageIdsRef = useRef<Set<string>>(new Set());
  const firebaseInitializedRef = useRef<boolean>(false);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
    setUnreadByRoom((prev) => {
      if (!prev[activeRoomId]) return prev;
      const next = { ...prev };
      delete next[activeRoomId];
      return next;
    });
    setComposerError(null);
    setEditingMessageId(null);
    setEditError(null);
  }, [activeRoomId]);

  const applyServerState = (state: ChatStatePayload, assumeSelfOnline = false) => {
    const normalizedUsers = assumeSelfOnline
      ? state.users.map((u) =>
          u.usernameKey === state.user.usernameKey ? { ...u, online: true } : u
        )
      : state.users;
    const normalizedSelf = assumeSelfOnline ? { ...state.user, online: true } : state.user;
    setUsers(normalizedUsers);
    setRooms(state.rooms);
    setMessagesByRoom(state.messagesByRoom);
    if (Array.isArray(state.customRoles)) {
      setCustomRoles(state.customRoles);
    }
    if (state.moderation) {
      setModeration(state.moderation);
    }
    setSession((prev) => (prev ? { ...prev, user: normalizedSelf } : prev));
    setActiveRoomId((prev) =>
      state.rooms.some((r) => r.id === prev) ? prev : state.rooms[0]?.id || 'general'
    );
  };

  const sessionToken = session?.token || null;
  const sessionUserKey = session?.user.usernameKey || null;
  const sessionUsername = session?.user.username || null;

  // Real-time connection lifecycle across Firebase, WebSocket Server, and Offline BroadcastChannel
  useEffect(() => {
    if (!sessionToken || !sessionUserKey || !sessionUsername) {
      setWsConnected(false);
      return;
    }

    if (transportMode === 'firebase') {
      const windowId = windowInstanceIdRef.current;
      firebaseInitializedRef.current = false;
      prevMessageIdsRef.current = new Set();

      const publishPresence = (typingRoomId?: string | null, typingUntil?: number | null) => {
        void firebaseUpsertPresence({
          sessionId: windowId,
          usernameKey: sessionUserKey,
          username: sessionUsername,
          typingRoomId: typingRoomId ?? null,
          typingUntil: typingUntil ?? null,
        });
      };

      publishPresence();

      const unsub = subscribeFirebaseChat(sessionUserKey, {
        onConnectionChange: (ok) => setWsConnected(ok),
        onBanned: () => {
          void firebaseRemovePresence(windowId);
          setWsConnected(false);
          setSession(null);
          setShowModPanel(false);
          setShowRolesStudio(false);
          setAuthError('Your account has been banned by a moderator.');
        },
        onState: (snapshot) => {
          setUsers(snapshot.users);
          setRooms(snapshot.rooms);
          setMessagesByRoom(snapshot.messagesByRoom);
          setModeration(snapshot.moderation);
          setTypingByRoom(snapshot.typingByRoom);
          setCustomRoles(snapshot.customRoles);

          if (snapshot.currentUser) {
            setSession((prev) => (prev ? { ...prev, user: snapshot.currentUser! } : prev));
          }
          setActiveRoomId((prev) =>
            snapshot.rooms.some((r) => r.id === prev) ? prev : snapshot.rooms[0]?.id || 'general'
          );

          const nextIds = new Set<string>();
          const unreadDelta: Record<string, number> = {};
          for (const [rid, list] of Object.entries(snapshot.messagesByRoom)) {
            for (const m of list) {
              nextIds.add(m.id);
              if (
                firebaseInitializedRef.current &&
                !prevMessageIdsRef.current.has(m.id) &&
                rid !== activeRoomIdRef.current &&
                m.authorKey !== sessionUserKey
              ) {
                unreadDelta[rid] = (unreadDelta[rid] || 0) + 1;
              }
            }
          }
          prevMessageIdsRef.current = nextIds;
          firebaseInitializedRef.current = true;
          if (Object.keys(unreadDelta).length > 0) {
            setUnreadByRoom((prev) => {
              const merged = { ...prev };
              for (const [rid, count] of Object.entries(unreadDelta)) {
                merged[rid] = (merged[rid] || 0) + count;
              }
              return merged;
            });
          }
        },
      });

      const heartbeatTimer = window.setInterval(() => {
        publishPresence();
      }, 5000);

      const markWindowClosed = () => {
        void firebaseRemovePresence(windowId);
      };

      window.addEventListener('pagehide', markWindowClosed);
      window.addEventListener('beforeunload', markWindowClosed);

      return () => {
        window.clearInterval(heartbeatTimer);
        window.removeEventListener('pagehide', markWindowClosed);
        window.removeEventListener('beforeunload', markWindowClosed);
        unsub();
        markWindowClosed();
        setWsConnected(false);
      };
    }

    if (transportMode === 'local') {
      const windowId = windowInstanceIdRef.current;
      const refreshLocal = () => {
        const snapshot = offlineGetState(sessionUserKey);
        if (!snapshot) {
          offlineSetPresenceOffline(windowId);
          setSession(null);
          setAuthError('Your account session is no longer active.');
          return;
        }
        applyServerState(snapshot);
      };

      const bc = createOfflineBroadcastChannel((payload) => {
        if (payload.type === 'sync') {
          refreshLocal();
        } else if (
          payload.type === 'typing' &&
          payload.usernameKey !== sessionUserKey
        ) {
          setTypingByRoom((prev) => {
            const roomTyping = { ...(prev[payload.roomId] || {}) };
            if (payload.isTyping) {
              roomTyping[payload.usernameKey] = payload.username;
            } else {
              delete roomTyping[payload.usernameKey];
            }
            return { ...prev, [payload.roomId]: roomTyping };
          });
        }
      });
      offlineChannelRef.current = bc;

      offlineSetPresenceOnline(windowId, sessionUserKey);
      bc.post({ type: 'sync' });
      refreshLocal();
      setWsConnected(true);

      const heartbeatTimer = window.setInterval(() => {
        offlineSetPresenceOnline(windowId, sessionUserKey);
        refreshLocal();
      }, 4000);

      const markWindowClosed = () => {
        offlineSetPresenceOffline(windowId);
        bc.post({ type: 'sync' });
      };

      const onStorage = () => refreshLocal();
      window.addEventListener('storage', onStorage);
      window.addEventListener('pagehide', markWindowClosed);
      window.addEventListener('beforeunload', markWindowClosed);

      return () => {
        window.clearInterval(heartbeatTimer);
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('pagehide', markWindowClosed);
        window.removeEventListener('beforeunload', markWindowClosed);
        markWindowClosed();
        bc.close();
        offlineChannelRef.current = null;
        setWsConnected(false);
      };
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let reconnectAttempt = 0;

    fetch(resolveBackendUrl('/api/local-chat/state'), {
      headers: { Authorization: `Bearer ${sessionToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ChatStatePayload | null) => {
        if (!cancelled && data && Array.isArray(data.rooms)) {
          applyServerState(data, true);
        }
      })
      .catch(() => {});

    const connectWs = () => {
      if (cancelled) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(buildChatWebSocketUrl());
      } catch {
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        reconnectAttempt = 0;
        ws.send(JSON.stringify({ type: 'auth', token: sessionToken }));
      };

      ws.onmessage = (ev) => {
        if (cancelled) return;
        let data: ChatWsServerEvent;
        try {
          data = JSON.parse(String(ev.data)) as ChatWsServerEvent;
        } catch {
          return;
        }

        if (data.type === 'auth:ok') {
          setWsConnected(true);
          applyServerState(data.state);
          return;
        }

        if (data.type === 'auth:error') {
          setWsConnected(false);
          setSession(null);
          setAuthError(data.error || 'Session expired. Please sign in again.');
          return;
        }

        if (data.type === 'user:kicked') {
          setWsConnected(false);
          setSession(null);
          setShowModPanel(false);
          setShowRolesStudio(false);
          setAuthError(data.reason || 'Your account was disconnected by a moderator.');
          return;
        }

        if (data.type === 'presence:update') {
          setUsers(data.users);
          setSession((prev) => {
            if (!prev) return prev;
            const me = data.users.find((u) => u.usernameKey === prev.user.usernameKey);
            return me ? { ...prev, user: me } : prev;
          });
          return;
        }

        if (data.type === 'roles:update') {
          setCustomRoles(data.customRoles);
          if (Array.isArray(data.users)) {
            setUsers(data.users);
            setSession((prev) => {
              if (!prev) return prev;
              const me = data.users!.find((u) => u.usernameKey === prev.user.usernameKey);
              return me ? { ...prev, user: me } : prev;
            });
          }
          return;
        }

        if (data.type === 'moderation:update') {
          setModeration(data.moderation);
          return;
        }

        if (data.type === 'room:created') {
          setRooms((prev) => upsertRoomIdempotent(prev, data.room));
          setMessagesByRoom((prev) =>
            prev[data.room.id] ? prev : { ...prev, [data.room.id]: [] }
          );
          return;
        }

        if (data.type === 'room:cleared') {
          setMessagesByRoom((prev) => ({
            ...prev,
            [data.roomId]: [],
          }));
          return;
        }

        if (data.type === 'message:created') {
          const msg = data.message;
          setMessagesByRoom((prev) => ({
            ...prev,
            [msg.roomId]: upsertMessageIdempotent(prev[msg.roomId] || [], msg),
          }));
          if (msg.roomId !== activeRoomIdRef.current && msg.authorKey !== sessionUserKey) {
            setUnreadByRoom((prev) => ({
              ...prev,
              [msg.roomId]: (prev[msg.roomId] || 0) + 1,
            }));
          }
          setTypingByRoom((prev) => {
            const roomMap = prev[msg.roomId];
            if (!roomMap || !roomMap[msg.authorKey]) return prev;
            const nextMap = { ...roomMap };
            delete nextMap[msg.authorKey];
            return { ...prev, [msg.roomId]: nextMap };
          });
          return;
        }

        if (data.type === 'message:updated') {
          const msg = data.message;
          setMessagesByRoom((prev) => ({
            ...prev,
            [msg.roomId]: updateMessageInList(prev[msg.roomId] || [], msg),
          }));
          return;
        }

        if (data.type === 'message:deleted') {
          setMessagesByRoom((prev) => ({
            ...prev,
            [data.roomId]: removeMessageById(prev[data.roomId] || [], data.messageId),
          }));
          setEditingMessageId((prev) => (prev === data.messageId ? null : prev));
          return;
        }

        if (data.type === 'typing:update') {
          if (data.usernameKey === sessionUserKey) return;
          setTypingByRoom((prev) => {
            const nextRoom = { ...(prev[data.roomId] || {}) };
            if (data.isTyping) {
              nextRoom[data.usernameKey] = data.username;
            } else {
              delete nextRoom[data.usernameKey];
            }
            return { ...prev, [data.roomId]: nextRoom };
          });
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (!cancelled) {
          const delay = Math.min(8000, 1000 * Math.pow(1.6, reconnectAttempt++));
          reconnectTimer = window.setTimeout(connectWs, delay);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    const closeOnPageUnload = () => {
      cancelled = true;
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Window closed');
        } catch {}
        wsRef.current = null;
      }
    };

    window.addEventListener('pagehide', closeOnPageUnload);
    window.addEventListener('beforeunload', closeOnPageUnload);
    connectWs();

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', closeOnPageUnload);
      window.removeEventListener('beforeunload', closeOnPageUnload);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        try {
          wsRef.current.close(1000, 'Window closed');
        } catch {}
        wsRef.current = null;
      }
      setWsConnected(false);
    };
  }, [sessionToken, sessionUserKey, sessionUsername, transportMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showRolesStudio) {
        setShowRolesStudio(false);
      } else if (inspectMemberKey) {
        setInspectMemberKey(null);
      } else if (showEmojiPicker) {
        setShowEmojiPicker(false);
      } else if (showColorPopover) {
        setShowColorPopover(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showRolesStudio, inspectMemberKey, showEmojiPicker, showColorPopover]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || rooms[0] || null,
    [rooms, activeRoomId]
  );

  const activeMessages = useMemo(() => {
    const raw = activeRoom ? messagesByRoom[activeRoom.id] || [] : [];
    return filterRoomMessages(raw, searchQuery);
  }, [activeRoom, messagesByRoom, searchQuery]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeRoom?.id, activeMessages.length]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const userCheck = validateChatUsername(usernameInput);
    if (!userCheck.ok) {
      setAuthError(userCheck.error);
      return;
    }
    const pwdCheck = validateChatPassword(passwordInput);
    if (!pwdCheck.ok) {
      setAuthError(pwdCheck.error);
      return;
    }
    if (authTab === 'signup' && passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthBusy(true);
    try {
      const fbResult =
        authTab === 'signup'
          ? await firebaseRegister({
              username: userCheck.username,
              password: passwordInput,
              avatarColor: selectedColor,
            })
          : await firebaseLogin({
              username: userCheck.username,
              password: passwordInput,
            });

      if (fbResult.ok) {
        setTransportMode('firebase');
        setSession(fbResult.session);
        setPasswordInput('');
        setConfirmPasswordInput('');
        onNotify?.('Local Chat', `Signed in as ${fbResult.session.user.username}`, 'chat');
        return;
      }

      if (!fbResult.networkError) {
        setAuthError(fbResult.error);
        return;
      }

      const useStaticFallback = isStaticHostingWithoutBackend();
      if (!useStaticFallback) {
        const endpoint =
          authTab === 'signup' ? '/api/local-chat/register' : '/api/local-chat/login';
        try {
          const res = await fetch(resolveBackendUrl(endpoint), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: userCheck.username,
              password: passwordInput,
              ...(authTab === 'signup' ? { avatarColor: selectedColor } : {}),
            }),
          });
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('application/json')) {
            const payload = await res.json();
            if (!res.ok) {
              setAuthError(String(payload?.error || 'Unable to sign in.'));
              return;
            }
            setTransportMode('server');
            setSession(payload as ChatAuthSession);
            setPasswordInput('');
            setConfirmPasswordInput('');
            onNotify?.('Local Chat', `Signed in as ${payload.user.username}`, 'chat');
            return;
          }
        } catch {}
      }

      const localResult =
        authTab === 'signup'
          ? await offlineRegister({
              username: userCheck.username,
              password: passwordInput,
              avatarColor: selectedColor,
            })
          : await offlineLogin({
              username: userCheck.username,
              password: passwordInput,
            });
      if (!localResult.ok) {
        setAuthError(localResult.error);
        return;
      }
      setTransportMode('local');
      setSession(localResult.session);
      setPasswordInput('');
      setConfirmPasswordInput('');
      onNotify?.('Local Chat', `Signed in as ${localResult.session.user.username}`, 'chat');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    const currentToken = session?.token;
    if (transportMode === 'firebase') {
      await firebaseRemovePresence(windowInstanceIdRef.current);
    }
    if (transportMode === 'local') {
      offlineSetPresenceOffline(windowInstanceIdRef.current);
      offlineChannelRef.current?.post({ type: 'sync' });
    }
    if (wsRef.current) {
      try {
        wsRef.current.close(1000, 'Signed out');
      } catch {}
      wsRef.current = null;
    }
    setSession(null);
    setUsers([]);
    setRooms([]);
    setCustomRoles([]);
    setMessagesByRoom({});
    setUnreadByRoom({});
    setTypingByRoom({});
    setMessageDraft('');
    setSearchQuery('');
    setMemberSearchQuery('');
    setShowCreateChannel(false);
    setShowModPanel(false);
    setShowRolesStudio(false);
    setInspectMemberKey(null);
    setShowEmojiPicker(false);
    setShowColorPopover(false);
    setEditingMessageId(null);
    setModeration(DEFAULT_MODERATION_SETTINGS);
    setAuthError(null);
    setAuthTab('signin');

    if (transportMode === 'server' && currentToken) {
      try {
        await fetch(resolveBackendUrl('/api/local-chat/logout'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {}
    }
  };

  const emitTyping = (roomId: string, isTyping: boolean) => {
    if (!session) return;
    if (transportMode === 'firebase') {
      void firebaseUpsertPresence({
        sessionId: windowInstanceIdRef.current,
        usernameKey: session.user.usernameKey,
        username: session.user.username,
        typingRoomId: isTyping ? roomId : null,
        typingUntil: isTyping ? Date.now() + 3500 : null,
      });
      return;
    }
    if (transportMode === 'local') {
      offlineChannelRef.current?.post({
        type: 'typing',
        roomId,
        username: session.user.username,
        usernameKey: session.user.usernameKey,
        isTyping,
      });
      return;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'typing', roomId, isTyping }));
    }
  };

  const handleDraftChange = (nextVal: string) => {
    setMessageDraft(nextVal);
    if (composerError) setComposerError(null);
    if (!activeRoom) return;

    const roomId = activeRoom.id;
    if (nextVal.trim().length > 0) {
      if (!isSendingTypingRef.current) {
        isSendingTypingRef.current = true;
        emitTyping(roomId, true);
      }
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        isSendingTypingRef.current = false;
        emitTyping(roomId, false);
      }, 2200);
    } else if (isSendingTypingRef.current) {
      isSendingTypingRef.current = false;
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      emitTyping(roomId, false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeRoom) return;
    const textCheck = validateChatMessageText(messageDraft);
    if (!textCheck.ok) {
      setComposerError(textCheck.error);
      return;
    }

    setComposerError(null);
    setMessageDraft('');
    setShowEmojiPicker(false);
    if (isSendingTypingRef.current) {
      isSendingTypingRef.current = false;
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      emitTyping(activeRoom.id, false);
    }

    if (transportMode === 'firebase') {
      const res = await firebaseSendMessage(session.user, activeRoom, moderation, textCheck.text);
      if (!res.ok) {
        setComposerError(res.error);
        setMessageDraft(textCheck.text);
        return;
      }
      setMessagesByRoom((prev) => ({
        ...prev,
        [activeRoom.id]: upsertMessageIdempotent(prev[activeRoom.id] || [], res.message),
      }));
      return;
    }

    if (transportMode === 'local') {
      const res = offlineSendMessage(session.user.usernameKey, {
        roomId: activeRoom.id,
        text: textCheck.text,
      });
      if (!res.ok) {
        setComposerError(res.error);
        setMessageDraft(textCheck.text);
        return;
      }
      setMessagesByRoom((prev) => ({
        ...prev,
        [activeRoom.id]: upsertMessageIdempotent(prev[activeRoom.id] || [], res.message),
      }));
      offlineChannelRef.current?.post({ type: 'sync' });
      return;
    }

    try {
      const res = await fetch(resolveBackendUrl('/api/local-chat/messages'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ roomId: activeRoom.id, text: textCheck.text }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setComposerError(String(payload?.error || 'Could not send message.'));
        setMessageDraft(textCheck.text);
        return;
      }
      if (payload?.message) {
        setMessagesByRoom((prev) => ({
          ...prev,
          [activeRoom.id]: upsertMessageIdempotent(prev[activeRoom.id] || [], payload.message),
        }));
      }
    } catch {
      setComposerError('Connection error while sending message.');
      setMessageDraft(textCheck.text);
    }
  };

  const handleStartEditMessage = (msg: ChatMessage) => {
    setEditingMessageId(msg.id);
    setEditDraft(msg.text);
    setEditError(null);
  };

  const handleSaveEditMessage = async (e: React.FormEvent, messageId: string) => {
    e.preventDefault();
    if (!session || !activeRoom) return;
    const textCheck = validateChatMessageText(editDraft);
    if (!textCheck.ok) {
      setEditError(textCheck.error);
      return;
    }

    setEditBusy(true);
    setEditError(null);
    try {
      if (transportMode === 'firebase') {
        const targetMsg = (messagesByRoom[activeRoom.id] || []).find((m) => m.id === messageId);
        if (!targetMsg) {
          setEditError('Message not found.');
          return;
        }
        const res = await firebaseEditMessage(session.user, targetMsg, textCheck.text);
        if (!res.ok) {
          setEditError(res.error);
          return;
        }
        setMessagesByRoom((prev) => ({
          ...prev,
          [res.message.roomId]: updateMessageInList(prev[res.message.roomId] || [], res.message),
        }));
        setEditingMessageId(null);
        return;
      }

      if (transportMode === 'local') {
        const res = offlineEditMessage(session.user.usernameKey, {
          messageId,
          text: textCheck.text,
        });
        if (!res.ok) {
          setEditError(res.error);
          return;
        }
        setMessagesByRoom((prev) => ({
          ...prev,
          [res.message.roomId]: updateMessageInList(prev[res.message.roomId] || [], res.message),
        }));
        setEditingMessageId(null);
        offlineChannelRef.current?.post({ type: 'sync' });
        return;
      }

      const res = await fetch(
        resolveBackendUrl(`/api/local-chat/messages/${encodeURIComponent(messageId)}`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ text: textCheck.text }),
        }
      );
      const payload = await res.json();
      if (!res.ok) {
        setEditError(String(payload?.error || 'Could not save edit.'));
        return;
      }
      if (payload?.message) {
        setMessagesByRoom((prev) => ({
          ...prev,
          [payload.message.roomId]: updateMessageInList(
            prev[payload.message.roomId] || [],
            payload.message
          ),
        }));
      }
      setEditingMessageId(null);
    } catch {
      setEditError('Connection error while saving edit.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!session || !activeRoom) return;
    if (transportMode === 'firebase') {
      const targetMsg = (messagesByRoom[activeRoom.id] || []).find((m) => m.id === messageId);
      if (!targetMsg) return;
      const res = await firebaseDeleteMessage(session.user, activeRoom, targetMsg);
      if (res.ok) {
        setMessagesByRoom((prev) => ({
          ...prev,
          [activeRoom.id]: removeMessageById(prev[activeRoom.id] || [], messageId),
        }));
      }
      return;
    }

    if (transportMode === 'local') {
      const res = offlineDeleteMessage(session.user.usernameKey, messageId);
      if (res.ok) {
        const snap = offlineGetState(session.user.usernameKey);
        if (snap) applyServerState(snap);
        offlineChannelRef.current?.post({ type: 'sync' });
      }
      return;
    }

    try {
      const res = await fetch(
        resolveBackendUrl(`/api/local-chat/messages/${encodeURIComponent(messageId)}`),
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${session.token}` },
        }
      );
      if (res.ok) {
        setMessagesByRoom((prev) => ({
          ...prev,
          [activeRoom.id]: removeMessageById(prev[activeRoom.id] || [], messageId),
        }));
      }
    } catch {}
  };

  const handleCopyMessage = (msg: ChatMessage) => {
    try {
      void navigator.clipboard?.writeText(msg.text);
      setCopiedMessageId(msg.id);
      window.setTimeout(() => {
        setCopiedMessageId((prev) => (prev === msg.id ? null : prev));
      }, 1400);
    } catch {}
  };

  const refreshServerStateNow = async () => {
    if (!session || transportMode === 'firebase') return;
    if (transportMode === 'local') {
      const snap = offlineGetState(session.user.usernameKey);
      if (snap) applyServerState(snap);
      offlineChannelRef.current?.post({ type: 'sync' });
      return;
    }
    try {
      const res = await fetch(resolveBackendUrl('/api/local-chat/state'), {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as ChatStatePayload;
        applyServerState(data);
      }
    } catch {}
  };

  const handleSetRole = async (targetUsername: string, role: 'moderator' | 'member') => {
    if (!session) return;
    if (transportMode === 'firebase') {
      const target = users.find((u) => u.username.toLowerCase() === targetUsername.toLowerCase());
      if (target) await firebaseSetUserRole(session.user, target, role);
      return;
    }
    if (transportMode === 'local') {
      offlineSetUserRole(session.user.usernameKey, targetUsername, role);
      await refreshServerStateNow();
      return;
    }
    await fetch(resolveBackendUrl('/api/local-chat/moderation/role'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ targetUsername, role }),
    });
    await refreshServerStateNow();
  };

  const handleSetMute = async (targetUsername: string, durationMinutes: number | null) => {
    if (!session) return;
    if (transportMode === 'firebase') {
      const target = users.find((u) => u.username.toLowerCase() === targetUsername.toLowerCase());
      if (target) await firebaseSetUserMute(session.user, target, durationMinutes);
      return;
    }
    if (transportMode === 'local') {
      offlineSetUserMute(session.user.usernameKey, targetUsername, durationMinutes);
      await refreshServerStateNow();
      return;
    }
    await fetch(resolveBackendUrl('/api/local-chat/moderation/mute'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ targetUsername, durationMinutes }),
    });
    await refreshServerStateNow();
  };

  const handleSetBan = async (targetUsername: string, banned: boolean) => {
    if (!session) return;
    if (transportMode === 'firebase') {
      const target = users.find((u) => u.username.toLowerCase() === targetUsername.toLowerCase());
      if (target) await firebaseSetUserBan(session.user, target, banned);
      return;
    }
    if (transportMode === 'local') {
      offlineSetUserBan(session.user.usernameKey, targetUsername, banned);
      await refreshServerStateNow();
      return;
    }
    await fetch(resolveBackendUrl('/api/local-chat/moderation/ban'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ targetUsername, banned }),
    });
    await refreshServerStateNow();
  };

  const handleUpdateModeration = async (patch: Pick<ChatModerationSettings, 'lockedRoomIds'>) => {
    if (!session) return;
    if (transportMode === 'firebase') {
      await firebaseUpdateModerationLocks(session.user, patch.lockedRoomIds);
      return;
    }
    if (transportMode === 'local') {
      offlineUpdateModerationSettings(session.user.usernameKey, patch);
      await refreshServerStateNow();
      return;
    }
    await fetch(resolveBackendUrl('/api/local-chat/moderation/settings'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(patch),
    });
    await refreshServerStateNow();
  };

  const handleClearRoom = async (roomId: string) => {
    if (!session) return;
    if (transportMode === 'firebase') {
      const targetRoom = rooms.find((r) => r.id === roomId);
      if (targetRoom) await firebaseClearRoomMessages(session.user, targetRoom);
      return;
    }
    if (transportMode === 'local') {
      offlineClearRoomMessages(session.user.usernameKey, roomId);
      await refreshServerStateNow();
      return;
    }
    await fetch(resolveBackendUrl('/api/local-chat/moderation/clear-room'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ roomId }),
    });
    await refreshServerStateNow();
  };

  // Custom Roles & Effects handlers (sync across Firebase, Server, and Local)
  const handleSaveCustomRole = async (input: {
    id?: string;
    name: string;
    color: string;
    secondaryColor?: string;
    animation: ChatRoleAnimation;
    icon: ChatRoleIcon;
  }): Promise<{ ok: true; role: ChatCustomRole } | { ok: false; error: string }> => {
    if (!session) return { ok: false, error: 'Sign in required.' };

    if (transportMode === 'firebase') {
      const res = await firebaseSaveCustomRole(session.user, input, customRoles);
      if (res.ok) {
        setCustomRoles((prev) => {
          const exists = prev.some((r) => r.id === res.role.id);
          return exists
            ? prev.map((r) => (r.id === res.role.id ? res.role : r))
            : [...prev, res.role];
        });
      }
      return res;
    }

    if (transportMode === 'local') {
      const res = offlineSaveCustomRole(session.user.usernameKey, input);
      if (res.ok) {
        await refreshServerStateNow();
      }
      return res;
    }

    try {
      const res = await fetch(resolveBackendUrl('/api/local-chat/roles'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(input),
      });
      const payload = await res.json();
      if (!res.ok) {
        return { ok: false, error: String(payload?.error || 'Could not save role.') };
      }
      if (Array.isArray(payload.customRoles)) {
        setCustomRoles(payload.customRoles);
      }
      return { ok: true, role: payload.role as ChatCustomRole };
    } catch {
      return { ok: false, error: 'Network error while saving role.' };
    }
  };

  const handleDeleteCustomRole = async (
    roleId: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!session) return { ok: false, error: 'Sign in required.' };

    if (transportMode === 'firebase') {
      const res = await firebaseDeleteCustomRole(session.user, roleId, users);
      if (res.ok) {
        setCustomRoles((prev) => prev.filter((r) => r.id !== roleId));
        setUsers((prev) =>
          prev.map((u) => ({
            ...u,
            customRoleIds: (u.customRoleIds || []).filter((id) => id !== roleId),
          }))
        );
      }
      return res;
    }

    if (transportMode === 'local') {
      const res = offlineDeleteCustomRole(session.user.usernameKey, roleId);
      if (res.ok) await refreshServerStateNow();
      return res;
    }

    try {
      const res = await fetch(
        resolveBackendUrl(`/api/local-chat/roles/${encodeURIComponent(roleId)}`),
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${session.token}` },
        }
      );
      const payload = await res.json();
      if (!res.ok) {
        return { ok: false, error: String(payload?.error || 'Could not delete role.') };
      }
      await refreshServerStateNow();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while deleting role.' };
    }
  };

  const handleAssignUserCustomRoles = async (
    targetUsername: string,
    roleIds: string[]
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!session) return { ok: false, error: 'Sign in required.' };

    if (transportMode === 'firebase') {
      const target = users.find((u) => u.username.toLowerCase() === targetUsername.toLowerCase());
      if (!target) return { ok: false, error: 'Member not found.' };
      const res = await firebaseAssignUserCustomRoles(session.user, target, roleIds, customRoles);
      if (!res.ok) return res;
      setUsers((prev) =>
        prev.map((u) =>
          u.usernameKey === target.usernameKey ? { ...u, customRoleIds: res.customRoleIds } : u
        )
      );
      if (target.usernameKey === session.user.usernameKey) {
        setSession((prev) =>
          prev ? { ...prev, user: { ...prev.user, customRoleIds: res.customRoleIds } } : prev
        );
      }
      return { ok: true };
    }

    if (transportMode === 'local') {
      const res = offlineAssignUserCustomRoles(session.user.usernameKey, targetUsername, roleIds);
      if (res.ok) await refreshServerStateNow();
      return res;
    }

    try {
      const res = await fetch(resolveBackendUrl('/api/local-chat/roles/assign'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ targetUsername, roleIds }),
      });
      const payload = await res.json();
      if (!res.ok) {
        return { ok: false, error: String(payload?.error || 'Could not assign role.') };
      }
      await refreshServerStateNow();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while assigning role.' };
    }
  };

  const handleUpdateMyAvatarColor = async (hex: string) => {
    if (!session) return;
    setShowColorPopover(false);
    if (transportMode === 'firebase') {
      const res = await firebaseUpdateAvatarColor(session.user, hex);
      if (res.ok) {
        setSession((prev) =>
          prev ? { ...prev, user: { ...prev.user, avatarColor: res.avatarColor } } : prev
        );
      }
      return;
    }
    if (transportMode === 'local') {
      offlineUpdateAvatarColor(session.user.usernameKey, hex);
      await refreshServerStateNow();
      return;
    }
    try {
      await fetch(resolveBackendUrl('/api/local-chat/profile/color'), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ avatarColor: hex }),
      });
      await refreshServerStateNow();
    } catch {}
  };

  const handleQuickToggleRoleOnMember = async (member: ChatUserPublic, roleId: string) => {
    const current = member.customRoleIds || [];
    const next = current.includes(roleId)
      ? current.filter((id) => id !== roleId)
      : [...current, roleId];
    setQuickAssignBusyId(roleId);
    try {
      await handleAssignUserCustomRoles(member.username, next);
    } finally {
      setQuickAssignBusyId(null);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setChannelError(null);
    const check = validateChatRoomName(newChannelName);
    if (!check.ok) {
      setChannelError(check.error);
      return;
    }

    setChannelBusy(true);
    try {
      if (transportMode === 'firebase') {
        const res = await firebaseCreateChannel(session.user, {
          name: check.name,
          topic: newChannelTopic.trim(),
        });
        if (!res.ok) {
          setChannelError(res.error);
          return;
        }
        setRooms((prev) => upsertRoomIdempotent(prev, res.room));
        setMessagesByRoom((prev) => ({ ...prev, [res.room.id]: prev[res.room.id] || [] }));
        setActiveRoomId(res.room.id);
        setShowCreateChannel(false);
        setNewChannelName('');
        setNewChannelTopic('');
        return;
      }

      if (transportMode === 'local') {
        const res = offlineCreateChannel(session.user.usernameKey, {
          name: check.name,
          topic: newChannelTopic.trim(),
        });
        if (!res.ok) {
          setChannelError(res.error);
          return;
        }
        setRooms((prev) => upsertRoomIdempotent(prev, res.room));
        setMessagesByRoom((prev) => ({ ...prev, [res.room.id]: [] }));
        setActiveRoomId(res.room.id);
        setShowCreateChannel(false);
        setNewChannelName('');
        setNewChannelTopic('');
        offlineChannelRef.current?.post({ type: 'sync' });
        return;
      }

      const res = await fetch(resolveBackendUrl('/api/local-chat/rooms'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ name: check.name, topic: newChannelTopic.trim() }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setChannelError(String(payload?.error || 'Could not create channel.'));
        return;
      }
      if (payload?.room) {
        setRooms((prev) => upsertRoomIdempotent(prev, payload.room));
        setMessagesByRoom((prev) => ({ ...prev, [payload.room.id]: prev[payload.room.id] || [] }));
        setActiveRoomId(payload.room.id);
      }
      setShowCreateChannel(false);
      setNewChannelName('');
      setNewChannelTopic('');
    } catch {
      setChannelError('Network error while creating channel.');
    } finally {
      setChannelBusy(false);
    }
  };

  const handleOpenDm = async (targetUser: ChatUserPublic) => {
    if (!session || targetUser.usernameKey === session.user.usernameKey) return;
    setInspectMemberKey(null);

    if (transportMode === 'firebase') {
      const res = await firebaseOpenOrCreateDm(session.user, targetUser);
      if (res.ok) {
        setRooms((prev) => upsertRoomIdempotent(prev, res.room));
        setMessagesByRoom((prev) => ({ ...prev, [res.room.id]: prev[res.room.id] || [] }));
        setActiveRoomId(res.room.id);
      }
      return;
    }

    if (transportMode === 'local') {
      const res = offlineOpenOrCreateDm(session.user.usernameKey, targetUser.username);
      if (res.ok) {
        setRooms((prev) => upsertRoomIdempotent(prev, res.room));
        setMessagesByRoom((prev) => ({ ...prev, [res.room.id]: prev[res.room.id] || [] }));
        setActiveRoomId(res.room.id);
        offlineChannelRef.current?.post({ type: 'sync' });
      }
      return;
    }

    try {
      const res = await fetch(resolveBackendUrl('/api/local-chat/dm'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ targetUsername: targetUser.username }),
      });
      const payload = await res.json();
      if (res.ok && payload?.room) {
        setRooms((prev) => upsertRoomIdempotent(prev, payload.room));
        setMessagesByRoom((prev) => ({ ...prev, [payload.room.id]: prev[payload.room.id] || [] }));
        setActiveRoomId(payload.room.id);
      }
    } catch {}
  };

  const channels = useMemo(() => rooms.filter((r) => r.type === 'channel'), [rooms]);
  const dmRooms = useMemo(() => rooms.filter((r) => r.type === 'dm'), [rooms]);
  const activeTypers = useMemo(() => {
    if (!activeRoom) return [];
    return Object.values(typingByRoom[activeRoom.id] || {});
  }, [activeRoom, typingByRoom]);

  const activeRoomDisplayName = activeRoom
    ? getRoomDisplayName(activeRoom, session?.user.usernameKey || '', users)
    : 'general';

  const activeDmPeer = useMemo(() => {
    if (!activeRoom || activeRoom.type !== 'dm' || !session) return null;
    const otherKey = activeRoom.members.find((m) => m !== session.user.usernameKey);
    return otherKey ? users.find((u) => u.usernameKey === otherKey) || null : null;
  }, [activeRoom, session, users]);

  const { activeUsers, inactiveUsers } = useMemo(
    () => partitionActiveInactiveUsers(users),
    [users]
  );

  const memberFilter = memberSearchQuery.trim().toLowerCase();
  const filteredActiveUsers = useMemo(
    () =>
      memberFilter
        ? activeUsers.filter((u) => u.username.toLowerCase().includes(memberFilter))
        : activeUsers,
    [activeUsers, memberFilter]
  );
  const filteredInactiveUsers = useMemo(
    () =>
      memberFilter
        ? inactiveUsers.filter((u) => u.username.toLowerCase().includes(memberFilter))
        : inactiveUsers,
    [inactiveUsers, memberFilter]
  );

  const inspectedMember = useMemo(
    () => (inspectMemberKey ? users.find((u) => u.usernameKey === inspectMemberKey) || null : null),
    [inspectMemberKey, users]
  );

  const selfPrimaryRole = useMemo(
    () => resolvePrimaryCustomRole(session?.user, customRoles),
    [session?.user, customRoles]
  );
  const selfCustomRoles = useMemo(
    () => resolveUserCustomRoles(session?.user, customRoles),
    [session?.user, customRoles]
  );

  const isCurrentUserMod = isModeratorRole(session?.user.role);
  const canManageRoles = canManageCustomRoles(session?.user.role);
  const isCurrentUserMuted = session ? isUserMuted(session.user) : false;
  const isActiveRoomLocked = Boolean(
    activeRoom?.type === 'channel' && moderation.lockedRoomIds.includes(activeRoom.id)
  );
  const composerBlockedReason = isCurrentUserMuted
    ? 'You are muted by a moderator and cannot send messages right now.'
    : isActiveRoomLocked && !isCurrentUserMod
    ? `Channel #${activeRoomDisplayName} is locked by a moderator.`
    : null;

  const isRightDrawerOpen = showMembersPanel || (isCurrentUserMod && showModPanel);

  return (
    <div
      data-testid="win11-local-chat-app"
      className={`w-full h-full flex flex-col select-none font-sans overflow-hidden relative ${
        isDark ? 'bg-[#1e1f22] text-[#f3f4f6]' : 'bg-[#f3f5f8] text-[#111827]'
      }`}
    >
      {/* 1. Windows 11 Seamless Titlebar */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className={`h-[38px] pl-3.5 pr-[140px] flex items-center justify-between gap-3 shrink-0 cursor-default border-b ${
          isDark
            ? 'bg-[#1c1d20] border-white/[0.07]'
            : 'bg-[#eff2f6] border-black/[0.07]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <ChatIcon size={16} className="shrink-0" />
          <span className="text-[12.5px] font-semibold tracking-[-0.01em] truncate">
            Local Chat
          </span>
          {session && activeRoom && (
            <span className="text-[11.5px] opacity-55 truncate hidden sm:inline">
              · {activeRoom.type === 'dm' ? activeRoomDisplayName : `#${activeRoomDisplayName}`}
            </span>
          )}
          {session && !wsConnected && (
            <span className="text-[11px] opacity-60 whitespace-nowrap shrink-0">
              · Reconnecting…
            </span>
          )}
        </div>
      </div>

      {/* 2. Authentication Gate (Username + Password only — NO email) */}
      {!session ? (
        <div
          className={`flex-1 overflow-y-auto flex items-center justify-center p-6 select-text ${
            isDark
              ? 'bg-gradient-to-br from-[#1b1c20] via-[#1f2229] to-[#191b22]'
              : 'bg-gradient-to-br from-[#eef4fb] via-[#f6f8fb] to-[#eef2f9]'
          }`}
        >
          <div
            data-testid="local-chat-auth-gate"
            className={`w-full max-w-[430px] rounded-[12px] border p-6 sm:p-7 flex flex-col gap-5 shadow-lg ${
              isDark
                ? 'bg-[#25262b] border-white/[0.1]'
                : 'bg-white border-black/[0.09]'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div className="relative shrink-0">
                {authTab === 'signup' ? (
                  <span
                    style={{ backgroundColor: selectedColor }}
                    className="w-11 h-11 rounded-full text-white text-[14px] font-bold flex items-center justify-center shadow-sm transition-colors"
                  >
                    {usernameInput.trim() ? getInitials(usernameInput.trim()) : 'LC'}
                  </span>
                ) : (
                  <div className="w-11 h-11 rounded-[10px] bg-[#0078d4]/10 dark:bg-[#4cc2ff]/15 flex items-center justify-center">
                    <ChatIcon size={28} />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-[18px] font-semibold tracking-tight leading-snug">
                  {authTab === 'signin' ? 'Sign in to Local Chat' : 'Create your chat profile'}
                </h1>
                <p className="text-[12.5px] opacity-70 mt-0.5">
                  Real-time channels, DMs, and custom animated roles.
                </p>
              </div>
            </div>

            {/* Segmented Mode Selector */}
            <div
              role="tablist"
              aria-label="Account mode"
              className={`grid grid-cols-2 p-1 rounded-[8px] border ${
                isDark ? 'bg-[#1a1b1e] border-white/[0.08]' : 'bg-[#f1f3f6] border-black/[0.07]'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'signin'}
                onClick={() => {
                  setAuthTab('signin');
                  setAuthError(null);
                }}
                className={`py-2 px-3 rounded-[6px] text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                  authTab === 'signin'
                    ? isDark
                      ? 'bg-[#31333a] text-white shadow-xs'
                      : 'bg-white text-[#111827] shadow-xs'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'signup'}
                onClick={() => {
                  setAuthTab('signup');
                  setAuthError(null);
                }}
                className={`py-2 px-3 rounded-[6px] text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                  authTab === 'signup'
                    ? isDark
                      ? 'bg-[#31333a] text-white shadow-xs'
                      : 'bg-white text-[#111827] shadow-xs'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="local-chat-username" className="text-[12.5px] font-medium">
                  Username
                </label>
                <input
                  id="local-chat-username"
                  type="text"
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => {
                    setUsernameInput(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder="Choose a username (e.g. alex_99)"
                  className={`w-full px-3.5 py-2.5 rounded-[7px] border text-[13.5px] outline-none transition-colors ${
                    isDark
                      ? 'bg-[#1a1b1e] border-white/[0.12] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
                      : 'bg-[#f9fafb] border-black/[0.12] focus:border-[#0078d4] text-[#111827] placeholder:text-neutral-400'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="local-chat-password" className="text-[12.5px] font-medium">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="local-chat-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder={
                      authTab === 'signup' ? 'At least 6 characters' : 'Enter your password'
                    }
                    className={`w-full pl-3.5 pr-10 py-2.5 rounded-[7px] border text-[13.5px] outline-none transition-colors ${
                      isDark
                        ? 'bg-[#1a1b1e] border-white/[0.12] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
                        : 'bg-[#f9fafb] border-black/[0.12] focus:border-[#0078d4] text-[#111827] placeholder:text-neutral-400'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded opacity-65 hover:opacity-100 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {authTab === 'signup' && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="local-chat-confirm" className="text-[12.5px] font-medium">
                      Confirm password
                    </label>
                    <input
                      id="local-chat-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPasswordInput}
                      onChange={(e) => {
                        setConfirmPasswordInput(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      placeholder="Re-enter your password"
                      className={`w-full px-3.5 py-2.5 rounded-[7px] border text-[13.5px] outline-none transition-colors ${
                        isDark
                          ? 'bg-[#1a1b1e] border-white/[0.12] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
                          : 'bg-[#f9fafb] border-black/[0.12] focus:border-[#0078d4] text-[#111827] placeholder:text-neutral-400'
                      }`}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-[12.5px] font-medium">Avatar color</span>
                    <div
                      role="radiogroup"
                      aria-label="Avatar color"
                      className="flex items-center gap-2.5 flex-wrap"
                    >
                      {CHAT_AVATAR_COLORS.map((hex) => {
                        const isSelected = selectedColor === hex;
                        return (
                          <button
                            key={hex}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={`Avatar color ${hex}`}
                            onClick={() => setSelectedColor(hex)}
                            style={{ backgroundColor: hex }}
                            className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                              isSelected
                                ? 'ring-2 ring-offset-2 ring-[#0078d4] dark:ring-[#4cc2ff] dark:ring-offset-[#25262b] scale-105'
                                : 'opacity-85 hover:opacity-100'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3 py-2.5 rounded-[7px] bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-[12.5px]"
                >
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 rounded-[7px] bg-[#0078d4] hover:bg-[#106ebe] disabled:opacity-50 text-white text-[13.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                {authBusy
                  ? 'Please wait...'
                  : authTab === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* 3. Authenticated Real-Time Cross-Device Chat Workspace */
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          {/* Left Navigation Sidebar (Channels, DMs, Roles Studio & Profile) */}
          <aside
            className={`w-[232px] shrink-0 flex flex-col border-r min-h-0 ${
              isDark
                ? 'bg-[#202226] border-white/[0.07]'
                : 'bg-[#f4f6f9] border-black/[0.07]'
            }`}
          >
            <div className="flex-1 overflow-y-auto px-2.5 py-3 flex flex-col gap-5">
              {/* Channels Section */}
              <section>
                <div className="flex items-center justify-between px-2 mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider opacity-60">
                    Channels
                  </span>
                  <button
                    type="button"
                    aria-label="Create channel"
                    onClick={() => {
                      setShowCreateChannel((v) => !v);
                      setChannelError(null);
                    }}
                    className="p-1 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] opacity-75 hover:opacity-100 cursor-pointer"
                    title="Create channel"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {showCreateChannel && (
                  <form
                    onSubmit={handleCreateChannel}
                    className={`chat-popover-in mb-2.5 p-2.5 rounded-[8px] border flex flex-col gap-2 ${
                      isDark
                        ? 'bg-[#18191c] border-white/[0.1]'
                        : 'bg-white border-black/[0.1] shadow-xs'
                    }`}
                  >
                    <input
                      type="text"
                      aria-label="New channel name"
                      value={newChannelName}
                      onChange={(e) => {
                        setNewChannelName(e.target.value);
                        if (channelError) setChannelError(null);
                      }}
                      placeholder="channel-name"
                      className={`w-full px-2.5 py-1.5 rounded-[5px] border text-[12.5px] outline-none ${
                        isDark
                          ? 'bg-[#25262b] border-white/[0.12] text-white'
                          : 'bg-[#f9fafb] border-black/[0.12] text-[#111827]'
                      }`}
                    />
                    <input
                      type="text"
                      aria-label="Channel topic"
                      value={newChannelTopic}
                      onChange={(e) => setNewChannelTopic(e.target.value)}
                      placeholder="Topic (optional)"
                      className={`w-full px-2.5 py-1.5 rounded-[5px] border text-[12px] outline-none ${
                        isDark
                          ? 'bg-[#25262b] border-white/[0.12] text-white'
                          : 'bg-[#f9fafb] border-black/[0.12] text-[#111827]'
                      }`}
                    />
                    {channelError && (
                      <p className="text-[11.5px] text-red-600 dark:text-red-400">{channelError}</p>
                    )}
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateChannel(false);
                          setChannelError(null);
                        }}
                        className="px-2.5 py-1 rounded text-[12px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={channelBusy}
                        className="px-2.5 py-1 rounded bg-[#0078d4] hover:bg-[#106ebe] text-white text-[12px] font-medium cursor-pointer disabled:opacity-50"
                      >
                        Create
                      </button>
                    </div>
                  </form>
                )}

                <ul className="flex flex-col gap-0.5">
                  {channels.map((room) => {
                    const isActive = activeRoom?.id === room.id;
                    const unread = unreadByRoom[room.id] || 0;
                    const locked = moderation.lockedRoomIds.includes(room.id);
                    return (
                      <li key={room.id}>
                        <button
                          type="button"
                          onClick={() => setActiveRoomId(room.id)}
                          className={`relative w-full flex items-center justify-between gap-2 px-2.5 py-[7px] rounded-[6px] text-[13px] transition-all cursor-pointer ${
                            isActive
                              ? isDark
                                ? 'bg-white/[0.09] text-white font-semibold'
                                : 'bg-white text-[#005a9e] font-semibold shadow-2xs ring-1 ring-black/[0.06]'
                              : 'opacity-85 hover:opacity-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.055]'
                          }`}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-[#0078d4] dark:bg-[#4cc2ff]"
                            />
                          )}
                          <span className="flex items-center gap-2 min-w-0">
                            {locked ? (
                              <Lock size={13} className="shrink-0 text-amber-500" />
                            ) : (
                              <Hash
                                size={14}
                                className={`shrink-0 ${isActive ? 'text-[#0078d4] dark:text-[#60cdff]' : 'opacity-60'}`}
                              />
                            )}
                            <span className="truncate">{room.name}</span>
                          </span>
                          {unread > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#0078d4] text-white text-[10.5px] font-semibold tabular-nums flex items-center justify-center shrink-0">
                              {unread}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Direct Messages Section */}
              {dmRooms.length > 0 && (
                <section>
                  <div className="px-2 mb-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider opacity-60">
                      Direct Messages
                    </span>
                  </div>
                  <ul className="flex flex-col gap-0.5">
                    {dmRooms.map((room) => {
                      const isActive = activeRoom?.id === room.id;
                      const label = getRoomDisplayName(room, session.user.usernameKey, users);
                      const unread = unreadByRoom[room.id] || 0;
                      const otherKey = room.members.find((m) => m !== session.user.usernameKey);
                      const peer = otherKey ? users.find((u) => u.usernameKey === otherKey) : null;
                      const peerRole = resolvePrimaryCustomRole(peer, customRoles);
                      return (
                        <li key={room.id}>
                          <button
                            type="button"
                            onClick={() => setActiveRoomId(room.id)}
                            className={`relative w-full flex items-center justify-between gap-2 px-2.5 py-[6px] rounded-[6px] text-[13px] transition-all cursor-pointer ${
                              isActive
                                ? isDark
                                  ? 'bg-white/[0.09] text-white font-semibold'
                                  : 'bg-white text-[#005a9e] font-semibold shadow-2xs ring-1 ring-black/[0.06]'
                                : 'opacity-85 hover:opacity-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.055]'
                            }`}
                          >
                            {isActive && (
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-[#0078d4] dark:bg-[#4cc2ff]"
                              />
                            )}
                            <span className="flex items-center gap-2 min-w-0">
                              {peer ? (
                                <ChatAvatar
                                  username={peer.username}
                                  avatarColor={peer.avatarColor}
                                  primaryRole={peerRole}
                                  online={peer.online}
                                  showPresence
                                  isDark={isDark}
                                  size="sm"
                                  ringSurfaceClass={isDark ? 'border-[#202226]' : 'border-[#f4f6f9]'}
                                />
                              ) : (
                                <MessageSquare size={14} className="shrink-0 opacity-65" />
                              )}
                              <ChatStyledUsername
                                username={label}
                                primaryRole={peerRole}
                                isDark={isDark}
                                className="truncate"
                              />
                            </span>
                            {unread > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#0078d4] text-white text-[10.5px] font-semibold tabular-nums flex items-center justify-center shrink-0">
                                {unread}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {/* Workspace Tools: Roles Studio & Members Directory */}
              <section className="mt-auto pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-col gap-1">
                <button
                  type="button"
                  data-testid="sidebar-roles-studio-btn"
                  onClick={() => {
                    setStudioInitialRoleId(null);
                    setShowRolesStudio(true);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                    showRolesStudio
                      ? isDark
                        ? 'bg-[#8b5cf6]/25 text-[#c4b5fd]'
                        : 'bg-[#8b5cf6]/12 text-[#6d28d9]'
                      : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Sparkles size={14} className="shrink-0 text-[#8b5cf6] dark:text-[#a78bfa]" />
                    <span className="truncate">Roles &amp; Effects</span>
                  </span>
                  <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                    {customRoles.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMembersPanel(true);
                    setShowModPanel(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] text-[12.5px] transition-colors cursor-pointer ${
                    showMembersPanel && !showModPanel
                      ? isDark
                        ? 'bg-[#0078d4]/20 text-[#7cc4ff] font-medium'
                        : 'bg-[#0078d4]/10 text-[#005a9e] font-medium'
                      : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Users size={14} className="shrink-0 opacity-80" />
                    <span className="truncate">All Members</span>
                  </span>
                  <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                    {activeUsers.length}/{users.length}
                  </span>
                </button>
              </section>
            </div>

            {/* Signed-in User Profile Card */}
            <div
              className={`relative px-3 py-2.5 border-t flex items-center justify-between gap-2 shrink-0 ${
                isDark ? 'border-white/[0.07] bg-[#18191c]' : 'border-black/[0.07] bg-[#eaeef3]'
              }`}
            >
              {showColorPopover && (
                <div
                  className={`chat-popover-in absolute bottom-full left-2.5 right-2.5 mb-2 p-3 rounded-[8px] border shadow-xl z-30 ${
                    isDark
                      ? 'bg-[#26272c] border-white/[0.12]'
                      : 'bg-white border-black/[0.12]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11.5px] font-semibold">My Avatar Color</span>
                    <button
                      type="button"
                      onClick={() => setShowColorPopover(false)}
                      className="p-0.5 rounded opacity-65 hover:opacity-100 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CHAT_ROLE_COLOR_PRESETS.slice(0, 10).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Set avatar color ${hex}`}
                        onClick={() => void handleUpdateMyAvatarColor(hex)}
                        style={{ backgroundColor: hex }}
                        className={`w-5 h-5 rounded-full cursor-pointer transition-transform hover:scale-110 ${
                          session.user.avatarColor.toUpperCase() === hex.toUpperCase()
                            ? 'ring-2 ring-offset-1 ring-[#0078d4] dark:ring-[#60cdff]'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowColorPopover((v) => !v)}
                  title="Change your avatar color"
                  className="cursor-pointer rounded-full focus-visible:outline-none"
                >
                  <ChatAvatar
                    username={session.user.username}
                    avatarColor={session.user.avatarColor}
                    primaryRole={selfPrimaryRole}
                    online
                    showPresence
                    isDark={isDark}
                    size="sm"
                    ringSurfaceClass={isDark ? 'border-[#18191c]' : 'border-[#eaeef3]'}
                  />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ChatStyledUsername
                      username={session.user.username}
                      primaryRole={selfPrimaryRole}
                      isDark={isDark}
                      className="text-[12.5px] font-semibold truncate leading-tight"
                    />
                  </div>
                  <div className="flex items-center gap-1 mt-0.5 truncate">
                    {selfCustomRoles[0] ? (
                      <ChatRoleBadge role={selfCustomRoles[0]} isDark={isDark} size="xs" />
                    ) : (
                      <span className="text-[10.5px] opacity-60 leading-tight">
                        {session.user.role === 'owner'
                          ? 'Owner'
                          : session.user.role === 'moderator'
                          ? 'Moderator'
                          : 'Online'}
                        {isCurrentUserMuted ? ' · Muted' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Change avatar color"
                  title="Change avatar color"
                  onClick={() => setShowColorPopover((v) => !v)}
                  className="p-1.5 rounded-[5px] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <Palette size={13} />
                </button>
                <button
                  type="button"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={() => void handleSignOut()}
                  className="p-1.5 rounded-[5px] hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <LogOut size={13} />
                </button>
              </div>
            </div>
          </aside>

          {/* Main Conversation Panel */}
          <main
            className={`flex-1 flex flex-col min-w-0 min-h-0 ${
              isDark ? 'bg-[#1a1b1e]' : 'bg-white'
            }`}
          >
            {/* Room Header */}
            <header
              className={`px-4 py-2.5 border-b flex items-center justify-between gap-3 shrink-0 ${
                isDark ? 'bg-[#1e1f23] border-white/[0.07]' : 'bg-[#fbfcfe] border-black/[0.07]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {activeRoom?.type === 'dm' && activeDmPeer ? (
                  <ChatAvatar
                    username={activeDmPeer.username}
                    avatarColor={activeDmPeer.avatarColor}
                    primaryRole={resolvePrimaryCustomRole(activeDmPeer, customRoles)}
                    online={activeDmPeer.online}
                    showPresence
                    isDark={isDark}
                    size="sm"
                    ringSurfaceClass={isDark ? 'border-[#1e1f23]' : 'border-[#fbfcfe]'}
                  />
                ) : (
                  <div
                    className={`w-8 h-8 rounded-[7px] flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-white/[0.06] text-[#60cdff]' : 'bg-[#0078d4]/10 text-[#0078d4]'
                    }`}
                  >
                    <Hash size={16} />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[14.5px] font-semibold truncate leading-tight">
                      {activeRoomDisplayName}
                    </h2>
                    {isActiveRoomLocked && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium shrink-0">
                        <Lock size={11} />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11.5px] opacity-65 mt-0.5 truncate">
                    {!isRightDrawerOpen && (
                      <>
                        <span className="truncate">
                          {activeRoom?.topic ||
                            (activeRoom?.type === 'dm' ? 'Private direct message' : 'Shared channel')}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="tabular-nums whitespace-nowrap shrink-0 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {activeUsers.length} active
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Live Message Filter */}
                <div
                  className={`relative shrink-0 transition-all ${
                    isRightDrawerOpen ? 'w-[116px]' : 'w-[158px]'
                  }`}
                >
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none"
                  />
                  <input
                    type="text"
                    aria-label="Search messages"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isRightDrawerOpen ? 'Search' : 'Search messages'}
                    className={`w-full pl-7 pr-6 py-1.5 rounded-[6px] border text-[12px] outline-none ${
                      isDark
                        ? 'bg-[#25262b] border-white/[0.1] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
                        : 'bg-[#f4f6f9] border-black/[0.1] focus:border-[#0078d4] text-[#111827] placeholder:text-neutral-400'
                    }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Roles Studio Header Button */}
                <button
                  type="button"
                  data-testid="local-chat-roles-btn"
                  aria-label="Roles & Effects"
                  onClick={() => {
                    setStudioInitialRoleId(null);
                    setShowRolesStudio(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showRolesStudio
                      ? isDark
                        ? 'bg-[#8b5cf6]/25 border-[#a78bfa]/50 text-[#ddd6fe]'
                        : 'bg-[#8b5cf6]/12 border-[#8b5cf6]/35 text-[#6d28d9]'
                      : isDark
                      ? 'bg-[#25262b] border-white/[0.1] hover:bg-white/[0.08]'
                      : 'bg-[#f4f6f9] border-black/[0.1] hover:bg-black/[0.05]'
                  }`}
                >
                  <Sparkles size={13} className="text-[#8b5cf6] dark:text-[#a78bfa]" />
                  <span>Roles</span>
                </button>

                {/* Members Toggle Button */}
                <button
                  type="button"
                  data-testid="local-chat-members-toggle"
                  aria-label="Members"
                  aria-expanded={showMembersPanel && !showModPanel}
                  onClick={() => {
                    if (showMembersPanel && !showModPanel) {
                      setShowMembersPanel(false);
                    } else {
                      setShowMembersPanel(true);
                      setShowModPanel(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showMembersPanel && !showModPanel
                      ? isDark
                        ? 'bg-[#0078d4]/25 border-[#4cc2ff]/40 text-[#7cc4ff]'
                        : 'bg-[#0078d4]/12 border-[#0078d4]/30 text-[#005a9e]'
                      : isDark
                      ? 'bg-[#25262b] border-white/[0.1] hover:bg-white/[0.08]'
                      : 'bg-[#f4f6f9] border-black/[0.1] hover:bg-black/[0.05]'
                  }`}
                >
                  <Users size={13} />
                  <span>Members</span>
                  <span className="tabular-nums opacity-75">({users.length})</span>
                </button>

                {isCurrentUserMod && (
                  <button
                    type="button"
                    aria-label="Moderation"
                    aria-expanded={showModPanel}
                    onClick={() => {
                      const next = !showModPanel;
                      setShowModPanel(next);
                      if (next) setShowMembersPanel(false);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      showModPanel
                        ? isDark
                          ? 'bg-[#0078d4]/25 border-[#4cc2ff]/40 text-[#7cc4ff]'
                          : 'bg-[#0078d4]/12 border-[#0078d4]/30 text-[#005a9e]'
                        : isDark
                        ? 'bg-[#25262b] border-white/[0.1] hover:bg-white/[0.08]'
                        : 'bg-[#f4f6f9] border-black/[0.1] hover:bg-black/[0.05]'
                    }`}
                  >
                    <Shield size={13} />
                    <span>Mod</span>
                  </button>
                )}
              </div>
            </header>

            {/* Message Feed */}
            <div
              data-testid="local-chat-messages"
              className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-1.5 select-text"
            >
              {activeMessages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
                  <div
                    className={`w-12 h-12 rounded-[12px] flex items-center justify-center mb-3 ${
                      isDark ? 'bg-white/[0.06] text-[#60cdff]' : 'bg-[#0078d4]/10 text-[#0078d4]'
                    }`}
                  >
                    {activeRoom?.type === 'dm' ? <MessageSquare size={22} /> : <Hash size={22} />}
                  </div>
                  <p className="text-[15px] font-semibold">
                    {searchQuery
                      ? 'No messages match your search'
                      : activeRoom?.type === 'dm'
                      ? `Start chatting with ${activeRoomDisplayName}`
                      : `Welcome to #${activeRoomDisplayName}`}
                  </p>
                  <p className="text-[12.5px] opacity-65 mt-1 max-w-sm leading-relaxed">
                    {searchQuery
                      ? 'Try a different keyword or clear the search filter.'
                      : 'Send a message below, or open Roles & Effects to style members with animated role badges.'}
                  </p>
                </div>
              ) : (
                activeMessages.map((msg, idx) => {
                  const prev = idx > 0 ? activeMessages[idx - 1] : null;
                  const currentDay = formatChatDateDivider(msg.createdAt);
                  const prevDay = prev ? formatChatDateDivider(prev.createdAt) : null;
                  const showDateDivider = !prev || currentDay !== prevDay;
                  const grouped =
                    !showDateDivider &&
                    Boolean(prev) &&
                    prev!.authorKey === msg.authorKey &&
                    msg.createdAt - prev!.createdAt < 5 * 60 * 1000;

                  const isOwn = canEditMessage(msg, session.user.usernameKey);
                  const canDelete =
                    Boolean(activeRoom) &&
                    canDeleteMessage(msg, activeRoom!, session.user.usernameKey, session.user.role);
                  const isEditing = editingMessageId === msg.id;
                  const authorProfile = users.find((u) => u.usernameKey === msg.authorKey);
                  const authorRoles = resolveUserCustomRoles(authorProfile, customRoles);
                  const authorPrimaryRole = authorRoles[0] || null;
                  const authorAvatarColor = authorProfile?.avatarColor || msg.authorColor;
                  const authorRoleLabel =
                    authorProfile?.role === 'owner'
                      ? 'Owner'
                      : authorProfile?.role === 'moderator'
                      ? 'Mod'
                      : null;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateDivider && currentDay && (
                        <div className="flex items-center gap-3 my-2.5 select-none">
                          <div className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08]" />
                          <span className="text-[11px] font-semibold opacity-55 px-2">
                            {currentDay}
                          </span>
                          <div className="flex-1 h-px bg-black/[0.07] dark:bg-white/[0.08]" />
                        </div>
                      )}

                      <div
                        data-chat-message-id={msg.id}
                        className={`chat-msg-enter group relative flex items-start gap-3 px-2.5 py-1.5 rounded-[8px] transition-colors ${
                          isDark ? 'hover:bg-white/[0.035]' : 'hover:bg-black/[0.025]'
                        } ${grouped ? 'py-0.5' : 'mt-1.5'}`}
                      >
                        {grouped ? (
                          <div className="w-9 shrink-0 flex items-center justify-end pr-1 pt-1">
                            <span className="text-[10px] opacity-0 group-hover:opacity-45 tabular-nums transition-opacity">
                              {formatChatTimestamp(msg.createdAt)}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (authorProfile) setInspectMemberKey(authorProfile.usernameKey);
                            }}
                            className="mt-0.5 rounded-full cursor-pointer shrink-0 focus-visible:outline-none"
                            title={`Inspect ${msg.authorUsername}`}
                          >
                            <ChatAvatar
                              username={msg.authorUsername}
                              avatarColor={authorAvatarColor}
                              primaryRole={authorPrimaryRole}
                              online={authorProfile?.online}
                              showPresence={Boolean(authorProfile)}
                              isDark={isDark}
                              size="md"
                              ringSurfaceClass={isDark ? 'border-[#1a1b1e]' : 'border-white'}
                            />
                          </button>
                        )}

                        <div className="min-w-0 flex-1">
                          {!grouped && (
                            <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  if (authorProfile) setInspectMemberKey(authorProfile.usernameKey);
                                }}
                                className="text-left hover:underline cursor-pointer"
                              >
                                <ChatStyledUsername
                                  username={msg.authorUsername}
                                  primaryRole={authorPrimaryRole}
                                  isDark={isDark}
                                  className="text-[13.5px] font-semibold leading-snug"
                                />
                              </button>

                              {authorRoles.map((r) => (
                                <ChatRoleBadge key={r.id} role={r} isDark={isDark} size="xs" />
                              ))}

                              {authorRoleLabel && authorRoles.length === 0 && (
                                <span
                                  className={`px-1.5 py-[1px] rounded-[4px] text-[10px] font-semibold ${
                                    isDark
                                      ? 'bg-[#0078d4]/25 text-[#7cc4ff]'
                                      : 'bg-[#0078d4]/12 text-[#005a9e]'
                                  }`}
                                >
                                  {authorRoleLabel}
                                </span>
                              )}

                              <span className="text-[11px] opacity-50 tabular-nums ml-0.5">
                                {formatChatTimestamp(msg.createdAt)}
                              </span>
                            </div>
                          )}

                          {isEditing ? (
                            <form
                              onSubmit={(e) => void handleSaveEditMessage(e, msg.id)}
                              className="flex flex-col gap-1.5 mt-1"
                            >
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  aria-label="Edit message text"
                                  autoFocus
                                  value={editDraft}
                                  maxLength={MAX_MESSAGE_LENGTH}
                                  onChange={(e) => {
                                    setEditDraft(e.target.value);
                                    if (editError) setEditError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                      setEditingMessageId(null);
                                      setEditError(null);
                                    }
                                  }}
                                  className={`flex-1 px-2.5 py-1.5 rounded-[6px] border text-[13px] outline-none ${
                                    isDark
                                      ? 'bg-[#25262b] border-[#4cc2ff] text-white'
                                      : 'bg-white border-[#0078d4] text-[#111827]'
                                  }`}
                                />
                                <button
                                  type="submit"
                                  disabled={editBusy || !editDraft.trim()}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#0078d4] hover:bg-[#106ebe] text-white text-[12px] font-medium cursor-pointer disabled:opacity-50"
                                >
                                  <Check size={13} />
                                  <span>Save</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMessageId(null);
                                    setEditError(null);
                                  }}
                                  className="px-2 py-1.5 rounded-[6px] text-[12px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                              {editError && (
                                <span
                                  role="alert"
                                  className="text-[11.5px] text-red-600 dark:text-red-400"
                                >
                                  {editError}
                                </span>
                              )}
                            </form>
                          ) : (
                            <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                              {msg.text}
                              {msg.editedAt && (
                                <span className="ml-1.5 text-[11px] opacity-50">(edited)</span>
                              )}
                            </p>
                          )}
                        </div>

                        {/* Floating Fluent Hover Action Toolbar */}
                        {!isEditing && (
                          <div
                            className={`absolute -top-2.5 right-2.5 flex items-center gap-0.5 px-1 py-0.5 rounded-[6px] border shadow-sm opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${
                              isDark
                                ? 'bg-[#282a30] border-white/[0.12]'
                                : 'bg-white border-black/[0.1]'
                            }`}
                          >
                            <button
                              type="button"
                              aria-label="Copy message"
                              onClick={() => handleCopyMessage(msg)}
                              className="p-1 rounded hover:bg-black/[0.07] dark:hover:bg-white/[0.1] opacity-75 hover:opacity-100 cursor-pointer"
                              title={copiedMessageId === msg.id ? 'Copied!' : 'Copy text'}
                            >
                              {copiedMessageId === msg.id ? (
                                <Check size={13} className="text-emerald-500" />
                              ) : (
                                <Copy size={13} />
                              )}
                            </button>
                            {isOwn && !isCurrentUserMuted && (
                              <button
                                type="button"
                                aria-label={`Edit message "${msg.text.slice(0, 24)}"`}
                                onClick={() => handleStartEditMessage(msg)}
                                className="p-1 rounded hover:bg-black/[0.07] dark:hover:bg-white/[0.1] opacity-75 hover:opacity-100 cursor-pointer"
                                title="Edit message"
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                aria-label={
                                  isOwn
                                    ? `Delete message "${msg.text.slice(0, 24)}"`
                                    : `Remove message by ${msg.authorUsername}`
                                }
                                onClick={() => void handleDeleteMessage(msg.id)}
                                className="p-1 rounded hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 opacity-75 hover:opacity-100 cursor-pointer"
                                title={isOwn ? 'Delete message' : 'Remove message (Moderator)'}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Typing Indicator & Elevated Fluent Composer */}
            <div className="px-4 pt-1 pb-3.5 shrink-0 relative">
              {/* Quick Emoji Picker Popover */}
              {showEmojiPicker && (
                <div
                  className={`chat-popover-in absolute bottom-full left-4 mb-2 p-2.5 rounded-[10px] border shadow-xl z-30 w-[264px] ${
                    isDark
                      ? 'bg-[#25262c] border-white/[0.12]'
                      : 'bg-white border-black/[0.12]'
                  }`}
                >
                  <div className="flex items-center justify-between px-1 mb-1.5">
                    <span className="text-[11px] font-semibold opacity-65">Quick Reactions</span>
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(false)}
                      className="p-0.5 rounded opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          handleDraftChange(`${messageDraft}${em}`);
                          composerInputRef.current?.focus();
                        }}
                        className="w-7 h-7 rounded-[5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] flex items-center justify-center text-[15px] cursor-pointer transition-transform hover:scale-110"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Animated Typing Row */}
              <div className="h-[18px] px-1 text-[11.5px] opacity-70 mb-1 flex items-center justify-between">
                {activeTypers.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                      <span className="chat-typing-dot w-1.5 h-1.5 rounded-full bg-[#0078d4] dark:bg-[#60cdff]" />
                      <span className="chat-typing-dot chat-typing-dot-2 w-1.5 h-1.5 rounded-full bg-[#0078d4] dark:bg-[#60cdff]" />
                      <span className="chat-typing-dot chat-typing-dot-3 w-1.5 h-1.5 rounded-full bg-[#0078d4] dark:bg-[#60cdff]" />
                    </span>
                    <span>
                      {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is' : 'are'} typing
                    </span>
                  </span>
                ) : (
                  <span />
                )}
                {messageDraft.length > 800 && (
                  <span className="tabular-nums">
                    {messageDraft.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                )}
              </div>

              {(composerBlockedReason || composerError) && (
                <div
                  role="alert"
                  className="mb-2 px-1 flex items-center gap-1.5 text-[12px] text-red-600 dark:text-red-400"
                >
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{composerBlockedReason || composerError}</span>
                </div>
              )}

              <form
                onSubmit={handleSendMessage}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] border transition-colors ${
                  isDark
                    ? 'bg-[#24262b] border-white/[0.1] focus-within:border-[#4cc2ff]'
                    : 'bg-[#f4f6f9] border-black/[0.11] focus-within:border-[#0078d4] focus-within:bg-white'
                }`}
              >
                <button
                  type="button"
                  aria-label="Insert emoji"
                  disabled={Boolean(composerBlockedReason)}
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  className="p-1.5 rounded-[6px] opacity-70 hover:opacity-100 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer disabled:opacity-35"
                  title="Insert emoji"
                >
                  <Smile size={16} />
                </button>
                <input
                  ref={composerInputRef}
                  type="text"
                  aria-label="Message input"
                  disabled={Boolean(composerBlockedReason)}
                  value={messageDraft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  maxLength={MAX_MESSAGE_LENGTH}
                  placeholder={
                    composerBlockedReason
                      ? 'Messaging is currently disabled'
                      : activeRoom?.type === 'dm'
                      ? `Message ${activeRoomDisplayName}`
                      : `Message #${activeRoomDisplayName}`
                  }
                  className="flex-1 bg-transparent py-1.5 text-[13.5px] outline-none placeholder:opacity-55 disabled:opacity-55"
                />
                <button
                  type="submit"
                  disabled={!messageDraft.trim() || Boolean(composerBlockedReason)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[7px] bg-[#0078d4] hover:bg-[#106ebe] disabled:opacity-40 text-white text-[12.5px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Send size={13} />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </main>

          {/* Dedicated Right-Side Members Directory (Shows Animated Roles & Quick-Assign) */}
          {showMembersPanel && !showModPanel && (
            <aside
              data-testid="local-chat-members-panel"
              aria-label="Members directory"
              className={`w-[258px] shrink-0 flex flex-col border-l min-h-0 ${
                isDark
                  ? 'bg-[#202226] border-white/[0.07]'
                  : 'bg-[#f4f6f9] border-black/[0.07]'
              }`}
            >
              {/* Directory Header */}
              <div
                className={`px-3.5 py-3 border-b flex flex-col gap-2.5 shrink-0 ${
                  isDark ? 'border-white/[0.07]' : 'border-black/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Users size={14} className="opacity-75 shrink-0" />
                    <span className="text-[13px] font-semibold truncate">
                      Members ({users.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close members panel"
                    onClick={() => setShowMembersPanel(false)}
                    className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.08] opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>

                <div className="flex items-center gap-3 text-[11.5px] opacity-75 tabular-nums">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    {activeUsers.length} active
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-neutral-400 dark:bg-neutral-500" />
                    {inactiveUsers.length} inactive
                  </span>
                </div>

                <div className="relative">
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-55 pointer-events-none"
                  />
                  <input
                    type="text"
                    aria-label="Find a member"
                    value={memberSearchQuery}
                    onChange={(e) => setMemberSearchQuery(e.target.value)}
                    placeholder="Find a member"
                    className={`w-full pl-7 pr-6 py-1.5 rounded-[6px] border text-[12px] outline-none ${
                      isDark
                        ? 'bg-[#25262b] border-white/[0.1] text-white placeholder:text-neutral-500'
                        : 'bg-white border-black/[0.1] text-[#111827] placeholder:text-neutral-400'
                    }`}
                  />
                  {memberSearchQuery && (
                    <button
                      type="button"
                      aria-label="Clear member search"
                      onClick={() => setMemberSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Active & Inactive Member Lists */}
              <div className="flex-1 overflow-y-auto px-2.5 py-3 flex flex-col gap-5">
                {/* Active Members */}
                <section data-testid="local-chat-active-members">
                  <div className="flex items-center justify-between px-1.5 mb-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-70">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Active
                    </span>
                    <span className="text-[11px] opacity-60 tabular-nums">
                      {filteredActiveUsers.length}
                    </span>
                  </div>
                  {filteredActiveUsers.length === 0 ? (
                    <p className="px-1.5 text-[11.5px] opacity-55">
                      {memberFilter ? 'No active members match' : 'No members currently online'}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {filteredActiveUsers.map((u) => {
                        const isMe = u.usernameKey === session.user.usernameKey;
                        const memberRoles = resolveUserCustomRoles(u, customRoles);
                        const primaryRole = memberRoles[0] || null;
                        return (
                          <li key={u.usernameKey}>
                            <button
                              type="button"
                              data-testid={`member-row-${u.usernameKey}`}
                              onClick={() => setInspectMemberKey(u.usernameKey)}
                              className={`w-full flex items-start gap-2.5 px-2 py-2 rounded-[7px] text-left transition-colors cursor-pointer ${
                                inspectMemberKey === u.usernameKey
                                  ? isDark
                                    ? 'bg-white/[0.1]'
                                    : 'bg-white shadow-2xs ring-1 ring-black/[0.08]'
                                  : 'hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <ChatAvatar
                                username={u.username}
                                avatarColor={u.avatarColor}
                                primaryRole={primaryRole}
                                online
                                showPresence
                                isDark={isDark}
                                size="sm"
                                ringSurfaceClass={isDark ? 'border-[#202226]' : 'border-[#f4f6f9]'}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <ChatStyledUsername
                                    username={u.username}
                                    primaryRole={primaryRole}
                                    isDark={isDark}
                                    className="text-[12.5px] font-semibold truncate leading-tight"
                                  />
                                  {isMe && (
                                    <span className="text-[10.5px] opacity-55 shrink-0">(you)</span>
                                  )}
                                </div>
                                {memberRoles.length > 0 ? (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {memberRoles.slice(0, 3).map((r) => (
                                      <ChatRoleBadge
                                        key={r.id}
                                        role={r}
                                        isDark={isDark}
                                        size="xs"
                                      />
                                    ))}
                                    {memberRoles.length > 3 && (
                                      <span className="text-[10px] opacity-60">
                                        +{memberRoles.length - 3}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[11px] opacity-60 leading-tight mt-0.5 truncate">
                                    {u.role === 'owner'
                                      ? 'Owner'
                                      : u.role === 'moderator'
                                      ? 'Moderator'
                                      : 'Online'}
                                    {u.banned ? ' · Banned' : isUserMuted(u) ? ' · Muted' : ''}
                                  </div>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Inactive Members */}
                <section data-testid="local-chat-inactive-members">
                  <div className="flex items-center justify-between px-1.5 mb-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-60">
                      <span className="w-2 h-2 rounded-full bg-neutral-400 dark:bg-neutral-500" />
                      Inactive
                    </span>
                    <span className="text-[11px] opacity-55 tabular-nums">
                      {filteredInactiveUsers.length}
                    </span>
                  </div>
                  {filteredInactiveUsers.length === 0 ? (
                    <p className="px-1.5 text-[11.5px] opacity-55">
                      {memberFilter ? 'No inactive members match' : 'Everyone is currently active'}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {filteredInactiveUsers.map((u) => {
                        const memberRoles = resolveUserCustomRoles(u, customRoles);
                        const primaryRole = memberRoles[0] || null;
                        return (
                          <li key={u.usernameKey}>
                            <button
                              type="button"
                              data-testid={`member-row-${u.usernameKey}`}
                              onClick={() => setInspectMemberKey(u.usernameKey)}
                              className="w-full flex items-start gap-2.5 px-2 py-2 rounded-[7px] text-left opacity-75 hover:opacity-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-all cursor-pointer"
                            >
                              <ChatAvatar
                                username={u.username}
                                avatarColor={u.avatarColor}
                                primaryRole={primaryRole}
                                online={false}
                                showPresence
                                isDark={isDark}
                                size="sm"
                                ringSurfaceClass={isDark ? 'border-[#202226]' : 'border-[#f4f6f9]'}
                              />
                              <div className="min-w-0 flex-1">
                                <ChatStyledUsername
                                  username={u.username}
                                  primaryRole={primaryRole}
                                  isDark={isDark}
                                  className="text-[12.5px] font-medium truncate leading-tight block"
                                />
                                {memberRoles.length > 0 ? (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {memberRoles.slice(0, 2).map((r) => (
                                      <ChatRoleBadge
                                        key={r.id}
                                        role={r}
                                        isDark={isDark}
                                        size="xs"
                                      />
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-[11px] opacity-60 leading-tight mt-0.5 truncate">
                                    Offline
                                    {u.role === 'moderator' ? ' · Mod' : ''}
                                    {u.banned ? ' · Banned' : isUserMuted(u) ? ' · Muted' : ''}
                                  </div>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </aside>
          )}

          {/* Dedicated Moderation Panel (Owner & Moderators only) */}
          {isCurrentUserMod && showModPanel && (
            <LocalChatModerationPanel
              isDark={isDark}
              currentUser={session.user}
              users={users}
              activeRoom={activeRoom}
              moderation={moderation}
              onClose={() => setShowModPanel(false)}
              onSetRole={handleSetRole}
              onSetMute={handleSetMute}
              onSetBan={handleSetBan}
              onUpdateModeration={handleUpdateModeration}
              onClearRoom={handleClearRoom}
            />
          )}

          {/* Member Profile & 1-Click Role Assignment Popover */}
          {inspectedMember && (
            <div
              data-testid="local-chat-member-card"
              role="dialog"
              aria-label={`Profile for ${inspectedMember.username}`}
              className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/35"
              onClick={(e) => {
                if (e.target === e.currentTarget) setInspectMemberKey(null);
              }}
            >
              {(() => {
                const memberRoles = resolveUserCustomRoles(inspectedMember, customRoles);
                const primaryRole = memberRoles[0] || null;
                const isMe = inspectedMember.usernameKey === session.user.usernameKey;
                return (
                  <div
                    className={`chat-popover-in w-full max-w-[340px] rounded-[12px] border overflow-hidden shadow-2xl select-text ${
                      isDark
                        ? 'bg-[#24262b] border-white/[0.12] text-[#f3f4f6]'
                        : 'bg-white border-black/[0.12] text-[#111827]'
                    }`}
                  >
                    {/* Banner */}
                    <div
                      style={{
                        background: primaryRole
                          ? `linear-gradient(125deg, ${primaryRole.color}, ${
                              primaryRole.secondaryColor || '#8b5cf6'
                            })`
                          : `linear-gradient(125deg, ${inspectedMember.avatarColor}, #0078d4)`,
                      }}
                      className="h-16 relative"
                    >
                      <button
                        type="button"
                        aria-label="Close member card"
                        onClick={() => setInspectMemberKey(null)}
                        className="absolute top-2.5 right-2.5 p-1 rounded-full bg-black/30 hover:bg-black/50 text-white cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <div className="px-4 pt-3 pb-4 flex flex-col gap-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="-mt-9 relative z-10 rounded-full p-[3px] bg-white dark:bg-[#24262b] shadow-sm">
                          <ChatAvatar
                            username={inspectedMember.username}
                            avatarColor={inspectedMember.avatarColor}
                            primaryRole={primaryRole}
                            online={inspectedMember.online}
                            showPresence
                            isDark={isDark}
                            size="lg"
                            ringSurfaceClass={isDark ? 'border-[#24262b]' : 'border-white'}
                          />
                        </div>
                        {!isMe && !inspectedMember.banned && (
                          <button
                            type="button"
                            onClick={() => void handleOpenDm(inspectedMember)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#0078d4] hover:bg-[#106ebe] text-white text-[12px] font-medium cursor-pointer shadow-xs"
                          >
                            <MessageSquare size={13} />
                            <span>Message</span>
                          </button>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <ChatStyledUsername
                            username={inspectedMember.username}
                            primaryRole={primaryRole}
                            isDark={isDark}
                            className="text-[16px] font-bold leading-tight"
                          />
                          {isMe && <span className="text-[11.5px] opacity-60">(you)</span>}
                        </div>
                        <p className="text-[12px] opacity-65 mt-0.5">
                          {inspectedMember.online ? 'Active now' : 'Offline'} ·{' '}
                          {inspectedMember.role === 'owner'
                            ? 'Workspace Owner'
                            : inspectedMember.role === 'moderator'
                            ? 'Moderator'
                            : 'Member'}
                        </p>
                      </div>

                      {/* Assigned Roles */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider opacity-60">
                            Assigned Roles
                          </span>
                          {canManageRoles && (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectMemberKey(null);
                                setShowRolesStudio(true);
                              }}
                              className="text-[11.5px] font-medium text-[#0078d4] dark:text-[#60cdff] hover:underline cursor-pointer"
                            >
                              Roles Studio
                            </button>
                          )}
                        </div>

                        {memberRoles.length === 0 ? (
                          <p className="text-[12px] opacity-60">No custom roles assigned yet.</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {memberRoles.map((r) => (
                              <ChatRoleBadge
                                key={r.id}
                                role={r}
                                isDark={isDark}
                                size="sm"
                                onRemove={
                                  canManageRoles
                                    ? () => void handleQuickToggleRoleOnMember(inspectedMember, r.id)
                                    : undefined
                                }
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 1-Click Assign / Toggle Roles for Owners & Moderators */}
                      {canManageRoles && (
                        <div className="pt-2.5 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-col gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider opacity-60">
                            Add / Remove Roles
                          </span>
                          {customRoles.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectMemberKey(null);
                                setShowRolesStudio(true);
                              }}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[6px] border border-dashed border-[#0078d4]/50 text-[#0078d4] dark:text-[#60cdff] hover:bg-[#0078d4]/10 text-[12px] font-medium cursor-pointer"
                            >
                              <Sparkles size={13} />
                              <span>Create your first custom role</span>
                            </button>
                          ) : (
                            <div className="flex flex-wrap gap-1.5 max-h-[130px] overflow-y-auto">
                              {customRoles.map((role) => {
                                const assigned = (inspectedMember.customRoleIds || []).includes(
                                  role.id
                                );
                                return (
                                  <button
                                    key={role.id}
                                    type="button"
                                    disabled={quickAssignBusyId === role.id}
                                    onClick={() =>
                                      void handleQuickToggleRoleOnMember(inspectedMember, role.id)
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border text-[11.5px] font-medium transition-all cursor-pointer disabled:opacity-50 ${
                                      assigned
                                        ? 'bg-[#0078d4] border-[#0078d4] text-white'
                                        : isDark
                                        ? 'bg-[#1c1d21] border-white/[0.12] hover:bg-white/[0.08]'
                                        : 'bg-[#f4f6f9] border-black/[0.12] hover:bg-black/[0.06]'
                                    }`}
                                  >
                                    {assigned ? (
                                      <Check size={11} />
                                    ) : (
                                      <Tag size={11} style={{ color: role.color }} />
                                    )}
                                    <span>{role.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Full Roles & Effects Studio Modal */}
          {showRolesStudio && (
            <LocalChatRolesStudio
              isDark={isDark}
              currentUser={session.user}
              users={users}
              customRoles={customRoles}
              initialRoleId={studioInitialRoleId}
              onClose={() => setShowRolesStudio(false)}
              onSaveRole={handleSaveCustomRole}
              onDeleteRole={handleDeleteCustomRole}
              onAssignUserRoles={handleAssignUserCustomRoles}
            />
          )}
        </div>
      )}
    </div>
  );
};
