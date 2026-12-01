/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface YouTubeHomeInjectionResult {
  injected: boolean;
  itemCount: number;
  data: any;
}

export interface YouTubeHomeCategorySpec {
  slug: string;
  label: string;
  query: string;
}

export const YOUTUBE_HOME_CATEGORIES: YouTubeHomeCategorySpec[] = [
  { slug: 'all', label: 'All', query: '' },
  { slug: 'music', label: 'Music', query: 'official music video new hits 4k' },
  { slug: 'gaming', label: 'Gaming', query: 'gaming gameplay highlights walkthrough' },
  { slug: 'live', label: 'Live', query: 'live music news nature stream cam' },
  { slug: 'news', label: 'News', query: 'world news science breaking report today' },
  { slug: 'tech', label: 'Technology', query: 'technology gadgets hardware review' },
  { slug: 'cooking', label: 'Cooking', query: 'cooking recipe chef street food 4k' },
  { slug: 'sports', label: 'Sports', query: 'sports highlights championship goals' },
  { slug: 'podcasts', label: 'Podcasts', query: 'video podcast interview conversation' },
  { slug: 'recent', label: 'Recently uploaded', query: '4k documentary cinematography science' },
];

export const YOUTUBE_HOME_INFINITE_QUERY_POOL: string[] = [
  'trending music hits official video 4k',
  'gaming highlights walkthrough gameplay 2025',
  'technology gadgets review science explained',
  'cooking street food travel documentary 4k',
  'sports highlights extreme action nature',
  'comedy animation blender short film',
  'coding programming web development tutorial',
  'automotive supercars cinema camera filmmaking',
  'space documentary universe astronomy 4k',
  'lofi hip hop live jazz acoustic session',
  'minecraft speedrun survival build tour',
  'nba nfl football top plays highlights',
  'science physics engineering experiment',
  'pc building hardware benchmark gaming setup',
  'street food japan italy mexico travel vlog',
  'movie trailers official 4k cinema',
  'acoustic guitar piano cover live performance',
  'wildlife ocean nature documentary 4k hdr',
  'architecture modern home design tour',
  'esports tournament finals clutch moments',
  'retro video games history review',
  'artificial intelligence robotics future tech',
  'skateboarding bmx snowboarding parkour',
  'art drawing digital painting timelapse',
  'history mysteries ancient civilizations documentary',
  'stand up comedy sketches funny moments',
  'music production beat making studio session',
  'aviation fighter jets cockpit landing 4k',
  'formula 1 racing drift track day',
  'diy woodworking electronics maker project',
];

export function getYouTubeExtraQueriesForFeed(slug: string, batchIndex: number): string[] {
  const normalized = String(slug || 'all').toLowerCase().trim() || 'all';
  const safeBatch = Math.max(0, Math.floor(batchIndex));
  if (normalized === 'all') {
    const start = (safeBatch * 4) % YOUTUBE_HOME_INFINITE_QUERY_POOL.length;
    const out: string[] = [];
    for (let i = 0; i < 4; i++) {
      out.push(YOUTUBE_HOME_INFINITE_QUERY_POOL[(start + i) % YOUTUBE_HOME_INFINITE_QUERY_POOL.length]);
    }
    return out;
  }
  const cat = YOUTUBE_HOME_CATEGORIES.find((c) => c.slug === normalized);
  const base = cat?.query || `${normalized} videos`;
  const modifiers = [
    'best moments 2025',
    'top videos hd',
    'highlights compilation',
    'new uploads 4k',
    'full episode live',
    'official showcase',
    'deep dive documentary',
    'trending worldwide',
  ];
  const m1 = modifiers[(safeBatch * 2) % modifiers.length];
  const m2 = modifiers[(safeBatch * 2 + 1) % modifiers.length];
  return [`${base} ${m1}`, `${base} ${m2}`];
}

export interface YouTubeHomeInjectionOptions {
  limit?: number;
  continuationToken?: string;
  hasMore?: boolean;
  selectedCategorySlug?: string;
  shortsLockups?: any[];
  shortsInsertAfterIndex?: number;
  targetId?: string;
}

