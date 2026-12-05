export const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export interface YouTubeShortItem {
  videoId: string;
  title: string;
  views: string;
  thumbnail: string;
}

export interface ReelViewportRect {
  top: number;
  bottom: number;
  height: number;
  isActive?: boolean;
}

export function isValidYouTubeVideoId(videoId: unknown): videoId is string {
  return typeof videoId === 'string' && YOUTUBE_VIDEO_ID_RE.test(videoId.trim());
}

export function isYouTubeHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  return clean === 'youtube.com' || clean.endsWith('.youtube.com');
}

/**
 * Returns true when the URL targets bare YouTube Shorts (`/shorts` or `/shorts/`)
 * without an 11-character videoId.
 */
export function isBareYouTubeShortsUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (!isYouTubeHostname(parsed.hostname)) return false;
    return /^\/shorts\/?$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function extractShortVideoIdFromLockup(lockup: unknown): string {
  if (!lockup || typeof lockup !== 'object') return '';
  const lv = lockup as Record<string, any>;
  const fromEndpoint = lv?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId;
  if (isValidYouTubeVideoId(fromEndpoint)) return fromEndpoint.trim();

  const urlPath = lv?.onTap?.innertubeCommand?.commandMetadata?.webCommandMetadata?.url;
  if (typeof urlPath === 'string') {
    const match = urlPath.match(/\/shorts\/([a-zA-Z0-9_-]{11})(?:[/?#]|$)/);
    if (match && isValidYouTubeVideoId(match[1])) return match[1];
  }

  const entityId = lv?.entityId;
  if (typeof entityId === 'string') {
    const m = entityId.match(/shorts-lockup-(?:item-)?([a-zA-Z0-9_-]{11})$/);
    if (m && isValidYouTubeVideoId(m[1])) return m[1];
  }
  return '';
}

export function extractShortsQueueFromLockups(lockups: unknown[], limit = 24): YouTubeShortItem[] {
  if (!Array.isArray(lockups) || limit <= 0) return [];
  const seen = new Set<string>();
  const out: YouTubeShortItem[] = [];

  for (const raw of lockups) {
    if (out.length >= limit) break;
    const videoId = extractShortVideoIdFromLockup(raw);
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const lv = raw as Record<string, any>;
    const rawTitle =
      lv?.overlayMetadata?.primaryText?.content ||
      lv?.accessibilityText ||
      `YouTube Short (${videoId})`;
    const rawViews = lv?.overlayMetadata?.secondaryText?.content || '';
    const thumbSources = lv?.thumbnail?.sources;
    const rawThumb =
      (Array.isArray(thumbSources) && typeof thumbSources[0]?.url === 'string' && thumbSources[0].url) ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    out.push({
      videoId,
      title: String(rawTitle).trim().slice(0, 140),
      views: String(rawViews).trim().slice(0, 64),
      thumbnail: rawThumb,
    });
  }
  return out;
}

export function buildYouTubeShortsRedirectProxyPath(videoId: string): string | null {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!isValidYouTubeVideoId(clean)) return null;
  return `/proxy/https/www.youtube.com/shorts/${clean}`;
}

export function extractYouTubeShortIdFromUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!isYouTubeHostname(parsed.hostname)) return null;
    const match = parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})(?:\/|$)/i);
    if (!match) return null;
    return isValidYouTubeVideoId(match[1]) ? match[1] : null;
  } catch {
    return null;
  }
}

export function escapeHtmlText(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeSerializeJsonForInlineScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildYouTubeShortsEmbedUrl(
  videoId: string,
  options?: {
    origin?: string;
    muted?: boolean;
    useNoCookieProxy?: boolean;
    nestedCrossOrigin?: boolean;
  }
): string | null {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!isValidYouTubeVideoId(clean)) return null;
  const encodedId = encodeURIComponent(clean);
  const base = options?.useNoCookieProxy
    ? `/proxy/https/www.youtube-nocookie.com/embed/${encodedId}`
    : `https://www.youtube.com/embed/${encodedId}`;
  const params = [
    'autoplay=1',
    'controls=1',
    'rel=0',
    'playsinline=1',
    'fs=1',
    'modestbranding=1',
  ];
  if (!options?.nestedCrossOrigin && options?.origin && /^https?:\/\/[^/\s]+$/i.test(options.origin)) {
    params.push('enablejsapi=1');
    params.push(`origin=${encodeURIComponent(options.origin)}`);
  }
  if (options?.muted) {
    params.push('mute=1');
  }
  return `${base}?${params.join('&')}`;
}

