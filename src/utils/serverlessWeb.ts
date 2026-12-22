/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  extractYouTubeVideoId,
  isExplicitStaticModeQuery,
  isStaticHostingHostname,
  resolveStealthBackendUrl,
} from './githubHosting';
import { encodeStealthProxyUrl } from './stealthTransport';

export type ServerlessInlineToken =
  | { type: 'text'; text: string }
  | { type: 'link'; label: string; url: string }
  | { type: 'code'; text: string }
  | { type: 'strong'; text: string };

export type ServerlessPageBlock =
  | { type: 'h1' | 'h2' | 'h3'; text: string }
  | { type: 'p'; tokens: ServerlessInlineToken[]; plainText: string }
  | { type: 'li'; tokens: ServerlessInlineToken[]; plainText: string }
  | { type: 'blockquote'; text: string }
  | { type: 'code'; text: string }
  | { type: 'image'; src: string; alt: string; href?: string };

export interface ServerlessPageLink {
  label: string;
  url: string;
}

export interface ServerlessWebPage {
  title: string;
  url: string;
  publishedTime?: string;
  provider: 'server' | 'jina' | 'wikipedia' | 'wayback' | 'fallback';
  blocks: ServerlessPageBlock[];
  links: ServerlessPageLink[];
  waybackUrl?: string;
}

export interface ServerlessYouTubeVideo {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  viewsText: string;
  uploadedDate: string;
  thumbnailUrl: string;
  url: string;
}

export interface ServerlessHNStory {
  id: string;
  title: string;
  url: string;
  displayHost: string;
  author: string;
  points: number;
  numComments: number;
  createdAt: string;
  storyText?: string;
}

export interface ServerlessHNComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Strictly resolves and validates a public http/https URL (rejects javascript:, data:, localhost, private LAN IPs).
 */
export function sanitizePublicWebUrl(raw: string, baseUrl?: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (/^(?:javascript|vbscript|data|file|blob):/i.test(trimmed)) return null;
  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (a === 127 || a === 10 || a === 0) return null;
      if (a === 169 && b === 254) return null;
      if (a === 192 && b === 168) return null;
      if (a === 172 && b >= 16 && b <= 31) return null;
      if (a === 100 && b >= 64 && b <= 127) return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Tokenizes inline markdown (links, inline code, bold) into safe structured tokens for React rendering.
 */
export function tokenizeMarkdownInline(rawLine: string, baseUrl: string): ServerlessInlineToken[] {
  const tokens: ServerlessInlineToken[] = [];
  const line = String(rawLine || '');
  // Match [label](url), `code`, or **bold**
  const regex = /\[([^\]\n]{1,180})\]\(([^)\s]+)(?:\s+"[^"]*")?\)|`([^`\n]{1,120})`|\*\*([^*\n]{1,180})\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', text: line.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      const safeUrl = sanitizePublicWebUrl(match[2], baseUrl);
      const cleanLabel = match[1].replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim();
      if (safeUrl && cleanLabel) {
        tokens.push({ type: 'link', label: cleanLabel, url: safeUrl });
      } else if (cleanLabel) {
        tokens.push({ type: 'text', text: cleanLabel });
      }
    } else if (match[3] !== undefined) {
      tokens.push({ type: 'code', text: match[3] });
    } else if (match[4] !== undefined) {
      tokens.push({ type: 'strong', text: match[4] });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'text', text: line.slice(lastIndex) });
  }

  return tokens.length > 0 ? tokens : [{ type: 'text', text: line }];
}