function cleanWatchUrlString(rawUrl: string, videoId: string): string {
  if (!rawUrl || !videoId) return `/watch?v=${videoId}`;
  if (rawUrl.includes('/shorts/')) return `/shorts/${videoId}`;
  return `/watch?v=${videoId}`;
}

function sanitizeWatchEndpoint(ep: any, videoId: string): any {
  if (!ep || typeof ep !== 'object') return ep;
  const cleaned: any = { ...ep };
  if (ep.commandMetadata?.webCommandMetadata) {
    cleaned.commandMetadata = {
      ...ep.commandMetadata,
      webCommandMetadata: {
        ...ep.commandMetadata.webCommandMetadata,
        url: cleanWatchUrlString(String(ep.commandMetadata.webCommandMetadata.url || ''), videoId),
      },
    };
  }
  if (ep.watchEndpoint && typeof ep.watchEndpoint === 'object') {
    cleaned.watchEndpoint = {
      videoId,
    };
  }
  return cleaned;
}

/**
 * Strips search-only shopping/commission/media badges & mix-playlist params from a `videoRenderer`
 * so Home grid cards look and behave identically to real YouTube Home feed cards.
 */
export function sanitizeVideoRendererForHome(vr: any): any {
  if (!vr || typeof vr !== 'object') return vr;
  const vid = String(vr.videoId || '');
  if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) return vr;

  const clone: any = JSON.parse(JSON.stringify(vr));

  delete clone.expandableMetadata;
  delete clone.detailedMetadataSnippets;
  delete clone.searchVideoResultEntityKey;

  if (Array.isArray(clone.badges)) {
    const liveOnly = clone.badges.filter((b: any) => {
      const style = String(b?.metadataBadgeRenderer?.style || '');
      const label = String(b?.metadataBadgeRenderer?.label || '').trim().toUpperCase();
      return style.includes('LIVE') || label === 'LIVE';
    });
    if (liveOnly.length > 0) {
      clone.badges = liveOnly;
    } else {
      delete clone.badges;
    }
  }

  if (clone.navigationEndpoint) {
    clone.navigationEndpoint = sanitizeWatchEndpoint(clone.navigationEndpoint, vid);
  }
  if (clone.inlinePlaybackEndpoint) {
    clone.inlinePlaybackEndpoint = sanitizeWatchEndpoint(clone.inlinePlaybackEndpoint, vid);
  }
  if (Array.isArray(clone.title?.runs)) {
    clone.title.runs = clone.title.runs.map((run: any) =>
      run && typeof run === 'object' && run.navigationEndpoint
        ? { ...run, navigationEndpoint: sanitizeWatchEndpoint(run.navigationEndpoint, vid) }
        : run
    );
  }

  return clone;
}

/**
 * Builds YouTube's native sticky Home category filter chip bar (`feedFilterChipBarRenderer`)
 * wired to `/youtubei/v1/browse` with `LINWIZE_HOME_CHIP_<slug>` continuation tokens.
 */
export function buildYouTubeHomeFilterChipBar(selectedSlug = 'all') {
  const normalizedSelected = String(selectedSlug || 'all').toLowerCase().trim() || 'all';
  return {
    feedFilterChipBarRenderer: {
      contents: YOUTUBE_HOME_CATEGORIES.map((cat) => {
        const isSelected = cat.slug === normalizedSelected;
        return {
          chipCloudChipRenderer: {
            style: { styleType: 'STYLE_HOME_FILTER' },
            text: { simpleText: cat.label },
            navigationEndpoint: {
              commandMetadata: {
                webCommandMetadata: {
                  sendPost: true,
                  apiUrl: '/youtubei/v1/browse',
                },
              },
              continuationCommand: {
                token: `LINWIZE_HOME_CHIP_${cat.slug}`,
                request: 'CONTINUATION_REQUEST_TYPE_BROWSE',
              },
            },
            isSelected,
            targetId: `home-chip-${cat.slug}`,
          },
        };
      }),
      nextButton: {
        buttonRenderer: {
          style: 'STYLE_DEFAULT',
          size: 'SIZE_DEFAULT',
          isDisabled: false,
          icon: { iconType: 'CHEVRON_RIGHT' },
          accessibilityData: {
            accessibilityData: { label: 'Next' },
          },
        },
      },
      previousButton: {
        buttonRenderer: {
          style: 'STYLE_DEFAULT',
          size: 'SIZE_DEFAULT',
          isDisabled: false,
          icon: { iconType: 'CHEVRON_LEFT' },
          accessibilityData: {
            accessibilityData: { label: 'Previous' },
          },
        },
      },
    },
  };
}

