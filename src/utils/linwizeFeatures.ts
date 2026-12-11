/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserAgentPreset =
  | 'chrome-desktop'
  | 'edge-win11'
  | 'iphone-safari'
  | 'android-chrome'
  | 'firefox-desktop';

export interface UserAgentPresetInfo {
  id: UserAgentPreset;
  label: string;
  shortLabel: string;
  userAgent: string;
}

export const DEFAULT_DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

export const USER_AGENT_PRESETS: UserAgentPresetInfo[] = [
  {
    id: 'chrome-desktop',
    label: 'Chrome 134 (Windows Desktop)',
    shortLabel: 'Desktop Chrome',
    userAgent: DEFAULT_DESKTOP_CHROME_UA,
  },
  {
    id: 'edge-win11',
    label: 'Microsoft Edge 134 (Windows 11)',
    shortLabel: 'Edge Win11',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0',
  },
  {
    id: 'iphone-safari',
    label: 'Safari 18 (iPhone iOS)',
    shortLabel: 'iPhone Safari',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'android-chrome',
    label: 'Chrome 134 (Android Pixel)',
    shortLabel: 'Android Mobile',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36',
  },
  {
    id: 'firefox-desktop',
    label: 'Firefox 132 (Windows Desktop)',
    shortLabel: 'Firefox Desktop',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
  },
];

export function resolveLinwizeUserAgent(
  preset: UserAgentPreset | string | undefined,
  customUserAgent?: string | null
): string {
  if (typeof customUserAgent === 'string') {
    const trimmed = customUserAgent.trim();
    if (trimmed && trimmed.length <= 512 && !/[\r\n\0]/.test(trimmed)) {
      return trimmed;
    }
  }
  const found = USER_AGENT_PRESETS.find((p) => p.id === preset);
  return found ? found.userAgent : USER_AGENT_PRESETS[0].userAgent;
}

/**
 * Generates matching Sec-CH-UA Client Hint headers for Chromium-based User-Agents so
 * upstream WAFs/CDNs receive consistent UA + Client Hints signals across direct fetches
 * and the headless Chromium bridge. Returns empty object for Safari/Firefox UAs.
 */
export function getClientHintHeadersForUserAgent(userAgent: string): Record<string, string> {
  const ua = String(userAgent || '');
  const chromeMatch = ua.match(/Chrome\/(\d+)/i);
  if (!chromeMatch) {
    return {};
  }
  const major = chromeMatch[1];
  const isEdge = /\bEdg\/(\d+)/i.test(ua);
  const edgeMajor = ua.match(/\bEdg\/(\d+)/i)?.[1] || major;
  const isMobile = /\bMobile\b/i.test(ua);
  const platform = /\bAndroid\b/i.test(ua)
    ? '"Android"'
    : /\bMac OS X\b/i.test(ua)
    ? '"macOS"'
    : /\bLinux\b/i.test(ua)
    ? '"Linux"'
    : '"Windows"';
  const brand = isEdge ? 'Microsoft Edge' : 'Google Chrome';
  const brandVer = isEdge ? edgeMajor : major;
  return {
    'Sec-CH-UA': `"Chromium";v="${major}", "Not:A-Brand";v="24", "${brand}";v="${brandVer}"`,
    'Sec-CH-UA-Mobile': isMobile ? '?1' : '?0',
    'Sec-CH-UA-Platform': platform,
  };
}

export type DeviceEmulationId = 'responsive' | 'iphone-15' | 'pixel-8' | 'ipad-air';

export interface DeviceEmulationPreset {
  id: DeviceEmulationId;
  label: string;
  width: number | null;
  height: number | null;
  uaPreset: UserAgentPreset;
}

export const DEVICE_EMULATION_PRESETS: DeviceEmulationPreset[] = [
  { id: 'responsive', label: 'Desktop (Full)', width: null, height: null, uaPreset: 'chrome-desktop' },
  { id: 'iphone-15', label: 'iPhone 15 Pro (393×852)', width: 393, height: 852, uaPreset: 'iphone-safari' },
  { id: 'pixel-8', label: 'Pixel 8 (412×915)', width: 412, height: 915, uaPreset: 'android-chrome' },
  { id: 'ipad-air', label: 'iPad Air (768×1024)', width: 768, height: 1024, uaPreset: 'iphone-safari' },
];