function tokensToPlainText(tokens: ServerlessInlineToken[]): string {
  return tokens
    .map((t) => (t.type === 'link' ? t.label : t.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses a `https://r.jina.ai/<url>` plaintext/markdown response into structured, XSS-safe
 * blocks and clickable links that work inside Chrome without a Node proxy server.
 */
export function parseJinaReaderMarkdown(rawText: string, fallbackUrl: string): ServerlessWebPage {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const lines = text.split('\n');

  let title = '';
  let sourceUrl = fallbackUrl;
  let publishedTime: string | undefined;
  let contentStartIdx = 0;

  for (let i = 0; i < Math.min(lines.length, 12); i++) {
    const line = lines[i].trim();
    if (line.startsWith('Title:')) {
      title = line.slice(6).trim();
    } else if (line.startsWith('URL Source:')) {
      const candidate = sanitizePublicWebUrl(line.slice(11).trim());
      if (candidate) sourceUrl = candidate;
    } else if (line.startsWith('Published Time:')) {
      publishedTime = line.slice(15).trim();
    } else if (line === 'Markdown Content:') {
      contentStartIdx = i + 1;
      break;
    }
  }

  const bodyLines = lines.slice(contentStartIdx);
  const blocks: ServerlessPageBlock[] = [];
  const links: ServerlessPageLink[] = [];
  const seenLinkUrls = new Set<string>();

  const registerLinks = (tokens: ServerlessInlineToken[]) => {
    for (const tok of tokens) {
      if (tok.type === 'link' && tok.label.length >= 2 && !seenLinkUrls.has(tok.url)) {
        seenLinkUrls.add(tok.url);
        if (links.length < 40) {
          links.push({ label: tok.label.slice(0, 90), url: tok.url });
        }
      }
    }
  };

  let inCodeFence = false;
  let codeBuffer: string[] = [];

  for (let i = 0; i < bodyLines.length && blocks.length < 180; i++) {
    const rawLine = bodyLines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      if (inCodeFence) {
        if (codeBuffer.length > 0) {
          blocks.push({ type: 'code', text: codeBuffer.join('\n').slice(0, 3000) });
        }
        codeBuffer = [];
        inCodeFence = false;
      } else {
        inCodeFence = true;
      }
      continue;
    }

    if (inCodeFence) {
      codeBuffer.push(rawLine);
      continue;
    }

    if (!trimmed) continue;
    // Skip pure markdown separator lines or empty-label link markers like [](https://...)
    if (/^[-=*_]{3,}$/.test(trimmed) || /^\[\s*\]\([^)]*\)$/.test(trimmed) || trimmed === '[Skip to content]') continue;

    // Setext headings (Line followed by === or ---)
    const nextTrimmed = (bodyLines[i + 1] || '').trim();
    if (nextTrimmed && /^={3,}$/.test(nextTrimmed) && trimmed.length <= 160) {
      const clean = trimmed.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      if (clean) blocks.push({ type: 'h1', text: clean });
      i++;
      continue;
    }
    if (nextTrimmed && /^-{3,}$/.test(nextTrimmed) && trimmed.length <= 160) {
      const clean = trimmed.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      if (clean) blocks.push({ type: 'h2', text: clean });
      i++;
      continue;
    }

    // Linked image: [![alt](imgUrl)](href)
    const linkedImgMatch = trimmed.match(/^\[!\[([^\]]*)\]\(([^)\s]+)\)\]\(([^)\s]+)\)$/);
    if (linkedImgMatch) {
      const imgSrc = sanitizePublicWebUrl(linkedImgMatch[2], sourceUrl);
      const href = sanitizePublicWebUrl(linkedImgMatch[3], sourceUrl) || undefined;
      if (imgSrc) {
        blocks.push({
          type: 'image',
          src: imgSrc,
          alt: linkedImgMatch[1].replace(/^Image \d+:\s*/i, '').trim() || 'Image',
          href,
        });
      }
      continue;
    }

    // Standalone image: ![alt](imgUrl)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (imgMatch) {
      const imgSrc = sanitizePublicWebUrl(imgMatch[2], sourceUrl);
      if (imgSrc) {
        blocks.push({
          type: 'image',
          src: imgSrc,
          alt: imgMatch[1].replace(/^Image \d+:\s*/i, '').trim() || 'Image',
        });
      }
      continue;
    }

    // ATX headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cleanHeading = headingMatch[2]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`]/g, '')
        .trim();
      if (cleanHeading) {
        blocks.push({
          type: level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3',
          text: cleanHeading,
        });
      }
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteText = trimmed.replace(/^>+\s*/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      if (quoteText) {
        blocks.push({ type: 'blockquote', text: quoteText });
      }
      continue;
    }

    // Bullet / list item
    const listMatch = trimmed.match(/^(?:[-*+]|(?:\d+\.))\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (listMatch) {
      const itemBody = listMatch[1].replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
      if (!itemBody) continue;
      const tokens = tokenizeMarkdownInline(itemBody, sourceUrl);
      const plainText = tokensToPlainText(tokens);
      if (plainText) {
        registerLinks(tokens);
        blocks.push({ type: 'li', tokens, plainText });
      }
      continue;
    }

    // Regular paragraph (strip noisy inline image markdown before tokenizing)
    const cleanedLine = trimmed.replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
    if (!cleanedLine) continue;
    const tokens = tokenizeMarkdownInline(cleanedLine, sourceUrl);
    const plainText = tokensToPlainText(tokens);
    if (!plainText) continue;
    registerLinks(tokens);
    blocks.push({ type: 'p', tokens, plainText });
  }

  let fallbackTitle = fallbackUrl;
  try {
    fallbackTitle = new URL(sourceUrl).hostname.replace(/^www\./, '');
  } catch {}

  return {
    title: title || fallbackTitle,
    url: sourceUrl,
    publishedTime,
    provider: 'jina',
    blocks,
    links,
  };
}

