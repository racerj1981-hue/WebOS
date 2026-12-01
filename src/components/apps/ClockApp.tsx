/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Timer,
  AlarmClock,
  Watch,
  Globe,
  Focus,
  Play,
  Pause,
  RotateCcw,
  Flag,
  Plus,
  Minus,
  Trash2,
  Sun,
  Moon,
} from 'lucide-react';
import {
  formatStopwatchMs,
  formatCountdownSeconds,
  computeLapSummary,
  WORLD_CLOCK_CATALOG,
  formatCityClock,
  computeFocusSessionBreaks,
} from '../../utils/win11AppsLogic';
import { playSound } from '../../utils/soundEffects';
import { ClockIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';

interface ClockAppProps {
  onNotify?: (title: string, content: string) => void;
  soundsEnabled?: boolean;
  isDark?: boolean;
}

type ClockTab = 'focus' | 'timer' | 'alarm' | 'stopwatch' | 'world';

interface CountdownTimer {
  id: string;
  label: string;
  durationSec: number;
  remainingSec: number;
  running: boolean;
}

interface AlarmEntry {
  id: string;
  time: string;
  label: string;
  days: string;
  enabled: boolean;
}

export const ClockApp: React.FC<ClockAppProps> = ({
  onNotify,
  soundsEnabled = true,
  isDark = false,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const [activeTab, setActiveTab] = useState<ClockTab>('stopwatch');

  // Focus Session
  const [focusMins, setFocusMins] = useState<number>(25);
  const [focusRemaining, setFocusRemaining] = useState<number>(25 * 60);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);
  const [focusGoal, setFocusGoal] = useState<string>('Deep work session');
  const [completedFocusMins, setCompletedFocusMins] = useState<number>(15);

  // Timers
  const [timers, setTimers] = useState<CountdownTimer[]>([
    { id: 't-1', label: 'Break timer', durationSec: 300, remainingSec: 300, running: false },
    { id: 't-2', label: 'Quick sprint', durationSec: 900, remainingSec: 900, running: false },
  ]);
  const [newTimerMins, setNewTimerMins] = useState<number>(10);
  const [newTimerLabel, setNewTimerLabel] = useState<string>('');

  // Stopwatch
  const [swElapsedMs, setSwElapsedMs] = useState<number>(0);
  const [swRunning, setSwRunning] = useState<boolean>(false);
  const [swLaps, setSwLaps] = useState<number[]>([]);
  const swStartRef = useRef<number>(0);

  // World Clock
  const [now, setNow] = useState<Date>(() => new Date());
  const [pinnedCities, setPinnedCities] = useState<string[]>(['sf', 'nyc', 'ldn', 'tyo']);

  // Alarms
  const [alarms, setAlarms] = useState<AlarmEntry[]>([
    { id: 'al-1', time: '07:30', label: 'Morning standup', days: 'Mon–Fri', enabled: true },
    { id: 'al-2', time: '14:00', label: 'Afternoon stretch', days: 'Daily', enabled: false },
  ]);
  const [newAlarmTime, setNewAlarmTime] = useState<string>('09:00');
  const [newAlarmLabel, setNewAlarmLabel] = useState<string>('');

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
      if (focusRunning) {
        setFocusRemaining((prev) => {
          if (prev <= 1) {
            setFocusRunning(false);
            setCompletedFocusMins((c) => c + focusMins);
            playSound('notify', soundsEnabled);
            onNotify?.('Focus session complete', `Finished "${focusGoal}". Great work!`);
            return 0;
          }
          return prev - 1;
        });
      }
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running) return t;
          if (t.remainingSec <= 1) {
            playSound('notify', soundsEnabled);
            onNotify?.('Timer finished', `${t.label} reached 00:00.`);
            return { ...t, remainingSec: 0, running: false };
          }
          return { ...t, remainingSec: t.remainingSec - 1 };
        })
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning, focusMins, focusGoal, onNotify, soundsEnabled]);

  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now() - swElapsedMs;
    let rafId = 0;
    const tick = () => {
      setSwElapsedMs(performance.now() - swStartRef.current);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [swRunning]);

  const lapSummary = computeLapSummary(swLaps);
  const focusProgress = focusMins > 0 ? 1 - focusRemaining / (focusMins * 60) : 0;
  const dailyGoalMins = 60;
  const dailyGoalProgress = Math.min(1, completedFocusMins / dailyGoalMins);
  const breakInfo = computeFocusSessionBreaks(focusMins);

  const formattedStopwatch = formatStopwatchMs(swElapsedMs);
  const [swMainTime, swCentis] = formattedStopwatch.split('.');

  const navItems: Array<{ id: ClockTab; label: string; icon: React.ReactNode }> = [
    { id: 'focus', label: 'Focus sessions', icon: <Focus size={16} strokeWidth={1.7} /> },
    { id: 'timer', label: 'Timer', icon: <Timer size={16} strokeWidth={1.7} /> },
    { id: 'alarm', label: 'Alarm', icon: <AlarmClock size={16} strokeWidth={1.7} /> },
    { id: 'stopwatch', label: 'Stopwatch', icon: <Watch size={16} strokeWidth={1.7} /> },
    { id: 'world', label: 'World clock', icon: <Globe size={16} strokeWidth={1.7} /> },
  ];

  const shellBg = isDark ? 'bg-[#202020] text-neutral-100' : 'bg-[#f3f3f3] text-neutral-900';
  const canvasBg = isDark
    ? 'bg-[#272727] border-white/[0.06]'
    : 'bg-[#fafafa] border-black/[0.06]';
  const cardClass = isDark
    ? 'bg-[#303030] border-white/[0.07]'
    : 'bg-white border-black/[0.07] shadow-[0_1px_3px_rgba(0,0,0,0.03)]';

  return (
    <div
      data-testid="win11-clock-app"
      className={`w-full h-full flex flex-col select-none font-sans overflow-hidden ${shellBg}`}
    >
      {/* 1. Seamless Windows 11 Clock Mica Titlebar */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className="h-[38px] pl-3.5 pr-[140px] flex items-center gap-2 shrink-0 cursor-default"
      >
        <ClockIcon size={16} className="shrink-0" />
        <span className="text-[12px] font-normal text-neutral-800 dark:text-neutral-200">
          Clock
        </span>
      </div>

      {/* 2. Body: Left WinUI 3 Mica NavigationView + Rounded Top-Left Elevated Canvas */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <nav className="w-[196px] shrink-0 px-1.5 pb-2 flex flex-col gap-0.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex items-center gap-3 px-3 h-9 rounded-[5px] text-[13px] transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-black/[0.05] dark:bg-white/[0.07] text-neutral-900 dark:text-white font-medium'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                }`}
              >
                {active && (
                  <span
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full"
                    style={{ backgroundColor: 'var(--win-accent)' }}
                  />
                )}
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Elevated Canvas */}
        <main className={`flex-1 overflow-y-auto rounded-tl-[8px] border-t border-l p-6 ${canvasBg}`}>
          {activeTab === 'stopwatch' && (
            <div className="max-w-xl mx-auto flex flex-col items-center justify-center min-h-full gap-7 py-4">
              {/* Authentic Windows 11 Light-Weight Display Stopwatch */}
              <div className="text-center">
                <div
                  data-testid="clock-stopwatch-display"
                  className="text-[60px] leading-none font-light tracking-[-0.02em] tabular-nums"
                >
                  <span>{swMainTime}</span>
                  <span className="text-[36px] text-neutral-500 dark:text-neutral-400">.{swCentis}</span>
                </div>
                <div className="grid grid-cols-3 w-[230px] mx-auto mt-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                  <span>hr</span>
                  <span>min</span>
                  <span>sec</span>
                </div>
              </div>

              {/* Iconic Windows 11 Circular Action Buttons */}
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  data-testid="clock-sw-toggle"
                  onClick={() => setSwRunning((r) => !r)}
                  aria-label={swRunning ? 'Pause stopwatch' : 'Start stopwatch'}
                  style={{ backgroundColor: 'var(--win-accent)' }}
                  className="w-12 h-12 rounded-full text-white flex items-center justify-center shadow-md hover:brightness-110 active:scale-95 transition cursor-pointer"
                  title={swRunning ? 'Pause' : 'Start'}
                >
                  {swRunning ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
                </button>
                <button
                  type="button"
                  data-testid="clock-sw-lap"
                  disabled={!swRunning && swElapsedMs === 0}
                  onClick={() => setSwLaps((prev) => [...prev, swElapsedMs])}
                  aria-label="Lap"
                  title="Laps / Splits"
                  className="w-11 h-11 rounded-full win11-control flex items-center justify-center disabled:opacity-35 cursor-pointer disabled:cursor-default"
                >
                  <Flag size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Reset stopwatch"
                  title="Reset"
                  onClick={() => {
                    setSwRunning(false);
                    setSwElapsedMs(0);
                    setSwLaps([]);
                  }}
                  className="w-11 h-11 rounded-full win11-control flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw size={16} />
                </button>
              </div>

              {lapSummary.entries.length > 0 && (
                <div className={`w-full rounded-[8px] border overflow-hidden ${cardClass}`}>
                  <div className="grid grid-cols-3 px-4 py-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-400 border-b border-black/[0.06] dark:border-white/[0.08]">
                    <span>Laps</span>
                    <span className="text-right">Time</span>
                    <span className="text-right">Total</span>
                  </div>
                  <div className="max-h-52 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {[...lapSummary.entries].reverse().map((entry) => {
                      const idx = entry.lapNumber - 1;
                      const isFastest = idx === lapSummary.fastestIndex;
                      const isSlowest = idx === lapSummary.slowestIndex;
                      return (
                        <div
                          key={entry.lapNumber}
                          data-testid="clock-lap-row"
                          className="grid grid-cols-3 px-4 py-2 text-[12px] tabular-nums"
                        >
                          <span className="font-medium flex items-center gap-2">
                            <span>{entry.lapNumber}</span>
                            {isFastest && (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                Fastest
                              </span>
                            )}
                            {isSlowest && (
                              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                                Slowest
                              </span>
                            )}
                          </span>
                          <span className="text-right">{formatStopwatchMs(entry.splitMs)}</span>
                          <span className="text-right text-neutral-500 dark:text-neutral-400">
                            {formatStopwatchMs(entry.totalMs)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'focus' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-3xl mx-auto">
              {/* Left Card: Authentic Windows 11 "Get ready to focus" */}
              <div className={`p-5 rounded-[8px] border flex flex-col items-center text-center gap-4 ${cardClass}`}>
                <div>
                  <h2 className="text-[18px] font-semibold">Get ready to focus</h2>
                  <p className="text-[12px] text-neutral-500 dark:text-neutral-400 mt-1">
                    Tell us how much time you have, and we&apos;ll set up the rest.
                  </p>
                </div>

                {focusRunning ? (
                  <div className="relative w-40 h-40 flex items-center justify-center my-1">
                    <svg width="160" height="160" viewBox="0 0 160 160" className="-rotate-90">
                      <circle cx="80" cy="80" r="70" fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="8" />
                      <circle
                        cx="80"
                        cy="80"
                        r="70"
                        fill="none"
                        stroke="var(--win-accent)"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 70}
                        strokeDashoffset={2 * Math.PI * 70 * (1 - focusProgress)}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[28px] font-semibold tabular-nums">
                        {formatCountdownSeconds(focusRemaining)}
                      </span>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400">remaining</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 my-2">
                    <button
                      type="button"
                      aria-label="Decrease focus duration"
                      onClick={() => {
                        const next = Math.max(15, focusMins - 5);
                        setFocusMins(next);
                        setFocusRemaining(next * 60);
                      }}
                      className="w-9 h-9 rounded-[5px] win11-control flex items-center justify-center cursor-pointer"
                    >
                      <Minus size={15} />
                    </button>
                    <div className="w-28 py-2 rounded-[6px] border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03]">
                      <div className="text-[32px] font-semibold leading-none tabular-nums">{focusMins}</div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">mins</div>
                    </div>
                    <button
                      type="button"
                      aria-label="Increase focus duration"
                      onClick={() => {
                        const next = Math.min(180, focusMins + 5);
                        setFocusMins(next);
                        setFocusRemaining(next * 60);
                      }}
                      className="w-9 h-9 rounded-[5px] win11-control flex items-center justify-center cursor-pointer"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                )}

                <input
                  type="text"
                  value={focusGoal}
                  onChange={(e) => setFocusGoal(e.target.value)}
                  aria-label="Focus session task"
                  className={`w-full max-w-[240px] px-3 py-1.5 rounded-[5px] border text-[12px] text-center outline-none win11-input-focus ${
                    isDark ? 'bg-[#242424] border-white/10' : 'bg-[#fbfbfb] border-black/10'
                  }`}
                />

                <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                  {breakInfo.summaryText}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusRunning((r) => !r)}
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    className="flex items-center gap-2 px-5 py-2 rounded-[5px] text-white text-[12px] font-medium hover:brightness-110 cursor-pointer"
                  >
                    {focusRunning ? <Pause size={14} /> : <Play size={14} />}
                    <span>{focusRunning ? 'Pause session' : 'Start focus session'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Reset focus session"
                    onClick={() => {
                      setFocusRunning(false);
                      setFocusRemaining(focusMins * 60);
                    }}
                    className="p-2 rounded-[5px] win11-control cursor-pointer"
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>

              {/* Right Card: Authentic Windows 11 "Daily progress" Ring */}
              <div className={`p-5 rounded-[8px] border flex flex-col items-center justify-between text-center gap-4 ${cardClass}`}>
                <div className="w-full flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold">Daily progress</h3>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Goal: 60 min</span>
                </div>

                <div className="relative w-40 h-40 flex items-center justify-center">
                  <svg width="160" height="160" viewBox="0 0 160 160" className="-rotate-90">
                    <circle cx="80" cy="80" r="68" fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="10" />
                    <circle
                      cx="80"
                      cy="80"
                      r="68"
                      fill="none"
                      stroke="var(--win-accent)"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 68}
                      strokeDashoffset={2 * Math.PI * 68 * (1 - dailyGoalProgress)}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">Daily goal</span>
                    <span className="text-[28px] font-semibold leading-tight tabular-nums">{dailyGoalMins}</span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">minutes</span>
                  </div>
                </div>

                <div className="w-full grid grid-cols-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
                  <div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Completed</div>
                    <div className="text-[15px] font-semibold tabular-nums mt-0.5">{completedFocusMins} min</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Streak</div>
                    <div className="text-[15px] font-semibold tabular-nums mt-0.5">3 days</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'timer' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[20px] font-semibold">Timer</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const mins = Math.max(1, Math.min(180, newTimerMins));
                    setTimers((prev) => [
                      ...prev,
                      {
                        id: `t-${Date.now()}`,
                        label: newTimerLabel.trim() || `${mins} min`,
                        durationSec: mins * 60,
                        remainingSec: mins * 60,
                        running: false,
                      },
                    ]);
                    setNewTimerLabel('');
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={newTimerLabel}
                    onChange={(e) => setNewTimerLabel(e.target.value)}
                    placeholder="Timer name"
                    className={`px-2.5 py-1.5 rounded-[5px] border text-[12px] w-36 outline-none win11-input-focus ${
                      isDark ? 'bg-[#242424] border-white/10' : 'bg-white border-black/10'
                    }`}
                  />
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={newTimerMins}
                    onChange={(e) => setNewTimerMins(Number(e.target.value))}
                    aria-label="Timer minutes"
                    className={`px-2 py-1.5 rounded-[5px] border text-[12px] w-16 tabular-nums outline-none win11-input-focus ${
                      isDark ? 'bg-[#242424] border-white/10' : 'bg-white border-black/10'
                    }`}
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-[5px] text-white text-[12px] font-medium cursor-pointer"
                  >
                    <Plus size={13} />
                    Add
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {timers.map((t) => {
                  const pct = t.durationSec > 0 ? t.remainingSec / t.durationSec : 0;
                  return (
                    <div key={t.id} className={`p-4 rounded-[8px] border flex flex-col items-center gap-3 ${cardClass}`}>
                      <div className="w-full flex items-center justify-between">
                        <span className="text-[13px] font-semibold">{t.label}</span>
                        <button
                          type="button"
                          aria-label={`Delete ${t.label}`}
                          onClick={() => setTimers((prev) => prev.filter((item) => item.id !== t.id))}
                          className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.1] text-neutral-400 hover:text-[#c42b1c] cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div className="relative w-36 h-36 flex items-center justify-center">
                        <svg width="144" height="144" viewBox="0 0 144 144" className="-rotate-90">
                          <circle cx="72" cy="72" r="62" fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="7" />
                          <circle
                            cx="72"
                            cy="72"
                            r="62"
                            fill="none"
                            stroke="var(--win-accent)"
                            strokeWidth="7"
                            strokeLinecap="round"
                            strokeDasharray={2 * Math.PI * 62}
                            strokeDashoffset={2 * Math.PI * 62 * (1 - pct)}
                          />
                        </svg>
                        <span className="absolute text-[26px] font-light tabular-nums">
                          {formatCountdownSeconds(t.remainingSec)}
                        </span>
                      </div>

                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setTimers((prev) =>
                              prev.map((item) =>
                                item.id === t.id ? { ...item, running: !item.running } : item
                              )
                            )
                          }
                          style={{ backgroundColor: 'var(--win-accent)' }}
                          className="w-9 h-9 rounded-full text-white flex items-center justify-center cursor-pointer hover:brightness-110"
                          title={t.running ? 'Pause' : 'Start'}
                        >
                          {t.running ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="ml-0.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTimers((prev) =>
                              prev.map((item) =>
                                item.id === t.id
                                  ? { ...item, running: false, remainingSec: item.durationSec }
                                  : item
                              )
                            )
                          }
                          className="w-9 h-9 rounded-full win11-control flex items-center justify-center cursor-pointer"
                          title="Reset"
                        >
                          <RotateCcw size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'world' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[20px] font-semibold">World clock</h2>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {WORLD_CLOCK_CATALOG.filter((c) => !pinnedCities.includes(c.id)).map((city) => (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => setPinnedCities((prev) => [...prev, city.id])}
                      className="px-2.5 py-1 rounded-[5px] win11-control text-[11px] cursor-pointer"
                    >
                      + {city.city}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {pinnedCities.map((cid) => {
                  const city = WORLD_CLOCK_CATALOG.find((c) => c.id === cid);
                  if (!city) return null;
                  const info = formatCityClock(now, city.timeZone);
                  return (
                    <div
                      key={city.id}
                      data-world-clock-city={city.city}
                      className={`p-4 rounded-[8px] border flex items-center justify-between ${cardClass}`}
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          {info.isNight ? (
                            <Moon size={14} className="text-indigo-400" />
                          ) : (
                            <Sun size={14} className="text-amber-500" />
                          )}
                          <span className="text-[14px] font-semibold">{city.city}</span>
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                          {city.country} · {info.date}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right tabular-nums">
                          <span className="text-[24px] font-light">{info.time}</span>
                          {info.period && (
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 ml-1">
                              {info.period}
                            </span>
                          )}
                        </div>
                        {pinnedCities.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove ${city.city}`}
                            onClick={() => setPinnedCities((prev) => prev.filter((id) => id !== cid))}
                            className="p-1 rounded hover:bg-black/[0.06] dark:hover:bg-white/[0.1] text-neutral-400 hover:text-[#c42b1c] cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'alarm' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[20px] font-semibold">Alarm</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setAlarms((prev) => [
                      ...prev,
                      {
                        id: `al-${Date.now()}`,
                        time: newAlarmTime,
                        label: newAlarmLabel.trim() || 'Alarm',
                        days: 'Daily',
                        enabled: true,
                      },
                    ]);
                    setNewAlarmLabel('');
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="time"
                    value={newAlarmTime}
                    onChange={(e) => setNewAlarmTime(e.target.value)}
                    className={`px-2 py-1.5 rounded-[5px] border text-[12px] tabular-nums ${
                      isDark ? 'bg-[#242424] border-white/10' : 'bg-white border-black/10'
                    }`}
                  />
                  <input
                    type="text"
                    value={newAlarmLabel}
                    onChange={(e) => setNewAlarmLabel(e.target.value)}
                    placeholder="Alarm name"
                    className={`px-2.5 py-1.5 rounded-[5px] border text-[12px] w-32 ${
                      isDark ? 'bg-[#242424] border-white/10' : 'bg-white border-black/10'
                    }`}
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    className="px-3 py-1.5 rounded-[5px] text-white text-[12px] font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {alarms.map((al) => (
                  <div
                    key={al.id}
                    className={`p-4 rounded-[8px] border flex items-center justify-between ${cardClass}`}
                  >
                    <div>
                      <div className="text-[28px] font-light leading-tight tabular-nums">{al.time}</div>
                      <div className="text-[13px] font-medium mt-0.5">{al.label}</div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">{al.days}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={al.enabled}
                        aria-label={`Toggle ${al.label}`}
                        onClick={() =>
                          setAlarms((prev) =>
                            prev.map((item) =>
                              item.id === al.id ? { ...item, enabled: !item.enabled } : item
                            )
                          )
                        }
                        style={al.enabled ? { backgroundColor: 'var(--win-accent)' } : undefined}
                        className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer ${
                          al.enabled ? '' : 'bg-neutral-400/45'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            al.enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${al.label}`}
                        onClick={() => setAlarms((prev) => prev.filter((item) => item.id !== al.id))}
                        className="p-1 text-neutral-400 hover:text-[#c42b1c] cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
