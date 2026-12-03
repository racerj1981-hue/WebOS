/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Lock,
  Plus,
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
  formatChatTimestamp,
  getInitials,
  isUserMuted,
  type ChatModerationLogEntry,
  type ChatModerationSettings,
  type ChatReport,
  type ChatRoom,
  type ChatUserPublic,
} from '../../utils/localChatLogic';

interface LocalChatModerationPanelProps {
  isDark: boolean;
  currentUser: ChatUserPublic;
  users: ChatUserPublic[];
  activeRoom: ChatRoom | null;
  moderation: ChatModerationSettings;
  reports: ChatReport[];
  modLog: ChatModerationLogEntry[];
  onClose: () => void;
  onSetRole: (targetUsername: string, role: 'moderator' | 'member') => Promise<void>;
  onSetMute: (targetUsername: string, durationMinutes: number | null) => Promise<void>;
  onSetBan: (targetUsername: string, banned: boolean) => Promise<void>;
  onUpdateModeration: (patch: Partial<ChatModerationSettings>) => Promise<void>;
  onClearRoom: (roomId: string) => Promise<void>;
  onResolveReport: (
    reportId: string,
    status: 'resolved' | 'dismissed',
    deleteMessageToo: boolean
  ) => Promise<void>;
}

type ModTab = 'members' | 'automod' | 'reports' | 'log';