export function formatVideoDuration(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatCompactViews(views?: number): string {
  if (typeof views !== 'number' || !Number.isFinite(views) || views < 0) return '';
  if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B views`;
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1).replace(/\.0$/, '')}K views`;
  return `${views} views`;
}

/**
 * Normalizes Piped API search or trending responses into clean YouTube video cards.
 * Uses YouTube's official `i.ytimg.com` CDN for thumbnails so images stay crisp and reliable.
 */
export function parsePipedVideoItems(payload: unknown, limit = 18): ServerlessYouTubeVideo[] {
  const rawItems = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as any)?.items)
    ? (payload as any).items
    : [];

  const out: ServerlessYouTubeVideo[] = [];
  const seen = new Set<string>();

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const rawUrl = String((item as any).url || '');
    const match = rawUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/) || rawUrl.match(/\/(?:shorts|watch|embed)\/([a-zA-Z0-9_-]{11})/);
    const videoId = match?.[1] || (VIDEO_ID_RE.test(String((item as any).id || '')) ? String((item as any).id) : null);
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const title = String((item as any).title || '').trim();
    if (!title) continue;

    out.push({
      videoId,
      title,
      channel: String((item as any).uploaderName || (item as any).author || 'YouTube').trim(),
      durationText: formatVideoDuration(Number((item as any).duration)),
      viewsText: formatCompactViews(Number((item as any).views)),
      uploadedDate: String((item as any).uploadedDate || '').trim(),
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${videoId}`,
    });
    if (out.length >= limit) break;
  }

  return out;
}

/**
 * Fallback parser that extracts YouTube video links & titles from Jina Reader Markdown
 * of a YouTube search page if Piped mirrors are blocked or offline.
 */
export function extractYouTubeVideosFromMarkdown(markdown: string, limit = 16): ServerlessYouTubeVideo[] {
  const text = String(markdown || '');
  const out: ServerlessYouTubeVideo[] = [];
  const seen = new Set<string>();
  const linkRe = /\[([^\]\n]{4,140})\]\((https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?[^)\s]+|youtube\.com\/shorts\/[a-zA-Z0-9_-]{11}[^)\s]*|youtu\.be\/[a-zA-Z0-9_-]{11}[^)\s]*))\)/gi;
  let m: RegExpExecArray | null;

  while ((m = linkRe.exec(text)) !== null && out.length < limit) {
    const rawTitle = m[1].replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    const videoId = extractYouTubeVideoId(m[2]);
    if (!videoId || seen.has(videoId)) continue;
    if (!rawTitle || /^https?:\/\//i.test(rawTitle) || /^\d+:\d+$/.test(rawTitle)) continue;
    seen.add(videoId);
    out.push({
      videoId,
      title: rawTitle,
      channel: 'YouTube',
      durationText: '',
      viewsText: '',
      uploadedDate: '',
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${videoId}`,
    });
  }

  return out;
}

export const CURATED_SERVERLESS_YOUTUBE_VIDEOS: ServerlessYouTubeVideo[] = [
  {
    videoId: 'jfKfPfyJRdk',
    title: 'lofi hip hop radio — beats to relax/study to',
    channel: 'Lofi Girl',
    durationText: 'LIVE',
    viewsText: 'Live Radio',
    uploadedDate: 'Live',
    thumbnailUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
  },
  {
    videoId: 'LXb3EKWsInQ',
    title: 'COSTA RICA IN 4K 60fps HDR (Ultra HD)',
    channel: 'Jacob + Katie Schwarz',
    durationText: '5:14',
    viewsText: '170M views',
    uploadedDate: '4K HDR',
    thumbnailUrl: 'https://i.ytimg.com/vi/LXb3EKWsInQ/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=LXb3EKWsInQ',
  },
  {
    videoId: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K — Official Blender Open Movie',
    channel: 'Blender',
    durationText: '10:35',
    viewsText: '19M views',
    uploadedDate: 'Open Movie',
    thumbnailUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  },
  {
    videoId: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video)',
    channel: 'Rick Astley',
    durationText: '3:33',
    viewsText: '1.6B views',
    uploadedDate: 'Music',
    thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  {
    videoId: 'M7lc1UVf-VE',
    title: 'YouTube Developers Live — Embedded Player Showcase',
    channel: 'Google for Developers',
    durationText: '22:16',
    viewsText: '4.2M views',
    uploadedDate: 'Tech',
    thumbnailUrl: 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
  },
  {
    videoId: '5qap5aO4i9A',
    title: 'lofi hip hop radio — classic study session mix',
    channel: 'Lofi Girl',
    durationText: 'Mix',
    viewsText: 'Study Beats',
    uploadedDate: 'Music',
    thumbnailUrl: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
  },
];

