/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  Languages,
  X,
  Check,
  KeyRound,
  Copy,
  Cookie,
  EyeOff,
  User,
  Plus,
  Users,
  Trash2,
  FolderPlus,
  Ungroup,
  Minimize2,
  Maximize2,
  ExternalLink,
  Volume2,
  VolumeX,
  Cpu,
  RotateCcw,
} from 'lucide-react';
import {
  CHROME_TRANSLATE_LANGUAGES,
  CHROME_PROFILE_THEMES,
  GUEST_CHROME_PROFILE,
  getProfileTheme,
  estimateTabMemoryMb,
  type ChromeProfileMeta,
} from '../../../utils/chromeAdvanced';
import { TAB_GROUP_COLORS, type BrowserTabState, type TabGroupColor } from '../../../utils/browserNavigation';
import type { SavedPasswordEntry } from '../../../utils/chromeUpgrades';

// ============================================================================
// 1. Chrome Translate Popover
// ============================================================================

export interface TranslateTabState {
  status: 'idle' | 'translating' | 'translated' | 'error';
  targetLang: string;
  count: number;
}

export const ChromeTranslatePopover: React.FC<{
  isDark: boolean;
  state: TranslateTabState;
  onTranslate: (langCode: string) => void;
  onRestoreOriginal: () => void;
  onClose: () => void;
}> = ({ isDark, state, onTranslate, onRestoreOriginal, onClose }) => {
  const [selectedLang, setSelectedLang] = useState(
    state.targetLang && state.targetLang !== 'original' ? state.targetLang : 'es'
  );
  const langMeta =
    CHROME_TRANSLATE_LANGUAGES.find((l) => l.code === selectedLang) || CHROME_TRANSLATE_LANGUAGES[1];

  return (
    <div
      data-testid="chrome-translate-popover"
      role="dialog"
      aria-label="Google Translate"
      onClick={(e) => e.stopPropagation()}
      className={`absolute top-9 right-0 w-80 p-4 rounded-2xl border shadow-2xl z-50 flex flex-col gap-3 win11-menu-pop ${
        isDark
          ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
          : 'bg-white border-neutral-200 text-neutral-800'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          <Languages size={15} className="text-[#1a73e8]" />
          <span>Google Translate</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          aria-label="Close translate popup"
        >
          <X size={13} />
        </button>
      </div>

      {/* Authentic Chrome 2-tab bar: Original | Target Language */}
      <div className="grid grid-cols-2 border-b border-black/10 dark:border-white/10 text-xs font-medium">
        <button
          type="button"
          data-testid="chrome-translate-original-tab"
          onClick={onRestoreOriginal}
          className={`py-2 text-center border-b-2 transition cursor-pointer ${
            state.status === 'idle'
              ? 'border-[#1a73e8] text-[#1a73e8] dark:text-[#8ab4f8]'
              : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
          }`}
        >
          Original
        </button>
        <button
          type="button"
          data-testid="chrome-translate-target-tab"
          onClick={() => onTranslate(selectedLang)}
          className={`py-2 text-center border-b-2 transition cursor-pointer ${
            state.status === 'translated' || state.status === 'translating'
              ? 'border-[#1a73e8] text-[#1a73e8] dark:text-[#8ab4f8]'
              : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
          }`}
        >
          {langMeta.label}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-[11px] text-neutral-500 dark:text-neutral-400">
          Translate page into
          <select
            aria-label="Target translation language"
            data-testid="chrome-translate-lang-select"
            value={selectedLang}
            onChange={(e) => {
              const next = e.target.value;
              setSelectedLang(next);
              onTranslate(next);
            }}
            className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
          >
            {CHROME_TRANSLATE_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code} className="text-neutral-900">
                {lang.label} ({lang.nativeLabel})
              </option>
            ))}
          </select>
        </label>

        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 min-h-[16px]">
          {state.status === 'translating' && `Translating page into ${langMeta.label}...`}
          {state.status === 'translated' &&
            `Translated ${state.count > 0 ? `${state.count} sections` : 'page'} into ${langMeta.label}.`}
          {state.status === 'error' && 'Translation unavailable for this frame — try Reader Mode.'}
          {state.status === 'idle' && 'Choose a language to translate visible text in place.'}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        {state.status === 'translated' && (
          <button
            type="button"
            onClick={onRestoreOriginal}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw size={11} />
            <span>Show original</span>
          </button>
        )}
        <button
          type="button"
          data-testid="chrome-translate-apply-btn"
          onClick={() => onTranslate(selectedLang)}
          disabled={state.status === 'translating'}
          className="px-4 py-1.5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
        >
          {state.status === 'translating' ? 'Translating…' : 'Translate'}
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 2. Chrome Password Autofill & "Save password?" Popover
// ============================================================================

export interface PendingPasswordCapture {
  site: string;
  username: string;
  password: string;
}

export const ChromeAutofillPopover: React.FC<{
  isDark: boolean;
  originKey: string;
  matchingPasswords: SavedPasswordEntry[];
  pendingCapture: PendingPasswordCapture | null;
  autofillFeedback: string | null;
  onAutofill: (entry: SavedPasswordEntry) => void;
  onSavePending: () => void;
  onDismissPending: () => void;
  onOpenPasswordManager: () => void;
  onClose: () => void;
}> = ({
  isDark,
  originKey,
  matchingPasswords,
  pendingCapture,
  autofillFeedback,
  onAutofill,
  onSavePending,
  onDismissPending,
  onOpenPasswordManager,
  onClose,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  return (
    <div
      data-testid="chrome-autofill-popover"
      role="dialog"
      aria-label="Google Password Manager"
      onClick={(e) => e.stopPropagation()}
      className={`absolute top-9 right-0 w-80 p-4 rounded-2xl border shadow-2xl z-50 flex flex-col gap-3 win11-menu-pop ${
        isDark
          ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
          : 'bg-white border-neutral-200 text-neutral-800'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          <KeyRound size={15} className="text-[#1a73e8]" />
          <span>{pendingCapture ? 'Save password?' : 'Passwords for this site'}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          aria-label="Close password popover"
        >
          <X size={13} />
        </button>
      </div>

      {pendingCapture && (
        <div
          className={`p-3 rounded-xl border flex flex-col gap-2 ${
            isDark ? 'bg-[#1a73e8]/15 border-[#8ab4f8]/30' : 'bg-[#edf2fa] border-[#1a73e8]/25'
          }`}
        >
          <div className="text-[11px] font-medium">
            Save login for <span className="font-semibold">{pendingCapture.site}</span>?
          </div>
          <div className="text-[11px] opacity-80 truncate">Username: {pendingCapture.username}</div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onDismissPending}
              className="px-3 py-1 rounded-full border border-black/15 dark:border-white/15 text-[11px] cursor-pointer"
            >
              Never
            </button>
            <button
              type="button"
              data-testid="chrome-save-captured-password-btn"
              onClick={onSavePending}
              className="px-3.5 py-1 rounded-full bg-[#1a73e8] text-white text-[11px] font-medium hover:bg-[#1557b0] cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {matchingPasswords.length === 0 ? (
        <div className="py-2 text-xs text-neutral-500 dark:text-neutral-400">
          No saved passwords found for <span className="font-medium">{originKey}</span>.
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto">
          {matchingPasswords.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2 p-2 rounded-xl border border-black/[0.08] dark:border-white/[0.08]"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">{entry.username}</div>
                <div className="text-[10.5px] text-neutral-500 truncate">{entry.site} · ••••••••</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="chrome-autofill-inject-btn"
                  onClick={() => onAutofill(entry)}
                  className="px-2.5 py-1 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white text-[11px] font-medium cursor-pointer"
                >
                  Autofill
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(entry.password);
                    setCopiedId(entry.id);
                    window.setTimeout(() => setCopiedId(null), 1500);
                  }}
                  title="Copy password"
                  aria-label={`Copy password for ${entry.username}`}
                  className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                >
                  {copiedId === entry.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {autofillFeedback && (
        <div className="text-[11px] text-[#1a73e8] dark:text-[#8ab4f8] font-medium">{autofillFeedback}</div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-black/[0.08] dark:border-white/[0.08]">
        <button
          type="button"
          onClick={onOpenPasswordManager}
          className="text-xs text-[#1a73e8] dark:text-[#8ab4f8] hover:underline font-medium cursor-pointer"
        >
          Manage passwords…
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 3. Chrome Multi-Profile Switcher Popover
// ============================================================================

export const ChromeProfileSwitcherPopover: React.FC<{
  isDark: boolean;
  isIncognito: boolean;
  profiles: ChromeProfileMeta[];
  activeProfile: ChromeProfileMeta;
  onSwitchProfile: (profile: ChromeProfileMeta) => void;
  onCreateProfile: (name: string, themeId: string) => void;
  onToggleIncognito: () => void;
  onOpenInternal: (url: string, title: string) => void;
}> = ({
  isDark,
  isIncognito,
  profiles,
  activeProfile,
  onSwitchProfile,
  onCreateProfile,
  onToggleIncognito,
  onOpenInternal,
}) => {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTheme, setNewTheme] = useState('emerald');

  const activeTheme = getProfileTheme(activeProfile.themeId);
  const otherProfiles = profiles.filter((p) => p.id !== activeProfile.id);

  return (
    <div
      data-testid="chrome-profile-popover"
      role="dialog"
      aria-label="Chrome profile switcher"
      onClick={(e) => e.stopPropagation()}
      className={`absolute top-9 right-0 w-72 p-3.5 rounded-2xl border shadow-2xl z-50 flex flex-col gap-3 win11-menu-pop ${
        isDark
          ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
          : 'bg-white border-neutral-200 text-neutral-800'
      }`}
    >
      {/* Active Profile Card */}
      <div className="flex flex-col items-center text-center pb-2.5 border-b border-black/[0.08] dark:border-white/[0.08]">
        <div
          style={{ backgroundColor: isIncognito ? '#3c4043' : activeTheme.accentHex }}
          className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-semibold text-white mb-2 shadow-xs"
        >
          {isIncognito ? <EyeOff size={20} /> : activeProfile.initial}
        </div>
        <div className="text-xs font-semibold">
          {isIncognito ? 'Incognito Session' : activeProfile.name}
        </div>
        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1 mt-0.5">
          {!isIncognito && !activeProfile.isGuest && <Check size={11} className="text-emerald-500" />}
          <span>
            {isIncognito
              ? 'History not saved'
              : activeProfile.isGuest
              ? 'Temporary guest profile'
              : activeProfile.email}
          </span>
        </div>
      </div>

      {/* Quick Profile Actions */}
      <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
        <button
          type="button"
          onClick={() => onOpenInternal('chrome://passwords', 'Password Manager')}
          className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <KeyRound size={14} className="text-[#1a73e8]" />
          <span>Passwords</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenInternal('chrome://settings', 'Settings')}
          className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <Cookie size={14} className="text-[#1a73e8]" />
          <span>Settings</span>
        </button>
        <button
          type="button"
          onClick={onToggleIncognito}
          className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <EyeOff size={14} className="text-neutral-500" />
          <span>{isIncognito ? 'Exit Private' : 'Incognito'}</span>
        </button>
      </div>

      {/* Other Chrome Profiles */}
      {!adding ? (
        <>
          <div className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-col gap-1">
            <div className="text-[10.5px] font-semibold text-neutral-500 dark:text-neutral-400 px-1.5 mb-0.5 flex items-center gap-1.5">
              <Users size={11} />
              <span>Other Chrome profiles</span>
            </div>
            {otherProfiles.map((prof) => {
              const t = getProfileTheme(prof.themeId);
              return (
                <button
                  key={prof.id}
                  type="button"
                  data-testid={`chrome-switch-profile-${prof.id}`}
                  onClick={() => onSwitchProfile(prof)}
                  className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
                >
                  <span
                    style={{ backgroundColor: t.accentHex }}
                    className="w-6 h-6 rounded-full text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                  >
                    {prof.initial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{prof.name}</div>
                    <div className="text-[10px] text-neutral-500 truncate">{t.label}</div>
                  </div>
                </button>
              );
            })}
            {!activeProfile.isGuest && (
              <button
                type="button"
                data-testid="chrome-switch-profile-guest"
                onClick={() => onSwitchProfile(GUEST_CHROME_PROFILE)}
                className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-xs text-left cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-neutral-500 text-white text-[11px] flex items-center justify-center shrink-0">
                  <User size={12} />
                </span>
                <span>Open Guest profile</span>
              </button>
            )}
            <button
              type="button"
              data-testid="chrome-add-profile-btn"
              onClick={() => setAdding(true)}
              className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-xs text-[#1a73e8] dark:text-[#8ab4f8] font-medium text-left cursor-pointer"
            >
              <span className="w-6 h-6 rounded-full border border-dashed border-[#1a73e8] flex items-center justify-center shrink-0">
                <Plus size={12} />
              </span>
              <span>Add Chrome profile</span>
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            onCreateProfile(newName.trim(), newTheme);
            setNewName('');
            setAdding(false);
          }}
          className="pt-2 border-t border-black/[0.08] dark:border-white/[0.08] flex flex-col gap-2.5"
        >
          <div className="text-xs font-semibold">Create Chrome profile</div>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Profile name (e.g. School)"
            autoFocus
            required
            className="w-full px-2.5 py-1.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent text-xs outline-none focus:border-[#1a73e8]"
          />
          <div className="flex items-center justify-between gap-1.5">
            {CHROME_PROFILE_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setNewTheme(t.id)}
                title={t.label}
                aria-label={t.label}
                style={{ backgroundColor: t.accentHex }}
                className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                  newTheme === t.id ? 'ring-2 ring-offset-2 ring-[#1a73e8] scale-110' : 'opacity-80 hover:opacity-100'
                }`}
              />
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-3 py-1 rounded-full border border-black/15 dark:border-white/15 text-[11px] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1 rounded-full bg-[#1a73e8] text-white text-[11px] font-medium hover:bg-[#1557b0] cursor-pointer"
            >
              Create
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

// ============================================================================
// 4. Chrome Tab Group Inline Editor Popover
// ============================================================================

export const ChromeTabGroupEditorPopover: React.FC<{
  x: number;
  y: number;
  isDark: boolean;
  groupId: string;
  title: string;
  color: TabGroupColor;
  isCollapsed: boolean;
  onUpdate: (groupId: string, nextTitle: string, nextColor: TabGroupColor) => void;
  onToggleCollapse: (groupId: string) => void;
  onNewTabInGroup: (groupId: string) => void;
  onUngroup: (groupId: string) => void;
  onCloseGroup: (groupId: string) => void;
  onClose: () => void;
}> = ({
  x,
  y,
  isDark,
  groupId,
  title,
  color,
  isCollapsed,
  onUpdate,
  onToggleCollapse,
  onNewTabInGroup,
  onUngroup,
  onCloseGroup,
  onClose,
}) => {
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftColor, setDraftColor] = useState<TabGroupColor>(color);

  const clampedX = Math.max(12, Math.min(x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 250));
  const clampedY = Math.max(40, Math.min(y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 260));

  return (
    <div
      data-testid="chrome-tab-group-editor"
      role="dialog"
      aria-label="Edit tab group"
      style={{ left: clampedX, top: clampedY }}
      onClick={(e) => e.stopPropagation()}
      className={`fixed w-56 p-3 rounded-2xl border shadow-2xl z-[120] flex flex-col gap-2.5 win11-menu-pop ${
        isDark
          ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
          : 'bg-white border-neutral-200 text-neutral-800'
      }`}
    >
      <input
        type="text"
        value={draftTitle}
        onChange={(e) => {
          setDraftTitle(e.target.value);
          onUpdate(groupId, e.target.value || 'Group', draftColor);
        }}
        placeholder="Name this group"
        aria-label="Tab group name"
        autoFocus
        className="w-full px-2.5 py-1.5 rounded-lg border border-[#1a73e8] bg-transparent text-xs outline-none"
      />

      <div className="flex items-center justify-between gap-1 px-0.5">
        {(Object.keys(TAB_GROUP_COLORS) as TabGroupColor[]).map((colKey) => (
          <button
            key={colKey}
            type="button"
            title={TAB_GROUP_COLORS[colKey].label}
            aria-label={`Group color ${TAB_GROUP_COLORS[colKey].label}`}
            style={{ backgroundColor: TAB_GROUP_COLORS[colKey].hex }}
            onClick={() => {
              setDraftColor(colKey);
              onUpdate(groupId, draftTitle || 'Group', colKey);
            }}
            className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
              draftColor === colKey ? 'ring-2 ring-offset-2 ring-[#1a73e8] scale-110' : 'opacity-85 hover:opacity-100'
            }`}
          />
        ))}
      </div>

      <div className="h-px bg-black/10 dark:bg-white/10" />

      <div className="flex flex-col gap-0.5 text-xs">
        <button
          type="button"
          onClick={() => {
            onToggleCollapse(groupId);
            onClose();
          }}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
        >
          {isCollapsed ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          <span>{isCollapsed ? 'Expand group' : 'Collapse group'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onNewTabInGroup(groupId);
            onClose();
          }}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
        >
          <FolderPlus size={13} />
          <span>New tab in group</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onUngroup(groupId);
            onClose();
          }}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-left cursor-pointer"
        >
          <Ungroup size={13} />
          <span>Ungroup</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onCloseGroup(groupId);
            onClose();
          }}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-red-500/10 text-red-500 text-left cursor-pointer"
        >
          <Trash2 size={13} />
          <span>Close group</span>
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 5. Chrome Material 3 Tab Hover Preview Card
// ============================================================================

