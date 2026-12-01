/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type GoogleCategoryId =
  | 'all'
  | 'images'
  | 'videos'
  | 'short_videos'
  | 'news'
  | 'shopping'
  | 'forums'
  | 'web'
  | 'maps'
  | 'books'
  | 'flights'
  | 'finance';

export interface GoogleCategoryDef {
  id: GoogleCategoryId;
  label: string;
  urlParam?: { key: 'udm' | 'tbm'; value: string };
  inMoreMenu?: boolean;
}

export const GOOGLE_CATEGORIES: GoogleCategoryDef[] = [
  { id: 'all', label: 'All' },
  { id: 'images', label: 'Images', urlParam: { key: 'udm', value: '2' } },
  { id: 'videos', label: 'Videos', urlParam: { key: 'udm', value: '7' } },
  { id: 'short_videos', label: 'Short videos', urlParam: { key: 'udm', value: '39' } },
  { id: 'news', label: 'News', urlParam: { key: 'tbm', value: 'nws' } },
  { id: 'shopping', label: 'Shopping', urlParam: { key: 'udm', value: '28' } },
  { id: 'forums', label: 'Forums', urlParam: { key: 'udm', value: '18' } },
  { id: 'web', label: 'Web', urlParam: { key: 'udm', value: '14' } },
  { id: 'maps', label: 'Maps', urlParam: { key: 'tbm', value: 'lcl' } },
  { id: 'books', label: 'Books', urlParam: { key: 'tbm', value: 'bks' }, inMoreMenu: true },
  { id: 'flights', label: 'Flights', urlParam: { key: 'tbm', value: 'flm' }, inMoreMenu: true },
  { id: 'finance', label: 'Finance', urlParam: { key: 'tbm', value: 'fin' }, inMoreMenu: true },
];

export type GoogleTimeFilter = 'any' | 'hour' | 'day' | 'week' | 'month' | 'year';
export type GoogleResultMode = 'all' | 'verbatim';
export type GoogleSafeSearchMode = 'filter' | 'blur' | 'off';
export type GoogleImageSizeFilter = 'any' | 'large' | 'medium' | 'icon';
export type GoogleImageTypeFilter = 'any' | 'photo' | 'clipart' | 'gif';
export type GoogleVideoDurationFilter = 'any' | 'short' | 'medium' | 'long';

export interface GoogleToolsState {
  timeFilter: GoogleTimeFilter;
  resultMode: GoogleResultMode;
  safeSearch: GoogleSafeSearchMode;
  imageSize: GoogleImageSizeFilter;
  imageType: GoogleImageTypeFilter;
  videoDuration: GoogleVideoDurationFilter;
}

export const DEFAULT_GOOGLE_TOOLS: GoogleToolsState = {
  timeFilter: 'any',
  resultMode: 'all',
  safeSearch: 'filter',
  imageSize: 'any',
  imageType: 'any',
  videoDuration: 'any',
};

export const GOOGLE_TIME_LABELS: Record<GoogleTimeFilter, string> = {
  any: 'Any time',
  hour: 'Past hour',
  day: 'Past 24 hours',
  week: 'Past week',
  month: 'Past month',
  year: 'Past year',
};

export const GOOGLE_VIDEO_DURATION_LABELS: Record<GoogleVideoDurationFilter, string> = {
  any: 'Any duration',
  short: 'Short (0–4 min)',
  medium: 'Medium (4–20 min)',
  long: 'Long (20+ min)',
};

/**
 * Mirrors real Google Search desktop behavior: primary tabs stay visible in order,
 * and if a category from the "More" dropdown is active (Books, Flights, Finance),
 * it is promoted into the visible bar right before "More" and removed from the dropdown.
 */
export function computeVisibleGoogleTabs(activeCategory: GoogleCategoryId): {
  primaryTabs: GoogleCategoryDef[];
  moreTabs: GoogleCategoryDef[];
} {
  const basePrimary = GOOGLE_CATEGORIES.filter((c) => !c.inMoreMenu);
  const baseMore = GOOGLE_CATEGORIES.filter((c) => Boolean(c.inMoreMenu));

  const promoted = baseMore.find((c) => c.id === activeCategory);
  if (!promoted) {
    return { primaryTabs: basePrimary, moreTabs: baseMore };
  }

  return {
    primaryTabs: [...basePrimary, promoted],
    moreTabs: baseMore.filter((c) => c.id !== activeCategory),
  };
}

/**
 * Parses authentic Google Search category query parameters (`udm`, `tbm`, or `cat`)
 * from a google://search or https://www.google.com/search URL.
 */
export function parseGoogleCategoryFromUrl(url: string): GoogleCategoryId {
  if (!url) return 'all';
  const queryStart = url.indexOf('?');
  if (queryStart === -1) return 'all';
  const params = new URLSearchParams(url.slice(queryStart + 1));
  const udm = params.get('udm');
  const tbm = params.get('tbm');
  const cat = params.get('cat');

  if (cat && GOOGLE_CATEGORIES.some((c) => c.id === cat)) {
    return cat as GoogleCategoryId;
  }
  if (udm === '2' || tbm === 'isch') return 'images';
  if (udm === '7' || tbm === 'vid') return 'videos';
  if (udm === '39') return 'short_videos';
  if (tbm === 'nws') return 'news';
  if (udm === '28' || tbm === 'shop') return 'shopping';
  if (udm === '18') return 'forums';
  if (udm === '14') return 'web';
  if (tbm === 'lcl') return 'maps';
  if (tbm === 'bks') return 'books';
  if (tbm === 'flm') return 'flights';
  if (tbm === 'fin') return 'finance';
  return 'all';
}