export interface LinwizeEngineConfig {
  adBlockerEnabled: boolean;
  userAgentPreset: UserAgentPreset;
  customUserAgent?: string | null;
  stripReferer: boolean;
  blockedCount: number;
  recentBlockedDomains: string[];
}

const AD_AND_TRACKER_DOMAINS: string[] = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'google-analytics.com',
  'googletagmanager.com',
  'googletagservices.com',
  'adservice.google.com',
  'pagead2.googlesyndication.com',
  'adnxs.com',
  'adsrvr.org',
  'amazon-adsystem.com',
  'criteo.com',
  'criteo.net',
  'taboola.com',
  'outbrain.com',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'casalemedia.com',
  'moatads.com',
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'hotjar.io',
  'mixpanel.com',
  'segment.io',
  'segment.com',
  'clarity.ms',
  'fullstory.com',
  'chartbeat.com',
  'chartbeat.net',
  'omtrdc.net',
  'demdex.net',
  '2mdn.net',
  'ads-twitter.com',
  'analytics.twitter.com',
  'connect.facebook.net',
  'pixel.facebook.com',
  'bat.bing.com',
  'ads.linkedin.com',
  'snap.licdn.com',
  'adroll.com',
  'bidswitch.net',
  'indexww.com',
  'smartadserver.com',
  'yieldmo.com',
  'sharethrough.com',
  'teads.tv',
  'spotxchange.com',
  'media.net',
  'revcontent.com',
  'mgid.com',
  'zedo.com',
  'popads.net',
  'propellerads.com',
  'exoclick.com',
  'trafficjunky.net',
  'adcolony.com',
  'appsflyer.com',
  'branch.io',
  'amplitude.com',
  'heapanalytics.com',
  'bugsnag.com',
  'bam.nr-data.net',
  'js-agent.newrelic.com',
  'mediavine.com',
  'pubnation.com',
  'adthrive.com',
  'raptive.com',
  'ezoic.net',
  '33across.com',
  'id5-sync.com',
  'crwdcntrl.net',
  'pub.network',
  'snigelweb.com',
  'playwire.com',
  'nitropay.com',
  'freestar.com',
  'vdo.ai',
  'primis.tech',
  'connatix.com',
  'permutive.com',
  'onesignal.com',
  'privacy-mgmt.com',
  'privacymanager.io',
  'sourcepoint.com',
  'sp-prod.net',
  'didomi.io',
  'cookielaw.org',
  'onetrust.com',
  'geoedge.be',
  'ingest.sentry.io',
  'ingest.us.sentry.io',
  'simpleanalyticscdn.com',
  'imrworldwide.com',
];

function hostMatchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

/**
 * Returns true if the URL belongs to a known advertising or tracking network
 * that Linwize Ad & Tracker Shield should block cleanly without breaking core site functionality.
 */
export function isBlockedAdOrTrackerUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    // Never block core video, Roblox, Discord, gaming, or font CDNs
    if (
      hostMatchesDomain(host, 'googlevideo.com') ||
      hostMatchesDomain(host, 'ytimg.com') ||
      hostMatchesDomain(host, 'ggpht.com') ||
      hostMatchesDomain(host, 'roblox.com') ||
      hostMatchesDomain(host, 'rbxcdn.com') ||
      hostMatchesDomain(host, 'rbx.com') ||
      hostMatchesDomain(host, 'discord.com') ||
      hostMatchesDomain(host, 'discordapp.com') ||
      hostMatchesDomain(host, 'discord.gg') ||
      hostMatchesDomain(host, 'poki.com') ||
      hostMatchesDomain(host, 'poki-gdn.com') ||
      hostMatchesDomain(host, 'crazygames.com') ||
      hostMatchesDomain(host, 'itch.io') ||
      hostMatchesDomain(host, 'itch.zone') ||
      hostMatchesDomain(host, 'twitch.tv') ||
      hostMatchesDomain(host, 'ttvnw.net') ||
      hostMatchesDomain(host, 'jtvnw.net') ||
      hostMatchesDomain(host, 'spotify.com') ||
      hostMatchesDomain(host, 'scdn.co') ||
      host === 'fonts.googleapis.com' ||
      host === 'fonts.gstatic.com'
    ) {
      return false;
    }

    for (const domain of AD_AND_TRACKER_DOMAINS) {
      if (hostMatchesDomain(host, domain)) {
        return true;
      }
    }

    // Subdomain heuristic for explicit ad/tracker servers (e.g. ads.example.com, adserver.foo.com)
    if (/^(?:ads|adserver|adservice|pixel|metrics|telemetry|tracker|tracking|beacon)\d*\./i.test(host)) {
      return true;
    }

    // Explicit ad/beacon endpoint paths
    if (
      path.startsWith('/pagead/') ||
      path.startsWith('/pcs/activeview') ||
      path.includes('/gpt/pubads_impl') ||
      path.includes('/prebid.js') ||
      path.includes('/fbevents.js') ||
      path.includes('/analytics.js') ||
      path.includes('/gtm.js')
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export interface OmniboxBangResult {
  kind: 'bang';
  bang: string;
  label: string;
  query: string;
  url: string;
  title: string;
}

export interface OmniboxMathResult {
  kind: 'math';
  expression: string;
  value: number;
  formatted: string;
}

export type OmniboxQuickResult = OmniboxBangResult | OmniboxMathResult;

/**
 * Safe recursive-descent arithmetic evaluator (no eval/Function).
 * Supports +, -, *, /, ^, %, parentheses, and sqrt().
 */
export function safeEvaluateMathExpression(raw: string): number | null {
  let expr = raw.trim();
  if (!expr) return null;

  // Support "X% of Y" natural shorthand
  const percentOfMatch = expr.match(
    /^(-?\d+(?:\.\d+)?)\s*%\s+of\s+(-?\d+(?:\.\d+)?)$/i
  );
  if (percentOfMatch) {
    const pct = Number(percentOfMatch[1]);
    const base = Number(percentOfMatch[2]);
    if (Number.isFinite(pct) && Number.isFinite(base)) {
      return (pct / 100) * base;
    }
    return null;
  }

  // Strip optional leading "="
  if (expr.startsWith('=')) {
    expr = expr.slice(1).trim();
  }

  // Must contain at least one operator or sqrt(...) so plain numbers like "2048" don't trigger math
  if (!/[+\-*/^%]|sqrt\s*\(/i.test(expr)) {
    return null;
  }
  // Reject strings with URLs, letters other than sqrt, or excessive length
  if (expr.length > 80) return null;
  const cleaned = expr.replace(/sqrt/gi, 'S').replace(/\s+/g, '');
  if (!/^[0-9.+\-*/^()%S]+$/.test(cleaned)) {
    return null;
  }

  let pos = 0;

  function peek(): string {
    return cleaned[pos] || '';
  }

  function parseExpression(): number {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = cleaned[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = cleaned[pos++];
      const rhs = parsePower();
      if (op === '*') val *= rhs;
      else if (op === '/') {
        if (rhs === 0) return NaN;
        val /= rhs;
      } else {
        if (rhs === 0) return NaN;
        val %= rhs;
      }
    }
    return val;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    if (peek() === 'S') {
      pos++;
      if (peek() !== '(') return NaN;
      pos++;
      const inner = parseExpression();
      if (peek() !== ')') return NaN;
      pos++;
      return inner < 0 ? NaN : Math.sqrt(inner);
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      pos++;
      const inner = parseExpression();
      if (peek() !== ')') return NaN;
      pos++;
      return inner;
    }
    const start = pos;
    let sawDot = false;
    while (pos < cleaned.length && (/[0-9]/.test(cleaned[pos]) || (!sawDot && cleaned[pos] === '.'))) {
      if (cleaned[pos] === '.') sawDot = true;
      pos++;
    }
    if (pos === start) return NaN;
    const num = Number(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : NaN;
  }

  const result = parseExpression();
  if (pos !== cleaned.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

export function formatMathNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  const rounded = Math.abs(value - Math.round(value)) < 1e-10 ? Math.round(value) : Number(value.toFixed(6));
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

export function evaluateOmniboxBangOrMath(rawInput: string): OmniboxQuickResult | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  // Subreddit shorthand: r/minecraft
  const subMatch = trimmed.match(/^r\/([a-zA-Z0-9_]{2,32})$/);
  if (subMatch) {
    const sub = subMatch[1];
    return {
      kind: 'bang',
      bang: 'r/',
      label: `Open r/${sub} on Reddit`,
      query: sub,
      url: `https://www.reddit.com/r/${encodeURIComponent(sub)}/`,
      title: `r/${sub} - Reddit`,
    };
  }

  // Power-user Omnibox bangs (!yt, !rbx, !tw, !w, !gh, !r, !g, !ddg)
  const bangMatch = trimmed.match(/^!(yt|youtube|rbx|roblox|tw|twitch|w|wiki|gh|github|r|reddit|g|google|ddg)\s+(.+)$/i);
  if (bangMatch) {
    const bang = bangMatch[1].toLowerCase();
    const query = bangMatch[2].trim();
    if (!query) return null;
    if (bang === 'rbx' || bang === 'roblox') {
      return {
        kind: 'bang',
        bang: '!rbx',
        label: `Search Roblox for "${query}"`,
        query,
        url: `https://www.roblox.com/discover/?Keyword=${encodeURIComponent(query)}`,
        title: `${query} - Roblox`,
      };
    }
    if (bang === 'tw' || bang === 'twitch') {
      return {
        kind: 'bang',
        bang: '!tw',
        label: `Search Twitch for "${query}"`,
        query,
        url: `https://www.twitch.tv/search?term=${encodeURIComponent(query)}`,
        title: `${query} - Twitch`,
      };
    }
    if (bang === 'yt' || bang === 'youtube') {
      return {
        kind: 'bang',
        bang: '!yt',
        label: `Search YouTube for "${query}"`,
        query,
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
        title: `${query} - YouTube`,
      };
    }
    if (bang === 'w' || bang === 'wiki') {
      const slug = query.replace(/\s+/g, '_');
      return {
        kind: 'bang',
        bang: '!w',
        label: `Open Wikipedia article "${query}"`,
        query,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(slug)}`,
        title: `${query} - Wikipedia`,
      };
    }
    if (bang === 'gh' || bang === 'github') {
      return {
        kind: 'bang',
        bang: '!gh',
        label: `Search GitHub for "${query}"`,
        query,
        url: `https://github.com/search?q=${encodeURIComponent(query)}`,
        title: `${query} · GitHub Search`,
      };
    }
    if (bang === 'r' || bang === 'reddit') {
      return {
        kind: 'bang',
        bang: '!r',
        label: `Search Reddit for "${query}"`,
        query,
        url: `https://www.reddit.com/search/?q=${encodeURIComponent(query)}`,
        title: `${query} - Reddit`,
      };
    }
    if (bang === 'ddg') {
      return {
        kind: 'bang',
        bang: '!ddg',
        label: `Search DuckDuckGo for "${query}"`,
        query,
        url: `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
        title: `${query} - DuckDuckGo`,
      };
    }
    return {
      kind: 'bang',
      bang: '!g',
      label: `Search Google for "${query}"`,
      query,
      url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      title: `${query} - Google Search`,
    };
  }

  // Inline calculator expression
  const mathVal = safeEvaluateMathExpression(trimmed);
  if (mathVal !== null) {
    return {
      kind: 'math',
      expression: trimmed.replace(/^=\s*/, ''),
      value: mathVal,
      formatted: formatMathNumber(mathVal),
    };
  }

  return null;
}

export interface MinimalTabForMemorySaver {
  id: string;
  type: string;
  isPinned?: boolean;
}

/**
 * Computes which `web` tabs stay mounted live in the DOM so tab switching is instant,
 * while older background tabs gracefully enter Chrome Memory Saver sleep mode.
 */
export function computeLiveTabIdsToKeepMounted(
  tabs: MinimalTabForMemorySaver[],
  activeTabId: string,
  splitTabId: string | null,
  mruOrder: string[],
  sleepingTabIds: ReadonlySet<string>,
  maxLiveTabs = 6
): Set<string> {
  const webIds = new Set(tabs.filter((t) => t.type === 'web').map((t) => t.id));
  const keep = new Set<string>();

  // Always keep active & split tabs mounted (wakes them automatically)
  if (activeTabId && webIds.has(activeTabId)) keep.add(activeTabId);
  if (splitTabId && webIds.has(splitTabId)) keep.add(splitTabId);

  // Keep pinned web tabs unless explicitly put to sleep
  for (const tab of tabs) {
    if (tab.type === 'web' && tab.isPinned && !sleepingTabIds.has(tab.id)) {
      keep.add(tab.id);
    }
  }

  // Fill remaining budget from most-recently-used order
  for (const id of mruOrder) {
    if (keep.size >= maxLiveTabs) break;
    if (!webIds.has(id) || sleepingTabIds.has(id)) continue;
    keep.add(id);
  }

  // Fallback to open web tabs if mruOrder was incomplete
  for (const tab of tabs) {
    if (keep.size >= maxLiveTabs) break;
    if (tab.type !== 'web' || sleepingTabIds.has(tab.id)) continue;
    keep.add(tab.id);
  }

  return keep;
}

export const CLOAK_FAVICON_DATA_URLS: Record<string, string> = {
  drive:
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#0066da" d="M8.5 3.5L2 15l3.2 5.5 6.5-11.5z"/><path fill="#00ac47" d="M8.5 3.5h7L22 15h-7z"/><path fill="#ffba00" d="M5.2 20.5h13.6L22 15H8.4z"/></svg>'
    ),
  docs:
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2" fill="#4285f4"/><path fill="#fff" d="M7 8h10v1.8H7zm0 3.5h10v1.8H7zm0 3.5h7v1.8H7z"/></svg>'
    ),
  khan:
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="#14bf96"/><circle cx="12" cy="9" r="3" fill="#fff"/><path d="M6 17c1.5-3 4-4.5 6-4.5s4.5 1.5 6 4.5" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>'
    ),
  classroom:
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="18" rx="2.5" fill="#0f9d58"/><rect x="4" y="5" width="16" height="14" rx="1" fill="#1e8e3e"/><circle cx="12" cy="10" r="2.2" fill="#fff"/><path d="M8 16.5c.8-2 2.2-3 4-3s3.2 1 4 3" fill="#fff"/></svg>'
    ),
};

/**
 * Rewrites any upstream WebSocket URL (ws://, wss://, or relative) into the local
 * Linwize WebSocket proxy relay path `/ws-proxy/<ws|wss>/<host><path><search>`.
 */
export function toLinwizeWsProxyUrl(
  rawWsUrl: string,
  currentUpstreamUrl: string,
  localOrigin: string
): string {
  const trimmed = String(rawWsUrl || '').trim();
  if (!trimmed) return trimmed;
  try {
    const localParsed = new URL(localOrigin);
    const localWsProto = localParsed.protocol === 'https:' ? 'wss:' : 'ws:';
    const localWsOrigin = `${localWsProto}//${localParsed.host}`;

    // Already routed through our local WS proxy
    if (trimmed.includes('/ws-proxy/')) return trimmed;

    let resolved: URL;
    if (/^wss?:\/\//i.test(trimmed)) {
      resolved = new URL(trimmed);
    } else if (/^https?:\/\//i.test(trimmed)) {
      const httpParsed = new URL(trimmed);
      httpParsed.protocol = httpParsed.protocol === 'https:' ? 'wss:' : 'ws:';
      resolved = httpParsed;
    } else {
      const base = new URL(currentUpstreamUrl);
      const baseWs = new URL(base.toString());
      baseWs.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
      resolved = new URL(trimmed, baseWs);
    }

    // Do not rewrite local dev server / HMR sockets
    if (resolved.host === localParsed.host) {
      return trimmed;
    }

    const upstreamScheme = resolved.protocol === 'ws:' ? 'ws' : 'wss';
    return `${localWsOrigin}/ws-proxy/${upstreamScheme}/${resolved.host}${resolved.pathname}${resolved.search}`;
  } catch {
    return trimmed;
  }
}