/**
 * Picks the next or previous Short ID from a deduplicated queue.
 * Never returns the same ID unless the queue has <= 1 distinct valid entry.
 */
export function pickNextShortVideoId(
  queue: string[],
  currentId: string,
  direction: 'next' | 'prev'
): string | null {
  const validQueue: string[] = [];
  const seen = new Set<string>();
  for (const id of queue) {
    const clean = typeof id === 'string' ? id.trim() : '';
    if (!isValidYouTubeVideoId(clean) || seen.has(clean)) continue;
    seen.add(clean);
    validQueue.push(clean);
  }
  if (validQueue.length === 0) return null;

  const cleanCurrent = typeof currentId === 'string' ? currentId.trim() : '';
  const idx = validQueue.indexOf(cleanCurrent);
  if (idx === -1) {
    return direction === 'next' ? validQueue[0] : validQueue[validQueue.length - 1];
  }
  if (validQueue.length === 1) return null;
  const nextIdx =
    direction === 'next'
      ? (idx + 1) % validQueue.length
      : (idx - 1 + validQueue.length) % validQueue.length;
  return validQueue[nextIdx];
}

/**
 * Chooses the reel renderer index with the largest vertical overlap inside the viewport,
 * preferring the reel closest to viewport center (and breaking ties with `isActive`).
 */
export function pickMostVisibleReelIndex(
  rects: ReelViewportRect[],
  viewportHeight: number
): number {
  if (!Array.isArray(rects) || rects.length === 0) return -1;
  const vh = viewportHeight > 0 ? viewportHeight : 800;
  const centerY = vh / 2;

  let bestIndex = -1;
  let bestScore = -Infinity;

  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (!r || r.height < 120) continue;
    const visibleTop = Math.max(0, r.top);
    const visibleBottom = Math.min(vh, r.bottom);
    const visibleHeight = Math.max(0, visibleBottom - visibleTop);
    if (visibleHeight <= 0) continue;

    const midY = (r.top + r.bottom) / 2;
    const centerPenalty = Math.abs(midY - centerY) * 0.35;
    const activeBonus = r.isActive ? 24 : 0;
    const score = visibleHeight - centerPenalty + activeBonus;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  return bestIndex;
}

export interface ShortsMountReadinessInput {
  hasReelPlayerContainer: boolean;
  hasOverlayHydrated: boolean;
  hasPlayerError: boolean;
  elapsedSinceLoadMs: number;
  elapsedSinceHostMountedMs: number;
}

/**
 * Prevents mounting the direct embed iframe before YouTube Polymer finishes
 * hydrating `ytd-shorts` / `ytd-reel-video-renderer` / `ytd-reel-player-overlay-renderer`.
 * Mounting too early mutates `#shorts-player` before Polymer boots and suppresses
 * YouTube's real action rail and channel metadata.
 */
export function shouldMountYouTubeShortsPlayer(input: ShortsMountReadinessInput): boolean {
  if (input.hasReelPlayerContainer) {
    if (input.hasOverlayHydrated) {
      return input.elapsedSinceHostMountedMs >= 150;
    }
    return input.elapsedSinceHostMountedMs >= 1200;
  }
  // Safety ceiling only if Polymer failed to hydrate ytd-reel-video-renderer at all
  return input.elapsedSinceLoadMs >= 12000;
}

export interface ShortsFallbackNavInput {
  nativeDownVisible: boolean;
  hasReelPlayerContainer: boolean;
  elapsedSinceLoadMs: number;
  elapsedSinceHostMountedMs: number;
}

