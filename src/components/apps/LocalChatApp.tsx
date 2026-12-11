/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Hash,
  Lock,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Send,
  Shield,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { ChatIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';
import { LocalChatModerationPanel } from './LocalChatModerationPanel';
import {
  isStaticHostingWithoutBackend,
  resolveBackendUrl,
} from '../../utils/githubHosting';
import {
  CHAT_AVATAR_COLORS,
  DEFAULT_MODERATION_SETTINGS,
  MAX_MESSAGE_LENGTH,
  canDeleteMessage,
  canEditMessage,
  filterRoomMessages,
  formatChatTimestamp,
  getInitials,
  getRoomDisplayName,
  isModeratorRole,
  isUserMuted,
  partitionActiveInactiveUsers,
  removeMessageById,
  updateMessageInList,
  upsertMessageIdempotent,
  upsertRoomIdempotent,
  validateChatMessageText,
  validateChatPassword,
  validateChatRoomName,
  validateChatUsername,
  type ChatAuthSession,
  type ChatMessage,
  type ChatModerationSettings,
  type ChatRoom,
  type ChatStatePayload,
  type ChatUserPublic,
  type ChatWsServerEvent,
} from '../../utils/localChatLogic';
import {
  createOfflineBroadcastChannel,
  offlineClearRoomMessages,
  offlineCreateChannel,
  offlineDeleteMessage,
  offlineEditMessage,
  offlineGetState,
  offlineLogin,
  offlineOpenOrCreateDm,
  offlineRegister,
  offlineSendMessage,
  offlineSetPresenceOffline,
  offlineSetPresenceOnline,
  offlineSetUserBan,
  offlineSetUserMute,
  offlineSetUserRole,
  offlineUpdateModerationSettings,
} from '../../utils/localChatOfflineStore';
import {
  firebaseClearRoomMessages,
  firebaseCreateChannel,
  firebaseDeleteMessage,
  firebaseEditMessage,
  firebaseLogin,
  firebaseOpenOrCreateDm,
  firebaseRegister,
  firebaseRemovePresence,
  firebaseSendMessage,
  firebaseSetUserBan,
  firebaseSetUserMute,
  firebaseSetUserRole,
  firebaseUpdateModerationLocks,
  firebaseUpsertPresence,
  subscribeFirebaseChat,
} from '../../utils/localChatFirebaseStore';

interface LocalChatAppProps {
  isDark?: boolean;
  onNotify?: (title: string, message: string, icon?: string) => void;
}

type TransportMode = 'firebase' | 'server' | 'local';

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

  // Message editing, members panel, & moderation state
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);

  const [moderation, setModeration] = useState<ChatModerationSettings>(DEFAULT_MODERATION_SETTINGS);
  const [showMembersPanel, setShowMembersPanel] = useState(true);
  const [showModPanel, setShowModPanel] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const offlineChannelRef = useRef<ReturnType<typeof createOfflineBroadcastChannel> | null>(null);
  const windowInstanceIdRef = useRef<string>(
    `chatwin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
  );
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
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

  // Real-time connection lifecycle:
  // - 'firebase': Firestore live cross-device sync (works across Chromebook, PCs, AI Studio & GitHub Pages)
  // - 'server': WebSocket fallback
  // - 'local': BroadcastChannel fallback
  // Presence is strictly Online iff logged in AND this Local Chat window is open; Offline when closed or signed out.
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

      // Immediately announce this open chat window as online in Firestore
      publishPresence();

      const unsub = subscribeFirebaseChat(sessionUserKey, {
        onConnectionChange: (ok) => setWsConnected(ok),
        onBanned: () => {
          void firebaseRemovePresence(windowId);
          setWsConnected(false);
          setSession(null);
          setShowModPanel(false);
          setAuthError('Your account has been banned by a moderator.');
        },
        onState: (snapshot) => {
          setUsers(snapshot.users);
          setRooms(snapshot.rooms);
          setMessagesByRoom(snapshot.messagesByRoom);
          setModeration(snapshot.moderation);
          setTypingByRoom(snapshot.typingByRoom);

          if (snapshot.currentUser) {
            setSession((prev) => (prev ? { ...prev, user: snapshot.currentUser! } : prev));
          }
          setActiveRoomId((prev) =>
            snapshot.rooms.some((r) => r.id === prev) ? prev : snapshot.rooms[0]?.id || 'general'
          );

          // Track unread counts for newly arriving messages in background rooms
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

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || rooms[0] || null,
    [rooms, activeRoomId]
  );

  const activeMessages = useMemo(() => {
    const raw = activeRoom ? messagesByRoom[activeRoom.id] || [] : [];
    return filterRoomMessages(raw, searchQuery);
  }, [activeRoom, messagesByRoom, searchQuery]);

  // Auto-scroll to latest message when active room messages update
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
      // 1. Primary cross-device Cloud Chat via Firebase Firestore (syncs across Chromebook, PCs & GitHub Pages)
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

      // If Firebase rejected credentials/username/ban cleanly, show the exact error immediately
      if (!fbResult.networkError) {
        setAuthError(fbResult.error);
        return;
      }

      // 2. Fallback to same-origin Express backend if Firebase is unreachable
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
        } catch {
          // Fall through to local fallback
        }
      }

      // 3. Offline browser-local fallback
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
    setMessagesByRoom({});
    setUnreadByRoom({});
    setTypingByRoom({});
    setMessageDraft('');
    setSearchQuery('');
    setMemberSearchQuery('');
    setShowCreateChannel(false);
    setShowModPanel(false);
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

  const isCurrentUserMod = isModeratorRole(session?.user.role);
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
      className={`w-full h-full flex flex-col select-none font-sans overflow-hidden ${
        isDark ? 'bg-[#202020] text-[#f3f3f3]' : 'bg-[#f3f3f3] text-[#1a1a1a]'
      }`}
    >
      {/* 1. Windows 11 Seamless Titlebar */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className={`h-[38px] pl-3.5 pr-[140px] flex items-center justify-between gap-3 shrink-0 cursor-default border-b ${
          isDark
            ? 'bg-[#202020] border-[#383838]'
            : 'bg-[#f3f3f3] border-[#e5e5e5]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <ChatIcon size={16} className="shrink-0" />
          <span className="text-[12.5px] font-medium truncate">Local Chat</span>
          {session && !wsConnected && (
            <span className="text-[11.5px] opacity-60 whitespace-nowrap shrink-0">
              · Connecting…
            </span>
          )}
        </div>
      </div>

      {/* 2. Authentication Gate (Username + Password only — NO email) */}
      {!session ? (
        <div className="flex-1 overflow-y-auto flex items-center justify-center p-6 select-text">
          <div
            data-testid="local-chat-auth-gate"
            className={`w-full max-w-[420px] rounded-[8px] border p-6 sm:p-7 flex flex-col gap-5 shadow-xs ${
              isDark
                ? 'bg-[#2b2b2b] border-[#383838]'
                : 'bg-white border-[#e5e5e5]'
            }`}
          >
            <div className="flex items-center gap-3">
              <ChatIcon size={34} className="shrink-0" />
              <div className="min-w-0">
                <h1 className="text-[18px] font-semibold tracking-tight leading-snug">
                  {authTab === 'signin' ? 'Sign in to Local Chat' : 'Create your chat account'}
                </h1>
                <p className="text-[12.5px] opacity-70 mt-0.5">
                  Username and password only — syncs across all your devices.
                </p>
              </div>
            </div>

            {/* Segmented Mode Selector */}
            <div
              role="tablist"
              aria-label="Account mode"
              className={`grid grid-cols-2 p-1 rounded-[6px] border ${
                isDark ? 'bg-[#202020] border-[#383838]' : 'bg-[#f3f3f3] border-[#e5e5e5]'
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
                className={`py-2 px-3 rounded-[4px] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  authTab === 'signin'
                    ? isDark
                      ? 'bg-[#333333] text-white shadow-2xs'
                      : 'bg-white text-[#1a1a1a] shadow-2xs'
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
                className={`py-2 px-3 rounded-[4px] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  authTab === 'signup'
                    ? isDark
                      ? 'bg-[#333333] text-white shadow-2xs'
                      : 'bg-white text-[#1a1a1a] shadow-2xs'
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
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-[13.5px] outline-none transition-colors ${
                    isDark
                      ? 'bg-[#1b1c1f] border-white/[0.12] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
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
                    className={`w-full pl-3.5 pr-10 py-2.5 rounded-lg border text-[13.5px] outline-none transition-colors ${
                      isDark
                        ? 'bg-[#1b1c1f] border-white/[0.12] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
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
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-[13.5px] outline-none transition-colors ${
                        isDark
                          ? 'bg-[#1b1c1f] border-white/[0.12] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
                          : 'bg-[#f9fafb] border-black/[0.12] focus:border-[#0078d4] text-[#111827] placeholder:text-neutral-400'
                      }`}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-[12.5px] font-medium">Avatar color</span>
                    <div
                      role="radiogroup"
                      aria-label="Avatar color"
                      className="flex items-center gap-2.5"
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
                                ? 'ring-2 ring-offset-2 ring-[#0078d4] dark:ring-[#4cc2ff] dark:ring-offset-[#252629] scale-105'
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
                  className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-[12.5px]"
                >
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0078d4] hover:bg-[#106ebe] disabled:opacity-50 text-white text-[13.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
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
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Navigation Sidebar (Channels & Direct Messages) */}
          <aside
            className={`w-[216px] shrink-0 flex flex-col border-r min-h-0 ${
              isDark
                ? 'bg-[#202124] border-white/[0.08]'
                : 'bg-[#f8f9fb] border-black/[0.08]'
            }`}
          >
            <div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-5">
              {/* Channels Section */}
              <section>
                <div className="flex items-center justify-between px-2 mb-1.5">
                  <span className="text-[12px] font-semibold opacity-70">Channels</span>
                  <button
                    type="button"
                    aria-label="Create channel"
                    onClick={() => {
                      setShowCreateChannel((v) => !v);
                      setChannelError(null);
                    }}
                    className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.08] opacity-75 hover:opacity-100 cursor-pointer"
                    title="Create channel"
                  >
                    <Plus size={14} />
                  </button>
                </div>

                {showCreateChannel && (
                  <form
                    onSubmit={handleCreateChannel}
                    className={`mb-2.5 p-2.5 rounded-lg border flex flex-col gap-2 ${
                      isDark
                        ? 'bg-[#1a1b1e] border-white/[0.1]'
                        : 'bg-white border-black/[0.1]'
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
                      className={`w-full px-2.5 py-1.5 rounded border text-[12.5px] outline-none ${
                        isDark
                          ? 'bg-[#252629] border-white/[0.12] text-white'
                          : 'bg-[#f9fafb] border-black/[0.12] text-[#111827]'
                      }`}
                    />
                    <input
                      type="text"
                      aria-label="Channel topic"
                      value={newChannelTopic}
                      onChange={(e) => setNewChannelTopic(e.target.value)}
                      placeholder="Topic (optional)"
                      className={`w-full px-2.5 py-1.5 rounded border text-[12px] outline-none ${
                        isDark
                          ? 'bg-[#252629] border-white/[0.12] text-white'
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
                    return (
                      <li key={room.id}>
                        <button
                          type="button"
                          onClick={() => setActiveRoomId(room.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                            isActive
                              ? isDark
                                ? 'bg-[#0078d4]/25 text-[#7cc4ff] font-medium'
                                : 'bg-[#0078d4]/12 text-[#005a9e] font-medium'
                              : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Hash size={14} className="shrink-0 opacity-70" />
                            <span className="truncate">{room.name}</span>
                          </span>
                          {unread > 0 && (
                            <span className="text-[11.5px] font-semibold tabular-nums text-[#0078d4] dark:text-[#60cdff] shrink-0">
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
                    <span className="text-[12px] font-semibold opacity-70">Direct Messages</span>
                  </div>
                  <ul className="flex flex-col gap-0.5">
                    {dmRooms.map((room) => {
                      const isActive = activeRoom?.id === room.id;
                      const label = getRoomDisplayName(room, session.user.usernameKey, users);
                      const unread = unreadByRoom[room.id] || 0;
                      return (
                        <li key={room.id}>
                          <button
                            type="button"
                            onClick={() => setActiveRoomId(room.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                              isActive
                                ? isDark
                                  ? 'bg-[#0078d4]/25 text-[#7cc4ff] font-medium'
                                  : 'bg-[#0078d4]/12 text-[#005a9e] font-medium'
                                : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <MessageSquare size={13} className="shrink-0 opacity-70" />
                              <span className="truncate">{label}</span>
                            </span>
                            {unread > 0 && (
                              <span className="text-[11.5px] font-semibold tabular-nums text-[#0078d4] dark:text-[#60cdff] shrink-0">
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

              {/* Quick Member Directory Shortcut in Sidebar */}
              <section className="mt-auto pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setShowMembersPanel(true);
                    setShowModPanel(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-[12.5px] transition-colors cursor-pointer ${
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
                  <span className="text-[11px] tabular-nums opacity-75 shrink-0">
                    {activeUsers.length}/{users.length}
                  </span>
                </button>
              </section>
            </div>

            {/* Signed-in User Footer */}
            <div
              className={`px-3 py-2.5 border-t flex items-center justify-between gap-2 shrink-0 ${
                isDark ? 'border-white/[0.08] bg-[#1b1c1f]' : 'border-black/[0.08] bg-[#f1f3f6]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  style={{ backgroundColor: session.user.avatarColor }}
                  className="w-7 h-7 rounded-full text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                >
                  {getInitials(session.user.username)}
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium truncate leading-tight">
                    {session.user.username}
                  </div>
                  <div className="text-[11px] opacity-60 leading-tight">
                    {session.user.role === 'moderator' ? 'Online · Mod' : 'Online'}
                    {isCurrentUserMuted ? ' · Muted' : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Sign out"
                onClick={() => void handleSignOut()}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[12px] font-medium hover:bg-black/[0.07] dark:hover:bg-white/[0.09] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogOut size={13} />
                <span>Sign out</span>
              </button>
            </div>
          </aside>

          {/* Main Conversation Panel */}
          <main
            className={`flex-1 flex flex-col min-w-0 min-h-0 ${
              isDark ? 'bg-[#191a1c]' : 'bg-white'
            }`}
          >
            {/* Room Header */}
            <header
              className={`px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${
                isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {activeRoom?.type === 'dm' ? (
                    <User size={16} className="opacity-70 shrink-0" />
                  ) : (
                    <Hash size={16} className="opacity-70 shrink-0" />
                  )}
                  <h2 className="text-[15px] font-semibold truncate">{activeRoomDisplayName}</h2>
                  {isActiveRoomLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium shrink-0">
                      <Lock size={11} />
                      <span>Locked</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[12px] opacity-65 mt-0.5 truncate">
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
                    {activeUsers.length} active · {inactiveUsers.length} inactive
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Live Message Filter */}
                <div className={`relative shrink-0 transition-all ${isRightDrawerOpen ? 'w-[126px]' : 'w-[168px]'}`}>
                  <Search
                    size={14}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-55 pointer-events-none"
                  />
                  <input
                    type="text"
                    aria-label="Search messages"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isRightDrawerOpen ? 'Search' : 'Search messages'}
                    className={`w-full pl-8 pr-7 py-1.5 rounded-md border text-[12.5px] outline-none ${
                      isDark
                        ? 'bg-[#252629] border-white/[0.1] text-white placeholder:text-neutral-500'
                        : 'bg-[#f6f7f9] border-black/[0.1] text-[#111827] placeholder:text-neutral-400'
                    }`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Members Toggle Button — visible to EVERY member */}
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showMembersPanel && !showModPanel
                      ? isDark
                        ? 'bg-[#0078d4]/25 border-[#4cc2ff]/40 text-[#7cc4ff]'
                        : 'bg-[#0078d4]/12 border-[#0078d4]/30 text-[#005a9e]'
                      : isDark
                      ? 'bg-[#252629] border-white/[0.1] hover:bg-white/[0.08]'
                      : 'bg-[#f6f7f9] border-black/[0.1] hover:bg-black/[0.05]'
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
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      showModPanel
                        ? isDark
                          ? 'bg-[#0078d4]/25 border-[#4cc2ff]/40 text-[#7cc4ff]'
                          : 'bg-[#0078d4]/12 border-[#0078d4]/30 text-[#005a9e]'
                        : isDark
                        ? 'bg-[#252629] border-white/[0.1] hover:bg-white/[0.08]'
                        : 'bg-[#f6f7f9] border-black/[0.1] hover:bg-black/[0.05]'
                    }`}
                  >
                    <Shield size={13} />
                    <span>Moderation</span>
                  </button>
                )}
              </div>
            </header>

            {/* Message List */}
            <div
              data-testid="local-chat-messages"
              className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3 select-text"
            >
              {activeMessages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
                  <MessageSquare size={28} className="opacity-35 mb-2.5" />
                  <p className="text-[14px] font-medium">
                    {searchQuery
                      ? 'No messages match your search'
                      : activeRoom?.type === 'dm'
                      ? `Start your conversation with ${activeRoomDisplayName}`
                      : `No messages in #${activeRoomDisplayName} yet`}
                  </p>
                  <p className="text-[12.5px] opacity-65 mt-1 max-w-sm">
                    {searchQuery
                      ? 'Try a different keyword or clear the search filter.'
                      : 'Send a message below — messages sync live across devices and can be edited or deleted anytime.'}
                  </p>
                </div>
              ) : (
                activeMessages.map((msg, idx) => {
                  const prev = idx > 0 ? activeMessages[idx - 1] : null;
                  const grouped =
                    Boolean(prev) &&
                    prev!.authorKey === msg.authorKey &&
                    msg.createdAt - prev!.createdAt < 5 * 60 * 1000;
                  const isOwn = canEditMessage(msg, session.user.usernameKey);
                  const canDelete =
                    Boolean(activeRoom) &&
                    canDeleteMessage(msg, activeRoom!, session.user.usernameKey, session.user.role);
                  const isEditing = editingMessageId === msg.id;
                  const authorProfile = users.find((u) => u.usernameKey === msg.authorKey);
                  const authorRoleLabel =
                    authorProfile?.role === 'moderator' ? 'Mod' : null;

                  return (
                    <div
                      key={msg.id}
                      data-chat-message-id={msg.id}
                      className={`group flex items-start gap-3 px-2 py-1.5 rounded-lg transition-colors ${
                        isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-black/[0.025]'
                      } ${grouped ? '-mt-2' : ''}`}
                    >
                      {grouped ? (
                        <div className="w-8 shrink-0" />
                      ) : (
                        <div
                          style={{ backgroundColor: msg.authorColor }}
                          className="w-8 h-8 rounded-full text-white text-[11.5px] font-semibold flex items-center justify-center shrink-0 mt-0.5"
                        >
                          {getInitials(msg.authorUsername)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        {!grouped && (
                          <div className="flex items-baseline gap-2 mb-0.5 flex-wrap">
                            <span className="text-[13.5px] font-semibold leading-snug">
                              {msg.authorUsername}
                            </span>
                            {authorRoleLabel && (
                              <span className="text-[10.5px] font-semibold text-[#0078d4] dark:text-[#60cdff]">
                                {authorRoleLabel}
                              </span>
                            )}
                            <span className="text-[11.5px] opacity-55 tabular-nums">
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
                                className={`flex-1 px-2.5 py-1.5 rounded-md border text-[13px] outline-none ${
                                  isDark
                                    ? 'bg-[#252629] border-[#4cc2ff] text-white'
                                    : 'bg-white border-[#0078d4] text-[#111827]'
                                }`}
                              />
                              <button
                                type="submit"
                                disabled={editBusy || !editDraft.trim()}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0078d4] hover:bg-[#106ebe] text-white text-[12px] font-medium cursor-pointer disabled:opacity-50"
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
                                className="px-2 py-1.5 rounded-md text-[12px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                            {editError && (
                              <span role="alert" className="text-[11.5px] text-red-600 dark:text-red-400">
                                {editError}
                              </span>
                            )}
                          </form>
                        ) : (
                          <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                            {msg.text}
                            {msg.editedAt && (
                              <span className="ml-1.5 text-[11px] opacity-55">(edited)</span>
                            )}
                          </p>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          {isOwn && !isCurrentUserMuted && (
                            <button
                              type="button"
                              aria-label={`Edit message "${msg.text.slice(0, 24)}"`}
                              onClick={() => handleStartEditMessage(msg)}
                              className="p-1.5 rounded hover:bg-black/[0.07] dark:hover:bg-white/[0.1] opacity-75 hover:opacity-100 cursor-pointer"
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
                              className="p-1.5 rounded hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 opacity-75 hover:opacity-100 cursor-pointer"
                              title={isOwn ? 'Delete message' : 'Remove message (Moderator)'}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Typing Indicator & Composer */}
            <div
              className={`px-5 pt-2 pb-4 border-t shrink-0 ${
                isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
              }`}
            >
              <div className="h-[18px] text-[11.5px] opacity-65 mb-1 flex items-center justify-between">
                <span>
                  {activeTypers.length > 0
                    ? `${activeTypers.join(', ')} ${activeTypers.length === 1 ? 'is' : 'are'} typing...`
                    : ''}
                </span>
                {messageDraft.length > 800 && (
                  <span className="tabular-nums">
                    {messageDraft.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                )}
              </div>

              {(composerBlockedReason || composerError) && (
                <div
                  role="alert"
                  className="mb-2 flex items-center gap-1.5 text-[12px] text-red-600 dark:text-red-400"
                >
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{composerBlockedReason || composerError}</span>
                </div>
              )}

              <form onSubmit={handleSendMessage} className="flex items-center gap-2.5">
                <input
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
                  className={`flex-1 px-3.5 py-2.5 rounded-lg border text-[13.5px] outline-none transition-colors disabled:opacity-55 ${
                    isDark
                      ? 'bg-[#252629] border-white/[0.12] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
                      : 'bg-[#f6f7f9] border-black/[0.12] focus:border-[#0078d4] text-[#111827] placeholder:text-neutral-400'
                  }`}
                />
                <button
                  type="submit"
                  disabled={!messageDraft.trim() || Boolean(composerBlockedReason)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0078d4] hover:bg-[#106ebe] disabled:opacity-45 text-white text-[13px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Send size={14} />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </main>

          {/* Dedicated Right-Side Members Directory (Open by default for EVERYONE — Active & Inactive) */}
          {showMembersPanel && !showModPanel && (
            <aside
              data-testid="local-chat-members-panel"
              aria-label="Members directory"
              className={`w-[244px] shrink-0 flex flex-col border-l min-h-0 ${
                isDark
                  ? 'bg-[#202124] border-white/[0.08]'
                  : 'bg-[#f8f9fb] border-black/[0.08]'
              }`}
            >
              {/* Directory Header */}
              <div
                className={`px-3.5 py-3 border-b flex flex-col gap-2.5 shrink-0 ${
                  isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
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

                {/* Member Filter Input */}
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
                    className={`w-full pl-7 pr-6 py-1.5 rounded-md border text-[12px] outline-none ${
                      isDark
                        ? 'bg-[#252629] border-white/[0.1] text-white placeholder:text-neutral-500'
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
              <div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-5">
                {/* Active Members (Online & Window Open) */}
                <section data-testid="local-chat-active-members">
                  <div className="flex items-center justify-between px-1.5 mb-1.5">
                    <span className="flex items-center gap-1.5 text-[11.5px] font-semibold opacity-80">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Active
                    </span>
                    <span className="text-[11px] opacity-65 tabular-nums">
                      {filteredActiveUsers.length} online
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
                        return (
                          <li key={u.usernameKey}>
                            <button
                              type="button"
                              disabled={isMe}
                              onClick={() => void handleOpenDm(u)}
                              title={isMe ? 'Signed in as you' : `Message ${u.username}`}
                              className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left transition-colors ${
                                isMe
                                  ? 'cursor-default opacity-95'
                                  : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06] cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="relative shrink-0">
                                  <span
                                    style={{ backgroundColor: u.avatarColor }}
                                    className="w-7 h-7 rounded-full text-white text-[11px] font-semibold flex items-center justify-center"
                                  >
                                    {getInitials(u.username)}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 ${
                                      isDark ? 'border-[#202124]' : 'border-[#f8f9fb]'
                                    }`}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-[12.5px] font-medium truncate leading-tight">
                                    {u.username}
                                    {isMe ? ' (you)' : ''}
                                  </div>
                                  <div className="text-[11px] opacity-65 leading-tight truncate">
                                    Online
                                    {u.role === 'moderator' ? ' · Mod' : ''}
                                    {u.banned ? ' · Banned' : isUserMuted(u) ? ' · Muted' : ''}
                                  </div>
                                </div>
                              </div>
                              {!isMe && !u.banned && (
                                <span className="text-[11px] text-[#0078d4] dark:text-[#60cdff] shrink-0">
                                  Message
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Inactive Members (Signed Out or App Closed) */}
                <section data-testid="local-chat-inactive-members">
                  <div className="flex items-center justify-between px-1.5 mb-1.5">
                    <span className="flex items-center gap-1.5 text-[11.5px] font-semibold opacity-65">
                      <span className="w-2 h-2 rounded-full bg-neutral-400 dark:bg-neutral-500" />
                      Inactive
                    </span>
                    <span className="text-[11px] opacity-55 tabular-nums">
                      {filteredInactiveUsers.length} offline
                    </span>
                  </div>
                  {filteredInactiveUsers.length === 0 ? (
                    <p className="px-1.5 text-[11.5px] opacity-55">
                      {memberFilter ? 'No inactive members match' : 'Everyone is currently active'}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {filteredInactiveUsers.map((u) => (
                        <li key={u.usernameKey}>
                          <button
                            type="button"
                            onClick={() => void handleOpenDm(u)}
                            title={`Message ${u.username} (offline)`}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left opacity-75 hover:opacity-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-all cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="relative shrink-0">
                                <span
                                  style={{ backgroundColor: u.avatarColor }}
                                  className="w-7 h-7 rounded-full text-white text-[11px] font-semibold flex items-center justify-center grayscale-[35%]"
                                >
                                  {getInitials(u.username)}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-neutral-400 dark:bg-neutral-500 border-2 ${
                                    isDark ? 'border-[#202124]' : 'border-[#f8f9fb]'
                                  }`}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-medium truncate leading-tight">
                                  {u.username}
                                </div>
                                <div className="text-[11px] opacity-65 leading-tight truncate">
                                  Offline
                                  {u.role === 'moderator' ? ' · Mod' : ''}
                                  {u.banned ? ' · Banned' : isUserMuted(u) ? ' · Muted' : ''}
                                </div>
                              </div>
                            </div>
                            {!u.banned && (
                              <span className="text-[11px] text-[#0078d4] dark:text-[#60cdff] shrink-0">
                                Message
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </aside>
          )}

          {isCurrentUserMod && showModPanel && (
            <LocalChatModerationPanel
              isDark={isDark}
              currentUser={session.user}
              users={users}
              activeRoom={activeRoom}
              moderation={moderation}
              onClose={() => {
                setShowModPanel(false);
                setShowMembersPanel(true);
              }}
              onSetRole={handleSetRole}
              onSetMute={handleSetMute}
              onSetBan={handleSetBan}
              onUpdateModeration={handleUpdateModeration}
              onClearRoom={handleClearRoom}
            />
          )}
        </div>
      )}
    </div>
  );
};
