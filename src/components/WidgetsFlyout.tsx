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
    ? 'bg-[#242424]/88 border-white/[0.09] text-neutral-100 shadow-[0_26px_60px_-12px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.06)]'
    : 'bg-[#f3f3f3]/88 border-black/[0.08] text-neutral-900 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.74)]';

  const cardBg = isDark
    ? 'bg-white/[0.055] border-white/[0.08]'
    : 'bg-white/84 border-black/[0.06] shadow-[0_1px_3px_rgba(0,0,0,0.03)]';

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
          { symbol: 'MSFT', delta: '+1.84%', price: '$428.10', up: true },
          { symbol: 'GOOGL', delta: '+2.15%', price: '$182.40', up: true },
          { symbol: 'S&P 500', delta: '+0.68%', price: '$5,612', up: true },
        ]
      : [
          { symbol: 'BTC', delta: '+2.42%', price: '$91,420', up: true },
          { symbol: 'ETH', delta: '+1.35%', price: '$3,180', up: true },
          { symbol: 'SOL', delta: '-0.48%', price: '$184.20', up: false },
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
      className={`fixed top-3 left-3 w-96 max-w-[95vw] rounded-[10px] border win11-acrylic p-5 z-40 flex flex-col gap-3.5 overflow-y-auto win11-flyout-left ${micaBg}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-[14px]">Widgets</h3>
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close widgets"
          onClick={onClose}
          className="p-1.5 win11-menu-item cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {/* Weather Widget with °F / °C toggle & hourly forecast */}
      <div className="p-4 rounded-[10px] border border-black/[0.06] dark:border-white/[0.1] bg-gradient-to-br from-[#e4f2ff]/92 via-[#f5faff]/90 to-white/90 dark:from-[#163150]/88 dark:via-[#1b293b]/88 dark:to-[#212630]/88 flex flex-col gap-3 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">San Francisco, CA</span>
              <button
                type="button"
                data-testid="weather-unit-toggle"
                onClick={() => setUnit(saveWeatherUnit(unit === 'F' ? 'C' : 'F'))}
                className="px-1.5 py-0.5 rounded-[4px] bg-black/[0.06] dark:bg-white/[0.12] text-[10px] font-semibold cursor-pointer hover:brightness-95"
                title="Switch °F / °C"
              >
                °{unit}
              </button>
            </div>
            <div className="text-3xl font-semibold mt-1 tabular-nums text-neutral-900 dark:text-white">
              {tempVal}°{unit}
            </div>
            <div className="text-xs text-sky-700 dark:text-sky-300 font-medium mt-0.5">
              Mostly Sunny • H {highVal}° / L {lowVal}°
            </div>
          </div>
          <WeatherSunCloudIcon size={46} className="shrink-0" />
        </div>
        <div className="grid grid-cols-4 gap-1.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] text-center">
          {hourlyForecast.map((slot) => (
            <div key={slot.hour} className="py-1 rounded-[6px] bg-white/65 dark:bg-white/[0.06]">
              <div className="text-[10px] text-neutral-500 dark:text-neutral-400">{slot.hour}</div>
              <div className="text-xs font-semibold tabular-nums mt-0.5">{toDisplayTemp(slot.f)}°</div>
            </div>
          ))}
        </div>
      </div>

      {/* Microsoft To Do Interactive Widget */}
      <div className={`p-3.5 rounded-[10px] border flex flex-col gap-2 ${cardBg}`} data-testid="widgets-todo-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
            <CheckSquare size={14} style={{ color: accentFill }} />
            <span>Microsoft To Do</span>
          </div>
          <span className="text-[10.5px] text-neutral-500 dark:text-neutral-400 tabular-nums">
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
            className="flex-1 px-2.5 py-1 rounded-[4px] border border-black/[0.1] dark:border-white/[0.1] bg-white/85 dark:bg-[#1f1f1f]/80 text-xs outline-none win11-input-focus"
          />
          <button
            type="submit"
            aria-label="Add task"
            style={{ backgroundColor: accentFill }}
            className={`px-2.5 py-1 rounded-[4px] ${accentTextClass} text-xs font-semibold hover:brightness-110 cursor-pointer flex items-center justify-center`}
          >
            <Plus size={13} />
          </button>
        </form>

        <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
          {todos.map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-[4px] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-xs"
            >
              <button
                type="button"
                onClick={() =>
                  setTodos((prev) => prev.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)))
                }
                className="flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer"
              >
                <span
                  style={task.done ? { backgroundColor: accentFill, borderColor: accentFill } : undefined}
                  className={`w-3.5 h-3.5 rounded-[3px] border shrink-0 flex items-center justify-center text-[9px] font-bold ${
                    task.done ? accentTextClass : 'border-neutral-400'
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
                className="p-0.5 text-neutral-400 hover:text-red-500 cursor-pointer"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Market Watch Widget */}
      <div className={`p-3.5 rounded-[8px] border flex flex-col gap-2 ${cardBg}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500 dark:text-neutral-300">
            <TrendingUp size={14} className="text-emerald-500" />
            <span>Market Watch</span>
          </div>
          <div className="flex gap-1 bg-black/[0.04] dark:bg-white/[0.06] p-0.5 rounded-[4px] text-[10px]">
            <button
              type="button"
              onClick={() => setMarketTab('stocks')}
              className={`px-2 py-0.5 rounded-[3px] cursor-pointer ${
                marketTab === 'stocks' ? 'bg-white dark:bg-[#333] font-semibold shadow-2xs' : 'opacity-70'
              }`}
            >
              Stocks
            </button>
            <button
              type="button"
              onClick={() => setMarketTab('crypto')}
              className={`px-2 py-0.5 rounded-[3px] cursor-pointer ${
                marketTab === 'crypto' ? 'bg-white dark:bg-[#333] font-semibold shadow-2xs' : 'opacity-70'
              }`}
            >
              Crypto
            </button>
          </div>
        </div>
        {marketRows.map((row, idx) => (
          <div
            key={row.symbol}
            className={`flex justify-between items-center text-xs py-1 ${
              idx < marketRows.length - 1 ? 'border-b border-black/[0.06] dark:border-white/[0.06]' : ''
            }`}
          >
            <span className="font-medium">{row.symbol}</span>
            <span className={`font-semibold tabular-nums ${row.up ? 'text-emerald-500' : 'text-rose-500'}`}>
              {row.delta} ({row.price})
            </span>
          </div>
        ))}
      </div>

      {/* News Feed — launches stories in Linwize Chrome */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500 dark:text-neutral-300">
          <Newspaper size={14} className="text-blue-500" />
          <span>Top Stories</span>
        </div>
        {[
          {
            title: 'Wikipedia: Windows 11 Architecture & Fluent Design System',
            source: 'Encyclopedia • 1h ago',
            url: 'https://en.wikipedia.org/wiki/Windows_11',
          },
          {
            title: 'YouTube Video & Music Streams via Linwize Unblocked Proxy',
            source: 'Media Hub • 2h ago',
            url: 'https://www.youtube.com',
          },
          {
            title: 'MDN Web Docs: Modern WebGPU, Canvas & Performance APIs',
            source: 'DevChronicle • 4h ago',
            url: 'https://developer.mozilla.org',
          },
        ].map((news, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              onClose();
              onLaunchApp?.('browser', { url: news.url });
            }}
            className={`p-3 rounded-[8px] border text-xs text-left transition-colors hover:border-black/20 dark:hover:border-white/25 cursor-pointer group ${cardBg}`}
          >
            <div className="flex items-start justify-between gap-2">
              <h4 className="font-semibold leading-snug group-hover:text-blue-500 transition-colors">
                {news.title}
              </h4>
              <ExternalLink size={12} className="shrink-0 mt-0.5 text-neutral-400 group-hover:text-blue-500" />
            </div>
            <span className="text-[10px] text-neutral-400 mt-1 block">{news.source}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