/**
 * Extracts real `shortsLockupViewModel` items from YouTube `/results` or browse JSON,
 * returning deduplicated Shorts cards with valid 11-char video IDs.
 */
export function extractShortsLockupsFromInitialData(initialData: any, limit = 12): any[] {
  const results: any[] = [];
  const seen = new Set<string>();

  const extractVidFromLockup = (lockup: any): string => {
    const entityVid = lockup?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId;
    if (typeof entityVid === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(entityVid)) {
      return entityVid;
    }
    const urlStr = String(lockup?.onTap?.innertubeCommand?.commandMetadata?.webCommandMetadata?.url || '');
    const m = urlStr.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
    if (m) return m[1];
    const eid = String(lockup?.entityId || '');
    const em = eid.match(/([a-zA-Z0-9_-]{11})$/);
    return em ? em[1] : '';
  };

  const walk = (node: any) => {
    if (!node || typeof node !== 'object' || results.length >= limit) return;
    if (node.shortsLockupViewModel && typeof node.shortsLockupViewModel === 'object') {
      const lockup = node.shortsLockupViewModel;
      const vid = extractVidFromLockup(lockup);
      if (vid && !seen.has(vid)) {
        seen.add(vid);
        results.push(lockup);
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        if (results.length >= limit) break;
        walk(item);
      }
    } else {
      for (const key of Object.keys(node)) {
        if (results.length >= limit) break;
        walk(node[key]);
      }
    }
  };

  walk(initialData);
  return results;
}

/**
 * Wraps `shortsLockupViewModel` items in a native `richSectionRenderer` -> `richShelfRenderer`
 * so the YouTube Home feed includes the authentic horizontal Shorts shelf between video rows.
 */
export function buildYouTubeHomeShortsShelf(shortsLockups: any[], limit = 10): any | null {
  if (!Array.isArray(shortsLockups) || shortsLockups.length === 0) return null;
  const items = shortsLockups.slice(0, limit).map((lockup) => ({
    richItemRenderer: {
      content: {
        shortsLockupViewModel: lockup,
      },
    },
  }));
  if (items.length === 0) return null;
  return {
    richSectionRenderer: {
      content: {
        richShelfRenderer: {
          title: {
            runs: [{ text: 'Shorts' }],
          },
          icon: {
            iconType: 'TAB_SHORTS',
          },
          contents: items,
          isExpanded: false,
        },
      },
      fullBleed: false,
    },
  };
}

/**
 * Extracts real YouTube `videoRenderer` objects from `ytInitialData` returned by `/results`
 * (filtering out ads/promoted renderers and items missing a valid 11-char `videoId`).
 */
export function extractRawVideoRenderersFromInitialData(
  initialData: any,
  limit = 28
): any[] {
  const results: any[] = [];
  const seen = new Set<string>();

  const pushRenderer = (vr: any) => {
    if (!vr || typeof vr !== 'object') return;
    const vid = String(vr.videoId || '');
    if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) return;
    if (seen.has(vid)) return;
    if (!vr.title || !vr.thumbnail) return;
    seen.add(vid);
    results.push(sanitizeVideoRendererForHome(vr));
  };

  const walk = (node: any) => {
    if (!node || typeof node !== 'object' || results.length >= limit) return;

    // Skip promoted / ad blocks
    if (
      node.promotedSparklesWebRenderer ||
      node.searchPyvRenderer ||
      node.adSlotRenderer
    ) {
      return;
    }

    if (node.videoRenderer && typeof node.videoRenderer === 'object') {
      pushRenderer(node.videoRenderer);
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node) {
        if (results.length >= limit) break;
        walk(item);
      }
    } else {
      for (const key of Object.keys(node)) {
        if (results.length >= limit) break;
        walk(node[key]);
      }
    }
  };

  walk(initialData);
  return results;
}