const PIPED_CORS_ENDPOINTS = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
];

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function canUseSameOriginStealthReader(hostname?: string): boolean {
  if (hostname !== undefined) {
    return !isStaticHostingHostname(hostname);
  }
  if (typeof window === 'undefined') return false;
  if (isExplicitStaticModeQuery()) return false;
  return !isStaticHostingHostname();
}

export function mapServerReaderPayloadToWebPage(
  data: any,
  safeUrl: string
): ServerlessWebPage | null {
  if (!data || typeof data !== 'object' || !Array.isArray(data.blocks)) return null;
  const blocks: ServerlessPageBlock[] = [];
  for (const rawBlock of data.blocks) {
    const text = String(rawBlock?.text || '').trim();
    if (!text) continue;
    if (rawBlock.type === 'h1') {
      blocks.push({ type: 'h1', text });
    } else if (rawBlock.type === 'h2') {
      blocks.push({ type: 'h2', text });
    } else if (rawBlock.type === 'li') {
      blocks.push({
        type: 'li',
        tokens: [{ type: 'text', text }],
        plainText: text,
      });
    } else {
      blocks.push({
        type: 'p',
        tokens: [{ type: 'text', text }],
        plainText: text,
      });
    }
  }
  if (blocks.length === 0) return null;

  const links: ServerlessPageLink[] = [];
  const seen = new Set<string>();
  if (Array.isArray(data.links)) {
    for (const lnk of data.links) {
      const validUrl = sanitizePublicWebUrl(String(lnk?.url || ''), safeUrl);
      const label = String(lnk?.label || '').trim();
      if (!validUrl || !label || seen.has(validUrl)) continue;
      seen.add(validUrl);
      links.push({ label: label.slice(0, 120), url: validUrl });
      if (links.length >= 24) break;
    }
  }

  let fallbackTitle = safeUrl;
  try {
    fallbackTitle = new URL(safeUrl).hostname.replace(/^www\./, '');
  } catch {}

  return {
    title: String(data.title || '').trim() || fallbackTitle,
    url: sanitizePublicWebUrl(String(data.url || '')) || safeUrl,
    publishedTime: String(data.description || '').trim() || 'Live Reader View',
    provider: 'server',
    blocks,
    links,
  };
}

/**
 * Fetches live YouTube trending or search videos.
 * Tier 0 (on same-origin Node hosts): uses same-origin stealth `/s/vsearch` so school
 * filters blocking Piped/YouTube/Jina never break YouTube search in Direct Mode.
 * Tier 1/2 (static hosts): uses CORS-enabled Piped mirrors -> Jina Reader -> curated embeds.
 */