export const LocalChatModerationPanel: React.FC<LocalChatModerationPanelProps> = ({
  isDark,
  currentUser,
  users,
  activeRoom,
  moderation,
  reports,
  modLog,
  onClose,
  onSetRole,
  onSetMute,
  onSetBan,
  onUpdateModeration,
  onClearRoom,
  onResolveReport,
}) => {
  const [tab, setTab] = useState<ModTab>('members');
  const [wordDraft, setWordDraft] = useState('');
  const [confirmClearRoom, setConfirmClearRoom] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const openReportsCount = reports.filter((r) => r.status === 'open').length;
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

  const handleAddBlockedWord = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = wordDraft.trim().toLowerCase();
    if (clean.length < 2) return;
    setWordDraft('');
    await runAction('add-word', () =>
      onUpdateModeration({
        blockedWords: [...moderation.blockedWords, clean],
      })
    );
  };

  const handleRemoveBlockedWord = async (word: string) => {
    await runAction(`rm-${word}`, () =>
      onUpdateModeration({
        blockedWords: moderation.blockedWords.filter((w) => w !== word),
      })
    );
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

  return (
    <aside
      data-testid="local-chat-moderation-panel"
      aria-label="Moderation controls"
      className={`w-[308px] shrink-0 flex flex-col border-l min-h-0 ${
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

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Moderation sections"
        className={`grid grid-cols-4 gap-1 px-2.5 py-2 border-b shrink-0 ${
          isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
        }`}
      >
        {(
          [
            { id: 'members', label: 'Members' },
            { id: 'automod', label: 'Auto-Mod' },
            {
              id: 'reports',
              label: openReportsCount > 0 ? `Reports (${openReportsCount})` : 'Reports',
            },
            { id: 'log', label: 'Log' },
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
              className={`py-1.5 px-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer truncate ${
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
          <div className="flex flex-col gap-2">
            <p className="text-[11.5px] opacity-65">
              Manage member roles, temporary mutes, and account bans.
            </p>
            {users.map((u) => {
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
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: u.avatarColor }}
                        className="w-6 h-6 rounded-full text-white text-[10px] font-semibold flex items-center justify-center shrink-0"
                      >
                        {getInitials(u.username)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium truncate">
                          {u.username}
                          {isMe ? ' (you)' : ''}
                        </div>
                        <div className="text-[11px] opacity-65">
                          {roleLabel}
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
            })}
          </div>
        )}

        {tab === 'automod' && (
          <div className="flex flex-col gap-4">
            {/* Blocked Words */}
            <section className="flex flex-col gap-2">
              <h4 className="text-[12px] font-semibold">Blocked words filter</h4>
              <p className="text-[11.5px] opacity-65">
                Messages or edits containing these words are automatically blocked for members.
              </p>
              <form onSubmit={handleAddBlockedWord} className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label="Add blocked word"
                  value={wordDraft}
                  onChange={(e) => setWordDraft(e.target.value)}
                  placeholder="Add word or phrase"
                  className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-md border text-[12.5px] outline-none ${
                    isDark
                      ? 'bg-[#1a1b1e] border-white/[0.12] text-white'
                      : 'bg-white border-black/[0.12] text-[#111827]'
                  }`}
                />
                <button
                  type="submit"
                  disabled={wordDraft.trim().length < 2 || busyKey !== null}
                  aria-label="Add blocked word button"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0078d4] hover:bg-[#106ebe] text-white text-[12px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Plus size={13} />
                  <span>Add</span>
                </button>
              </form>

              {moderation.blockedWords.length === 0 ? (
                <p className="text-[11.5px] opacity-55">No blocked words configured.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {moderation.blockedWords.map((word) => (
                    <span
                      key={word}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11.5px] ${
                        isDark
                          ? 'bg-[#2a2c31] border-white/[0.1]'
                          : 'bg-white border-black/[0.1]'
                      }`}
                    >
                      <span>{word}</span>
                      <button
                        type="button"
                        aria-label={`Remove blocked word ${word}`}
                        onClick={() => void handleRemoveBlockedWord(word)}
                        className="opacity-65 hover:opacity-100 cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Slow Mode */}
            <section
              className={`pt-3 border-t flex flex-col gap-2 ${
                isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
              }`}
            >
              <label
                htmlFor="local-chat-slowmode"
                className="text-[12px] font-semibold flex items-center gap-1.5"
              >
                <Clock size={13} />
                <span>Channel slow mode</span>
              </label>
              <select
                id="local-chat-slowmode"
                value={moderation.slowModeSeconds}
                disabled={busyKey !== null}
                onChange={(e) =>
                  void runAction('slowmode', () =>
                    onUpdateModeration({ slowModeSeconds: Number(e.target.value) })
                  )
                }
                className={`w-full px-2.5 py-1.5 rounded-md border text-[12.5px] outline-none ${
                  isDark
                    ? 'bg-[#1a1b1e] border-white/[0.12] text-white'
                    : 'bg-white border-black/[0.12] text-[#111827]'
                }`}
              >
                <option value={0}>Off (no cooldown)</option>
                <option value={3}>3 seconds</option>
                <option value={5}>5 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds</option>
              </select>
            </section>

            {/* Active Channel Controls */}
            {isActiveChannel && activeRoom && (
              <section
                className={`pt-3 border-t flex flex-col gap-2 ${
                  isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
                }`}
              >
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
            )}
          </div>
        )}

        {tab === 'reports' && (
          <div className="flex flex-col gap-2.5">
            {reports.length === 0 ? (
              <p className="text-[12px] opacity-60 py-6 text-center">
                No user safety reports yet.
              </p>
            ) : (
              reports.map((rep) => (
                <div
                  key={rep.id}
                  className={`p-2.5 rounded-lg border flex flex-col gap-1.5 ${
                    isDark
                      ? 'bg-[#26272b] border-white/[0.08]'
                      : 'bg-white border-black/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] opacity-70">
                    <span>
                      Reported by <strong>{rep.reporterUsername}</strong>
                    </span>
                    <span className="tabular-nums">{formatChatTimestamp(rep.createdAt)}</span>
                  </div>
                  <div className="text-[12px]">
                    <span className="font-semibold">{rep.messageAuthor}: </span>
                    <span className="opacity-85">"{rep.messageText}"</span>
                  </div>
                  <div className="text-[11.5px] opacity-70">Reason: {rep.reason}</div>

                  {rep.status === 'open' ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(`rep-del-${rep.id}`, () =>
                            onResolveReport(rep.id, 'resolved', true)
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-medium cursor-pointer"
                      >
                        <Trash2 size={11} />
                        <span>Remove & Resolve</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(`rep-ok-${rep.id}`, () =>
                            onResolveReport(rep.id, 'dismissed', false)
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                          isDark
                            ? 'border-white/[0.12] hover:bg-white/[0.08]'
                            : 'border-black/[0.12] hover:bg-black/[0.05]'
                        }`}
                      >
                        <Check size={11} />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] opacity-60 pt-0.5">
                      {rep.status === 'resolved' ? 'Resolved' : 'Dismissed'} by {rep.resolvedBy}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'log' && (
          <div className="flex flex-col gap-2">
            {modLog.length === 0 ? (
              <p className="text-[12px] opacity-60 py-6 text-center">
                No moderation actions logged yet.
              </p>
            ) : (
              modLog.map((entry) => (
                <div
                  key={entry.id}
                  className={`p-2 rounded-lg border text-[11.5px] flex flex-col gap-0.5 ${
                    isDark
                      ? 'bg-[#26272b] border-white/[0.08]'
                      : 'bg-white border-black/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{entry.actorUsername}</span>
                    <span className="text-[10.5px] opacity-55 tabular-nums shrink-0">
                      {formatChatTimestamp(entry.createdAt)}
                    </span>
                  </div>
                  <div className="opacity-80">
                    <span className="font-medium">{entry.target}</span> — {entry.detail}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