/**
 * Interleaves multiple lists of `videoRenderer` objects round-robin and deduplicates by `videoId`.
 */
export function mergeAndDedupeVideoRenderers(
  lists: any[][],
  limit = 28
): any[] {
  const merged: any[] = [];
  const seen = new Set<string>();
  let maxLen = 0;
  for (const list of lists) {
    if (Array.isArray(list) && list.length > maxLen) maxLen = list.length;
  }

  for (let i = 0; i < maxLen && merged.length < limit; i++) {
    for (const list of lists) {
      if (!Array.isArray(list) || i >= list.length) continue;
      const vr = list[i];
      const vid = String(vr?.videoId || '');
      if (!/^[a-zA-Z0-9_-]{11}$/.test(vid) || seen.has(vid)) continue;
      seen.add(vid);
      merged.push(sanitizeVideoRendererForHome(vr));
      if (merged.length >= limit) break;
    }
  }
  return merged;
}

/**
 * Wraps `videoRenderer` items into native YouTube Home `richItemRenderer` objects.
 */
export function buildYouTubeRichGridItems(
  videoRenderers: any[],
  limit = 28
): any[] {
  const items: any[] = [];
  const seen = new Set<string>();

  for (const rawVr of videoRenderers) {
    if (items.length >= limit) break;
    if (!rawVr || typeof rawVr !== 'object') continue;
    const vid = String(rawVr.videoId || '');
    if (!/^[a-zA-Z0-9_-]{11}$/.test(vid) || seen.has(vid)) continue;
    seen.add(vid);
    const vr = sanitizeVideoRendererForHome(rawVr);

    items.push({
      richItemRenderer: {
        content: {
          videoRenderer: vr,
        },
        trackingParams: typeof vr.trackingParams === 'string' ? vr.trackingParams : '',
      },
    });
  }

  return items;
}

export function buildYouTubeHomeContinuationItem(token: string) {
  return {
    continuationItemRenderer: {
      trigger: 'CONTINUATION_TRIGGER_ON_ITEM_SHOWN',
      continuationEndpoint: {
        commandMetadata: {
          webCommandMetadata: {
            sendPost: true,
            apiUrl: '/youtubei/v1/browse',
          },
        },
        continuationCommand: {
          token,
          request: 'CONTINUATION_REQUEST_TYPE_BROWSE',
        },
      },
      ghostCards: {
        ghostGridRenderer: {
          rows: 2,
        },
      },
    },
  };
}

/**
 * Detects whether a YouTube Home `ytInitialData` (or `/youtubei/v1/browse` `FEwhat_to_watch` JSON)
 * contains an empty signed-out `richGridRenderer` (such as the "Your YouTube history is off" /
 * "Try searching to get started" `feedNudgeRenderer` shell) with zero real video items.
 */