export async function fetchServerlessYouTubeVideos(
  query?: string,
  limit = 16
): Promise<{ videos: ServerlessYouTubeVideo[]; source: 'live' | 'fallback' }> {
  const cleanQuery = String(query || '').trim();

  // Tier 0: Same-origin stealth video search (works on school computers even when external APIs are blocked)
  if (canUseSameOriginStealthReader()) {
    try {
      const qParam = cleanQuery || 'trending videos';
      const endpoint = resolveStealthBackendUrl(
        `/api/yt-search?q=${encodeURIComponent(qParam)}`,
        ''
      );
      const res = await fetchWithTimeout(endpoint, 4500);
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data?.videos)
          ? data.videos
          : Array.isArray(data?.results)
          ? data.results
          : [];
        const videos: ServerlessYouTubeVideo[] = [];
        const seen = new Set<string>();
        for (const item of rawList) {
          const videoId = String(item?.videoId || item?.id || '').trim();
          if (!VIDEO_ID_RE.test(videoId) || seen.has(videoId)) continue;
          seen.add(videoId);
          const rawThumb =
            sanitizePublicWebUrl(String(item?.thumbnail || item?.thumbnailUrl || '')) ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          videos.push({
            videoId,
            title: String(item?.title || `YouTube Video (${videoId})`).trim(),
            channel: String(item?.channel || item?.author || 'YouTube').trim(),
            durationText: String(item?.duration || item?.durationText || '').trim(),
            viewsText: String(item?.views || item?.viewsText || '').trim(),
            uploadedDate: String(item?.publishedTime || item?.uploadedDate || '').trim(),
            thumbnailUrl: encodeStealthProxyUrl(rawThumb),
            url: `https://www.youtube.com/watch?v=${videoId}`,
          });
          if (videos.length >= limit) break;
        }
        if (videos.length > 0) {
          return { videos, source: 'live' };
        }
      }
    } catch {
      // fall through to public mirrors
    }
  }

  for (const base of PIPED_CORS_ENDPOINTS) {
    try {
      const endpoint = cleanQuery
        ? `${base}/search?q=${encodeURIComponent(cleanQuery)}&filter=videos`
        : `${base}/trending?region=US`;
      const res = await fetchWithTimeout(endpoint, 4000);
      if (res.ok) {
        const data = await res.json();
        const videos = parsePipedVideoItems(data, limit);
        if (videos.length > 0) {
          return { videos, source: 'live' };
        }
      }
    } catch {
      // try next mirror
    }
  }

  // Secondary live fallback: extract real YouTube search videos via Jina Reader
  try {
    const ytSearchUrl = cleanQuery
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`
      : 'https://www.youtube.com/results?search_query=trending+videos+2026';
    const res = await fetchWithTimeout(`https://r.jina.ai/${ytSearchUrl}`, 5000);
    if (res.ok) {
      const md = await res.text();
      const videos = extractYouTubeVideosFromMarkdown(md, limit);
      if (videos.length > 0) {
        return { videos, source: 'live' };
      }
    }
  } catch {
    // fall through to curated starter list
  }

  const lower = cleanQuery.toLowerCase();
  const filtered = lower
    ? CURATED_SERVERLESS_YOUTUBE_VIDEOS.filter(
        (v) => v.title.toLowerCase().includes(lower) || v.channel.toLowerCase().includes(lower)
      )
    : CURATED_SERVERLESS_YOUTUBE_VIDEOS;

  return {
    videos: filtered.length > 0 ? filtered : CURATED_SERVERLESS_YOUTUBE_VIDEOS,
    source: 'fallback',
  };
}

/**
 * Fetches live search suggestions via Wikipedia's CORS-enabled OpenSearch API
 * when no Node proxy server is connected.
 */
export async function fetchServerlessSuggestions(query: string): Promise<string[]> {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  try {
    const res = await fetchWithTimeout(
      `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
        q
      )}&limit=6&namespace=0&format=json&origin=*`,
      4000
    );
    if (!res.ok) return [];
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[1])) {
      return data[1].slice(0, 6).map((item: unknown) => String(item));
    }
  } catch {
    // ignore
  }
  return [];
}

/**
 * Fetches live Hacker News stories via Algolia's CORS-enabled HN API.
 */
export async function fetchServerlessHackerNews(
  feed: 'top' | 'new' | 'ask' | 'show',
  query?: string
): Promise<ServerlessHNStory[]> {
  const q = String(query || '').trim();
  let endpoint = 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=25';
  if (q) {
    endpoint = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=25`;
  } else if (feed === 'new') {
    endpoint = 'https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=25';
  } else if (feed === 'ask') {
    endpoint = 'https://hn.algolia.com/api/v1/search?tags=ask_hn&hitsPerPage=25';
  } else if (feed === 'show') {
    endpoint = 'https://hn.algolia.com/api/v1/search?tags=show_hn&hitsPerPage=25';
  }

  const res = await fetchWithTimeout(endpoint, 7000);
  if (!res.ok) throw new Error(`Hacker News API HTTP ${res.status}`);
  const data = await res.json();
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  return hits
    .filter((h: any) => h?.title)
    .map((h: any) => {
      const id = String(h.objectID || '');
      const rawUrl = sanitizePublicWebUrl(String(h.url || '')) || `https://news.ycombinator.com/item?id=${id}`;
      let displayHost = 'news.ycombinator.com';
      try {
        displayHost = new URL(rawUrl).hostname.replace(/^www\./, '');
      } catch {}
      return {
        id,
        title: String(h.title),
        url: rawUrl,
        displayHost,
        author: String(h.author || 'hn'),
        points: Number(h.points) || 0,
        numComments: Number(h.num_comments) || 0,
        createdAt: h.created_at ? new Date(h.created_at).toLocaleDateString() : '',
        storyText: typeof h.story_text === 'string' ? h.story_text.replace(/<[^>]+>/g, ' ').trim() : undefined,
      };
    });
}

