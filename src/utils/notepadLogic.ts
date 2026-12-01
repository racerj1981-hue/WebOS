/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CursorPosition {
  line: number;
  col: number;
}

export interface TextMatchRange {
  start: number;
  end: number;
}

/** Compute 1-based Ln and Col matching Windows 11 Notepad status bar */
export function computeCursorLineCol(text: string, selectionStart: number): CursorPosition {
  const clamped = Math.max(0, Math.min(text.length, selectionStart));
  const before = text.slice(0, clamped);
  const lines = before.split('\n');
  return {
    line: lines.length,
    col: lines[lines.length - 1].length + 1,
  };
}

/** Find all match start/end ranges for Notepad Find & Replace */
export function findTextMatches(
  text: string,
  query: string,
  matchCase = false
): TextMatchRange[] {
  if (!query) return [];
  const haystack = matchCase ? text : text.toLowerCase();
  const needle = matchCase ? query : query.toLowerCase();
  const matches: TextMatchRange[] = [];
  let idx = 0;
  while (idx <= haystack.length - needle.length) {
    const found = haystack.indexOf(needle, idx);
    if (found === -1) break;
    matches.push({ start: found, end: found + needle.length });
    idx = found + Math.max(1, needle.length);
  }
  return matches;
}

/** Replace all occurrences cleanly */
export function replaceAllOccurrences(
  text: string,
  query: string,
  replacement: string,
  matchCase = false
): { nextText: string; count: number } {
  const matches = findTextMatches(text, query, matchCase);
  if (matches.length === 0) return { nextText: text, count: 0 };
  let nextText = '';
  let lastIdx = 0;
  for (const m of matches) {
    nextText += text.slice(lastIdx, m.start) + replacement;
    lastIdx = m.end;
  }
  nextText += text.slice(lastIdx);
  return { nextText, count: matches.length };
}

/** Authentic Windows Notepad F5 Time/Date format (e.g. "4:52 PM 11/13/2026") */
export function formatNotepadTimestamp(date: Date = new Date()): string {
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
  return `${time} ${day}`;
}

/** Compute character index at the start of 1-based lineNumber (Ctrl+G Go to line) */
export function getLineStartOffset(text: string, targetLine: number): number {
  const safeLine = Math.max(1, Math.floor(targetLine));
  if (safeLine === 1) return 0;
  let line = 1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') {
      line++;
      if (line === safeLine) return i + 1;
    }
  }
  return text.length;
}

export function clampNotepadZoom(zoom: number): number {
  return Math.max(50, Math.min(300, Math.round(zoom / 10) * 10));
}