export function hasEmptyYouTubeHistoryOffGrid(data: any): boolean {
  if (!data || typeof data !== 'object') return false;
  const tabs = data?.contents?.twoColumnBrowseResultsRenderer?.tabs;
  if (!Array.isArray(tabs) || tabs.length === 0) return false;

  let richGrid: any = null;
  for (const tab of tabs) {
    const candidate = tab?.tabRenderer?.content?.richGridRenderer;
    if (candidate && typeof candidate === 'object') {
      richGrid = candidate;
      break;
    }
  }
  if (!richGrid) return false;

  const contents = Array.isArray(richGrid.contents) ? richGrid.contents : [];
  if (contents.length === 0) return true;

  // If real video cards are already present, preserve the upstream feed unmodified.
  const hasRealGridItem = contents.some(
    (entry: any) => Boolean(entry && typeof entry === 'object' && entry.richItemRenderer)
  );
  if (hasRealGridItem) return false;

  // Detect signed-out "Your YouTube history is off" / "Try searching to get started" nudge shells.
  return contents.some((entry: any) => {
    const sectionContent = entry?.richSectionRenderer?.content;
    return Boolean(
      sectionContent?.feedNudgeRenderer ||
      sectionContent?.backgroundPromoRenderer ||
      entry?.messageRenderer
    );
  });
}

/**
 * Populates YouTube's signed-out empty `/` `richGridRenderer` (which otherwise only contains the
 * "Your YouTube history is off / Try searching to get started" nudge) with real `richItemRenderer` videos,
 * sticky category filter chips (`feedFilterChipBarRenderer`), optional horizontal Shorts shelf,
 * and a `continuationItemRenderer` for seamless infinite scroll.
 */
export function injectVideosIntoYouTubeHomeInitialData(
  homeInitialData: any,
  videoRenderers: any[],
  limitOrOptions: number | YouTubeHomeInjectionOptions = 48,
  legacyContinuationToken?: string
): YouTubeHomeInjectionResult {
  if (!homeInitialData || typeof homeInitialData !== 'object') {
    return { injected: false, itemCount: 0, data: homeInitialData };
  }

  const opts: YouTubeHomeInjectionOptions =
    typeof limitOrOptions === 'number'
      ? { limit: limitOrOptions, continuationToken: legacyContinuationToken }
      : limitOrOptions || {};
  const limit = opts.limit ?? 48;
  const continuationToken = opts.continuationToken ?? legacyContinuationToken;
  const hasMore = opts.hasMore;
  const selectedCategorySlug = opts.selectedCategorySlug ?? 'all';
  const shortsInsertAfterIndex = opts.shortsInsertAfterIndex ?? 6;
  const targetId = opts.targetId ?? 'browse-feedFEwhat_to_watch';

  const tabs = homeInitialData?.contents?.twoColumnBrowseResultsRenderer?.tabs;
  if (!Array.isArray(tabs) || tabs.length === 0) {
    return { injected: false, itemCount: 0, data: homeInitialData };
  }

  let richGrid: any = null;
  for (const tab of tabs) {
    const candidate = tab?.tabRenderer?.content?.richGridRenderer;
    if (candidate && typeof candidate === 'object') {
      richGrid = candidate;
      break;
    }
  }

  if (!richGrid) {
    return { injected: false, itemCount: 0, data: homeInitialData };
  }

  const gridItems = buildYouTubeRichGridItems(videoRenderers, limit);
  if (gridItems.length === 0) {
    return { injected: false, itemCount: 0, data: homeInitialData };
  }

  // Ensure richGrid.targetId matches the exact targetId returned by appendContinuationItemsAction / reloadContinuationItemsCommand
  richGrid.targetId = richGrid.targetId || targetId;
  richGrid.header = buildYouTubeHomeFilterChipBar(selectedCategorySlug);

  const contents: any[] = [...gridItems];
  const shortsShelf =
    opts.shortsLockups && opts.shortsLockups.length > 0
      ? buildYouTubeHomeShortsShelf(opts.shortsLockups)
      : null;
  if (shortsShelf) {
    const insertAt = Math.min(shortsInsertAfterIndex, contents.length);
    contents.splice(insertAt, 0, shortsShelf);
  }

  const shouldAppendContinuation = Boolean(
    continuationToken && (hasMore === true || videoRenderers.length > gridItems.length)
  );
  if (shouldAppendContinuation && continuationToken) {
    contents.push(buildYouTubeHomeContinuationItem(continuationToken));
  }

  richGrid.contents = contents;
  return {
    injected: true,
    itemCount: gridItems.length,
    data: homeInitialData,
  };
}