export async function fetchServerlessHNComments(storyId: string): Promise<ServerlessHNComment[]> {
  const cleanId = String(storyId || '').replace(/[^0-9]/g, '');
  if (!cleanId) return [];
  const res = await fetchWithTimeout(`https://hn.algolia.com/api/v1/items/${cleanId}`, 7000);
  if (!res.ok) return [];
  const data = await res.json();
  const children = Array.isArray(data?.children) ? data.children : [];
  return children
    .filter((c: any) => c?.text && c?.author)
    .slice(0, 15)
    .map((c: any) => ({
      id: String(c.id || Math.random()),
      author: String(c.author),
      text: String(c.text)
        .replace(/<p>/gi, '\n\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#x27;|&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .trim(),
      createdAt: c.created_at ? new Date(c.created_at).toLocaleDateString() : '',
    }));
}

const GENERIC_PATH_SEGMENTS = new Set([
  'index',
  'index.html',
  'index.htm',
  'home',
  'main',
  'en',
  'us',
  'en-us',
  'www',
  'app',
  'page',
  'pages',
  'article',
  'articles',
  'wiki',
  'watch',
]);

/**
 * Extracts a clean human-readable topic query from a public URL's domain and path
 * so Direct Mode can fetch a Wikipedia overview when direct page extraction is blocked.
 */
export function extractTopicFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const hostParts = parsed.hostname
      .toLowerCase()
      .replace(/^www\.|^m\.|^mobile\./, '')
      .split('.')
      .filter(Boolean);
    const domainCore =
      hostParts.length >= 2 ? hostParts[hostParts.length - 2] : hostParts[0] || '';

    const pathSegments = parsed.pathname
      .split('/')
      .map((s) => {
        try {
          return decodeURIComponent(s);
        } catch {
          return s;
        }
      })
      .map((s) => s.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_+]+/g, ' ').trim())
      .filter(
        (s) =>
          s.length >= 2 &&
          !/^\d+$/.test(s) &&
          !GENERIC_PATH_SEGMENTS.has(s.toLowerCase())
      )
      .slice(0, 2);

    const combined = [domainCore.replace(/[-_]+/g, ' '), ...pathSegments]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    return combined.slice(0, 80);
  } catch {
    return '';
  }
}

