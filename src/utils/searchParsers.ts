/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  publishedTime: string;
  thumbnail: string;
  url: string;
  isShort?: boolean;
}

export interface YouTubeWatchMetadata {
  videoId: string;
  title: string;
  channel: string;
  channelUrl?: string;
  subscribers: string;
  views: string;
  publishedTime: string;
  description: string;
  relatedVideos: YouTubeVideoItem[];
}

export interface SearchResultItem {
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
  source?: string;
}

export interface NewsResultItem {
  title: string;
  url: string;
  source: string;
  publishedTime: string;
  snippet: string;
}

export function decodeHtmlEntitiesBasic(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

export function stripHtmlTagsBasic(html: string): string {
  const decodedOnce = decodeHtmlEntitiesBasic(html);
  return decodeHtmlEntitiesBasic(decodedOnce.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a JSON object assigned to `var <varName> = { ... }` in HTML
 * using balanced-brace scanning (handles embedded semicolons & strings safely).
 */
export function extractBalancedJsonVar(html: string, varName: string): any | null {
  if (!html || !varName) return null;
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const assignMatch = html.match(new RegExp(`(?:var|let|const|window\\.)\\s*${escaped}\\s*=\\s*\\{`));
  const idx = assignMatch?.index ?? -1;
  if (idx === -1) return null;

  const start = html.indexOf('{', idx);
  if (start === -1) return null;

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
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function readRunsText(obj: any): string {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (typeof obj.content === 'string') return obj.content;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r: any) => (typeof r?.text === 'string' ? r.text : '')).join('');
  }
  return '';
}

export function parseYouTubeVideosFromInitialData(
  data: any,
  options?: { excludeVideoId?: string; limit?: number }
): YouTubeVideoItem[] {
  const limit = options?.limit ?? 24;
  const excludeId = options?.excludeVideoId;
  const videos: YouTubeVideoItem[] = [];
  const seen = new Set<string>();

  const pushVideo = (item: YouTubeVideoItem) => {
    if (!/^[a-zA-Z0-9_-]{11}$/.test(item.videoId)) return;
    if (excludeId && item.videoId === excludeId) return;
    if (seen.has(item.videoId)) return;
    seen.add(item.videoId);
    videos.push(item);
  };

  const walk = (node: any) => {
    if (!node || typeof node !== 'object' || videos.length >= limit) return;

    // 1. Standard videoRenderer / compactVideoRenderer / gridVideoRenderer
    const vr = node.videoRenderer || node.compactVideoRenderer || node.gridVideoRenderer;
    if (vr && typeof vr === 'object') {
      const videoId = String(vr.videoId || '');
      const title = readRunsText(vr.title) || 'YouTube Video';
      const channel =
        readRunsText(vr.ownerText) ||
        readRunsText(vr.longBylineText) ||
        readRunsText(vr.shortBylineText) ||
        'YouTube';
      const duration =
        readRunsText(vr.lengthText) ||
        vr.thumbnailOverlays?.[0]?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText ||
        'HD';
      const views =
        readRunsText(vr.shortViewCountText) ||
        readRunsText(vr.viewCountText) ||
        '';
      const publishedTime = readRunsText(vr.publishedTimeText) || '';

      pushVideo({
        videoId,
        title,
        channel,
        duration,
        views,
        publishedTime,
        thumbnail: `/proxy/https/i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      });
      return;
    }

    // 2. Modern lockupViewModel (used in YouTube watch Up Next & home recommendations)
    if (node.lockupViewModel && typeof node.lockupViewModel === 'object') {
      const lv = node.lockupViewModel;
      const videoId = String(lv.contentId || '');
      if (lv.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST') return;
      const meta = lv.metadata?.lockupMetadataViewModel;
      const title = readRunsText(meta?.title) || 'YouTube Video';
      const rows: any[] = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
      const rowTexts = rows
        .map((r) =>
          Array.isArray(r?.metadataParts)
            ? r.metadataParts.map((p: any) => p?.text?.content || '').filter(Boolean)
            : []
        )
        .filter((arr) => arr.length > 0);
      const channel = rowTexts[0]?.[0] || 'YouTube';
      const statsRow = rowTexts[1] || [];
      const views = statsRow[0] || '';
      const publishedTime = statsRow[1] || '';

      let duration = 'HD';
      const overlays = lv.contentImage?.thumbnailViewModel?.overlays || [];
      for (const ov of overlays) {
        const badgeText =
          ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text;
        if (typeof badgeText === 'string' && badgeText.trim()) {
          duration = badgeText.trim();
          break;
        }
      }

      pushVideo({
        videoId,
        title,
        channel,
        duration,
        views,
        publishedTime,
        thumbnail: `/proxy/https/i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      });
      return;
    }

    // 3. Shorts lockup / reelItemRenderer
    if (node.shortsLockupViewModel && typeof node.shortsLockupViewModel === 'object') {
      const sv = node.shortsLockupViewModel;
      const urlPath = sv?.onTap?.innertubeCommand?.commandMetadata?.webCommandMetadata?.url || '';
      const match = String(urlPath).match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
      const videoId = match?.[1] || '';
      const title = sv?.overlayMetadata?.primaryText?.content || 'YouTube Short';
      const views = sv?.overlayMetadata?.secondaryText?.content || '';
      pushVideo({
        videoId,
        title,
        channel: 'YouTube Shorts',
        duration: 'SHORTS',
        views,
        publishedTime: '',
        thumbnail: `/proxy/https/i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        isShort: true,
      });
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else {
      for (const key of Object.keys(node)) walk(node[key]);
    }
  };

  walk(data);
  return videos;
}

export function parseYouTubeWatchMetadata(
  videoId: string,
  initialData: any,
  playerResponse?: any,
  oembed?: any
): YouTubeWatchMetadata {
  let primary: any = null;
  let secondary: any = null;

  const findInfo = (node: any) => {
    if (!node || typeof node !== 'object' || (primary && secondary)) return;
    if (!primary && node.videoPrimaryInfoRenderer) primary = node.videoPrimaryInfoRenderer;
    if (!secondary && node.videoSecondaryInfoRenderer) secondary = node.videoSecondaryInfoRenderer;
    if (Array.isArray(node)) {
      for (const item of node) findInfo(item);
    } else {
      for (const key of Object.keys(node)) findInfo(node[key]);
    }
  };
  findInfo(initialData);

  const title =
    readRunsText(primary?.title) ||
    String(playerResponse?.videoDetails?.title || '') ||
    String(oembed?.title || '') ||
    `YouTube Video (${videoId})`;

  const owner = secondary?.owner?.videoOwnerRenderer;
  const channel =
    readRunsText(owner?.title) ||
    String(playerResponse?.videoDetails?.author || '') ||
    String(oembed?.author_name || '') ||
    'YouTube Creator';

  const channelHref =
    owner?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
    oembed?.author_url ||
    '';

  const subscribers = readRunsText(owner?.subscriberCountText) || '';
  const views =
    readRunsText(primary?.viewCount?.videoViewCountRenderer?.viewCount) ||
    readRunsText(primary?.viewCount?.videoViewCountRenderer?.shortViewCount) ||
    '';
  const publishedTime = readRunsText(primary?.dateText) || '';

  const description =
    String(secondary?.attributedDescription?.content || '') ||
    readRunsText(secondary?.description) ||
    String(playerResponse?.videoDetails?.shortDescription || '') ||
    '';

  const relatedVideos = parseYouTubeVideosFromInitialData(initialData, {
    excludeVideoId: videoId,
    limit: 16,
  });

  return {
    videoId,
    title,
    channel,
    channelUrl: channelHref
      ? channelHref.startsWith('http')
        ? channelHref
        : `https://www.youtube.com${channelHref}`
      : undefined,
    subscribers,
    views,
    publishedTime,
    description,
    relatedVideos,
  };
}

export function decodeBingTargetUrl(rawHref: string): string {
  const decoded = decodeHtmlEntitiesBasic(rawHref).trim();
  if (!decoded) return '';
  try {
    const parsed = new URL(decoded);
    if (parsed.hostname.includes('bing.com') && parsed.pathname.startsWith('/ck/')) {
      const uParam = parsed.searchParams.get('u');
      if (uParam && uParam.startsWith('a1')) {
        const b64 = uParam.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const out = Buffer.from(b64, 'base64').toString('utf8');
        if (out.startsWith('http://') || out.startsWith('https://')) {
          return out;
        }
      }
    }
    return parsed.toString();
  } catch {
    return decoded;
  }
}

export function isAdOrTrackerSearchUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return true;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    const qs = parsed.search.toLowerCase();

    if (
      (host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) &&
      (path.startsWith('/y.js') || path.startsWith('/l/') || qs.includes('ad_domain=') || qs.includes('ad_provider='))
    ) {
      return true;
    }
    if (
      (host === 'bing.com' || host.endsWith('.bing.com')) &&
      (path.startsWith('/aclick') || path.startsWith('/ck/'))
    ) {
      return true;
    }
    if (
      host.includes('doubleclick.net') ||
      host.includes('googleadservices.com') ||
      host.includes('googlesyndication.com') ||
      host.includes('dartsearch.net') ||
      host.includes('adservice.google.')
    ) {
      return true;
    }
    if (qs.includes('ad_domain=') || qs.includes('ad_provider=') || qs.includes('ad_type=')) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function isBotChallengePage(status: number, html: string): boolean {
  const body = html || '';
  if (status === 202 && body.length < 16000) {
    // AWS WAF / Akamai / CloudFront JS challenge returns HTTP 202 with tiny challenge shell
    if (
      body.trim().length < 400 ||
      /aws-waf|awswaf|challenge|captcha|verify|jschl|ak_bmsc|gokuProps/i.test(body) ||
      !/<h1\b|<article\b|<main\b/i.test(body)
    ) {
      return true;
    }
  }
  if (/You(?:['’]|&#39;|&#x27;|&rsquo;)ve been blocked by network security|whoa there, pardner/i.test(body)) {
    return true;
  }
  if (
    body.length < 30000 &&
    /Click the button below to continue shopping|\/errors\/validateCaptcha|Enter the characters you see below/i.test(
      body
    )
  ) {
    return true;
  }
  if (
    (status === 403 || status === 429 || status === 503 || body.length < 45000) &&
    /Please wait a moment and try again.{0,120}reddit/i.test(body)
  ) {
    return true;
  }
  if (status === 403 || status === 429 || status === 503) {
    if (
      /__cf_chl_|cf-browser-verification|Just a moment\.\.\.|Attention Required! \| Cloudflare|Enable JavaScript and cookies to continue|Access Denied|Press & Hold to confirm you are a human|PerimeterX|datadome/i.test(
        body
      ) ||
      body.length < 25000
    ) {
      return true;
    }
  }
  if (
    body.length < 16000 &&
    /window\.gokuProps\b|awsWafCookieDomainList|awswafintegration|\/challenge\.js["']/i.test(body)
  ) {
    return true;
  }
  if (/<title[^>]*>\s*(?:Just a moment\.\.\.|Attention Required! \| Cloudflare|Checking your browser)/i.test(body)) {
    return true;
  }
  return body.length < 40000 && /__cf_chl_rt_tk|cf_chl_opt|challenge-platform/i.test(body);
}

export function parseBingSearchResults(html: string, limit = 10): SearchResultItem[] {
  const results: SearchResultItem[] = [];
  if (!html) return results;
  const blocks = html.split(/<li[^>]+class="[^"]*\bb_algo\b[^"]*"/g).slice(1);
  for (const block of blocks) {
    if (results.length >= limit) break;
    const h2 = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || '';
    const linkMatch = h2.match(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;

    const targetUrl = decodeBingTargetUrl(linkMatch[1]);
    if (!targetUrl.startsWith('http')) continue;
    if (isAdOrTrackerSearchUrl(targetUrl)) continue;

    const title = stripHtmlTagsBasic(linkMatch[2]);
    if (!title) continue;

    const snippetRaw =
      block.match(/<div[^>]+class="[^"]*\bb_caption\b[^"]*"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ||
      block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ||
      '';
    const snippet = stripHtmlTagsBasic(snippetRaw);

    let displayUrl = targetUrl;
    try {
      const u = new URL(targetUrl);
      displayUrl = `${u.hostname.replace(/^www\./, '')}${u.pathname !== '/' ? u.pathname.slice(0, 44) : ''}`;
    } catch {}

    results.push({
      title,
      url: targetUrl,
      displayUrl,
      snippet,
      source: 'Bing',
    });
  }
  return results;
}

export function parseGoogleNewsRss(xml: string, limit = 15): NewsResultItem[] {
  const items: NewsResultItem[] = [];
  if (!xml) return items;
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    if (items.length >= limit) break;
    const block = m[1];
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '';
    const link = decodeHtmlEntitiesBasic(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1]?.trim() || '');
    const pubDate = stripHtmlTagsBasic(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '');
    const sourceTag = block.match(/<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/i);
    const source = stripHtmlTagsBasic(sourceTag?.[2] || 'News');
    const sourceHomepage = sourceTag?.[1] ? decodeHtmlEntitiesBasic(sourceTag[1]) : '';
    const desc = stripHtmlTagsBasic(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || '');

    let title = stripHtmlTagsBasic(rawTitle);
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`.length)).trim();
    }
    if (!title) continue;

    let cleanDesc = desc;
    if (source && cleanDesc.endsWith(source)) {
      cleanDesc = cleanDesc.slice(0, -source.length).trim();
    }
    if (!cleanDesc || cleanDesc === title || cleanDesc.startsWith(title)) {
      cleanDesc = `Latest coverage from ${source}.`;
    }

    items.push({
      title,
      url: link || sourceHomepage || 'https://news.google.com',
      source,
      publishedTime: pubDate ? pubDate.replace(/\s+\+\d{4}$/, '').replace(/:\d{2}\s+GMT$/, '') : 'Recent',
      snippet: cleanDesc,
    });
  }
  return items;
}
