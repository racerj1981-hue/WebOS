/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { TrendingUp, Newspaper, X, CheckSquare, Plus, Trash2, ExternalLink } from 'lucide-react';
import { AppId } from '../types';
import { WeatherSunCloudIcon } from './Win11Icons';
import {
  WeatherTempUnit,
  WEATHER_UNIT_CHANGED_EVENT,
  convertFahrenheit,
  loadWeatherUnit,
  saveWeatherUnit,
} from '../utils/win11Features';
import { handleFluentRevealMove } from '../utils/fluentHover';

interface WidgetsFlyoutProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchApp?: (appId: AppId, params?: Record<string, any>) => void;
  isDark?: boolean;
}

interface TodoTask {
  id: string;
  text: string;
  done: boolean;
}

export const WidgetsFlyout: React.FC<WidgetsFlyoutProps> = ({
  isOpen,
  onClose,
  onLaunchApp,
  isDark = false,
}) => {
  const [unit, setUnit] = useState<WeatherTempUnit>(() => loadWeatherUnit());
  const [marketTab, setMarketTab] = useState<'stocks' | 'crypto'>('stocks');
  const [todoDraft, setTodoDraft] = useState('');
  const [now, setNow] = useState<Date>(() => new Date());
  const [todos, setTodos] = useState<TodoTask[]>(() => {
    try {
      const raw = localStorage.getItem('win11_widgets_todos_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) return parsed;
    } catch {}
    return [
      { id: 'todo-1', text: 'Pin favorite apps to taskbar', done: true },
      { id: 'todo-2', text: 'Check Microsoft Store updates', done: false },
    ];
  });

  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    const syncUnit = () => setUnit(loadWeatherUnit());
    window.addEventListener(WEATHER_UNIT_CHANGED_EVENT, syncUnit);
    window.addEventListener('storage', syncUnit);
    return () => {
      window.removeEventListener(WEATHER_UNIT_CHANGED_EVENT, syncUnit);
      window.removeEventListener('storage', syncUnit);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('win11_widgets_todos_v1', JSON.stringify(todos));
    } catch {}
  }, [todos]);

  if (!isOpen) return null;

  const micaBg = isDark
    ? 'win11-acrylic border-white/[0.11] text-neutral-100 shadow-[0_28px_68px_-12px_rgba(0,0,0,0.78)]'
    : 'win11-acrylic border-black/[0.085] text-neutral-900 shadow-[0_26px_64px_-12px_rgba(0,0,0,0.22)]';

  const cardBg = isDark
    ? 'bg-white/[0.06] border-white/[0.085] shadow-[0_2px_10px_rgba(0,0,0,0.22)]'
    : 'bg-white/82 border-black/[0.065] shadow-[0_2px_8px_rgba(0,0,0,0.04)]';

  const accentFill = isDark ? '#60CDFF' : 'var(--win-accent)';
  const accentTextClass = isDark ? 'text-[#111111]' : 'text-white';

  const toDisplayTemp = (f: number) => convertFahrenheit(f, unit);
  const tempVal = toDisplayTemp(72);
  const highVal = toDisplayTemp(76);
  const lowVal = toDisplayTemp(58);
  const hourlyForecast = [
    { hour: '1 PM', f: 72 },
    { hour: '3 PM', f: 75 },
    { hour: '5 PM', f: 71 },
    { hour: '7 PM', f: 66 },
  ];

  const marketRows =
    marketTab === 'stocks'
      ? [
          { symbol: 'MSFT', name: 'Microsoft Corp', delta: '+1.84%', price: '$428.10', up: true },
          { symbol: 'GOOGL', name: 'Alphabet Inc', delta: '+2.15%', price: '$182.40', up: true },
          { symbol: 'S&P 500', name: 'US 500 Index', delta: '+0.68%', price: '5,612.40', up: true },
        ]
      : [
          { symbol: 'BTC', name: 'Bitcoin', delta: '+2.42%', price: '$91,420', up: true },
          { symbol: 'ETH', name: 'Ethereum', delta: '+1.35%', price: '$3,180', up: true },
          { symbol: 'SOL', name: 'Solana', delta: '-0.48%', price: '$184.20', up: false },
        ];

  const stories = [
    {
      kicker: 'Design & Architecture',
      title: 'Windows 11 Fluent 2: Mica luminosity, Acrylic depth, and tactile motion',
      summary: 'How layered translucent surfaces bring calm visual hierarchy across the desktop shell.',
      source: 'Encyclopedia',
      time: '1h ago',
      url: 'https://en.wikipedia.org/wiki/Windows_11',
    },
    {
      kicker: 'Media & Streaming',
      title: 'Watch YouTube videos, live streams, and music playlists in Chrome',
      summary: 'Open full-screen video playback and curated channels directly inside the desktop browser.',
      source: 'Media Hub',
      time: '2h ago',
      url: 'https://www.youtube.com',
    },
    {
      kicker: 'Web Platform',
      title: 'MDN Web Docs: Modern WebGPU, Canvas 2D & high-frame-rate rendering APIs',
      summary: 'Explore interactive specifications and developer references for browser graphics.',
      source: 'DevChronicle',
      time: '4h ago',
      url: 'https://developer.mozilla.org',
    },
    {
      kicker: 'Engineering',
      title: 'Daily technology, systems programming, and open-source discussions',
      summary: 'Catch up on top community stories, tooling releases, and architecture deep dives.',
      source: 'Hacker News',
      time: '5h ago',
      url: 'https://news.ycombinator.com',
    },
  ];

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = todoDraft.trim();
    if (!clean) return;
    setTodos((prev) => [{ id: `todo-${Date.now()}`, text: clean, done: false }, ...prev]);
    setTodoDraft('');
  };

  return (
    <div
      data-flyout="true"
      data-testid="widgets-flyout"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ bottom: 'var(--win-flyout-bottom, 56px)' }}
      className={`fixed top-3 left-3 w-[744px] max-w-[calc(100vw-24px)] rounded-[12px] border z-40 flex flex-col overflow-hidden win11-flyout-left ${micaBg}`}
    >
      {/* Authentic Windows 11 24H2 Widgets Board Header */}
      <div className="px-6 py-4 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] shrink-0">
        <div className="flex items-baseline gap-3">
          <h3 className="font-semibold text-[18px] tracking-[-0.015em] leading-none">Widgets</h3>
          <span className="text-[12px] text-neutral-600 dark:text-neutral-400 tabular-nums">
            {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            <span className="mx-1.5 opacity-50">·</span>
            {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-full bg-gradient-to-br from-[#4cc2ff] via-[#0078d4] to-[#005a9e] text-white flex items-center justify-center text-[11px] font-semibold shadow-xs"
            title="User account"
          >
            U
          </div>
          <button
            type="button"
            aria-label="Close widgets"
            onClick={onClose}
            className="w-8 h-8 rounded-[5px] flex items-center justify-center win11-menu-item cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Two-Column Windows 11 24H2 Board: Pinned Widgets (Left) + Discover Feed (Right) */}
      <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left Column: Pinned Widgets */}
        <div className="md:col-span-6 flex flex-col gap-3.5">
          {/* Weather Widget with rich Windows 11 atmospheric sky card & °F / °C toggle */}
          <div className="p-4 rounded-[10px] border border-[#cde1f4] dark:border-[#2a4563] bg-gradient-to-br from-[#dceeff] via-[#eef6ff] to-white/95 dark:from-[#163455] dark:via-[#1b2c40] dark:to-[#222831] flex flex-col gap-3 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold text-neutral-800 dark:text-neutral-100">
                    San Francisco, CA
                  </span>
                  <button
                    type="button"
                    data-testid="weather-unit-toggle"
                    onClick={() => setUnit(saveWeatherUnit(unit === 'F' ? 'C' : 'F'))}
                    className="px-1.5 py-0.5 rounded-[4px] bg-black/[0.07] dark:bg-white/[0.13] text-[10px] font-semibold cursor-pointer hover:brightness-95 transition"
                    title="Switch °F / °C"
                  >
                    °{unit}
                  </button>
                </div>
                <div className="text-[34px] leading-tight font-semibold mt-1 tabular-nums text-neutral-900 dark:text-white tracking-[-0.02em]">
                  {tempVal}°{unit}
                </div>
                <div className="text-[12px] text-[#005fb8] dark:text-[#7dd3fc] font-medium">
                  Mostly sunny · H {highVal}° / L {lowVal}°
                </div>
              </div>
              <WeatherSunCloudIcon size={54} className="shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.12)]" />
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] text-center">
              {hourlyForecast.map((slot) => (
                <div
                  key={slot.hour}
                  className="py-1.5 rounded-[6px] bg-white/85 dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.06]"
                >
                  <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400">{slot.hour}</div>
                  <div className="text-[12px] font-semibold tabular-nums mt-0.5">{toDisplayTemp(slot.f)}°</div>
                </div>
              ))}
            </div>
          </div>

          {/* Microsoft To Do Interactive Widget */}
          <div className={`p-4 rounded-[10px] border flex flex-col gap-2.5 ${cardBg}`} data-testid="widgets-todo-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[12.5px] font-semibold text-neutral-800 dark:text-neutral-100">
                <CheckSquare size={15} style={{ color: accentFill }} />
                <span>Microsoft To Do</span>
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                {todos.filter((t) => !t.done).length} remaining
              </span>
            </div>

            <form onSubmit={handleAddTodo} className="flex gap-1.5">
              <input
                type="text"
                value={todoDraft}
                onChange={(e) => setTodoDraft(e.target.value)}
                placeholder="Add a task..."
                aria-label="Add a to-do task"
                className="flex-1 px-2.5 py-1.5 rounded-[5px] border border-black/[0.1] dark:border-white/[0.12] bg-white/95 dark:bg-[#1e2025] text-xs outline-none win11-input-focus"
              />
              <button
                type="submit"
                aria-label="Add task"
                style={{ backgroundColor: accentFill }}
                className={`px-2.5 py-1.5 rounded-[5px] ${accentTextClass} text-xs font-semibold hover:brightness-110 cursor-pointer flex items-center justify-center`}
              >
                <Plus size={14} />
              </button>
            </form>

            <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
              {todos.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[5px] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setTodos((prev) => prev.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)))
                    }
                    className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <span
                      style={task.done ? { backgroundColor: accentFill, borderColor: accentFill } : undefined}
                      className={`w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center text-[10px] font-bold transition-colors ${
                        task.done ? accentTextClass : 'border-neutral-400 dark:border-neutral-500'
                      }`}
                    >
                      {task.done ? '✓' : ''}
                    </span>
                    <span className={`truncate ${task.done ? 'line-through opacity-50' : ''}`}>{task.text}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete task ${task.text}`}
                    onClick={() => setTodos((prev) => prev.filter((t) => t.id !== task.id))}
                    className="p-1 rounded-[4px] text-neutral-400 hover:text-red-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Watchlist / Market Watch Widget */}
          <div className={`p-4 rounded-[10px] border flex flex-col gap-2.5 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[12.5px] font-semibold text-neutral-800 dark:text-neutral-100">
                <TrendingUp size={15} className="text-emerald-600 dark:text-emerald-400" />
                <span>Watchlist</span>
              </div>
              <div className="flex gap-0.5 bg-black/[0.05] dark:bg-white/[0.07] p-0.5 rounded-[5px] text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setMarketTab('stocks')}
                  className={`px-2.5 py-0.5 rounded-[4px] cursor-pointer transition-colors ${
                    marketTab === 'stocks'
                      ? 'bg-white dark:bg-[#32343a] font-semibold shadow-2xs text-neutral-900 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Stocks
                </button>
                <button
                  type="button"
                  onClick={() => setMarketTab('crypto')}
                  className={`px-2.5 py-0.5 rounded-[4px] cursor-pointer transition-colors ${
                    marketTab === 'crypto'
                      ? 'bg-white dark:bg-[#32343a] font-semibold shadow-2xs text-neutral-900 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Crypto
                </button>
              </div>
            </div>
            <div className="flex flex-col">
              {marketRows.map((row, idx) => (
                <div
                  key={row.symbol}
                  className={`flex justify-between items-center py-2 text-xs ${
                    idx < marketRows.length - 1 ? 'border-b border-black/[0.06] dark:border-white/[0.06]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-neutral-900 dark:text-neutral-100">{row.symbol}</div>
                    <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400 truncate">{row.name}</div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="font-semibold text-neutral-900 dark:text-neutral-100">{row.price}</div>
                    <div
                      className={`text-[11px] font-medium ${
                        row.up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {row.delta}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Discover / Top Stories Feed */}
        <div className="md:col-span-6 flex flex-col gap-3">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-neutral-800 dark:text-neutral-100">
              <Newspaper size={14} style={{ color: accentFill }} />
              <span>Discover</span>
            </div>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">My Feed</span>
          </div>

          <div className="flex flex-col gap-2.5">
            {stories.map((news, i) => (
              <button
                key={i}
                type="button"
                onMouseMove={handleFluentRevealMove}
                onClick={() => {
                  onClose();
                  onLaunchApp?.('browser', { url: news.url });
                }}
                className={`p-3.5 rounded-[10px] border text-left transition-all hover:border-black/[0.14] dark:hover:border-white/[0.18] cursor-pointer group win11-card-hover win11-reveal ${cardBg}`}
              >
                <div className="flex items-center justify-between gap-2 text-[10.5px] text-neutral-500 dark:text-neutral-400 mb-1">
                  <span>{news.kicker}</span>
                  <ExternalLink
                    size={11}
                    className="opacity-50 group-hover:opacity-100 transition-opacity shrink-0"
                  />
                </div>
                <h4 className="text-[13px] font-semibold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#0067c0] dark:group-hover:text-[#60cdff] transition-colors">
                  {news.title}
                </h4>
                <p className="text-[11.5px] leading-relaxed text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-2">
                  {news.summary}
                </p>
                <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400 mt-2">
                  {news.source} · {news.time}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
