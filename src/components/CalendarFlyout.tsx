/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ChevronUp, ChevronDown, Bell, BellOff, Minus, Plus, Play, Pause, RotateCcw, Clock, X, CalendarDays, Trash2 } from 'lucide-react';
import {
  buildCalendarMonthGrid,
  formatFocusTime,
  SystemNotification,
  CalendarAgendaEvent,
  formatCalendarDateKey,
  formatCalendarDateLabel,
  addCalendarAgendaEvent,
  removeCalendarAgendaEvent,
  loadCalendarAgendaEvents,
  saveCalendarAgendaEvents,
} from '../utils/win11Features';
import { handleFluentRevealMove } from '../utils/fluentHover';

interface CalendarFlyoutProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: SystemNotification[];
  onClearNotifications: () => void;
  onDismissNotification?: (id: string) => void;
  dndEnabled: boolean;
  onToggleDnd: () => void;
  onFocusStateChange?: (running: boolean, remainingSeconds: number) => void;
  isDark?: boolean;
}

export const CalendarFlyout: React.FC<CalendarFlyoutProps> = ({
  isOpen,
  notifications,
  onClearNotifications,
  onDismissNotification,
  dndEnabled,
  onToggleDnd,
  onFocusStateChange,
  isDark = false,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => {
    const t = new Date();
    return formatCalendarDateKey(t.getFullYear(), t.getMonth(), t.getDate());
  });
  const [eventsByDate, setEventsByDate] = useState<Record<string, CalendarAgendaEvent[]>>(() =>
    loadCalendarAgendaEvents()
  );
  const [eventDraft, setEventDraft] = useState<string>('');

  // Windows 11 Focus Session Timer
  const [focusMinutes, setFocusMinutes] = useState<number>(30);
  const [focusRemaining, setFocusRemaining] = useState<number>(30 * 60);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);

  const [isCalendarCollapsed, setIsCalendarCollapsed] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusRemaining((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  const onFocusStateChangeRef = React.useRef(onFocusStateChange);
  onFocusStateChangeRef.current = onFocusStateChange;

  useEffect(() => {
    onFocusStateChangeRef.current?.(focusRunning, focusRemaining);
  }, [focusRunning, focusRemaining]);

  if (!isOpen) return null;

  const { monthLabel, year, month, cells } = buildCalendarMonthGrid(viewYear, viewMonth, now);

  const stepMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const jumpToday = () => {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDateKey(formatCalendarDateKey(t.getFullYear(), t.getMonth(), t.getDate()));
  };

  const handleSelectCell = (dateKey: string, inCurrentMonth: boolean) => {
    setSelectedDateKey(dateKey);
    if (!inCurrentMonth) {
      const [y, m] = dateKey.split('-').map(Number);
      if (Number.isFinite(y) && Number.isFinite(m)) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = eventDraft.trim();
    if (!clean) return;
    const next = addCalendarAgendaEvent(eventsByDate, selectedDateKey, clean);
    setEventsByDate(next);
    saveCalendarAgendaEvents(next);
    setEventDraft('');
  };

  const handleDeleteEvent = (eventId: string) => {
    const next = removeCalendarAgendaEvent(eventsByDate, selectedDateKey, eventId);
    setEventsByDate(next);
    saveCalendarAgendaEvents(next);
  };

  const selectedDayEvents = eventsByDate[selectedDateKey] ?? [];
  const selectedDayLabel = formatCalendarDateLabel(selectedDateKey);

  const adjustFocusMins = (delta: number) => {
    if (focusRunning) return;
    const next = Math.max(5, Math.min(90, focusMinutes + delta));
    setFocusMinutes(next);
    setFocusRemaining(next * 60);
  };

  const cardAcrylicBg = isDark
    ? 'win11-acrylic border-white/[0.10] text-neutral-100 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.72)]'
    : 'win11-acrylic border-black/[0.085] text-neutral-900 shadow-[0_22px_52px_-12px_rgba(0,0,0,0.20)]';

  const headerSolidBg = isDark
    ? 'win11-flyout-footer bg-black/[0.22] border-white/[0.07]'
    : 'win11-flyout-footer bg-black/[0.03] border-black/[0.065]';
  const footerSolidBg = isDark
    ? 'win11-flyout-footer bg-black/[0.22] border-white/[0.07]'
    : 'win11-flyout-footer bg-black/[0.03] border-black/[0.065]';
  const accentFill = isDark ? '#60CDFF' : 'var(--win-accent)';
  const accentTextClass = isDark ? 'text-[#111111]' : 'text-white';

  return (
    <div
      data-flyout="true"
      data-calendar-flyout="true"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ bottom: 'var(--win-flyout-bottom, 56px)' }}
      className="fixed right-3 w-[352px] max-w-[95vw] z-40 flex flex-col gap-2.5 win11-flyout-right"
    >
      {/* Top Card: Windows 11 Notification Center */}
      <div className={`rounded-[8px] border p-3.5 flex flex-col gap-2.5 ${cardAcrylicBg}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold">Notifications</span>
            {notifications.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-black/[0.07] dark:bg-white/[0.12] tabular-nums">
                {notifications.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onClearNotifications}
                className="px-2 py-0.5 rounded-[4px] win11-menu-item text-[11px] font-medium cursor-pointer"
                style={{ color: accentFill }}
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onToggleDnd}
              style={dndEnabled ? { backgroundColor: accentFill } : undefined}
              className={`w-7 h-7 rounded-[5px] flex items-center justify-center cursor-pointer transition-[background-color,border-color,box-shadow] duration-120 ${
                dndEnabled
                  ? `${accentTextClass} shadow-xs hover:brightness-110`
                  : 'bg-white/80 dark:bg-white/[0.07] border border-black/[0.08] border-b-black/[0.14] dark:border-white/[0.09] hover:bg-white/95 dark:hover:bg-white/[0.11] text-neutral-700 dark:text-neutral-200'
              }`}
              title={dndEnabled ? 'Do not disturb is on' : 'Do not disturb'}
              aria-label="Do not disturb"
              aria-pressed={dndEnabled}
            >
              {dndEnabled ? <BellOff size={13} /> : <Bell size={13} />}
            </button>
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="py-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
            No notifications
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-0.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                onMouseMove={handleFluentRevealMove}
                className="group p-2.5 rounded-[6px] bg-white/78 dark:bg-white/[0.055] border border-black/[0.065] dark:border-white/[0.075] hover:bg-white/95 hover:border-black/[0.11] hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)] dark:hover:bg-white/[0.09] dark:hover:border-white/[0.13] transition-[background-color,border-color,box-shadow] duration-120 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)] win11-reveal"
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100 truncate">{n.title}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] text-neutral-400">{n.time}</span>
                    {onDismissNotification && (
                      <button
                        type="button"
                        aria-label={`Dismiss ${n.title}`}
                        onClick={() => onDismissNotification(n.id)}
                        className="p-0.5 rounded-[3px] opacity-60 group-hover:opacity-100 win11-menu-item text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-snug">{n.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Card: Windows 11 Calendar & Focus Session */}
      <div className={`rounded-[8px] border overflow-hidden flex flex-col ${cardAcrylicBg}`}>
        {/* Date Display Header */}
        <div className={`px-4 py-2.5 border-b flex items-center justify-between ${headerSolidBg}`}>
          <button
            type="button"
            onClick={jumpToday}
            className="text-left group cursor-pointer"
            title="Jump to today"
          >
            <div className="text-[13px] font-semibold leading-tight group-hover:underline">
              {now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setIsCalendarCollapsed((c) => !c)}
            aria-label={isCalendarCollapsed ? 'Expand calendar' : 'Collapse calendar'}
            className="w-6 h-6 rounded-[4px] flex items-center justify-center win11-control text-neutral-600 dark:text-neutral-300 cursor-pointer"
            title={isCalendarCollapsed ? 'Expand calendar' : 'Collapse calendar'}
          >
            {isCalendarCollapsed ? (
              <ChevronUp size={13} />
            ) : (
              <ChevronDown size={13} />
            )}
          </button>
        </div>

        {/* Interactive Month Calendar */}
        {!isCalendarCollapsed && (
          <div className="p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-semibold px-1">
              <span data-calendar-month className="text-[13px] font-semibold">
                {monthLabel} {year}
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => stepMonth(-1)}
                  className="p-1.5 rounded-[4px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                  title="Previous month"
                >
                  <ChevronUp size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => stepMonth(1)}
                  className="p-1.5 rounded-[4px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                  title="Next month"
                >
                  <ChevronDown size={14} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              <span>Su</span>
              <span>Mo</span>
              <span>Tu</span>
              <span>We</span>
              <span>Th</span>
              <span>Fr</span>
              <span>Sa</span>
            </div>

            <div className="grid grid-cols-7 text-center gap-y-0.5 text-xs">
              {cells.map((cell) => {
                const isSelected = cell.dateKey === selectedDateKey;
                const hasEvents = (eventsByDate[cell.dateKey]?.length ?? 0) > 0;
                const dayAriaLabel = formatCalendarDateLabel(cell.dateKey);
                return (
                  <button
                    key={cell.key}
                    type="button"
                    data-calendar-date={cell.dateKey}
                    aria-label={dayAriaLabel}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectCell(cell.dateKey, cell.inCurrentMonth)}
                    style={
                      cell.isToday
                        ? { backgroundColor: accentFill }
                        : isSelected
                        ? { borderColor: accentFill }
                        : undefined
                    }
                    className={`relative w-8 h-8 mx-auto rounded-full flex items-center justify-center font-medium transition-[background-color,border-color,box-shadow,transform] duration-100 cursor-pointer tabular-nums ${
                      cell.isToday
                        ? `${accentTextClass} font-bold shadow-xs hover:brightness-110`
                        : isSelected
                        ? 'border-2 bg-white/85 dark:bg-white/[0.10] text-neutral-900 dark:text-white font-semibold shadow-2xs'
                        : cell.inCurrentMonth
                        ? 'border border-transparent hover:border-black/[0.08] dark:hover:border-white/[0.12] hover:bg-white/75 dark:hover:bg-white/[0.09] hover:shadow-[0_1px_3px_rgba(0,0,0,0.05)] text-neutral-800 dark:text-neutral-200'
                        : 'border border-transparent text-neutral-400 dark:text-neutral-500 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{cell.day}</span>
                    {hasEvents && (
                      <span
                        aria-hidden="true"
                        style={!cell.isToday ? { backgroundColor: accentFill } : undefined}
                        className={`absolute bottom-1 w-1 h-1 rounded-full ${
                          cell.isToday ? (isDark ? 'bg-[#111111]' : 'bg-white') : ''
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Day Agenda */}
            <div
              data-testid="calendar-agenda-section"
              className="mt-1.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-2"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-neutral-200">
                  <CalendarDays size={12} style={{ color: accentFill }} />
                  <span data-testid="calendar-selected-date-label">{selectedDayLabel}</span>
                </span>
                <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {selectedDayEvents.length === 0
                    ? 'No events'
                    : `${selectedDayEvents.length} ${selectedDayEvents.length === 1 ? 'event' : 'events'}`}
                </span>
              </div>

              {selectedDayEvents.length > 0 && (
                <div className="flex flex-col gap-1 max-h-24 overflow-y-auto pr-0.5">
                  {selectedDayEvents.map((evt) => (
                    <div
                      key={evt.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-[5px] bg-white/78 dark:bg-white/[0.055] border border-black/[0.065] dark:border-white/[0.075] hover:border-black/[0.11] dark:hover:border-white/[0.12] transition-colors text-[11.5px]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: accentFill }}
                          className="w-1.5 h-3.5 rounded-full shrink-0"
                        />
                        <span className="truncate text-neutral-800 dark:text-neutral-100">{evt.title}</span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete event ${evt.title}`}
                        onClick={() => handleDeleteEvent(evt.id)}
                        className="p-0.5 rounded-[3px] text-neutral-400 hover:text-red-500 cursor-pointer shrink-0"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddEvent} className="flex items-center gap-1.5">
                <input
                  type="text"
                  data-testid="calendar-agenda-input"
                  value={eventDraft}
                  onChange={(e) => setEventDraft(e.target.value)}
                  placeholder="Add an event or reminder..."
                  aria-label="Add an event or reminder"
                  className="flex-1 px-2.5 py-1 rounded-[4px] border border-black/[0.09] border-b-black/[0.18] dark:border-white/[0.10] bg-white/88 dark:bg-[#1e1f23]/90 text-[11.5px] outline-none win11-input-focus text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
                />
                <button
                  type="submit"
                  aria-label="Add calendar event"
                  style={{ backgroundColor: accentFill }}
                  className={`px-2 py-1 rounded-[4px] ${accentTextClass} text-[11px] font-medium hover:brightness-110 cursor-pointer flex items-center justify-center shrink-0`}
                >
                  <Plus size={12} />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Windows 11 Focus Session Footer */}
        <div className={`px-3.5 py-2.5 border-t ${footerSolidBg} flex items-center justify-between gap-2`}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => adjustFocusMins(-5)}
              disabled={focusRunning}
              aria-label="Decrease focus time"
              className="w-6 h-6 flex items-center justify-center win11-control disabled:opacity-40 cursor-pointer"
            >
              <Minus size={11} />
            </button>
            <div className="flex items-center gap-1.5 text-xs font-medium min-w-[74px] justify-center">
              <Clock size={12} style={{ color: accentFill }} />
              <span data-focus-timer className="tabular-nums font-semibold">
                {focusRunning || focusRemaining !== focusMinutes * 60
                  ? formatFocusTime(focusRemaining)
                  : `${focusMinutes} mins`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => adjustFocusMins(5)}
              disabled={focusRunning}
              aria-label="Increase focus time"
              className="w-6 h-6 flex items-center justify-center win11-control disabled:opacity-40 cursor-pointer"
            >
              <Plus size={11} />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="calendar-focus-toggle"
              onClick={() => {
                if (focusRemaining === 0) setFocusRemaining(focusMinutes * 60);
                const nextRunning = !focusRunning;
                setFocusRunning(nextRunning);
                if (nextRunning && !dndEnabled) {
                  onToggleDnd();
                }
              }}
              style={{ backgroundColor: accentFill }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] ${accentTextClass} text-[11px] font-semibold hover:brightness-110 active:scale-[0.97] transition-[filter,transform] duration-75 cursor-pointer`}
            >
              {focusRunning ? <Pause size={11} /> : <Play size={11} />}
              <span>{focusRunning ? 'Pause' : 'Focus'}</span>
            </button>
            {(focusRunning || focusRemaining !== focusMinutes * 60) && (
              <button
                type="button"
                onClick={() => {
                  setFocusRunning(false);
                  setFocusRemaining(focusMinutes * 60);
                }}
                aria-label="Reset focus timer"
                className="p-1.5 win11-control cursor-pointer"
                title="Reset"
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
