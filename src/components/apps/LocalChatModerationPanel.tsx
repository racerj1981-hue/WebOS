/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Ban,
  Lock,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  canModerateTarget,
  getInitials,
  isUserMuted,
  partitionActiveInactiveUsers,
  type ChatModerationSettings,
  type ChatRoom,
  type ChatUserPublic,
} from '../../utils/localChatLogic';

interface LocalChatModerationPanelProps {
  isDark: boolean;
  currentUser: ChatUserPublic;
  users: ChatUserPublic[];
  activeRoom: ChatRoom | null;
  moderation: ChatModerationSettings;
  onClose: () => void;
  onSetRole: (targetUsername: string, role: 'moderator' | 'member') => Promise<void>;
  onSetMute: (targetUsername: string, durationMinutes: number | null) => Promise<void>;
  onSetBan: (targetUsername: string, banned: boolean) => Promise<void>;
  onUpdateModeration: (patch: Pick<ChatModerationSettings, 'lockedRoomIds'>) => Promise<void>;
  onClearRoom: (roomId: string) => Promise<void>;
}

type ModTab = 'members' | 'channel';

export const LocalChatModerationPanel: React.FC<LocalChatModerationPanelProps> = ({
  isDark,
  currentUser,
  users,
  activeRoom,
  moderation,
  onClose,
  onSetRole,
  onSetMute,
  onSetBan,
  onUpdateModeration,
  onClearRoom,
}) => {
  const [tab, setTab] = useState<ModTab>('members');
  const [confirmClearRoom, setConfirmClearRoom] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { activeUsers, inactiveUsers } = useMemo(
    () => partitionActiveInactiveUsers(users),
    [users]
  );

  const isActiveChannel = activeRoom?.type === 'channel';
  const isActiveLocked = Boolean(
    isActiveChannel && activeRoom && moderation.lockedRoomIds.includes(activeRoom.id)
  );

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleChannelLock = async () => {
    if (!activeRoom || activeRoom.type !== 'channel') return;
    const nextLocked = isActiveLocked
      ? moderation.lockedRoomIds.filter((id) => id !== activeRoom.id)
      : [...moderation.lockedRoomIds, activeRoom.id];
    await runAction('toggle-lock', () =>
      onUpdateModeration({ lockedRoomIds: nextLocked })
    );
  };

  const renderMemberCard = (u: ChatUserPublic) => {
    const isMe = u.usernameKey === currentUser.usernameKey;
    const canMod = canModerateTarget(
      currentUser.role,
      u.role,
      currentUser.usernameKey,
      u.usernameKey
    );
    const muted = isUserMuted(u);
    const roleLabel =
      u.role === 'owner' ? 'Owner' : u.role === 'moderator' ? 'Mod' : 'Member';

    return (
      <div
        key={u.usernameKey}
        className={`p-2.5 rounded-lg border flex flex-col gap-2 ${
          isDark
            ? 'bg-[#26272b] border-white/[0.08]'
            : 'bg-white border-black/[0.08]'
        } ${!u.online ? 'opacity-80' : ''}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative shrink-0">
              <span
                style={{ backgroundColor: u.avatarColor }}
                className="w-6 h-6 rounded-full text-white text-[10px] font-semibold flex items-center justify-center"
              >
                {getInitials(u.username)}
              </span>
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                  isDark ? 'border-[#26272b]' : 'border-white'
                } ${u.online ? 'bg-emerald-500' : 'bg-neutral-400 dark:bg-neutral-500'}`}
              />
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium truncate">
                {u.username}
                {isMe ? ' (you)' : ''}
              </div>
              <div className="text-[11px] opacity-65">
                {u.online ? 'Active' : 'Not signed in'} · {roleLabel}
                {u.banned ? ' · Banned' : muted ? ' · Muted' : ''}
              </div>
            </div>
          </div>
        </div>

        {canMod && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {currentUser.role === 'owner' && !u.banned && (
              <button
                type="button"
                disabled={busyKey !== null}
                aria-label={
                  u.role === 'moderator'
                    ? `Remove moderator from ${u.username}`
                    : `Make ${u.username} moderator`
                }
                onClick={() =>
                  void runAction(`role-${u.usernameKey}`, () =>
                    onSetRole(u.username, u.role === 'moderator' ? 'member' : 'moderator')
                  )
                }
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'border-white/[0.12] hover:bg-white/[0.08]'
                    : 'border-black/[0.12] hover:bg-black/[0.05]'
                }`}
              >
                <ShieldCheck size={12} />
                <span>{u.role === 'moderator' ? 'Demote' : 'Make Mod'}</span>
              </button>
            )}

            {!u.banned && (
              <button
                type="button"
                disabled={busyKey !== null}
                aria-label={muted ? `Unmute ${u.username}` : `Mute ${u.username}`}
                onClick={() =>
                  void runAction(`mute-${u.usernameKey}`, () =>
                    onSetMute(u.username, muted ? null : 15)
                  )
                }
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                  muted
                    ? 'border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                    : isDark
                    ? 'border-white/[0.12] hover:bg-white/[0.08]'
                    : 'border-black/[0.12] hover:bg-black/[0.05]'
                }`}
              >
                {muted ? <Volume2 size={12} /> : <VolumeX size={12} />}
                <span>{muted ? 'Unmute' : 'Mute 15m'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={busyKey !== null}
              aria-label={u.banned ? `Unban ${u.username}` : `Ban ${u.username}`}
              onClick={() =>
                void runAction(`ban-${u.usernameKey}`, () =>
                  onSetBan(u.username, !u.banned)
                )
              }
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                u.banned
                  ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                  : 'border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10'
              }`}
            >
              <Ban size={12} />
              <span>{u.banned ? 'Unban' : 'Ban'}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      data-testid="local-chat-moderation-panel"
      aria-label="Moderation controls"
      className={`w-[300px] shrink-0 flex flex-col border-l min-h-0 ${
        isDark
          ? 'bg-[#202124] border-white/[0.08] text-[#f3f4f6]'
          : 'bg-[#f8f9fb] border-black/[0.08] text-[#111827]'
      }`}
    >
      {/* Header */}
      <div
        className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${
          isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Shield size={16} className="text-[#0078d4] dark:text-[#60cdff] shrink-0" />
          <h3 className="text-[13.5px] font-semibold truncate">Moderation</h3>
        </div>
        <button
          type="button"
          aria-label="Close moderation panel"
          onClick={onClose}
          className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.08] opacity-75 hover:opacity-100 cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {/* Tabs — Only Members and Channel (No Auto-Mod editor, no Reports, no Logs) */}
      <div
        role="tablist"
        aria-label="Moderation sections"
        className={`grid grid-cols-2 gap-1 px-2.5 py-2 border-b shrink-0 ${
          isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
        }`}
      >
        {(
          [
            { id: 'members', label: 'Members' },
            { id: 'channel', label: 'Channel & Safety' },
          ] as { id: ModTab; label: string }[]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`py-1.5 px-2 rounded-md text-[12px] font-medium transition-colors cursor-pointer truncate ${
                active
                  ? isDark
                    ? 'bg-[#0078d4]/25 text-[#7cc4ff]'
                    : 'bg-[#0078d4]/12 text-[#005a9e]'
                  : 'opacity-70 hover:opacity-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 flex flex-col gap-3 select-text">
        {tab === 'members' && (
          <div className="flex flex-col gap-3">
            <p className="text-[11.5px] opacity-65">
              Manage member roles, temporary mutes, and account bans.
            </p>

            {/* Active (Online) Members */}
            <section className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11.5px] font-semibold opacity-75">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Active (Online)
                </span>
                <span className="tabular-nums opacity-70">{activeUsers.length}</span>
              </div>
              {activeUsers.map(renderMemberCard)}
            </section>

            {/* Inactive (Not signed in) Members */}
            {inactiveUsers.length > 0 && (
              <section className="flex flex-col gap-1.5 pt-1">
                <div className="flex items-center justify-between text-[11.5px] font-semibold opacity-65">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-neutral-400 dark:bg-neutral-500" />
                    Inactive (Not signed in)
                  </span>
                  <span className="tabular-nums opacity-70">{inactiveUsers.length}</span>
                </div>
                {inactiveUsers.map(renderMemberCard)}
              </section>
            )}
          </div>
        )}

        {tab === 'channel' && (
          <div className="flex flex-col gap-4">
            {/* Built-in Immutable Auto-Mod Status (Read-only — cannot be edited by anyone) */}
            <section
              data-testid="builtin-automod-notice"
              className={`p-3 rounded-lg border flex flex-col gap-1.5 ${
                isDark
                  ? 'bg-[#0078d4]/10 border-[#4cc2ff]/25'
                  : 'bg-[#0078d4]/[0.06] border-[#0078d4]/20'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#005a9e] dark:text-[#60cdff]">
                <ShieldCheck size={14} className="shrink-0" />
                <span>Built-in Auto-Mod Active</span>
              </div>
              <p className="text-[11.5px] opacity-80 leading-relaxed">
                Profanity, harassment, scam-link, and anti-spam filtering are built directly into Local Chat and apply automatically to every account. Auto-Mod rules are locked and cannot be changed or disabled.
              </p>
            </section>

            {/* Active Channel Controls */}
            {isActiveChannel && activeRoom ? (
              <section className="flex flex-col gap-2">
                <h4 className="text-[12px] font-semibold">Channel #{activeRoom.name}</h4>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleToggleChannelLock()}
                  className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border text-[12px] font-medium transition-colors cursor-pointer ${
                    isActiveLocked
                      ? 'border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                      : isDark
                      ? 'border-white/[0.12] hover:bg-white/[0.08]'
                      : 'border-black/[0.12] hover:bg-black/[0.05]'
                  }`}
                >
                  {isActiveLocked ? <Unlock size={13} /> : <Lock size={13} />}
                  <span>
                    {isActiveLocked
                      ? `Unlock #${activeRoom.name}`
                      : `Lock #${activeRoom.name} (read-only)`}
                  </span>
                </button>

                {!confirmClearRoom ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearRoom(true)}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-[12px] font-medium transition-colors cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Clear messages in #{activeRoom.name}</span>
                  </button>
                ) : (
                  <div
                    className={`p-2.5 rounded-md border flex flex-col gap-2 ${
                      isDark
                        ? 'bg-red-500/10 border-red-500/30'
                        : 'bg-red-50 border-red-200'
                    }`}
                  >
                    <p className="text-[11.5px] text-red-600 dark:text-red-300">
                      Clear all saved messages in #{activeRoom.name}?
                    </p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmClearRoom(false)}
                        className="px-2 py-1 rounded text-[11.5px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction('clear-room', async () => {
                            await onClearRoom(activeRoom.id);
                            setConfirmClearRoom(false);
                          })
                        }
                        className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11.5px] font-medium cursor-pointer"
                      >
                        Confirm clear
                      </button>
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <p className="text-[12px] opacity-65">
                Select a public channel to lock or clear channel messages.
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
