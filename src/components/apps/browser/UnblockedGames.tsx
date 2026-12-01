/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Gamepad2, RotateCcw, Trophy, Play, Code, 
  Terminal, ShieldCheck, Flame, Sparkles, Check
} from 'lucide-react';
import { can2048Move } from '../../../utils/win11Features';

interface UnblockedGamesProps {
  initialApp?: '2048' | 'dino' | 'code';
  isDark?: boolean;
}

export const UnblockedGames: React.FC<UnblockedGamesProps> = ({
  initialApp = '2048',
  isDark = false,
}) => {
  const [activeApp, setActiveApp] = useState<'2048' | 'dino' | 'code'>(initialApp);

  // --- 1. 2048 GAME STATE & LOGIC ---
  const [board, setBoard] = useState<number[][]>([
    [0, 0, 0, 0],
    [0, 2, 0, 0],
    [0, 0, 4, 0],
    [0, 0, 0, 0],
  ]);
  const [score2048, setScore2048] = useState<number>(0);
  const [best2048, setBest2048] = useState<number>(0);
  const [gameOver2048, setGameOver2048] = useState<boolean>(false);

  const spawnRandomTile = (currBoard: number[][]) => {
    const emptyCells: { r: number; c: number }[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (currBoard[r][c] === 0) emptyCells.push({ r, c });
      }
    }
    if (emptyCells.length === 0) return currBoard;
    const { r, c } = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    const newBoard = currBoard.map((row) => [...row]);
    newBoard[r][c] = Math.random() < 0.9 ? 2 : 4;
    return newBoard;
  };

  const restart2048 = () => {
    let b = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    b = spawnRandomTile(b);
    b = spawnRandomTile(b);
    setBoard(b);
    setScore2048(0);
    setGameOver2048(false);
  };

  const slideRow = (row: number[]) => {
    let filtered = row.filter((x) => x !== 0);
    let pts = 0;
    for (let i = 0; i < filtered.length - 1; i++) {
      if (filtered[i] === filtered[i + 1]) {
        filtered[i] *= 2;
        pts += filtered[i];
        filtered[i + 1] = 0;
      }
    }
    filtered = filtered.filter((x) => x !== 0);
    while (filtered.length < 4) filtered.push(0);
    return { row: filtered, points: pts };
  };

  const moveLeft = () => {
    let totalPts = 0;
    let changed = false;
    const newBoard = board.map((row) => {
      const { row: newRow, points } = slideRow(row);
      totalPts += points;
      if (row.some((val, idx) => val !== newRow[idx])) changed = true;
      return newRow;
    });

    if (changed) {
      const updated = spawnRandomTile(newBoard);
      setBoard(updated);
      if (!can2048Move(updated)) setGameOver2048(true);
      setScore2048((s) => {
        const next = s + totalPts;
        if (next > best2048) setBest2048(next);
        return next;
      });
    }
  };

  const moveRight = () => {
    let totalPts = 0;
    let changed = false;
    const newBoard = board.map((row) => {
      const reversed = [...row].reverse();
      const { row: newRow, points } = slideRow(reversed);
      totalPts += points;
      const unreversed = newRow.reverse();
      if (row.some((val, idx) => val !== unreversed[idx])) changed = true;
      return unreversed;
    });

    if (changed) {
      const updated = spawnRandomTile(newBoard);
      setBoard(updated);
      if (!can2048Move(updated)) setGameOver2048(true);
      setScore2048((s) => {
        const next = s + totalPts;
        if (next > best2048) setBest2048(next);
        return next;
      });
    }
  };

  const moveUp = () => {
    let totalPts = 0;
    let changed = false;
    const cols: number[][] = [[], [], [], []];
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) cols[c].push(board[r][c]);
    }
    const newCols = cols.map((col) => {
      const { row: newCol, points } = slideRow(col);
      totalPts += points;
      if (col.some((val, idx) => val !== newCol[idx])) changed = true;
      return newCol;
    });

    if (changed) {
      const newBoard: number[][] = [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) newBoard[r][c] = newCols[c][r];
      }
      const updated = spawnRandomTile(newBoard);
      setBoard(updated);
      if (!can2048Move(updated)) setGameOver2048(true);
      setScore2048((s) => {
        const next = s + totalPts;
        if (next > best2048) setBest2048(next);
        return next;
      });
    }
  };

  const moveDown = () => {
    let totalPts = 0;
    let changed = false;
    const cols: number[][] = [[], [], [], []];
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) cols[c].push(board[r][c]);
    }
    const newCols = cols.map((col) => {
      const reversed = [...col].reverse();
      const { row: newCol, points } = slideRow(reversed);
      totalPts += points;
      const unreversed = newCol.reverse();
      if (col.some((val, idx) => val !== unreversed[idx])) changed = true;
      return unreversed;
    });

    if (changed) {
      const newBoard: number[][] = [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) newBoard[r][c] = newCols[c][r];
      }
      const updated = spawnRandomTile(newBoard);
      setBoard(updated);
      if (!can2048Move(updated)) setGameOver2048(true);
      setScore2048((s) => {
        const next = s + totalPts;
        if (next > best2048) setBest2048(next);
        return next;
      });
    }
  };

  // --- 2. CHROME DINO RUNNER LOGIC ---
  const [dinoY, setDinoY] = useState(0);
  const [cactusX, setCactusX] = useState(500);
  const [dinoScore, setDinoScore] = useState(0);
  const [dinoBest, setDinoBest] = useState(0);
  const [dinoDead, setDinoDead] = useState(false);

  const dinoYRef = useRef(0);
  const dinoVelRef = useRef(0);
  const isJumpingRef = useRef(false);
  const cactusXRef = useRef(500);
  const dinoScoreRef = useRef(0);
  const dinoBestRef = useRef(0);
  const dinoDeadRef = useRef(false);

  const jumpDino = () => {
    if (dinoDeadRef.current) {
      dinoDeadRef.current = false;
      dinoYRef.current = 0;
      dinoVelRef.current = 0;
      isJumpingRef.current = false;
      cactusXRef.current = 500;
      dinoScoreRef.current = 0;
      setDinoDead(false);
      setDinoY(0);
      setCactusX(500);
      setDinoScore(0);
      return;
    }
    if (!isJumpingRef.current) {
      isJumpingRef.current = true;
      dinoVelRef.current = 14;
    }
  };

  const movesRef = useRef({ moveLeft, moveRight, moveUp, moveDown, jumpDino });
  movesRef.current = { moveLeft, moveRight, moveUp, moveDown, jumpDino };

  // Keyboard navigation for 2048 & Dino (skip when typing in any input/textarea)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = (e.target as HTMLElement | null) || (document.activeElement as HTMLElement | null);
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (activeApp === '2048') {
        if (e.key === 'ArrowLeft' || e.key === 'a') {
          e.preventDefault();
          movesRef.current.moveLeft();
        } else if (e.key === 'ArrowRight' || e.key === 'd') {
          e.preventDefault();
          movesRef.current.moveRight();
        } else if (e.key === 'ArrowUp' || e.key === 'w') {
          e.preventDefault();
          movesRef.current.moveUp();
        } else if (e.key === 'ArrowDown' || e.key === 's') {
          e.preventDefault();
          movesRef.current.moveDown();
        }
      } else if (activeApp === 'dino') {
        if (e.key === ' ' || e.key === 'ArrowUp') {
          e.preventDefault();
          movesRef.current.jumpDino();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeApp]);

  useEffect(() => {
    if (activeApp !== 'dino' || dinoDead) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const stepScale = dt * 50; // preserves 20ms (~50Hz) physics feel

      if (isJumpingRef.current) {
        dinoYRef.current += dinoVelRef.current * stepScale;
        dinoVelRef.current -= 1.2 * stepScale;
        if (dinoYRef.current <= 0) {
          dinoYRef.current = 0;
          dinoVelRef.current = 0;
          isJumpingRef.current = false;
        }
        setDinoY(dinoYRef.current);
      }

      cactusXRef.current -= 7 * stepScale;
      if (cactusXRef.current <= -30) {
        dinoScoreRef.current += 10;
        setDinoScore(dinoScoreRef.current);
        if (dinoScoreRef.current > dinoBestRef.current) {
          dinoBestRef.current = dinoScoreRef.current;
          setDinoBest(dinoBestRef.current);
        }
        cactusXRef.current = 500 + Math.random() * 200;
      } else if (cactusXRef.current > 20 && cactusXRef.current < 60 && dinoYRef.current < 25) {
        dinoDeadRef.current = true;
        setDinoDead(true);
        setCactusX(cactusXRef.current);
        return;
      }

      setCactusX(cactusXRef.current);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeApp, dinoDead]);

  // --- 3. LIVE CODE SANDBOX ---
  const [htmlCode, setHtmlCode] = useState<string>(
`<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: system-ui; background: #0f172a; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 90vh; margin: 0; }
    h1 { color: #38bdf8; text-shadow: 0 0 20px rgba(56, 189, 248, 0.5); }
    button { background: #2563eb; color: white; border: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; transition: transform 0.1s; }
    button:active { transform: scale(0.95); }
  </style>
</head>
<body>
  <h1>🚀 Unblocked Web Playground</h1>
  <p>Run real HTML5, CSS & JavaScript inside Windows 11!</p>
  <button onclick="runGreeting()">Click Me</button>
  <p id="msg" style="color: #4ade80; margin-top: 15px;"></p>

  <script>
    function runGreeting() {
      document.getElementById('msg').innerText = 'Running at ' + new Date().toLocaleTimeString() + ' without firewall restrictions!';
    }
  </script>
</body>
</html>`
  );
  const [compiledSrc, setCompiledSrc] = useState<string>('');

  useEffect(() => {
    setCompiledSrc(htmlCode);
  }, []);

  return (
    <div className={`flex flex-col h-full w-full select-none font-sans ${
      isDark ? 'bg-[#18181b] text-white' : 'bg-neutral-100 text-neutral-800'
    }`}>
      {/* Top Unblocked Apps Selector Bar */}
      <div className={`flex items-center justify-between px-6 py-2.5 border-b shrink-0 ${
        isDark ? 'bg-[#202023] border-neutral-700' : 'bg-white border-neutral-200'
      }`}>
        <div className="flex items-center gap-2">
          <Gamepad2 size={18} className="text-amber-500" />
          <span className="font-semibold text-xs">Linwize-Proof Web Arcade & Dev Suite</span>
        </div>

        <div className="flex items-center gap-1 bg-black/5 dark:bg-white/5 p-1 rounded-lg">
          {[
            { id: '2048', label: '2048' },
            { id: 'dino', label: 'T-Rex Dino' },
            { id: 'code', label: 'Code Lab' },
          ].map((app) => (
            <button
              key={app.id}
              onClick={() => setActiveApp(app.id as any)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                activeApp === app.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              {app.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-6 flex flex-col items-center justify-center">
        {/* APP 1: 2048 */}
        {activeApp === '2048' && (
          <div className="flex flex-col items-center max-w-sm w-full">
            <div className="flex items-center justify-between w-full mb-4">
              <div>
                <h2 className="text-3xl font-extrabold text-amber-500 tracking-tight">2048</h2>
                <span className="text-[10px] text-neutral-400">Join numbers to reach 2048</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="px-3 py-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg text-center">
                  <div className="text-[9px] text-neutral-400 font-bold uppercase">SCORE</div>
                  <div className="text-sm font-bold">{score2048}</div>
                </div>
                <div className="px-3 py-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg text-center">
                  <div className="text-[9px] text-neutral-400 font-bold uppercase">BEST</div>
                  <div className="text-sm font-bold text-amber-500">{best2048}</div>
                </div>
              </div>
            </div>

            {/* 4x4 Tiles Grid */}
            <div className="relative w-72 h-72 p-3 bg-neutral-300 dark:bg-neutral-800 rounded-2xl grid grid-cols-4 gap-2.5 shadow-inner">
              {board.map((row, r) =>
                row.map((cell, c) => {
                  let color = 'bg-neutral-200/60 dark:bg-neutral-700/60 text-transparent';
                  if (cell === 2) color = 'bg-amber-100 text-amber-900 font-bold';
                  else if (cell === 4) color = 'bg-amber-200 text-amber-900 font-bold';
                  else if (cell === 8) color = 'bg-orange-400 text-white font-bold';
                  else if (cell === 16) color = 'bg-orange-500 text-white font-bold';
                  else if (cell === 32) color = 'bg-red-500 text-white font-bold';
                  else if (cell === 64) color = 'bg-red-600 text-white font-bold';
                  else if (cell === 128) color = 'bg-yellow-400 text-white font-extrabold shadow';
                  else if (cell === 256) color = 'bg-yellow-500 text-white font-extrabold shadow';
                  else if (cell >= 512) color = 'bg-amber-400 text-white font-black shadow-lg';

                  return (
                    <div
                      key={`${r}-${c}`}
                      className={`rounded-xl flex items-center justify-center text-lg select-none transition-transform duration-75 ${color}`}
                    >
                      {cell > 0 ? cell : ''}
                    </div>
                  );
                })
              )}
              {gameOver2048 && (
                <div className="absolute inset-0 rounded-2xl bg-black/65 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white">
                  <div className="text-xl font-extrabold tracking-tight">Game Over</div>
                  <button
                    type="button"
                    onClick={restart2048}
                    className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-xs font-semibold text-white cursor-pointer"
                  >
                    Try Again
                  </button>
                </div>
              )}
            </div>

            {/* D-Pad Navigation Controls */}
            <div className="flex flex-col items-center gap-1.5 mt-5">
              <button
                onClick={moveUp}
                className="w-14 h-9 rounded-lg bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 font-bold text-xs hover:bg-neutral-100 shadow-sm"
              >
                ▲
              </button>
              <div className="flex gap-2">
                <button
                  onClick={moveLeft}
                  className="w-14 h-9 rounded-lg bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 font-bold text-xs hover:bg-neutral-100 shadow-sm"
                >
                  ◀
                </button>
                <button
                  onClick={restart2048}
                  className="w-14 h-9 rounded-lg bg-amber-500 text-white font-bold text-xs hover:bg-amber-600 shadow-sm flex items-center justify-center"
                  title="Restart"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  onClick={moveRight}
                  className="w-14 h-9 rounded-lg bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 font-bold text-xs hover:bg-neutral-100 shadow-sm"
                >
                  ▶
                </button>
              </div>
              <button
                onClick={moveDown}
                className="w-14 h-9 rounded-lg bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 font-bold text-xs hover:bg-neutral-100 shadow-sm"
              >
                ▼
              </button>
            </div>
          </div>
        )}

        {/* APP 2: DINO RUNNER */}
        {activeApp === 'dino' && (
          <div className="flex flex-col items-center max-w-lg w-full">
            <div className="flex items-center justify-between w-full mb-3 text-xs">
              <div className="font-bold text-emerald-500">T-Rex Runner</div>
              <div className="flex gap-3 text-neutral-400">
                <span>HI {dinoBest.toString().padStart(5, '0')}</span>
                <span className="font-bold text-neutral-800 dark:text-neutral-100">{dinoScore.toString().padStart(5, '0')}</span>
              </div>
            </div>

            {/* Runner Canvas Container */}
            <div
              onClick={jumpDino}
              className="relative w-full h-44 bg-white dark:bg-neutral-900 border-2 border-dashed border-neutral-300 dark:border-neutral-700 rounded-2xl overflow-hidden cursor-pointer select-none"
            >
              {/* Dino T-Rex Avatar */}
              <div
                style={{ bottom: `${dinoY + 10}px` }}
                className="absolute left-10 text-3xl transition-transform"
              >
                🦖
              </div>

              {/* Obstacle Cactus */}
              <div
                style={{ left: `${cactusX}px`, bottom: '10px' }}
                className="absolute text-2xl"
              >
                🌵
              </div>

              {/* Ground Line */}
              <div className="absolute bottom-2 left-0 right-0 h-0.5 bg-neutral-400 dark:bg-neutral-600" />

              {/* Game Over Modal */}
              {dinoDead && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center text-white">
                  <div className="text-lg font-bold mb-1">GAME OVER</div>
                  <button
                    onClick={jumpDino}
                    className="px-4 py-1.5 bg-emerald-500 text-white rounded-lg text-xs font-semibold hover:bg-emerald-600"
                  >
                    Play Again (Space)
                  </button>
                </div>
              )}
            </div>

            <p className="text-[11px] text-neutral-400 mt-3">
              Press <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono font-bold">Space</span> or Click to jump over obstacles!
            </p>
          </div>
        )}

        {/* Live Preview Iframe */}
        {activeApp === 'code' && (
          <div className="w-full h-full flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-500 flex items-center gap-1.5">
                <Code size={14} />
                <span>HTML / CSS / JS Sandbox</span>
              </span>
              <button
                onClick={() => setCompiledSrc(htmlCode)}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs rounded-md font-medium flex items-center gap-1"
              >
                <Play size={12} />
                <span>Run Code</span>
              </button>
            </div>

            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 min-h-[300px]">
              {/* Editor textarea */}
              <textarea
                value={htmlCode}
                onChange={(e) => setHtmlCode(e.target.value)}
                className="w-full h-full p-3 font-mono text-xs bg-[#1e1e1e] text-neutral-200 rounded-xl border border-neutral-700 outline-none resize-none"
                spellCheck={false}
              />

              {/* Rendered Live Iframe */}
              <iframe
                srcDoc={compiledSrc}
                title="Preview"
                className="w-full h-full bg-white rounded-xl border border-neutral-300 dark:border-neutral-700 shadow-inner"
                sandbox="allow-scripts"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