export const ChromeTabHoverCard: React.FC<{
  tab: BrowserTabState;
  left: number;
  top: number;
  isDark: boolean;
  isSleeping: boolean;
}> = ({ tab, left, top, isDark, isSleeping }) => {
  const memMb = estimateTabMemoryMb(tab, isSleeping);
  let domain = tab.url;
  try {
    if (/^https?:\/\//i.test(tab.url)) {
      domain = new URL(tab.url).hostname.replace(/^www\./, '');
    }
  } catch {}
  const groupMeta = tab.group ? TAB_GROUP_COLORS[tab.group.color] : null;
  const clampedLeft = Math.max(8, Math.min(left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 270));

  return (
    <div
      data-testid="chrome-tab-hover-card"
      style={{ left: clampedLeft, top }}
      className={`fixed w-64 p-3 rounded-xl border shadow-xl z-[110] pointer-events-none flex flex-col gap-1.5 ${
        isDark
          ? 'bg-[#292a2d] border-neutral-700 text-neutral-100'
          : 'bg-white border-neutral-200 text-neutral-800'
      }`}
    >
      <div className="text-[12px] font-medium leading-snug line-clamp-2">{tab.title}</div>
      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">{domain}</div>
      <div className="pt-1.5 mt-0.5 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center justify-between text-[10.5px] text-neutral-500 dark:text-neutral-400 tabular-nums">
        <span className="flex items-center gap-1.5">
          <Cpu size={11} />
          {isSleeping ? 'Inactive · Memory Saver' : `Memory usage: ${memMb} MB`}
        </span>
        {groupMeta && tab.group && (
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: groupMeta.hex }} />
            <span className="truncate max-w-[70px]">{tab.group.title}</span>
          </span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 6. Floating Picture-in-Picture / Mini-Tab Pop-Out Window
// ============================================================================

export const ChromePipMiniWindow: React.FC<{
  tab: BrowserTabState;
  proxySrc: string;
  isDark: boolean;
  onReturnToTab: () => void;
  onToggleMute: () => void;
  onClose: () => void;
}> = ({ tab, proxySrc, isDark, onReturnToTab, onToggleMute, onClose }) => {
  const [large, setLarge] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: offset.x, origY: offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    setOffset({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      data-testid="chrome-pip-window"
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      className={`absolute right-4 bottom-4 z-50 rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
        large ? 'w-[460px] h-[300px]' : 'w-[340px] h-[220px]'
      } ${isDark ? 'bg-[#202124] border-neutral-700 text-neutral-100' : 'bg-white border-neutral-300 text-neutral-800'}`}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`h-8 px-2.5 flex items-center justify-between gap-2 border-b cursor-move select-none shrink-0 ${
          isDark ? 'bg-[#292a2d] border-white/10' : 'bg-[#f1f3f4] border-black/10'
        }`}
      >
        <span className="text-[11px] font-medium truncate">PiP · {tab.title}</span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            title={tab.isMuted ? 'Unmute' : 'Mute'}
            aria-label={tab.isMuted ? 'Unmute Picture in Picture' : 'Mute Picture in Picture'}
            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            {tab.isMuted ? <VolumeX size={12} className="text-red-500" /> : <Volume2 size={12} />}
          </button>
          <button
            type="button"
            onClick={() => setLarge((v) => !v)}
            title={large ? 'Compact size' : 'Larger size'}
            aria-label={large ? 'Compact PiP' : 'Expand PiP'}
            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            {large ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
          <button
            type="button"
            onClick={onReturnToTab}
            title="Return to tab"
            aria-label="Return to tab"
            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <ExternalLink size={12} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close Picture-in-Picture"
            aria-label="Close Picture-in-Picture"
            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      </div>
      <iframe
        src={proxySrc}
        title={`Picture in Picture: ${tab.title}`}
        className="w-full flex-1 border-0 bg-white"
        allow="autoplay; fullscreen; encrypted-media"
      />
    </div>
  );
};