async function fetchWikipediaFallbackForUrl(
  safeUrl: string,
  waybackUrl?: string
): Promise<ServerlessWebPage | null> {
  const topic = extractTopicFromUrl(safeUrl);
  if (!topic) return null;

  let host = safeUrl;
  try {
    host = new URL(safeUrl).hostname.replace(/^www\./, '');
  } catch {}

  try {
    const searchRes = await fetchWithTimeout(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        topic
      )}&srlimit=5&utf8=1&format=json&origin=*`,
      4500
    );
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const hits = Array.isArray(searchData?.query?.search) ? searchData.query.search : [];
    if (hits.length === 0) return null;

    const topTitle = String(hits[0]?.title || '').trim();
    if (!topTitle) return null;

    let extract = '';
    let description = '';
    let articleUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle.replace(/ /g, '_'))}`;
    let thumbnailSrc: string | null = null;

    try {
      const summaryRes = await fetchWithTimeout(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          topTitle.replace(/ /g, '_')
        )}`,
        4500
      );
      if (summaryRes.ok) {
        const summary = await summaryRes.json();
        if (typeof summary?.extract === 'string') extract = summary.extract.trim();
        if (typeof summary?.description === 'string') description = summary.description.trim();
        if (typeof summary?.content_urls?.desktop?.page === 'string') {
          const validArticleUrl = sanitizePublicWebUrl(summary.content_urls.desktop.page);
          if (validArticleUrl) articleUrl = validArticleUrl;
        }
        if (typeof summary?.thumbnail?.source === 'string') {
          thumbnailSrc = sanitizePublicWebUrl(summary.thumbnail.source);
        }
      }
    } catch {
      // fall back to search snippet below
    }

    const blocks: ServerlessPageBlock[] = [];
    blocks.push({
      type: 'p',
      tokens: [
        {
          type: 'text',
          text: `${host} restricted direct web extraction on this network. Showing a live overview from Wikipedia for `,
        },
        { type: 'strong', text: topTitle },
        { type: 'text', text: description ? ` (${description}).` : '.' },
      ],
      plainText: `${host} restricted direct web extraction. Showing a live overview from Wikipedia for ${topTitle}.`,
    });

    if (thumbnailSrc) {
      blocks.push({
        type: 'image',
        src: thumbnailSrc,
        alt: topTitle,
        href: articleUrl,
      });
    }

    if (extract) {
      blocks.push({ type: 'h2', text: `About ${topTitle}` });
      for (const para of extract.split(/\n+/).filter((p) => p.trim())) {
        blocks.push({
          type: 'p',
          tokens: [{ type: 'text', text: para.trim() }],
          plainText: para.trim(),
        });
      }
    } else if (hits[0]?.snippet) {
      const cleanSnippet = String(hits[0].snippet).replace(/<[^>]+>/g, '').trim();
      if (cleanSnippet) {
        blocks.push({
          type: 'p',
          tokens: [{ type: 'text', text: `${cleanSnippet}…` }],
          plainText: `${cleanSnippet}…`,
        });
      }
    }

    const links: ServerlessPageLink[] = [
      { label: `Open ${host} directly`, url: safeUrl },
      { label: `Read "${topTitle}" on Wikipedia`, url: articleUrl },
    ];

    if (hits.length > 1) {
      blocks.push({ type: 'h3', text: 'Related Articles' });
      for (const hit of hits.slice(1, 5)) {
        const hitTitle = String(hit?.title || '').trim();
        if (!hitTitle) continue;
        const hitUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(
          hitTitle.replace(/ /g, '_')
        )}`;
        const snippet = String(hit?.snippet || '').replace(/<[^>]+>/g, '').trim();
        links.push({ label: hitTitle, url: hitUrl });
        blocks.push({
          type: 'li',
          tokens: [
            { type: 'link', label: hitTitle, url: hitUrl },
            ...(snippet ? [{ type: 'text' as const, text: ` — ${snippet}…` }] : []),
          ],
          plainText: snippet ? `${hitTitle} — ${snippet}…` : hitTitle,
        });
      }
    }

    return {
      title: `${topTitle} — ${host}`,
      url: safeUrl,
      publishedTime: 'Wikipedia Live Overview (Direct Mode)',
      provider: 'wikipedia',
      blocks,
      links,
      waybackUrl,
    };
  } catch {
    return null;
  }
}

