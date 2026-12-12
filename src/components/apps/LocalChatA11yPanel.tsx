/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import {
  Accessibility,
  Contrast,
  Eye,
  Keyboard,
  RotateCcw,
  Sparkles,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_LOCAL_CHAT_A11Y_SETTINGS,
  LOCAL_CHAT_FONT_SIZE_OPTIONS,
  type LocalChatA11ySettings,
} from '../../utils/localChatA11y';

interface LocalChatA11yPanelProps {
  isDark: boolean;
  settings: LocalChatA11ySettings;
  onChange: (next: LocalChatA11ySettings) => void;
  onClose: () => void;
}

interface ToggleRowProps {
  id: string;
  testId: string;
  title: string;
  description: string;
  checked: boolean;
  isDark: boolean;
  highContrast: boolean;
  icon: React.ReactNode;
  onToggle: () => void;
}

const A11yToggleRow: React.FC<ToggleRowProps> = ({
  id,
  testId,
  title,
  description,
  checked,
  isDark,
  highContrast,
  icon,
  onToggle,
}) => {
  return (
    <div
      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[8px] border transition-colors ${
        highContrast
          ? isDark
            ? 'bg-[#0d0e12] border-white/45 text-white'
            : 'bg-white border-black/55 text-black'
          : isDark
          ? 'bg-[#1c1e23] border-white/[0.08] text-[#f3f4f6]'
          : 'bg-white border-black/[0.08] text-[#111827]'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <span
          aria-hidden="true"
          className={`mt-0.5 shrink-0 ${
            highContrast
              ? isDark
                ? 'text-[#7dd3fc]'
                : 'text-[#004578]'
              : 'text-[#0078d4] dark:text-[#60cdff]'
          }`}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="block text-[13px] font-semibold leading-snug cursor-pointer">
            {title}
          </label>
          <p
            className={`text-[11.5px] leading-snug mt-0.5 ${
              highContrast
                ? isDark
                  ? 'text-neutral-200'
                  : 'text-neutral-800'
                : isDark
                ? 'text-[#a6adbb]'
                : 'text-[#525866]'
            }`}
          >
            {description}
          </p>
        </div>
      </div>

      <button
        id={id}
        data-testid={testId}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative inline-flex h-[22px] w-[42px] shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0078d4] dark:focus-visible:ring-[#60cdff] focus-visible:ring-offset-2 ${
          checked
            ? highContrast
              ? isDark
                ? 'bg-[#60cdff] border-white'
                : 'bg-[#004578] border-black'
              : 'bg-[#0078d4] border-[#0078d4]'
            : highContrast
            ? isDark
              ? 'bg-[#1c1e24] border-white/75'
              : 'bg-[#e5e7eb] border-black/75'
            : isDark
            ? 'bg-[#2e3138] border-white/25'
            : 'bg-[#d8dee6] border-black/20'
        }`}
      >
        <span className="sr-only">{title}</span>
        <span
          aria-hidden="true"
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
            checked
              ? highContrast && isDark
                ? 'translate-x-[22px] bg-black'
                : 'translate-x-[22px] bg-white'
              : highContrast
              ? isDark
                ? 'translate-x-[3px] bg-white'
                : 'translate-x-[3px] bg-black'
              : 'translate-x-[3px] bg-white shadow-xs'
          }`}
        />
      </button>
    </div>
  );
};

