/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Palette,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  CHAT_ROLE_ANIMATIONS,
  CHAT_ROLE_COLOR_PRESETS,
  CHAT_ROLE_ICONS,
  CHAT_ROLE_TEMPLATES,
  MAX_ROLE_NAME_LENGTH,
  resolveUserCustomRoles,
  validateCustomRoleInput,
  type ChatCustomRole,
  type ChatRoleAnimation,
  type ChatRoleIcon,
  type ChatUserPublic,
} from '../../utils/localChatLogic';
import {
  ChatAvatar,
  ChatRoleBadge,
  ChatStyledUsername,
  RoleIconGlyph,
} from './LocalChatRoleBadge';

interface LocalChatRolesStudioProps {
  isDark: boolean;
  currentUser: ChatUserPublic;
  users: ChatUserPublic[];
  customRoles: ChatCustomRole[];
  initialRoleId?: string | null;
  isUnlocked: boolean;
  onUnlock: (password: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  onLock: () => void;
  onClose: () => void;
  onSaveRole: (input: {
    id?: string;
    name: string;
    color: string;
    secondaryColor?: string;
    animation: ChatRoleAnimation;
    icon: ChatRoleIcon;
  }) => Promise<{ ok: true; role: ChatCustomRole } | { ok: false; error: string }>;
  onDeleteRole: (roleId: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  onAssignUserRoles: (
    targetUsername: string,
    roleIds: string[]
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
}

type StudioTab = 'appearance' | 'members';

const LOCK_PREVIEW_ROLES: ChatCustomRole[] = [
  {
    id: 'preview-vip',
    name: 'VIP',
    color: '#F59E0B',
    secondaryColor: '#EF4444',
    animation: 'shimmer',
    icon: 'crown',
    createdBy: 'system',
    createdAt: 0,
  },
  {
    id: 'preview-nitro',
    name: 'Cosmic',
    color: '#8B5CF6',
    secondaryColor: '#EC4899',
    animation: 'rainbow',
    icon: 'sparkles',
    createdBy: 'system',
    createdAt: 0,
  },
  {
    id: 'preview-glow',
    name: 'Neon',
    color: '#06B6D4',
    secondaryColor: '#3B82F6',
    animation: 'glow',
    icon: 'zap',
    createdBy: 'system',
    createdAt: 0,
  },
];

export const LocalChatRolesStudio: React.FC<LocalChatRolesStudioProps> = ({
  isDark,
  currentUser,
  users,
  customRoles,
  initialRoleId,
  isUnlocked,
  onUnlock,
  onLock,
  onClose,
  onSaveRole,
  onDeleteRole,
  onAssignUserRoles,
}) => {
  const canManage = isUnlocked;
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [selectedRoleId, setSelectedRoleId] = useState<string | 'new'>(() => {
    if (initialRoleId && customRoles.some((r) => r.id === initialRoleId)) {
      return initialRoleId;
    }
    return customRoles[0]?.id ?? 'new';
  });
  const [tab, setTab] = useState<StudioTab>('appearance');

  // Editor form state
  const [name, setName] = useState('VIP');
  const [color, setColor] = useState<string>('#F59E0B');
  const [useGradient, setUseGradient] = useState(true);
  const [secondaryColor, setSecondaryColor] = useState<string>('#EF4444');
  const [animation, setAnimation] = useState<ChatRoleAnimation>('shimmer');
  const [icon, setIcon] = useState<ChatRoleIcon>('crown');

  const [memberSearch, setMemberSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [assignBusyKey, setAssignBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const selectedRole = useMemo(
    () => (selectedRoleId === 'new' ? null : customRoles.find((r) => r.id === selectedRoleId) || null),
    [customRoles, selectedRoleId]
  );

  // Sync editor fields when switching selected role
  useEffect(() => {
    setError(null);
    setStatusMessage(null);
    if (selectedRole) {
      setName(selectedRole.name);
      setColor(selectedRole.color);
      setUseGradient(Boolean(selectedRole.secondaryColor));
      setSecondaryColor(selectedRole.secondaryColor || '#38BDF8');
      setAnimation(selectedRole.animation);
      setIcon(selectedRole.icon);
    } else if (selectedRoleId === 'new') {
      setName('');
      setColor('#8B5CF6');
      setUseGradient(true);
      setSecondaryColor('#EC4899');
      setAnimation('shimmer');
      setIcon('sparkles');
      setTab('appearance');
    }
  }, [selectedRole?.id, selectedRoleId]);

  // If the currently selected role was deleted externally, select another
  useEffect(() => {
    if (selectedRoleId !== 'new' && !customRoles.some((r) => r.id === selectedRoleId)) {
      setSelectedRoleId(customRoles[0]?.id ?? 'new');
    }
  }, [customRoles, selectedRoleId]);

  const previewRole: ChatCustomRole = useMemo(
    () => ({
      id: selectedRole?.id || 'preview',
      name: name.trim() || 'Role Name',
      color,
      secondaryColor: useGradient ? secondaryColor : undefined,
      animation,
      icon,
      createdBy: currentUser.username,
      createdAt: Date.now(),
    }),
    [selectedRole?.id, name, color, useGradient, secondaryColor, animation, icon, currentUser.username]
  );

  const memberCountByRoleId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of users) {
      for (const id of u.customRoleIds || []) {
        counts.set(id, (counts.get(id) || 0) + 1);
      }
    }
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const list = q
      ? users.filter((u) => u.username.toLowerCase().includes(q))
      : users;
    return [...list].sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.username.localeCompare(b.username);
    });
  }, [users, memberSearch]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setError(null);
    setStatusMessage(null);

    const check = validateCustomRoleInput({
      name,
      color,
      secondaryColor: useGradient ? secondaryColor : undefined,
      animation,
      icon,
    });
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setBusy(true);
    try {
      const res = await onSaveRole({
        id: selectedRole?.id,
        name: check.name,
        color: check.color,
        secondaryColor: check.secondaryColor,
        animation: check.animation,
        icon: check.icon,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSelectedRoleId(res.role.id);
      setStatusMessage(selectedRole ? 'Role updated.' : 'Role created! Assign it to people now.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFromTemplate = async (
    tpl: (typeof CHAT_ROLE_TEMPLATES)[number]
  ) => {
    if (!canManage || busy) return;
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const res = await onSaveRole({
        name: tpl.name,
        color: tpl.color,
        secondaryColor: tpl.secondaryColor,
        animation: tpl.animation,
        icon: tpl.icon,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSelectedRoleId(res.role.id);
      setTab('members');
      setStatusMessage(`Added "${res.role.name}" — pick people to assign it to.`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!canManage || !selectedRole || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await onDeleteRole(selectedRole.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setStatusMessage('Role deleted.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMemberRole = async (target: ChatUserPublic) => {
    if (!canManage || !selectedRole) return;
    const currentIds = target.customRoleIds || [];
    const hasIt = currentIds.includes(selectedRole.id);
    const nextIds = hasIt
      ? currentIds.filter((id) => id !== selectedRole.id)
      : [...currentIds, selectedRole.id];

    setAssignBusyKey(target.usernameKey);
    setError(null);
    try {
      const res = await onAssignUserRoles(target.username, nextIds);
      if (!res.ok) {
        setError(res.error);
      }
    } finally {
      setAssignBusyKey(null);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlockBusy) return;
    if (!passcodeInput) {
      setUnlockError('Please enter the password.');
      return;
    }
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      const res = await onUnlock(passcodeInput);
      if (!res.ok) {
        setUnlockError(res.error);
        return;
      }
      setPasscodeInput('');
      setShowPasscode(false);
    } finally {
      setUnlockBusy(false);
    }
  };

  const assignedCount = selectedRole ? memberCountByRoleId.get(selectedRole.id) || 0 : 0;

  if (!isUnlocked) {
    return (
      <div
        data-testid="local-chat-roles-studio"
        role="dialog"
        aria-modal="true"
        aria-label="Unlock Roles & Effects"
        className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          data-testid="roles-studio-lock-gate"
          className={`chat-popover-in w-full max-w-[430px] rounded-[10px] border shadow-2xl overflow-hidden select-text ${
            isDark
              ? 'bg-[#202124] border-white/[0.12] text-[#f3f4f6]'
              : 'bg-[#f8f9fb] border-black/[0.12] text-[#111827]'
          }`}
        >
          {/* Lock Header */}
          <div
            className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
              isDark ? 'bg-[#25262b] border-white/[0.08]' : 'bg-white border-black/[0.08]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[7px] bg-gradient-to-br from-[#0078d4] to-[#8b5cf6] text-white flex items-center justify-center shrink-0">
                <Lock size={15} />
              </div>
              <div className="min-w-0">
                <h2 className="text-[14.5px] font-semibold leading-tight truncate">
                  Roles &amp; Effects Locked
                </h2>
                <p className="text-[11.5px] opacity-65 truncate">
                  Password required to access roles &amp; effects
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close Roles Studio"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-black/[0.06] dark:hover:bg-white/[0.08] opacity-75 hover:opacity-100 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Lock Body */}
          <form onSubmit={(e) => void handleUnlockSubmit(e)} className="p-5 flex flex-col gap-4">
            <div
              className={`p-3.5 rounded-[8px] border flex flex-col gap-2.5 ${
                isDark
                  ? 'bg-[#1a1b1f] border-white/[0.08]'
                  : 'bg-white border-black/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold opacity-75 flex items-center gap-1.5">
                  <Sparkles size={12} className="text-[#8b5cf6] dark:text-[#a78bfa]" />
                  <span>Included in Roles &amp; Effects</span>
                </span>
                <span className="text-[11px] opacity-55">Colors · Gradients · Animations</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {LOCK_PREVIEW_ROLES.map((r) => (
                  <ChatRoleBadge key={r.id} role={r} isDark={isDark} size="sm" />
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="roles-studio-password-input"
                className="text-[12px] font-medium flex items-center gap-1.5"
              >
                <KeyRound size={12.5} className="opacity-70" />
                <span>Enter Password</span>
              </label>
              <div className="relative">
                <input
                  id="roles-studio-password-input"
                  data-testid="roles-studio-password-input"
                  type={showPasscode ? 'text' : 'password'}
                  autoFocus
                  autoComplete="off"
                  value={passcodeInput}
                  onChange={(e) => {
                    setPasscodeInput(e.target.value);
                    if (unlockError) setUnlockError(null);
                  }}
                  placeholder="Enter Roles & Effects password"
                  className={`w-full pl-3 pr-9 py-2 rounded-[6px] border text-[13px] outline-none transition-colors ${
                    isDark
                      ? 'bg-[#2a2b30] border-white/[0.14] focus:border-[#4cc2ff] text-white placeholder:text-neutral-500'
                      : 'bg-white border-black/[0.15] focus:border-[#0078d4] text-[#111827] placeholder:text-neutral-400'
                  }`}
                />
                <button
                  type="button"
                  aria-label={showPasscode ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPasscode((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded opacity-65 hover:opacity-100 cursor-pointer"
                >
                  {showPasscode ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {unlockError && (
              <div
                data-testid="roles-studio-password-error"
                role="alert"
                className="flex items-center gap-2 px-3 py-2 rounded-[6px] bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-400 text-[12px]"
              >
                <AlertCircle size={14} className="shrink-0" />
                <span>{unlockError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className={`px-3.5 py-2 rounded-[6px] border text-[12.5px] font-medium cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-[#2a2b30] border-white/[0.12] hover:bg-white/[0.08]'
                    : 'bg-white border-black/[0.12] hover:bg-black/[0.04]'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="roles-studio-unlock-btn"
                disabled={unlockBusy || !passcodeInput}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#0078d4] hover:bg-[#106ebe] disabled:opacity-50 text-white text-[12.5px] font-medium cursor-pointer transition-colors"
              >
                <Unlock size={13.5} />
                <span>{unlockBusy ? 'Checking…' : 'Unlock Roles & Effects'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="local-chat-roles-studio"
      role="dialog"
      aria-modal="true"
      aria-label="Roles & Effects Studio"
      className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`chat-popover-in w-full max-w-[780px] max-h-[92%] h-[560px] rounded-[10px] border shadow-2xl flex flex-col overflow-hidden select-text ${
          isDark
            ? 'bg-[#202124] border-white/[0.12] text-[#f3f4f6]'
            : 'bg-[#f8f9fb] border-black/[0.12] text-[#111827]'
        }`}
      >
        {/* Top Modal Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark ? 'bg-[#25262b] border-white/[0.08]' : 'bg-white border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[7px] bg-gradient-to-br from-[#0078d4] to-[#8b5cf6] text-white flex items-center justify-center shrink-0">
              <Sparkles size={16} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold leading-tight truncate">
                Roles &amp; Effects Studio
              </h2>
              <p className="text-[12px] opacity-65 truncate">
                Create colored, animated roles and assign them to specific people
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="roles-studio-lock-btn"
              onClick={onLock}
              title="Lock Roles & Effects"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-[12px] font-medium transition-colors cursor-pointer ${
                isDark
                  ? 'bg-[#1c1d21] border-white/[0.12] hover:bg-white/[0.08] text-neutral-200'
                  : 'bg-[#f4f6f9] border-black/[0.12] hover:bg-black/[0.05] text-[#111827]'
              }`}
            >
              <Lock size={12.5} />
              <span>Lock</span>
            </button>
            <button
              type="button"
              aria-label="Close Roles Studio"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-black/[0.06] dark:hover:bg-white/[0.08] opacity-75 hover:opacity-100 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Two-Column Studio Workspace */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Rail: Role List + Starter Templates */}
          <div
            className={`w-[228px] shrink-0 border-r flex flex-col min-h-0 ${
              isDark ? 'bg-[#1c1d20] border-white/[0.08]' : 'bg-[#f3f5f8] border-black/[0.08]'
            }`}
          >
            <div className="p-3 border-b border-black/[0.06] dark:border-white/[0.06]">
              {canManage ? (
                <button
                  type="button"
                  data-testid="roles-studio-new-btn"
                  onClick={() => setSelectedRoleId('new')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[6px] bg-[#0078d4] hover:bg-[#106ebe] text-white text-[12.5px] font-medium transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Create Role</span>
                </button>
              ) : (
                <div className="text-[11.5px] opacity-70 leading-snug">
                  Viewing workspace roles. Only owners &amp; moderators can edit roles.
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-4">
              {/* Created Roles */}
              <div>
                <div className="px-1.5 mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide opacity-60">
                  <span>Roles</span>
                  <span className="tabular-nums">{customRoles.length}</span>
                </div>
                {customRoles.length === 0 ? (
                  <p className="px-1.5 text-[12px] opacity-60 leading-relaxed">
                    No custom roles yet. Create one or pick a quick preset below.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {customRoles.map((role) => {
                      const active = selectedRoleId === role.id;
                      const count = memberCountByRoleId.get(role.id) || 0;
                      return (
                        <li key={role.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedRoleId(role.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-2 rounded-[6px] text-left transition-colors cursor-pointer ${
                              active
                                ? isDark
                                  ? 'bg-white/[0.1] ring-1 ring-white/[0.12]'
                                  : 'bg-white shadow-2xs ring-1 ring-black/[0.08]'
                                : 'hover:bg-black/[0.045] dark:hover:bg-white/[0.05]'
                            }`}
                          >
                            <ChatRoleBadge role={role} isDark={isDark} size="xs" />
                            <span className="text-[11px] opacity-60 tabular-nums shrink-0">
                              {count}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* 1-Click Starter Presets */}
              {canManage && (
                <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                  <div className="px-1.5 mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-60">
                    <Wand2 size={11} />
                    <span>Quick Presets</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {CHAT_ROLE_TEMPLATES.map((tpl) => {
                      const alreadyExists = customRoles.some(
                        (r) => r.name.toLowerCase() === tpl.name.toLowerCase()
                      );
                      return (
                        <button
                          key={tpl.name}
                          type="button"
                          disabled={busy || alreadyExists}
                          onClick={() => void handleCreateFromTemplate(tpl)}
                          title={
                            alreadyExists
                              ? `${tpl.name} already added`
                              : `Add ${tpl.name} (${tpl.animation})`
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                            isDark
                              ? 'bg-[#26272b] border-white/[0.1] hover:bg-white/[0.08]'
                              : 'bg-white border-black/[0.1] hover:bg-black/[0.04]'
                          }`}
                        >
                          <span
                            style={{ backgroundColor: tpl.color }}
                            className="w-2 h-2 rounded-full shrink-0"
                          />
                          <span>{tpl.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Live Preview + Appearance / Assign Tabs */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {/* Live Chat Preview Banner */}
            <div
              className={`px-5 py-3.5 border-b shrink-0 ${
                isDark ? 'bg-[#191a1d] border-white/[0.08]' : 'bg-white border-black/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide opacity-60">
                  Live Chat Preview
                </span>
                <span className="text-[11px] opacity-60 capitalize">
                  Effect: {CHAT_ROLE_ANIMATIONS.find((a) => a.id === previewRole.animation)?.label}
                </span>
              </div>
              <div
                className={`flex items-start gap-3 px-3 py-2.5 rounded-[8px] border ${
                  isDark
                    ? 'bg-[#222327] border-white/[0.07]'
                    : 'bg-[#f8f9fb] border-black/[0.07]'
                }`}
              >
                <ChatAvatar
                  username={currentUser.username}
                  avatarColor={currentUser.avatarColor}
                  primaryRole={previewRole}
                  online
                  showPresence
                  isDark={isDark}
                  size="md"
                  ringSurfaceClass={isDark ? 'border-[#222327]' : 'border-[#f8f9fb]'}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <ChatStyledUsername
                      username={currentUser.username}
                      primaryRole={previewRole}
                      isDark={isDark}
                      className="text-[13.5px] font-semibold leading-snug"
                    />
                    <ChatRoleBadge role={previewRole} isDark={isDark} size="sm" />
                    <span className="text-[11px] opacity-50">Just now</span>
                  </div>
                  <p className="text-[12.5px] opacity-80 mt-0.5">
                    Look at this new animated role style in Local Chat!
                  </p>
                </div>
              </div>
            </div>

            {/* Editor Sub-Tabs */}
            <div
              role="tablist"
              aria-label="Role editor sections"
              className={`px-5 pt-2.5 flex items-center gap-2 border-b shrink-0 ${
                isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'appearance'}
                onClick={() => setTab('appearance')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium border-b-2 transition-colors cursor-pointer -mb-px ${
                  tab === 'appearance'
                    ? 'border-[#0078d4] text-[#0078d4] dark:border-[#4cc2ff] dark:text-[#60cdff]'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                <Palette size={13} />
                <span>Style &amp; Animation</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="roles-studio-assign-tab"
                aria-selected={tab === 'members'}
                disabled={!selectedRole}
                onClick={() => setTab('members')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium border-b-2 transition-colors cursor-pointer -mb-px disabled:opacity-40 disabled:cursor-not-allowed ${
                  tab === 'members'
                    ? 'border-[#0078d4] text-[#0078d4] dark:border-[#4cc2ff] dark:text-[#60cdff]'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                <Users size={13} />
                <span>Assign to People</span>
                {selectedRole && (
                  <span className="text-[11px] tabular-nums opacity-75">({assignedCount})</span>
                )}
              </button>
            </div>

            {/* Alerts */}
            {(error || statusMessage) && (
              <div className="px-5 pt-3 shrink-0">
                {error && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 px-3 py-2 rounded-md bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-[12px]"
                  >
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                {!error && statusMessage && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[12px]">
                    <Check size={14} className="shrink-0" />
                    <span>{statusMessage}</span>
                  </div>
                )}
              </div>
            )}

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {tab === 'appearance' ? (
                <form id="roles-studio-editor-form" onSubmit={handleSave} className="flex flex-col gap-4 pb-1">
                  {/* Role Name */}
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="chat-role-name" className="text-[12px] font-semibold">
                      Role Name
                    </label>
                    <input
                      id="chat-role-name"
                      data-testid="roles-studio-name-input"
                      type="text"
                      disabled={!canManage}
                      maxLength={MAX_ROLE_NAME_LENGTH}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="e.g. VIP, Developer, Best Friend..."
                      className={`w-full px-3 py-2 rounded-[6px] border text-[13px] outline-none transition-colors disabled:opacity-60 ${
                        isDark
                          ? 'bg-[#17181b] border-white/[0.12] focus:border-[#4cc2ff] text-white'
                          : 'bg-white border-black/[0.14] focus:border-[#0078d4] text-[#111827]'
                      }`}
                    />
                  </div>

                  {/* Color Palette + Custom Hex + Optional Gradient */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold">Role Color</span>
                      <label className="inline-flex items-center gap-1.5 text-[11.5px] opacity-80 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canManage}
                          checked={useGradient}
                          onChange={(e) => setUseGradient(e.target.checked)}
                          className="rounded accent-[#0078d4]"
                        />
                        <span>Two-tone gradient</span>
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {CHAT_ROLE_COLOR_PRESETS.map((hex) => {
                        const active = color.toUpperCase() === hex.toUpperCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            disabled={!canManage}
                            aria-label={`Primary color ${hex}`}
                            onClick={() => setColor(hex)}
                            style={{ backgroundColor: hex }}
                            className={`w-6 h-6 rounded-full transition-transform cursor-pointer disabled:cursor-default ${
                              active
                                ? 'ring-2 ring-offset-2 ring-[#0078d4] dark:ring-[#60cdff] dark:ring-offset-[#202124] scale-110'
                                : 'opacity-85 hover:opacity-100 hover:scale-105'
                            }`}
                          />
                        );
                      })}
                      <label
                        title="Pick any custom color"
                        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] border text-[11.5px] font-mono cursor-pointer ${
                          isDark
                            ? 'bg-[#17181b] border-white/[0.12]'
                            : 'bg-white border-black/[0.12]'
                        }`}
                      >
                        <input
                          type="color"
                          disabled={!canManage}
                          value={color}
                          onChange={(e) => setColor(e.target.value.toUpperCase())}
                          className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer p-0"
                        />
                        <span>{color}</span>
                      </label>
                    </div>

                    {useGradient && (
                      <div className="flex items-center gap-2.5 pt-1">
                        <span className="text-[11.5px] opacity-75">Gradient end:</span>
                        <label
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] border text-[11.5px] font-mono cursor-pointer ${
                            isDark
                              ? 'bg-[#17181b] border-white/[0.12]'
                              : 'bg-white border-black/[0.12]'
                          }`}
                        >
                          <input
                            type="color"
                            disabled={!canManage}
                            value={secondaryColor}
                            onChange={(e) => setSecondaryColor(e.target.value.toUpperCase())}
                            className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer p-0"
                          />
                          <span>{secondaryColor}</span>
                        </label>
                        <div className="flex items-center gap-1">
                          {['#38BDF8', '#EC4899', '#F59E0B', '#10B981', '#8B5CF6', '#EF4444'].map(
                            (hex) => (
                              <button
                                key={hex}
                                type="button"
                                disabled={!canManage}
                                aria-label={`Secondary color ${hex}`}
                                onClick={() => setSecondaryColor(hex)}
                                style={{ backgroundColor: hex }}
                                className={`w-4 h-4 rounded-full cursor-pointer ${
                                  secondaryColor.toUpperCase() === hex
                                    ? 'ring-2 ring-offset-1 ring-[#0078d4] dark:ring-[#60cdff]'
                                    : 'opacity-80 hover:opacity-100'
                                }`}
                              />
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Animation Picker */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold">Animation Effect</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {CHAT_ROLE_ANIMATIONS.map((item) => {
                        const active = animation === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-testid={`roles-studio-anim-${item.id}`}
                            disabled={!canManage}
                            onClick={() => setAnimation(item.id)}
                            className={`px-2.5 py-2 rounded-[6px] border text-left transition-all cursor-pointer disabled:cursor-default ${
                              active
                                ? isDark
                                  ? 'bg-[#0078d4]/25 border-[#4cc2ff] text-white'
                                  : 'bg-[#0078d4]/10 border-[#0078d4] text-[#005a9e]'
                                : isDark
                                ? 'bg-[#191a1d] border-white/[0.08] hover:border-white/[0.2]'
                                : 'bg-white border-black/[0.08] hover:border-black/[0.2]'
                            }`}
                          >
                            <div className="text-[12px] font-semibold leading-tight">
                              {item.label}
                            </div>
                            <div className="text-[10.5px] opacity-65 truncate mt-0.5">
                              {item.description}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Badge Icon Picker */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold">Badge Icon</span>
                    <div className="flex flex-wrap gap-1.5">
                      {CHAT_ROLE_ICONS.map((item) => {
                        const active = icon === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={!canManage}
                            onClick={() => setIcon(item.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-[11.5px] font-medium transition-colors cursor-pointer disabled:cursor-default ${
                              active
                                ? isDark
                                  ? 'bg-[#0078d4]/25 border-[#4cc2ff] text-white'
                                  : 'bg-[#0078d4]/10 border-[#0078d4] text-[#005a9e]'
                                : isDark
                                ? 'bg-[#191a1d] border-white/[0.08] hover:bg-white/[0.06]'
                                : 'bg-white border-black/[0.08] hover:bg-black/[0.04]'
                            }`}
                          >
                            {item.id === 'none' ? (
                              <Tag size={12} className="opacity-65" />
                            ) : (
                              <RoleIconGlyph icon={item.id} size={12} />
                            )}
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </form>
              ) : (
                /* Assign Role to Specific People */
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12px] opacity-75">
                      Toggle{' '}
                      {selectedRole && (
                        <ChatRoleBadge
                          role={selectedRole}
                          isDark={isDark}
                          size="xs"
                          className="mx-1 align-middle"
                        />
                      )}{' '}
                      on or off for any person below.
                    </p>
                  </div>

                  <div className="relative">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-55 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Filter people by username..."
                      className={`w-full pl-8 pr-3 py-1.5 rounded-[6px] border text-[12.5px] outline-none ${
                        isDark
                          ? 'bg-[#17181b] border-white/[0.12] text-white'
                          : 'bg-white border-black/[0.12] text-[#111827]'
                      }`}
                    />
                  </div>

                  <ul className="flex flex-col gap-1.5">
                    {filteredUsers.map((u) => {
                      const hasRole = Boolean(
                        selectedRole && (u.customRoleIds || []).includes(selectedRole.id)
                      );
                      const userRoles = resolveUserCustomRoles(u, customRoles);
                      const isRowBusy = assignBusyKey === u.usernameKey;
                      return (
                        <li
                          key={u.usernameKey}
                          className={`flex items-center justify-between gap-3 px-3 py-2 rounded-[7px] border ${
                            hasRole
                              ? isDark
                                ? 'bg-[#0078d4]/12 border-[#4cc2ff]/35'
                                : 'bg-[#0078d4]/[0.06] border-[#0078d4]/30'
                              : isDark
                              ? 'bg-[#25262b] border-white/[0.07]'
                              : 'bg-white border-black/[0.07]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ChatAvatar
                              username={u.username}
                              avatarColor={u.avatarColor}
                              primaryRole={userRoles[0] || null}
                              online={u.online}
                              showPresence
                              isDark={isDark}
                              size="sm"
                              ringSurfaceClass={isDark ? 'border-[#25262b]' : 'border-white'}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <ChatStyledUsername
                                  username={u.username}
                                  primaryRole={userRoles[0] || null}
                                  isDark={isDark}
                                  className="text-[12.5px] font-semibold truncate"
                                />
                                {u.usernameKey === currentUser.usernameKey && (
                                  <span className="text-[10.5px] opacity-60">(you)</span>
                                )}
                              </div>
                              {userRoles.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-0.5">
                                  {userRoles.map((r) => (
                                    <ChatRoleBadge key={r.id} role={r} isDark={isDark} size="xs" />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {canManage && selectedRole && (
                            <button
                              type="button"
                              data-testid={`assign-role-toggle-${u.usernameKey}`}
                              disabled={isRowBusy}
                              onClick={() => void handleToggleMemberRole(u)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[5px] text-[12px] font-medium transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                                hasRole
                                  ? 'bg-[#0078d4] hover:bg-[#106ebe] text-white'
                                  : isDark
                                  ? 'bg-white/[0.08] hover:bg-white/[0.14] text-white'
                                  : 'bg-black/[0.06] hover:bg-black/[0.11] text-[#111827]'
                              }`}
                            >
                              {hasRole ? <Check size={13} /> : <Plus size={13} />}
                              <span>{hasRole ? 'Assigned' : 'Assign'}</span>
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            {/* Sticky Action Footer for Style & Animation Tab */}
            {tab === 'appearance' && canManage && (
              <div
                className={`px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 ${
                  isDark ? 'bg-[#25262b] border-white/[0.08]' : 'bg-white border-black/[0.08]'
                }`}
              >
                {selectedRole ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-[12px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 size={13} />
                    <span>Delete Role</span>
                  </button>
                ) : (
                  <span className="text-[11.5px] opacity-65">
                    Save to assign this role to people
                  </span>
                )}

                <button
                  type="submit"
                  form="roles-studio-editor-form"
                  data-testid="roles-studio-save-btn"
                  disabled={busy || !name.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#0078d4] hover:bg-[#106ebe] disabled:opacity-50 text-white text-[12.5px] font-medium cursor-pointer"
                >
                  <Check size={14} />
                  <span>{selectedRole ? 'Save Changes' : 'Create Role'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