async function fetchAlgoliaFallbackForUrl(
  safeUrl: string,
  waybackUrl?: string
): Promise<ServerlessWebPage | null> {
  const topic = extractTopicFromUrl(safeUrl);
  if (!topic) return null;

  let host = safeUrl;
  try {
    host = new URL(safeUrl).hostname.replace(/^www\./, '');
  } catch {}

  try {
    const res = await fetchWithTimeout(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(topic)}&tags=story&hitsPerPage=6`,
      3500
    );
    if (!res.ok) return null;
    const data = await res.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    const validHits = hits.filter((h: any) => h?.title);
    if (validHits.length === 0) return null;

    const blocks: ServerlessPageBlock[] = [
      {
        type: 'p',
        tokens: [
          {
            type: 'text',
            text: `${host} could not be fetched directly on this network. Showing related live web discussions and links for `,
          },
          { type: 'strong', text: topic },
          { type: 'text', text: '.' },
        ],
        plainText: `${host} could not be fetched directly. Showing related live discussions for ${topic}.`,
      },
      { type: 'h2', text: `Related Web Results for ${host}` },
    ];

    const links: ServerlessPageLink[] = [{ label: `Open ${host} directly`, url: safeUrl }];

    for (const h of validHits.slice(0, 6)) {
      const title = String(h.title || '').trim();
      const targetUrl =
        sanitizePublicWebUrl(String(h.url || '')) ||
        `https://news.ycombinator.com/item?id=${encodeURIComponent(String(h.objectID || ''))}`;
      if (!title || !targetUrl) continue;
      links.push({ label: title.slice(0, 110), url: targetUrl });
      blocks.push({
        type: 'li',
        tokens: [
          { type: 'link', label: title, url: targetUrl },
          ...(h.points ? [{ type: 'text' as const, text: ` (${h.points} points)` }] : []),
        ],
        plainText: title,
      });
    }

    return {
      title: `${host} — Related Web Results`,
      url: safeUrl,
      publishedTime: 'Live Web Index (Direct Mode)',
      provider: 'fallback',
      blocks,
      links,
      waybackUrl,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches any public webpage in Direct / Serverless Mode:
 * - Tier 0 (same-origin Node hosts like Cloud Run/localhost/Render): uses same-origin
 *   stealth `/s/read` FIRST so school filters blocking `r.jina.ai` and `archive.org`
 *   never produce blank or empty pages.
 * - Tier 1 (static hosts): Jina Reader (4.5s timeout) -> Wikipedia live overview ->
 *   HN Algolia web index -> Wayback Machine snapshot.
 */
export async function fetchServerlessWebPage(rawUrl: string): Promise<ServerlessWebPage> {
  const safeUrl = sanitizePublicWebUrl(rawUrl);
  if (!safeUrl) {
    return {
      title: rawUrl,
      url: rawUrl,
      provider: 'fallback',
      blocks: [
        {
          type: 'p',
          tokens: [{ type: 'text', text: 'Only public http:// and https:// URLs can be loaded in Direct Mode.' }],
          plainText: 'Only public http:// and https:// URLs can be loaded in Direct Mode.',
        },
      ],
      links: [],
    };
  }

  // Tier 0: Same-origin stealth reader (never blocked by school filters when the app itself loads)
  if (canUseSameOriginStealthReader()) {
    try {
      const readerUrl = resolveStealthBackendUrl(
        `/api/reader?url=${encodeURIComponent(safeUrl)}`,
        ''
      );
      const res = await fetchWithTimeout(readerUrl, 5000);
      if (res.ok) {
        const data = await res.json();
        const mapped = mapServerReaderPayloadToWebPage(data, safeUrl);
        if (mapped) {
          return mapped;
        }
      }
    } catch {
      // fall through to client-side extractors
    }
  }

  let waybackUrl: string | undefined;
  const waybackPromise = fetchWithTimeout(
    `https://archive.org/wayback/available?url=${encodeURIComponent(safeUrl)}`,
    3500
  )
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const candidate = d?.archived_snapshots?.closest?.available ? String(d.archived_snapshots.closest.url || '') : '';
      return candidate ? candidate.replace(/^http:\/\//i, 'https://') : undefined;
    })
    .catch(() => undefined);

  try {
    const jinaRes = await fetchWithTimeout(`https://r.jina.ai/${safeUrl}`, 4500);
    if (jinaRes.ok) {
      const mdText = await jinaRes.text();
      if (mdText && mdText.trim().length > 40) {
        const parsed = parseJinaReaderMarkdown(mdText, safeUrl);
        if (parsed.blocks.length > 0) {
          waybackUrl = await waybackPromise;
          return { ...parsed, waybackUrl };
        }
      }
    }
  } catch {
    // fall through to Wikipedia / Algolia / Wayback fallback
  }

  waybackUrl = await waybackPromise;

  const wikiFallback = await fetchWikipediaFallbackForUrl(safeUrl, waybackUrl);
  if (wikiFallback) {
    return wikiFallback;
  }

  const algoliaFallback = await fetchAlgoliaFallbackForUrl(safeUrl, waybackUrl);
  if (algoliaFallback) {
    return algoliaFallback;
  }

  let host = safeUrl;
  try {
    host = new URL(safeUrl).hostname.replace(/^www\./, '');
  } catch {}

  return {
    title: host,
    url: safeUrl,
    provider: waybackUrl ? 'wayback' : 'fallback',
    waybackUrl,
    blocks: [
      {
        type: 'p',
        tokens: [
          {
            type: 'text',
            text: waybackUrl
              ? `${host} could not be extracted directly on this network, but a live Wayback Machine snapshot is available below.`
              : `${host} could not be loaded inside this embedded frame on this network. Switch back to Proxy Mode, open it in a new browser tab, or search about ${host} using the built-in search.`,
          },
        ],
        plainText: `${host} could not be loaded directly in Direct Mode.`,
      },
    ],
    links: [{ label: `Open ${host} directly`, url: safeUrl }],
  };
}