export function parseYouTubeHomeCategoryToken(token: string): {
  kind: 'chip' | 'cat-page' | 'home-page';
  slug: string;
  page: number;
} {
  const raw = String(token || '').trim();
  const chipMatch = /^LINWIZE_HOME_CHIP_([a-z0-9_-]+)$/i.exec(raw);
  if (chipMatch) {
    return { kind: 'chip', slug: chipMatch[1].toLowerCase(), page: 1 };
  }
  const catPageMatch = /^LINWIZE_HOME_CAT_([a-z0-9_-]+)_PAGE_(\d+)$/i.exec(raw);
  if (catPageMatch) {
    return {
      kind: 'cat-page',
      slug: catPageMatch[1].toLowerCase(),
      page: Math.max(1, Number(catPageMatch[2])),
    };
  }
  const homePageMatch = /^LINWIZE_HOME_PAGE_(\d+)$/.exec(raw);
  return {
    kind: 'home-page',
    slug: 'all',
    page: homePageMatch ? Math.max(1, Number(homePageMatch[1])) : 1,
  };
}

export interface YouTubeBrowseContinuationAction {
  reloadContinuationItemsCommand?: {
    targetId: string;
    continuationItems: any[];
    slot: string;
  };
  appendContinuationItemsAction?: {
    continuationItems: any[];
    targetId: string;
  };
}

export interface YouTubeBrowseContinuationResponse {
  responseContext: {
    visitorData: string;
  };
  onResponseReceivedActions: YouTubeBrowseContinuationAction[];
}

/**
 * Builds a native `/youtubei/v1/browse` continuation response:
 * - For `LINWIZE_HOME_CHIP_<slug>`: returns `reloadContinuationItemsCommand` so clicking any
 *   category chip cleanly swaps the Home grid with that category's videos + continuation token.
 * - For `LINWIZE_HOME_PAGE_<n>` or `LINWIZE_HOME_CAT_<slug>_PAGE_<n>`: returns `appendContinuationItemsAction`
 *   so scrolling to the bottom of YouTube Home loads additional pages of real videos continuously.
 */
export function buildYouTubeHomeContinuationBrowseResponse(
  videoRenderers: any[],
  token: string,
  initialCount = 48,
  pageSize = 24,
  targetId = 'browse-feedFEwhat_to_watch',
  shortsLockups?: any[],
  hasMoreOverride?: boolean
): YouTubeBrowseContinuationResponse {
  const parsed = parseYouTubeHomeCategoryToken(token);

  if (parsed.kind === 'chip') {
    const continuationItems: any[] = buildYouTubeRichGridItems(videoRenderers, initialCount);
    if (parsed.slug === 'all' && Array.isArray(shortsLockups) && shortsLockups.length > 0) {
      const shelf = buildYouTubeHomeShortsShelf(shortsLockups);
      if (shelf) {
        continuationItems.splice(Math.min(6, continuationItems.length), 0, shelf);
      }
    }
    const shouldEmitNext =
      hasMoreOverride !== undefined
        ? hasMoreOverride
        : (videoRenderers?.length || 0) > initialCount;
    if (shouldEmitNext && continuationItems.length > 0) {
      const nextToken =
        parsed.slug === 'all'
          ? 'LINWIZE_HOME_PAGE_1'
          : `LINWIZE_HOME_CAT_${parsed.slug}_PAGE_1`;
      continuationItems.push(buildYouTubeHomeContinuationItem(nextToken));
    }

    return {
      responseContext: {
        visitorData: '',
      },
      onResponseReceivedActions: [
        {
          reloadContinuationItemsCommand: {
            targetId,
            continuationItems,
            slot: 'RELOAD_CONTINUATION_SLOT_BODY',
          },
        },
      ],
    };
  }

  const start = initialCount + (parsed.page - 1) * pageSize;
  const slice = Array.isArray(videoRenderers) ? videoRenderers.slice(start, start + pageSize) : [];
  const continuationItems: any[] = buildYouTubeRichGridItems(slice, pageSize);

  const shouldEmitNext =
    hasMoreOverride !== undefined
      ? hasMoreOverride && continuationItems.length > 0
      : start + slice.length < (videoRenderers?.length || 0);
  if (shouldEmitNext) {
    const nextToken =
      parsed.kind === 'cat-page' && parsed.slug !== 'all'
        ? `LINWIZE_HOME_CAT_${parsed.slug}_PAGE_${parsed.page + 1}`
        : `LINWIZE_HOME_PAGE_${parsed.page + 1}`;
    continuationItems.push(buildYouTubeHomeContinuationItem(nextToken));
  }

  return {
    responseContext: {
      visitorData: '',
    },
    onResponseReceivedActions: [
      {
        appendContinuationItemsAction: {
          continuationItems,
          targetId,
        },
      },
    ],
  };
}