/**
 * Only show fallback floating Up/Down controls if YouTube's native
 * `#navigation-button-down` button failed to appear after Shorts hydrated.
 */
export function shouldShowFallbackShortsNav(input: ShortsFallbackNavInput): boolean {
  if (input.nativeDownVisible) return false;
  if (input.hasReelPlayerContainer) {
    return input.elapsedSinceHostMountedMs >= 2000;
  }
  return input.elapsedSinceLoadMs >= 6000;
}

/**
 * Identifies dead `googlevideo.com/videoplayback` fetches initiated by YouTube's
 * native `#shorts-player` on `/shorts/` pages (whose server-fetched URLs are
 * datacenter-IP-locked and always fail with 403/502 while our direct embed plays).
 * Never matches `/watch` or non-Shorts pages.
 */
export function isShortsVideoPlaybackNoiseRequest(
  targetUrl: string,
  pageContextUrl?: string
): boolean {
  if (!targetUrl || !pageContextUrl) return false;
  try {
    const target = new URL(targetUrl);
    const host = target.hostname.toLowerCase();
    if (host !== 'googlevideo.com' && !host.endsWith('.googlevideo.com')) {
      return false;
    }
    if (!target.pathname.startsWith('/videoplayback')) {
      return false;
    }
    const ctx = new URL(pageContextUrl);
    if (!isYouTubeHostname(ctx.hostname)) return false;
    return /^\/shorts(?:\/|$)/i.test(ctx.pathname);
  } catch {
    return false;
  }
}

/**
 * Detects YouTube's internal closure-compiler `/Md=...` probe paths whether requested
 * at root (`/Md=1/m=...`) or relative to a sub-route (`/shorts/Md=1/m=...`).
 */
export function isYouTubeNoiseModulePath(pathname: string): boolean {
  const path = String(pathname || '');
  return /(?:^|\/)Md=/.test(path);
}

/**
 * Builds the real official YouTube embed player URL (`https://www.youtube.com/embed/<id>`)
 * with clean playback parameters and optional JS API origin when same-origin top-framed.
 */
export function buildYouTubeDirectEmbedUrl(
  videoId: string,
  options?: { enableJsApi?: boolean; origin?: string; muted?: boolean }
): string | null {
  const clean = String(videoId || '').trim();
  if (!isValidYouTubeVideoId(clean)) return null;
  const params = new URLSearchParams({
    autoplay: '1',
    controls: '1',
    rel: '0',
    playsinline: '1',
    fs: '1',
    modestbranding: '1',
  });
  if (options?.enableJsApi && options?.origin) {
    params.set('enablejsapi', '1');
    params.set('origin', options.origin);
  }
  if (options?.muted) {
    params.set('mute', '1');
  }
  return `https://www.youtube.com/embed/${encodeURIComponent(clean)}?${params.toString()}`;
}

/**
 * Distinguishes silent background Google auth/session probe URLs (which can safely
 * return an empty stub inside a proxy frame) from interactive Google/YouTube
 * Sign-In navigations (which often include `passive=true` alongside `ec=` or
 * `action_handle_signin=true` and must be forwarded upstream so users can sign in).
 */
export function isPassiveGoogleAuthProbeUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    if (host === 'accounts.youtube.com' && path.startsWith('/accounts/CheckConnection')) {
      return true;
    }

    if (host === 'accounts.google.com') {
      if (
        path.startsWith('/_/bscframe') ||
        path.startsWith('/gsi/status') ||
        path.startsWith('/gsi/log')
      ) {
        return true;
      }

      if (path.startsWith('/ServiceLogin') && parsed.searchParams.get('passive') === 'true') {
        const continueParam = (parsed.searchParams.get('continue') || '').toLowerCase();
        if (
          continueParam.includes('feature=passive') ||
          continueParam.includes('passive_login') ||
          continueParam.includes('checkconnection')
        ) {
          return true;
        }
        if (
          parsed.searchParams.has('ec') ||
          continueParam.includes('action_handle_signin=true')
        ) {
          return false;
        }
        return continueParam.trim().length === 0;
      }
    }

    return false;
  } catch {
    return false;
  }
}

