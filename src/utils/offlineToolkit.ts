/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface JsonFormatResult {
  ok: boolean;
  output: string;
  error?: string;
}

export function formatJsonText(input: string, indent = 2): JsonFormatResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, output: '', error: 'Paste JSON text to format or validate.' };
  }
  try {
    const parsed = JSON.parse(trimmed);
    return {
      ok: true,
      output: indent > 0 ? JSON.stringify(parsed, null, indent) : JSON.stringify(parsed),
    };
  } catch (err) {
    return {
      ok: false,
      output: '',
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function encodeBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64Utf8(input: string): { ok: boolean; output: string; error?: string } {
  const cleaned = input.trim();
  if (!cleaned) {
    return { ok: false, output: '', error: 'Enter a Base64 string to decode.' };
  }
  try {
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { ok: true, output: new TextDecoder().decode(bytes) };
  } catch {
    return { ok: false, output: '', error: 'Invalid Base64 input.' };
  }
}

export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

const UPPER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const NUMBER_CHARS = '23456789';
const SYMBOL_CHARS = '!@#$%^&*_-+=?';

export function generateSecurePassword(options: PasswordOptions): string {
  const safeLength = Math.max(8, Math.min(64, Math.floor(options.length || 16)));
  let pool = '';
  const guaranteed: string[] = [];

  const pickRandomChar = (charset: string): string => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return charset[buf[0] % charset.length];
  };

  if (options.uppercase) {
    pool += UPPER_CHARS;
    guaranteed.push(pickRandomChar(UPPER_CHARS));
  }
  if (options.lowercase) {
    pool += LOWER_CHARS;
    guaranteed.push(pickRandomChar(LOWER_CHARS));
  }
  if (options.numbers) {
    pool += NUMBER_CHARS;
    guaranteed.push(pickRandomChar(NUMBER_CHARS));
  }
  if (options.symbols) {
    pool += SYMBOL_CHARS;
    guaranteed.push(pickRandomChar(SYMBOL_CHARS));
  }

  if (!pool) {
    pool = LOWER_CHARS + NUMBER_CHARS;
    guaranteed.push(pickRandomChar(pool));
  }

  const chars: string[] = [...guaranteed];
  while (chars.length < safeLength) {
    chars.push(pickRandomChar(pool));
  }

  // Fisher-Yates shuffle using crypto.getRandomValues
  for (let i = chars.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.slice(0, safeLength).join('');
}

export async function computeSha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface CompressionSummary {
  savedBytes: number;
  savedPercent: number;
}

export function calculateCompressionSavings(
  originalBytes: number,
  compressedBytes: number
): CompressionSummary {
  if (originalBytes <= 0) {
    return { savedBytes: 0, savedPercent: 0 };
  }
  const savedBytes = originalBytes - compressedBytes;
  const savedPercent = Math.round((savedBytes / originalBytes) * 100);
  return { savedBytes, savedPercent };
}

export function sanitizeDownloadBaseName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const clean = withoutExt
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return clean || 'image';
}

export type MarkdownBlock =
  | { type: 'h1' | 'h2' | 'h3'; text: string }
  | { type: 'bullet'; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'code'; code: string }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

/**
 * Pure safe Markdown block parser — produces structured AST nodes rendered via
 * native React elements without any HTML string injection.
 */
export function parseSafeMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', code: codeLines.join('\n') });
      continue;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      blocks.push({
        type: level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3',
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      blocks.push({ type: 'quote', text: trimmed.slice(2).trim() });
      i++;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'bullet', items });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s+|[-*+]\s+|>\s+|```|[-*_]{3,}$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

export function countTextStats(text: string): { words: number; chars: number; readMinutes: number } {
  const chars = text.length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const readMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, chars, readMinutes };
}