export const LocalChatA11yPanel: React.FC<LocalChatA11yPanelProps> = ({
  isDark,
  settings,
  onChange,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const hc = settings.highContrast;

  const update = (patch: Partial<LocalChatA11ySettings>) => {
    onChange({ ...settings, ...patch });
  };

  return (
    <div
      data-testid="local-chat-a11y-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Accessibility & Display Settings"
      className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`chat-popover-in w-full max-w-[490px] max-h-[90%] rounded-[12px] border shadow-2xl flex flex-col overflow-hidden select-text ${
          hc
            ? isDark
              ? 'bg-[#090a0d] border-white/75 text-white'
              : 'bg-white border-black text-black'
            : isDark
            ? 'bg-[#202227] border-white/[0.14] text-[#f3f4f6]'
            : 'bg-[#f6f8fb] border-black/[0.12] text-[#111827]'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            hc
              ? isDark
                ? 'bg-[#0f1116] border-white/45'
                : 'bg-[#f3f4f6] border-black/50'
              : isDark
              ? 'bg-[#26282e] border-white/[0.08]'
              : 'bg-white border-black/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${
                hc
                  ? isDark
                    ? 'bg-[#60cdff] text-black'
                    : 'bg-[#004578] text-white'
                  : 'bg-[#0078d4] text-white'
              }`}
            >
              <Accessibility size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold leading-tight truncate">
                Accessibility &amp; Display
              </h2>
              <p
                className={`text-[12px] truncate ${
                  hc
                    ? isDark
                      ? 'text-neutral-200'
                      : 'text-neutral-800'
                    : isDark
                    ? 'text-[#a6adbb]'
                    : 'text-[#525866]'
                }`}
              >
                Customize text size, contrast, motion, and keyboard controls
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close accessibility settings"
            onClick={onClose}
            className="p-1.5 rounded-[6px] hover:bg-black/[0.07] dark:hover:bg-white/[0.1] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0078d4] dark:focus-visible:ring-[#60cdff]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
          {/* Text Size Segmented Control */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold flex items-center gap-1.5">
                <Type size={14} className="text-[#0078d4] dark:text-[#60cdff]" />
                <span>Message &amp; UI Text Size</span>
              </span>
              <span
                className={`text-[11.5px] tabular-nums ${
                  hc
                    ? isDark
                      ? 'text-neutral-200'
                      : 'text-neutral-800'
                    : isDark
                    ? 'text-[#a6adbb]'
                    : 'text-[#525866]'
                }`}
              >
                {LOCAL_CHAT_FONT_SIZE_OPTIONS.find((o) => o.id === settings.fontSize)?.label}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Text size"
              className={`grid grid-cols-4 gap-1 p-1 rounded-[8px] border ${
                hc
                  ? isDark
                    ? 'bg-[#0d0e12] border-white/50'
                    : 'bg-[#f3f4f6] border-black/55'
                  : isDark
                  ? 'bg-[#17191d] border-white/[0.08]'
                  : 'bg-[#eaedf3] border-black/[0.08]'
              }`}
            >
              {LOCAL_CHAT_FONT_SIZE_OPTIONS.map((opt) => {
                const active = settings.fontSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`a11y-fontsize-${opt.id}`}
                    onClick={() => update({ fontSize: opt.id })}
                    className={`py-2 px-2 rounded-[6px] text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0078d4] dark:focus-visible:ring-[#60cdff] ${
                      active
                        ? hc
                          ? isDark
                            ? 'bg-[#60cdff] text-black'
                            : 'bg-[#004578] text-white'
                          : 'bg-[#0078d4] text-white shadow-xs'
                        : hc
                        ? isDark
                          ? 'text-white hover:bg-white/15'
                          : 'text-black hover:bg-black/10'
                        : isDark
                        ? 'text-[#cfd5e0] hover:bg-white/[0.07]'
                        : 'text-[#374151] hover:bg-black/[0.05]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggle Switches */}
          <div className="flex flex-col gap-2">
            <A11yToggleRow
              id="a11y-high-contrast"
              testId="a11y-toggle-high-contrast"
              title="High Contrast Mode"
              description="Crisper borders, stronger text contrast, and bold keyboard focus rings."
              checked={settings.highContrast}
              isDark={isDark}
              highContrast={hc}
              icon={<Contrast size={15} />}
              onToggle={() => update({ highContrast: !settings.highContrast })}
            />

            <A11yToggleRow
              id="a11y-reduce-motion"
              testId="a11y-toggle-reduce-motion"
              title="Reduce Motion & Animations"
              description="Pauses animated role effects, message slide-ins, and typing bounce."
              checked={settings.reduceMotion}
              isDark={isDark}
              highContrast={hc}
              icon={<Sparkles size={15} />}
              onToggle={() => update({ reduceMotion: !settings.reduceMotion })}
            />

            <A11yToggleRow
              id="a11y-relaxed-spacing"
              testId="a11y-toggle-relaxed-spacing"
              title="Relaxed Spacing & Larger Targets"
              description="Adds extra room between messages and keeps message actions visible."
              checked={settings.relaxedSpacing}
              isDark={isDark}
              highContrast={hc}
              icon={<Eye size={15} />}
              onToggle={() => update({ relaxedSpacing: !settings.relaxedSpacing })}
            />

            <A11yToggleRow
              id="a11y-dyslexia-spacing"
              testId="a11y-toggle-dyslexia"
              title="Reading Comfort Spacing"
              description="Increases letter spacing, word spacing, and line height for easier scanning."
              checked={settings.dyslexiaSpacing}
              isDark={isDark}
              highContrast={hc}
              icon={<Type size={15} />}
              onToggle={() => update({ dyslexiaSpacing: !settings.dyslexiaSpacing })}
            />

            <A11yToggleRow
              id="a11y-sr-live"
              testId="a11y-toggle-sr-announcements"
              title="Screen Reader Live Announcements"
              description="Announces incoming messages and room changes to assistive technologies."
              checked={settings.screenReaderAnnouncements}
              isDark={isDark}
              highContrast={hc}
              icon={<Accessibility size={15} />}
              onToggle={() =>
                update({ screenReaderAnnouncements: !settings.screenReaderAnnouncements })
              }
            />

            <A11yToggleRow
              id="a11y-sound-alerts"
              testId="a11y-toggle-sound-alerts"
              title="Gentle Incoming Message Sound"
              description="Plays a soft chime when someone sends a message in Local Chat."
              checked={settings.soundAlerts}
              isDark={isDark}
              highContrast={hc}
              icon={<Volume2 size={15} />}
              onToggle={() => update({ soundAlerts: !settings.soundAlerts })}
            />
          </div>

          {/* Keyboard Shortcuts Reference */}
          <div
            className={`p-3.5 rounded-[8px] border flex flex-col gap-2 ${
              hc
                ? isDark
                  ? 'bg-[#0d0e12] border-white/45'
                  : 'bg-[#f9fafb] border-black/55'
                : isDark
                ? 'bg-[#191b20] border-white/[0.08]'
                : 'bg-white border-black/[0.08]'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[12px] font-semibold">
              <Keyboard size={14} className="text-[#0078d4] dark:text-[#60cdff]" />
              <span>Keyboard Shortcuts</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11.5px]">
              <div className="flex items-center justify-between gap-2">
                <span>Previous / Next room</span>
                <kbd className="px-1.5 py-0.5 rounded border border-current/25 font-mono text-[10.5px] whitespace-nowrap">
                  Alt + ↑ / ↓
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Focus message box</span>
                <kbd className="px-1.5 py-0.5 rounded border border-current/25 font-mono text-[10.5px] whitespace-nowrap">
                  Alt + M
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Search messages</span>
                <kbd className="px-1.5 py-0.5 rounded border border-current/25 font-mono text-[10.5px] whitespace-nowrap">
                  Alt + K
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Accessibility panel</span>
                <kbd className="px-1.5 py-0.5 rounded border border-current/25 font-mono text-[10.5px] whitespace-nowrap">
                  Alt + A
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Close active dialog</span>
                <kbd className="px-1.5 py-0.5 rounded border border-current/25 font-mono text-[10.5px] whitespace-nowrap">
                  Esc
                </kbd>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 ${
            hc
              ? isDark
                ? 'bg-[#0f1116] border-white/45'
                : 'bg-[#f3f4f6] border-black/50'
              : isDark
              ? 'bg-[#26282e] border-white/[0.08]'
              : 'bg-white border-black/[0.08]'
          }`}
        >
          <button
            type="button"
            data-testid="a11y-reset-btn"
            onClick={() => onChange({ ...DEFAULT_LOCAL_CHAT_A11Y_SETTINGS })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border text-[12px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0078d4] dark:focus-visible:ring-[#60cdff] ${
              hc
                ? isDark
                  ? 'border-white/60 hover:bg-white/15 text-white'
                  : 'border-black hover:bg-black/10 text-black'
                : isDark
                ? 'border-white/[0.12] hover:bg-white/[0.08]'
                : 'border-black/[0.12] hover:bg-black/[0.05]'
            }`}
          >
            <RotateCcw size={13} />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-1.5 rounded-[6px] text-[12.5px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0078d4] dark:focus-visible:ring-[#60cdff] focus-visible:ring-offset-1 ${
              hc
                ? isDark
                  ? 'bg-[#60cdff] text-black hover:bg-[#99e0ff]'
                  : 'bg-[#004578] text-white hover:bg-[#00325a]'
                : 'bg-[#0078d4] hover:bg-[#106ebe] text-white'
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