/**
 * Safely locates a `var <varName> = { ... }` assignment in HTML via balanced-brace scanning
 * and replaces just that object literal with sanitized JSON (escaping `</` to `<\/`).
 */
export function replaceBalancedJsonVarInHtml(
  html: string,
  varName: string,
  nextValue: any
): string {
  if (!html || !varName || nextValue === undefined || nextValue === null) {
    return html;
  }

  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const assignMatch = html.match(new RegExp(`(?:var|let|const|window\\.)\\s*${escaped}\\s*=\\s*\\{`));
  const idx = assignMatch?.index ?? -1;
  if (idx === -1) return html;

  const start = html.indexOf('{', idx);
  if (start === -1) return html;

  let depth = 0;
  let inString = false;
  let escapedChar = false;

  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (escapedChar) {
      escapedChar = false;
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        escapedChar = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        const serialized = JSON.stringify(nextValue).replace(/<\//g, '<\\/');
        return `${html.slice(0, start)}${serialized}${html.slice(i + 1)}`;
      }
    }
  }

  return html;
}

const HLS_AUTH_PARAM = '__lw_hls=1';

/**
 * Appends our internal HLS authorization flag to a `/proxy/...` URL so the proxy
 * allows authenticated HLS media segments (`googlevideo.com/videoplayback`) while
 * continuing to silence background unplayable native YouTube player probes.
 */
export function appendHlsProxyAuthParam(proxyUrl: string): string {
  const trimmed = String(proxyUrl || '').trim();
  if (!trimmed || trimmed.includes(HLS_AUTH_PARAM)) return trimmed;
  const hashIdx = trimmed.indexOf('#');
  const base = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  const hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${HLS_AUTH_PARAM}${hash}`;
}

/**
 * Strips the internal `__lw_hls=1` query flag from an unwrapped upstream URL before
 * forwarding to upstream CDNs (which strictly validate URL signatures) and returns
 * whether the request was tagged as an authorized HLS segment/sub-playlist.
 */
export function stripHlsProxyAuthParam(urlStr: string): { url: string; authorized: boolean } {
  const raw = String(urlStr || '');
  if (!/(?:[?&])__lw_hls=1(?:&|#|$)/.test(raw)) {
    return { url: raw, authorized: false };
  }
  const cleaned = raw
    .replace(/([?&])__lw_hls=1&/g, '$1')
    .replace(/[?&]__lw_hls=1(?=#|$)/g, '');
  return { url: cleaned, authorized: true };
}

/**
 * Rewrites an HLS `.m3u8` playlist so every media segment, sub-playlist, and `#EXT-X-*`
 * URI attribute routes through the proxy and carries the `__lw_hls=1` authorization tag.
 */
export function rewriteHlsPlaylistForProxy(
  playlistText: string,
  resolvedUrl: string,
  toProxyPathFn: (uri: string, base: string) => string
): string {
  return String(playlistText || '')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
          const proxied = toProxyPathFn(uri, resolvedUrl);
          return `URI="${appendHlsProxyAuthParam(proxied)}"`;
        });
      }
      return appendHlsProxyAuthParam(toProxyPathFn(trimmed, resolvedUrl));
    })
    .join('\n');
}