/**
 * Builds a canonical internal google://search URL preserving query and active category param.
 */
export function buildGoogleSearchUrl(query: string, category: GoogleCategoryId = 'all'): string {
  const params = new URLSearchParams();
  params.set('q', query.trim() || 'Google');
  const def = GOOGLE_CATEGORIES.find((c) => c.id === category);
  if (def?.urlParam) {
    params.set(def.urlParam.key, def.urlParam.value);
  }
  return `google://search?${params.toString()}`;
}

/**
 * Computes whether any non-default Tools filter is currently applied for the active category.
 */
export function hasActiveToolsFilter(category: GoogleCategoryId, tools: GoogleToolsState): boolean {
  if (tools.timeFilter !== 'any') return true;
  if (category === 'images') {
    return tools.imageSize !== 'any' || tools.imageType !== 'any' || tools.safeSearch !== 'filter';
  }
  if (category === 'videos' || category === 'short_videos') {
    return tools.videoDuration !== 'any';
  }
  return tools.resultMode !== 'all' || tools.safeSearch !== 'filter';
}

/**
 * Builds an effective backend query string tailored to the selected Google category,
 * Tools filters (time range, verbatim), and optional sub-category filter chip.
 */
export function buildCategorySearchQuery(
  baseQuery: string,
  category: GoogleCategoryId,
  tools: GoogleToolsState = DEFAULT_GOOGLE_TOOLS,
  subChip: string = ''
): string {
  const raw = baseQuery.trim();
  if (!raw) return '';

  const core =
    tools.resultMode === 'verbatim' && !raw.startsWith('"') && !raw.endsWith('"')
      ? `"${raw}"`
      : raw;

  const parts: string[] = [core];

  if (subChip.trim()) {
    parts.push(subChip.trim());
  }

  switch (category) {
    case 'images':
      if (tools.imageSize === 'large') parts.push('hd wallpaper');
      if (tools.imageSize === 'icon') parts.push('icon png');
      if (tools.imageType === 'clipart') parts.push('clipart');
      if (tools.imageType === 'gif') parts.push('gif');
      break;
    case 'short_videos':
      if (!raw.toLowerCase().includes('short')) parts.push('shorts');
      break;
    case 'shopping':
      if (!/\b(buy|price|shop|store|amazon|ebay)\b/i.test(raw)) {
        parts.push('buy price shop');
      }
      break;
    case 'forums':
      parts.push('reddit OR stackoverflow OR forum discussion');
      break;
    case 'maps':
      if (!/\b(map|location|directions|near)\b/i.test(raw)) {
        parts.push('map location directions');
      }
      break;
    case 'books':
      if (!/\b(book|novel|author|isbn)\b/i.test(raw)) {
        parts.push('book author');
      }
      break;
    case 'flights':
      if (!/\b(flight|flights|airfare|airline)\b/i.test(raw)) {
        parts.push('flights airfare');
      }
      break;
    case 'finance':
      if (!/\b(stock|price|market|finance|ticker)\b/i.test(raw)) {
        parts.push('stock price finance market');
      }
      break;
    default:
      break;
  }

  if (tools.timeFilter === 'hour' || tools.timeFilter === 'day') {
    parts.push('latest today');
  } else if (tools.timeFilter === 'week') {
    parts.push('this week');
  } else if (tools.timeFilter === 'month') {
    parts.push('2026 recent');
  } else if (tools.timeFilter === 'year') {
    parts.push('2026');
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Parses a YouTube duration label like "3:42" or "1:08:15" into total seconds.
 * Returns null for "LIVE", "SHORTS", or unparseable strings.
 */
export function parseVideoDurationSeconds(duration: string | undefined): number | null {
  if (!duration) return null;
  const clean = duration.trim();
  if (!/^\d+(?::\d{1,2}){1,2}$/.test(clean)) return null;
  const segments = clean.split(':').map((n) => parseInt(n, 10));
  if (segments.some((n) => Number.isNaN(n))) return null;
  if (segments.length === 2) {
    return segments[0] * 60 + segments[1];
  }
  if (segments.length === 3) {
    return segments[0] * 3600 + segments[1] * 60 + segments[2];
  }
  return null;
}

/**
 * Filters a list of videos by Google's standard duration buckets:
 * Short (< 4 min), Medium (4–20 min), Long (> 20 min).
 */
export function filterVideosByDuration<T extends { duration?: string }>(
  videos: T[],
  filter: GoogleVideoDurationFilter
): T[] {
  if (filter === 'any') return videos;
  return videos.filter((v) => {
    const secs = parseVideoDurationSeconds(v.duration);
    if (secs === null) return filter === 'short' && /short/i.test(v.duration || '');
    if (filter === 'short') return secs < 240;
    if (filter === 'medium') return secs >= 240 && secs <= 1200;
    return secs > 1200;
  });
}
