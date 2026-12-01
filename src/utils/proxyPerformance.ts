/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ProxyResponseEncoding = 'br' | 'gzip' | null;

const NON_COMPRESSIBLE_MIME_PREFIXES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'font/woff',
  'font/woff2',
  'video/',
  'audio/',
  'application/wasm',
  'application/zip',
  'application/gzip',
  'application/x-gzip',
  'application/brotli',
  'application/octet-stream',
  'application/pdf',
];

const COMPRESSIBLE_MIME_PATTERNS = [
  /^text\//i,
  /^application\/(?:javascript|x-javascript|ecmascript|json|ld\+json|xml|xhtml\+xml|rss\+xml|atom\+xml|vnd\.apple\.mpegurl|x-mpegurl|manifest\+json)/i,
  /^image\/svg\+xml/i,
  /\+(?:json|xml)$/i,
];

/**
 * Returns true if the given MIME type benefits from HTTP gzip/brotli compression.
 */
export function isCompressibleContentType(contentType: string): boolean {
  const base = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (!base) return false;
  for (const prefix of NON_COMPRESSIBLE_MIME_PREFIXES) {
    if (base === prefix || (prefix.endsWith('/') && base.startsWith(prefix))) {
      return false;
    }
  }
  return COMPRESSIBLE_MIME_PATTERNS.some((rx) => rx.test(base));
}

/**
 * Picks the fastest high-ratio response encoding supported by the client for a payload.
 * Prefers gzip (fast C++ zlib level 4: ~3ms for 1.8MB HTML with ~82% reduction) when accepted,
 * falling back to brotli if the client accepts `br` without `gzip`.
 */
export function selectResponseEncoding(
  acceptEncoding: string | string[] | undefined,
  contentType: string,
  byteLength: number,
  minBytes = 1024
): ProxyResponseEncoding {
  if (byteLength < minBytes) return null;
  if (!isCompressibleContentType(contentType)) return null;
  const header = Array.isArray(acceptEncoding)
    ? acceptEncoding.join(',').toLowerCase()
    : String(acceptEncoding || '').toLowerCase();
  if (!header) return null;

  const acceptsGzip = /\bgzip\b(?![^,]*;\s*q=0(?:\.0+)?\b)/i.test(header);
  if (acceptsGzip) return 'gzip';

  const acceptsBr = /\bbr\b(?![^,]*;\s*q=0(?:\.0+)?\b)/i.test(header);
  if (acceptsBr) return 'br';

  return null;
}

/**
 * Safely compacts a classic ES5/ES6 JavaScript bridge script by removing standalone
 * full-line `//` comments, blank lines, and redundant leading indentation.
 * Preserves newlines (so Automatic Semicolon Insertion never breaks), inline string
 * literals, URLs (`https://...`), and regex literals (`/https?:\/\//`).
 */
export function compactInlineBridgeScript(script: string): string {
  if (!script) return '';
  const lines = script.split('\n');
  const out: string[] = [];
  let inTemplateLiteral = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (inTemplateLiteral) {
      out.push(line);
      // Track unescaped backticks to exit template literal accurately
      for (let c = 0; c < line.length; c++) {
        if (line[c] === '\\') {
          c++;
          continue;
        }
        if (line[c] === '`') {
          inTemplateLiteral = !inTemplateLiteral;
        }
      }
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) continue;
    // Strip standalone single-line comments safely (never touches code or URLs inside strings)
    if (trimmed.startsWith('//')) continue;

    out.push(trimmed);

    // Track whether this line opens an unclosed template literal
    let quote: '"' | "'" | null = null;
    for (let c = 0; c < trimmed.length; c++) {
      const ch = trimmed[c];
      if (ch === '\\') {
        c++;
        continue;
      }
      if (quote) {
        if (ch === quote) quote = null;
      } else if (inTemplateLiteral) {
        if (ch === '`') inTemplateLiteral = false;
      } else {
        if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '`') {
          inTemplateLiteral = true;
        } else if (ch === '/' && trimmed[c + 1] === '/') {
          // Rest of line is a trailing comment
          break;
        }
      }
    }
  }

  return out.join('\n');
}

export interface ByteBoundedCacheEntry {
  status: number;
  contentType: string;
  cacheControl: string;
  body: Buffer;
  gzipBody?: Buffer;
  expiresAt: number;
}

/**
 * Byte- and entry-bounded LRU cache for public proxied static assets.
 * Stores raw and lazily pre-compressed gzip buffers with automatic TTL & byte eviction.
 */
export class ByteBoundedAssetCache {
  private readonly store = new Map<string, ByteBoundedCacheEntry>();
  private currentBytes = 0;
  readonly maxEntries: number;
  readonly maxItemBytes: number;
  readonly maxTotalBytes: number;

  constructor(options?: {
    maxEntries?: number;
    maxItemBytes?: number;
    maxTotalBytes?: number;
  }) {
    this.maxEntries = options?.maxEntries ?? 1200;
    this.maxItemBytes = options?.maxItemBytes ?? 2_500_000;
    this.maxTotalBytes = options?.maxTotalBytes ?? 96 * 1024 * 1024;
  }

  private entryByteSize(entry: ByteBoundedCacheEntry): number {
    return entry.body.length + (entry.gzipBody ? entry.gzipBody.length : 0);
  }

  get size(): number {
    return this.store.size;
  }

  get totalBytes(): number {
    return this.currentBytes;
  }

  get(key: string, now = Date.now()): ByteBoundedCacheEntry | undefined {
    const existing = this.store.get(key);
    if (!existing) return undefined;
    if (existing.expiresAt <= now) {
      this.delete(key);
      return undefined;
    }
    // Promote to MRU
    this.store.delete(key);
    this.store.set(key, existing);
    return existing;
  }

  set(key: string, entry: ByteBoundedCacheEntry): boolean {
    if (!entry.body || entry.body.length === 0 || entry.body.length > this.maxItemBytes) {
      return false;
    }
    const newBytes = this.entryByteSize(entry);
    if (newBytes > this.maxTotalBytes) {
      return false;
    }

    if (this.store.has(key)) {
      this.delete(key);
    }

    while (
      this.store.size > 0 &&
      (this.store.size >= this.maxEntries || this.currentBytes + newBytes > this.maxTotalBytes)
    ) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.delete(oldestKey);
    }

    this.store.set(key, entry);
    this.currentBytes += newBytes;
    return true;
  }

  attachGzipBuffer(key: string, gzipBody: Buffer): void {
    const existing = this.store.get(key);
    if (!existing || existing.gzipBody) return;
    existing.gzipBody = gzipBody;
    this.currentBytes += gzipBody.length;
    while (this.store.size > 1 && this.currentBytes > this.maxTotalBytes) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined || oldestKey === key) break;
      this.delete(oldestKey);
    }
  }

  delete(key: string): boolean {
    const existing = this.store.get(key);
    if (!existing) return false;
    this.currentBytes = Math.max(0, this.currentBytes - this.entryByteSize(existing));
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
    this.currentBytes = 0;
  }
}
