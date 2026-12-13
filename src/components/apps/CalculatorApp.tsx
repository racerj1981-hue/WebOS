/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { Delete, History, Menu, Trash2, ArrowLeftRight, PictureInPicture2 } from 'lucide-react';
import {
  evaluateCalcExpression,
  evaluateScientificExpression,
  formatProgrammerBases,
  convertUnitValue,
  UnitCategory,
} from '../../utils/win11Features';
import { renderAppIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';
import { handleFluentRevealMove } from '../../utils/fluentHover';

const ERROR_STATES = new Set(['Error', 'Invalid input', 'Cannot divide by zero', 'NaN', 'Infinity', '-Infinity']);

type CalcMode = 'standard' | 'scientific' | 'programmer' | 'length' | 'temperature' | 'data';

const MODE_LABELS: Record<CalcMode, string> = {
  standard: 'Standard',
  scientific: 'Scientific',
  programmer: 'Programmer',
  length: 'Length',
  temperature: 'Temperature',
  data: 'Data',
};

const UNIT_OPTIONS: Record<UnitCategory, { id: string; label: string }[]> = {
  length: [
    { id: 'm', label: 'Meters (m)' },
    { id: 'km', label: 'Kilometers (km)' },
    { id: 'cm', label: 'Centimeters (cm)' },
    { id: 'mi', label: 'Miles (mi)' },
    { id: 'ft', label: 'Feet (ft)' },
    { id: 'in', label: 'Inches (in)' },
  ],
  temperature: [
    { id: 'C', label: 'Celsius (°C)' },
    { id: 'F', label: 'Fahrenheit (°F)' },
    { id: 'K', label: 'Kelvin (K)' },
  ],
  data: [
    { id: 'B', label: 'Bytes (B)' },
    { id: 'KB', label: 'Kilobytes (KB)' },
    { id: 'MB', label: 'Megabytes (MB)' },
    { id: 'GB', label: 'Gigabytes (GB)' },
    { id: 'TB', label: 'Terabytes (TB)' },
  ],
};

export const CalculatorApp: React.FC<{ isDark?: boolean }> = ({ isDark = false }) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const [mode, setMode] = useState<CalcMode>('standard');
  const [navOpen, setNavOpen] = useState<boolean>(false);
  const [display, setDisplay] = useState<string>('0');
  const [equation, setEquation] = useState<string>('');
  const [history, setHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [newNumber, setNewNumber] = useState<boolean>(true);
  const [memory, setMemory] = useState<number>(0);
  const [hasMemory, setHasMemory] = useState<boolean>(false);
  const [angleMode, setAngleMode] = useState<'deg' | 'rad'>('deg');
  const [progBase, setProgBase] = useState<'DEC' | 'HEX' | 'OCT' | 'BIN'>('DEC');

  // Unit converter state
  const [convInput, setConvInput] = useState<string>('1');
  const [fromUnit, setFromUnit] = useState<string>('km');
  const [toUnit, setToUnit] = useState<string>('mi');

  const containerRef = useRef<HTMLDivElement>(null);

  const safeDisplayNumber = () => {
    if (ERROR_STATES.has(display)) return 0;
    const val = parseFloat(display);
    return Number.isFinite(val) ? val : 0;
  };

  const switchMode = (nextMode: CalcMode) => {
    setMode(nextMode);
    setNavOpen(false);
    setShowHistory(false);
    setEquation('');
    setDisplay('0');
    setNewNumber(true);
    if (nextMode === 'length') {
      setConvInput('1');
      setFromUnit('km');
      setToUnit('m');
    } else if (nextMode === 'temperature') {
      setConvInput('25');
      setFromUnit('C');
      setToUnit('F');
    } else if (nextMode === 'data') {
      setConvInput('1');
      setFromUnit('GB');
      setToUnit('MB');
    }
  };

  const handleDigit = (d: string) => {
    if (newNumber || ERROR_STATES.has(display)) {
      setDisplay(d);
      setNewNumber(false);
    } else {
      setDisplay(display === '0' ? d : display + d);
    }
  };

  const handleDecimal = () => {
    if (newNumber || ERROR_STATES.has(display)) {
      setDisplay('0.');
      setNewNumber(false);
    } else if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  };

  const evaluateFull = (expr: string) => {
    return mode === 'scientific'
      ? evaluateScientificExpression(expr, angleMode)
      : evaluateCalcExpression(expr);
  };

  const handleOperator = (op: string) => {
    const cleanNum = ERROR_STATES.has(display) ? '0' : display;
    if (equation && !newNumber) {
      const resultStr = evaluateFull(`${equation} ${cleanNum}`);
      if (ERROR_STATES.has(resultStr)) {
        setDisplay(resultStr);
        setEquation('');
        setNewNumber(true);
        return;
      }
      setDisplay(resultStr);
      setEquation(`${resultStr} ${op}`);
      setNewNumber(true);
      return;
    }
    setEquation(`${cleanNum} ${op}`);
    setNewNumber(true);
  };

  const handleEquals = () => {
    if (!equation) return;
    const cleanNum = ERROR_STATES.has(display) ? '0' : display;
    const resultStr = evaluateFull(`${equation} ${cleanNum}`);
    if (!ERROR_STATES.has(resultStr)) {
      setHistory((prev) => [`${equation} ${cleanNum} = ${resultStr}`, ...prev]);
    }
    setDisplay(resultStr);
    setEquation('');
    setNewNumber(true);
  };

  const handleClear = () => {
    setDisplay('0');
    setEquation('');
    setNewNumber(true);
  };

  const handleClearEntry = () => {
    setDisplay('0');
    setNewNumber(true);
  };

  const handleBackspace = () => {
    if (ERROR_STATES.has(display) || newNumber) {
      setDisplay('0');
      setNewNumber(true);
      return;
    }
    if (display.length > 1) {
      setDisplay(display.slice(0, -1));
    } else {
      setDisplay('0');
      setNewNumber(true);
    }
  };

  const handleToggleSign = () => {
    if (ERROR_STATES.has(display) || display === '0') return;
    setDisplay(display.startsWith('-') ? display.slice(1) : '-' + display);
  };

  const handlePercent = () => {
    const val = safeDisplayNumber() / 100;
    setDisplay(Number.isFinite(val) ? String(Number(val.toFixed(10))) : 'Invalid input');
    setNewNumber(true);
  };

  const handleReciprocal = () => {
    const val = safeDisplayNumber();
    if (val === 0) {
      setDisplay('Cannot divide by zero');
      setEquation('');
      setNewNumber(true);
      return;
    }
    const res = 1 / val;
    setDisplay(Number.isFinite(res) ? String(Number(res.toFixed(10))) : 'Cannot divide by zero');
    setNewNumber(true);
  };

  const handleSquare = () => {
    const val = safeDisplayNumber();
    const res = val * val;
    setDisplay(Number.isFinite(res) ? String(Number(res.toFixed(10))) : 'Error');
    setNewNumber(true);
  };

  const handleSqrt = () => {
    const val = safeDisplayNumber();
    if (val < 0) {
      setDisplay('Invalid input');
      setEquation('');
      setNewNumber(true);
      return;
    }
    const res = Math.sqrt(val);
    setDisplay(Number.isFinite(res) ? String(Number(res.toFixed(10))) : 'Invalid input');
    setNewNumber(true);
  };

  const applyScientificUnary = (fnName: 'sin' | 'cos' | 'tan' | 'log' | 'ln' | 'fact' | 'abs') => {
    const val = ERROR_STATES.has(display) ? '0' : display;
    const expr = `${fnName}(${val})`;
    const res = evaluateScientificExpression(expr, angleMode);
    if (!ERROR_STATES.has(res)) {
      setHistory((prev) => [`${expr} = ${res}`, ...prev]);
    }
    setDisplay(res);
    setNewNumber(true);
  };

  const handleConstant = (c: 'pi' | 'e') => {
    setDisplay(c === 'pi' ? String(Number(Math.PI.toFixed(10))) : String(Number(Math.E.toFixed(10))));
    setNewNumber(false);
  };

  // Memory bar handlers
  const handleMemoryClear = () => {
    setMemory(0);
    setHasMemory(false);
  };
  const handleMemoryRecall = () => {
    if (!hasMemory) return;
    setDisplay(String(memory));
    setNewNumber(false);
  };
  const handleMemoryAdd = () => {
    setMemory((m) => Number((m + safeDisplayNumber()).toFixed(10)));
    setHasMemory(true);
    setNewNumber(true);
  };
  const handleMemorySub = () => {
    setMemory((m) => Number((m - safeDisplayNumber()).toFixed(10)));
    setHasMemory(true);
    setNewNumber(true);
  };
  const handleMemoryStore = () => {
    setMemory(safeDisplayNumber());
    setHasMemory(true);
    setNewNumber(true);
  };

  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    if (mode === 'length' || mode === 'temperature' || mode === 'data') return;

    if (e.key >= '0' && e.key <= '9') {
      e.preventDefault();
      handleDigit(e.key);
    } else if (e.key === '.') {
      e.preventDefault();
      handleDecimal();
    } else if (e.key === '+') {
      e.preventDefault();
      handleOperator('+');
    } else if (e.key === '-') {
      e.preventDefault();
      handleOperator('-');
    } else if (e.key === '*') {
      e.preventDefault();
      handleOperator('×');
    } else if (e.key === '/') {
      e.preventDefault();
      handleOperator('÷');
    } else if (e.key === '^' && mode === 'scientific') {
      e.preventDefault();
      handleOperator('^');
    } else if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      handleEquals();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      handleBackspace();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleClear();
    }
  };

  // Authentic Windows 11 24H2 Calculator Mica & WinUI 3 tile styles
  const themeBg = isDark ? 'bg-transparent text-neutral-100' : 'bg-transparent text-neutral-900';
  const btnNumBg = isDark
    ? 'win11-calc-key win11-reveal bg-white/[0.085] hover:bg-white/[0.06] active:bg-white/[0.04] border border-white/[0.06] border-t-white/[0.11] text-white shadow-[0_1px_1px_rgba(0,0,0,0.16)]'
    : 'win11-calc-key win11-reveal bg-white/92 hover:bg-white/75 active:bg-white/55 border border-black/[0.065] border-b-black/[0.14] text-neutral-900 shadow-[0_1px_1px_rgba(0,0,0,0.03)]';
  const btnOpBg = isDark
    ? 'win11-calc-key win11-reveal bg-white/[0.048] hover:bg-white/[0.08] active:bg-white/[0.035] border border-white/[0.05] border-t-white/[0.09] text-neutral-100 shadow-[0_1px_1px_rgba(0,0,0,0.12)]'
    : 'win11-calc-key win11-reveal bg-white/58 hover:bg-white/80 active:bg-white/45 border border-black/[0.06] border-b-black/[0.12] text-neutral-900 shadow-[0_1px_1px_rgba(0,0,0,0.025)]';
  const btnEqualsClass = isDark
    ? 'win11-calc-key bg-[#60cdff] hover:bg-[#56bce9] active:bg-[#4caad4] text-[#111111] border border-white/[0.18] shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
    : 'win11-calc-key text-white hover:brightness-108 active:brightness-95 border border-black/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.08)]';

  const progBases = formatProgrammerBases(Math.trunc(safeDisplayNumber()));
  const isConverter = mode === 'length' || mode === 'temperature' || mode === 'data';
  const convertedResult = isConverter
    ? convertUnitValue(mode as UnitCategory, fromUnit, toUnit, parseFloat(convInput) || 0)
    : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseDown={() => containerRef.current?.focus()}
      onKeyDown={handleContainerKeyDown}
      data-testid="win11-calculator-app"
      className={`relative flex flex-col h-full w-full select-none font-sans outline-none ${themeBg}`}
    >
      {/* Seamless Windows 11 Mica Titlebar */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className="h-[36px] pl-3.5 pr-[140px] flex items-center gap-2 shrink-0 cursor-default"
      >
        {renderAppIcon('calc', 15, 'shrink-0')}
        <span className="text-[12px] font-normal text-neutral-700 dark:text-neutral-200 truncate">
          Calculator
        </span>
      </div>

      {/* Mode Header Row (Hamburger + Large Mode Title + Keep-on-top / History) */}
      <div className="flex items-center justify-between px-2 pb-1 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="calc-menu-btn"
            onClick={() => setNavOpen((v) => !v)}
            className="w-9 h-9 rounded-[4px] flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-neutral-800 dark:text-neutral-100 transition-colors cursor-pointer"
            title="Open Navigation"
            aria-label="Open Navigation"
          >
            <Menu size={16} strokeWidth={1.75} />
          </button>
          <span className="font-semibold text-[19px] leading-none tracking-[-0.01em]" data-testid="calc-mode-title">
            {MODE_LABELS[mode]}
          </span>
          {!isConverter && (
            <button
              type="button"
              onClick={toggleMaximize}
              className="w-8 h-8 rounded-[4px] flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-neutral-600 dark:text-neutral-300 transition-colors cursor-pointer"
              title="Keep on top / Resize"
              aria-label="Toggle compact mode"
            >
              <PictureInPicture2 size={14} strokeWidth={1.75} />
            </button>
          )}
        </div>

        {!isConverter && (
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className={`w-9 h-9 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
              showHistory
                ? 'bg-black/[0.07] dark:bg-white/[0.1] text-neutral-900 dark:text-white'
                : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-neutral-700 dark:text-neutral-200'
            }`}
            title="History"
            aria-label="Toggle history"
          >
            <History size={16} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Windows 11 Calculator Navigation Flyout */}
      {navOpen && (
        <>
          <div
            onClick={() => setNavOpen(false)}
            className="absolute inset-0 z-20"
          />
          <div
            data-testid="calc-nav-drawer"
            className={`absolute top-[36px] left-0 bottom-0 w-60 p-2 border-r shadow-[8px_0_28px_rgba(0,0,0,0.18)] z-30 flex flex-col gap-0.5 win11-menu-pop ${
              isDark ? 'bg-[#252525] border-[#3a3a3a]' : 'bg-[#f6f6f6] border-[#dcdcdc]'
            }`}
          >
            <button
              type="button"
              onClick={() => setNavOpen(false)}
              className="w-9 h-9 rounded-[4px] flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.07] mb-1 cursor-pointer"
              aria-label="Close Navigation"
            >
              <Menu size={16} strokeWidth={1.75} />
            </button>
            <div className="px-3 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Calculator
            </div>
            {(['standard', 'scientific', 'programmer'] as CalcMode[]).map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`calc-mode-${m}`}
                onClick={() => switchMode(m)}
                className={`relative flex items-center px-3.5 py-2 rounded-[5px] text-left text-[13px] transition-colors cursor-pointer ${
                  mode === m
                    ? 'font-semibold bg-black/[0.05] dark:bg-white/[0.07]'
                    : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                }`}
              >
                {mode === m && (
                  <span
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    className="absolute left-0.5 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full"
                  />
                )}
                {MODE_LABELS[m]}
              </button>
            ))}
            <div className="px-3 pt-3 pb-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Converter
            </div>
            {(['length', 'temperature', 'data'] as CalcMode[]).map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`calc-mode-${m}`}
                onClick={() => switchMode(m)}
                className={`relative flex items-center px-3.5 py-2 rounded-[5px] text-left text-[13px] transition-colors cursor-pointer ${
                  mode === m
                    ? 'font-semibold bg-black/[0.05] dark:bg-white/[0.07]'
                    : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                }`}
              >
                {mode === m && (
                  <span
                    style={{ backgroundColor: 'var(--win-accent)' }}
                    className="absolute left-0.5 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full"
                  />
                )}
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>
        </>
      )}

      {showHistory ? (
        <div className="flex-1 px-4 py-2 overflow-y-auto text-xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <span className="font-semibold text-[13px]">History</span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="p-1.5 rounded-[4px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-neutral-500 hover:text-[#c42b1c] cursor-pointer"
                title="Clear all history"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-[13px] text-neutral-500 dark:text-neutral-400">There’s no history yet.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {history.map((h, i) => {
                const [lhs, rhs] = h.split('=');
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const trimmed = rhs?.trim();
                      if (trimmed) {
                        setDisplay(trimmed);
                        setEquation('');
                        setNewNumber(true);
                        setShowHistory(false);
                      }
                    }}
                    className="px-3 py-2 rounded-[5px] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-right cursor-pointer transition-colors"
                  >
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">{lhs?.trim()} =</div>
                    <div className="text-[18px] font-semibold tabular-nums mt-0.5">{rhs?.trim()}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : isConverter ? (
        /* Unit Converter View */
        <div className="flex-1 flex flex-col gap-5 px-4 pt-4" data-testid="calc-converter-view">
          <div className="flex flex-col gap-1.5">
            <input
              type="number"
              value={convInput}
              onChange={(e) => setConvInput(e.target.value)}
              aria-label="Input value"
              className="text-[36px] font-semibold bg-transparent outline-none tabular-nums border-b border-black/15 dark:border-white/15 pb-1 win11-input-focus"
            />
            <select
              value={fromUnit}
              onChange={(e) => setFromUnit(e.target.value)}
              aria-label="From unit"
              className="mt-1 px-2.5 py-2 rounded-[4px] bg-white dark:bg-[#2d2d2d] border border-black/10 dark:border-white/10 text-[13px] outline-none cursor-pointer"
            >
              {UNIT_OPTIONS[mode as UnitCategory].map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                const prevFrom = fromUnit;
                setFromUnit(toUnit);
                setToUnit(prevFrom);
              }}
              className="p-2.5 rounded-full win11-control text-neutral-700 dark:text-neutral-200 cursor-pointer"
              title="Swap units"
            >
              <ArrowLeftRight size={15} />
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <div
              data-testid="calc-converter-result"
              className="text-[36px] font-semibold tabular-nums"
              style={{ color: isDark ? '#60cdff' : 'var(--win-accent)' }}
            >
              {convertedResult}
            </div>
            <select
              value={toUnit}
              onChange={(e) => setToUnit(e.target.value)}
              aria-label="To unit"
              className="mt-1 px-2.5 py-2 rounded-[4px] bg-white dark:bg-[#2d2d2d] border border-black/10 dark:border-white/10 text-[13px] outline-none cursor-pointer"
            >
              {UNIT_OPTIONS[mode as UnitCategory].map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <>
          {/* Large Authentic Windows 11 Display Area */}
          <div className="px-4 pt-2 pb-2 text-right flex flex-col justify-end min-h-[86px] shrink-0">
            <span className="text-[13px] text-neutral-500 dark:text-neutral-400 h-5 tabular-nums truncate">
              {equation}
            </span>
            <span
              data-testid="calc-display"
              className={`font-semibold tracking-[-0.02em] leading-[1.12] overflow-x-auto no-scrollbar font-sans tabular-nums ${
                display.length > 14 ? 'text-[24px]' : display.length > 10 ? 'text-[34px]' : 'text-[44px]'
              }`}
            >
              {display}
            </span>
          </div>

          {/* Programmer Bases Readout */}
          {mode === 'programmer' && (
            <div className="px-2 pb-2 flex flex-col gap-0.5 text-[12px] font-mono shrink-0">
              {(['HEX', 'DEC', 'OCT', 'BIN'] as const).map((base) => {
                const val =
                  base === 'HEX'
                    ? progBases.hex
                    : base === 'DEC'
                    ? progBases.dec
                    : base === 'OCT'
                    ? progBases.oct
                    : progBases.bin;
                const active = progBase === base;
                return (
                  <button
                    key={base}
                    type="button"
                    onClick={() => setProgBase(base)}
                    className={`relative flex items-center gap-3 px-3 py-1 rounded-[4px] text-left cursor-pointer ${
                      active ? 'bg-black/[0.06] dark:bg-white/[0.08] font-bold' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    {active && (
                      <span
                        style={{ backgroundColor: 'var(--win-accent)' }}
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-3.5 rounded-full"
                      />
                    )}
                    <span className="w-8 text-[11px]">{base}</span>
                    <span className="truncate">{val}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Windows 11 Scientific Angle Toggle */}
          {mode === 'scientific' && (
            <div className="px-2 pb-1 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAngleMode((m) => (m === 'deg' ? 'rad' : 'deg'))}
                className="px-2.5 py-1 rounded-[4px] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] font-semibold uppercase text-[11px] cursor-pointer"
              >
                {angleMode}
              </button>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">F-E</span>
            </div>
          )}

          {/* Full-Width 5-Column Memory Bar (MC MR M+ M- MS) */}
          <div className="grid grid-cols-5 gap-0.5 px-1.5 pb-1 shrink-0">
            <button
              type="button"
              disabled={!hasMemory}
              onClick={handleMemoryClear}
              className={`h-8 rounded-[4px] text-[12px] font-medium transition-colors ${
                hasMemory
                  ? 'hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer'
                  : 'opacity-35 cursor-not-allowed'
              }`}
            >
              MC
            </button>
            <button
              type="button"
              disabled={!hasMemory}
              onClick={handleMemoryRecall}
              className={`h-8 rounded-[4px] text-[12px] font-medium transition-colors ${
                hasMemory
                  ? 'hover:bg-black/[0.05] dark:hover:bg-white/[0.07] cursor-pointer'
                  : 'opacity-35 cursor-not-allowed'
              }`}
            >
              MR
            </button>
            <button
              type="button"
              onClick={handleMemoryAdd}
              className="h-8 rounded-[4px] text-[12px] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              M+
            </button>
            <button
              type="button"
              onClick={handleMemorySub}
              className="h-8 rounded-[4px] text-[12px] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              M−
            </button>
            <button
              type="button"
              onClick={handleMemoryStore}
              className="h-8 rounded-[4px] text-[12px] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              MS
            </button>
          </div>

          {/* Scientific Row */}
          {mode === 'scientific' && (
            <div className="grid grid-cols-5 gap-[3px] px-1.5 pb-[3px] shrink-0">
              <button type="button" onClick={() => applyScientificUnary('sin')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>sin</button>
              <button type="button" onClick={() => applyScientificUnary('cos')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>cos</button>
              <button type="button" onClick={() => applyScientificUnary('tan')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>tan</button>
              <button type="button" onClick={() => handleConstant('pi')} className={`rounded-[4px] py-2 text-[13px] cursor-pointer ${btnOpBg}`}>π</button>
              <button type="button" onClick={() => handleConstant('e')} className={`rounded-[4px] py-2 text-[13px] cursor-pointer ${btnOpBg}`}>e</button>

              <button type="button" onClick={() => applyScientificUnary('log')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>log</button>
              <button type="button" onClick={() => applyScientificUnary('ln')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>ln</button>
              <button type="button" onClick={() => handleOperator('^')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>xʸ</button>
              <button type="button" onClick={() => applyScientificUnary('fact')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>n!</button>
              <button type="button" onClick={() => applyScientificUnary('abs')} className={`rounded-[4px] py-2 text-[12px] cursor-pointer ${btnOpBg}`}>|x|</button>
            </div>
          )}

          {/* Authentic Windows 11 Standard Keypad Grid */}
          <div
            onMouseMove={(e) => {
              const btn = (e.target as HTMLElement | null)?.closest('button');
              if (btn && btn.classList.contains('win11-reveal')) {
                handleFluentRevealMove({
                  currentTarget: btn,
                  clientX: e.clientX,
                  clientY: e.clientY,
                } as unknown as React.MouseEvent<HTMLElement>);
              }
            }}
            className="flex-1 grid grid-cols-4 grid-rows-6 gap-[3px] px-1.5 pb-1.5 min-h-0"
          >
            <button type="button" onClick={handlePercent} className={`rounded-[4px] text-[14px] transition-colors duration-75 cursor-pointer ${btnOpBg}`}>%</button>
            <button type="button" onClick={handleClearEntry} className={`rounded-[4px] text-[14px] transition-colors duration-75 cursor-pointer ${btnOpBg}`}>CE</button>
            <button type="button" onClick={handleClear} className={`rounded-[4px] text-[14px] transition-colors duration-75 cursor-pointer ${btnOpBg}`}>C</button>
            <button type="button" onClick={handleBackspace} aria-label="Backspace" className={`rounded-[4px] transition-colors duration-75 flex items-center justify-center cursor-pointer ${btnOpBg}`}>
              <Delete size={16} strokeWidth={1.65} />
            </button>

            <button type="button" onClick={handleReciprocal} className={`rounded-[4px] text-[13px] transition-colors duration-75 cursor-pointer ${btnOpBg}`}>¹/x</button>
            <button type="button" onClick={handleSquare} className={`rounded-[4px] text-[13px] transition-colors duration-75 cursor-pointer ${btnOpBg}`}>x²</button>
            <button type="button" onClick={handleSqrt} className={`rounded-[4px] text-[13px] transition-colors duration-75 cursor-pointer ${btnOpBg}`}>²√x</button>
            <button type="button" onClick={() => handleOperator('÷')} className={`rounded-[4px] text-[19px] font-light transition-colors duration-75 cursor-pointer ${btnOpBg}`}>÷</button>

            <button type="button" onClick={() => handleDigit('7')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>7</button>
            <button type="button" onClick={() => handleDigit('8')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>8</button>
            <button type="button" onClick={() => handleDigit('9')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>9</button>
            <button type="button" onClick={() => handleOperator('×')} className={`rounded-[4px] text-[19px] font-light transition-colors duration-75 cursor-pointer ${btnOpBg}`}>×</button>

            <button type="button" onClick={() => handleDigit('4')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>4</button>
            <button type="button" onClick={() => handleDigit('5')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>5</button>
            <button type="button" onClick={() => handleDigit('6')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>6</button>
            <button type="button" onClick={() => handleOperator('-')} className={`rounded-[4px] text-[19px] font-light transition-colors duration-75 cursor-pointer ${btnOpBg}`}>−</button>

            <button type="button" onClick={() => handleDigit('1')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>1</button>
            <button type="button" onClick={() => handleDigit('2')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>2</button>
            <button type="button" onClick={() => handleDigit('3')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>3</button>
            <button type="button" onClick={() => handleOperator('+')} className={`rounded-[4px] text-[19px] font-light transition-colors duration-75 cursor-pointer ${btnOpBg}`}>+</button>

            <button type="button" onClick={handleToggleSign} className={`rounded-[4px] text-[15px] font-normal transition-colors duration-75 cursor-pointer ${btnNumBg}`}>+/−</button>
            <button type="button" onClick={() => handleDigit('0')} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>0</button>
            <button type="button" onClick={handleDecimal} className={`rounded-[4px] text-[18px] font-semibold transition-colors duration-75 cursor-pointer ${btnNumBg}`}>.</button>
            <button
              type="button"
              onClick={handleEquals}
              style={isDark ? undefined : { backgroundColor: 'var(--win-accent)' }}
              className={`rounded-[4px] text-[20px] font-light transition-[filter,background-color] duration-75 cursor-pointer ${btnEqualsClass}`}
            >
              =
            </button>
          </div>
        </>
      )}
    </div>
  );
};
