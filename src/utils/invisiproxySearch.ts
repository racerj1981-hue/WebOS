/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { isAdOrTrackerSearchUrl, type SearchResultItem } from './searchParsers';

export const INVISI_SEARCH_ENGINES = [
  'InvisiSearch',
  'DuckDuckGo',
  'Bing',
  'Brave',
  'Startpage',
  'Google',
] as const;

export type InvisiSearchEngine = (typeof INVISI_SEARCH_ENGINES)[number];

const MAX_QUERY_LENGTH = 250;
const MIN_PAGE = 1;
const MAX_PAGE = 10;

export function escapeHtml(input: string): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeSearchQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH);
}

export function normalizeSearchPage(raw: unknown): number {
  const parsed = parseInt(String(raw ?? '1'), 10);
  if (!Number.isFinite(parsed) || parsed < MIN_PAGE) return MIN_PAGE;
  return Math.min(parsed, MAX_PAGE);
}

export function normalizeSearchEngine(raw: unknown): InvisiSearchEngine {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const match = INVISI_SEARCH_ENGINES.find((engine) => engine.toLowerCase() === value);
  return match ?? 'InvisiSearch';
}

export function isSafeSearchResultUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || !host.includes('.')) {
      // Reject bare hostnames (localhost, intranet) and non-FQDN targets
      return false;
    }
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (a > 255 || b > 255 || Number(ipv4[3]) > 255 || Number(ipv4[4]) > 255) return false;
      if (a === 127 || a === 10 || a === 0) return false;
      if (a === 169 && b === 254) return false;
      if (a === 192 && b === 168) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
    }
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getExternalEngineUrl(
  engine: InvisiSearchEngine,
  query: string
): { label: string; url: string } | null {
  const cleanQuery = sanitizeSearchQuery(query);
  if (!cleanQuery) return null;
  const encoded = encodeURIComponent(cleanQuery);
  switch (engine) {
    case 'Bing':
      return { label: 'Bing', url: `https://www.bing.com/search?q=${encoded}` };
    case 'DuckDuckGo':
      return { label: 'DuckDuckGo', url: `https://duckduckgo.com/?q=${encoded}` };
    case 'Brave':
      return { label: 'Brave Search', url: `https://search.brave.com/search?q=${encoded}` };
    case 'Startpage':
      return { label: 'Startpage', url: `https://www.startpage.com/sp/search?query=${encoded}` };
    case 'Google':
      return { label: 'Google', url: `https://www.google.com/search?q=${encoded}` };
    default:
      return null;
  }
}

function sourcePriority(source: string | undefined, preferredEngine: InvisiSearchEngine): number {
  const src = (source || '').toLowerCase();
  const pref = preferredEngine.toLowerCase();
  if (pref !== 'invisisearch' && src === pref) return 0;
  if (src === 'duckduckgo') return 1;
  if (src === 'bing') return 2;
  if (src === 'wikipedia') return 3;
  if (src === 'github') return 4;
  if (src === 'hacker news') return 5;
  return 6;
}

export function rankAndDedupeSearchResults(
  items: readonly SearchResultItem[],
  preferredEngine: InvisiSearchEngine = 'InvisiSearch',
  limit = 15
): SearchResultItem[] {
  const seen = new Set<string>();
  const cleaned: Array<{ item: SearchResultItem; order: number; prio: number }> = [];

  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    if (!raw || typeof raw.url !== 'string' || typeof raw.title !== 'string') continue;
    const url = raw.url.trim();
    const title = raw.title.trim();
    if (!title || !isSafeSearchResultUrl(url) || isAdOrTrackerSearchUrl(url)) continue;

    let key = url.toLowerCase();
    let displayUrl = (raw.displayUrl || '').trim();
    try {
      const parsed = new URL(url);
      key = `${parsed.hostname.replace(/^www\./, '').toLowerCase()}${parsed.pathname
        .replace(/\/+$/, '')
        .toLowerCase()}${parsed.search}`;
      if (!displayUrl) {
        displayUrl = `${parsed.hostname.replace(/^www\./, '')}${
          parsed.pathname !== '/' ? parsed.pathname.slice(0, 48) : ''
        }`;
      }
    } catch {
      continue;
    }

    if (seen.has(key)) continue;
    seen.add(key);

    cleaned.push({
      item: {
        title: title.slice(0, 180),
        url,
        displayUrl: displayUrl.slice(0, 96),
        snippet: (raw.snippet || '').trim().slice(0, 340),
        source: (raw.source || 'Web').trim().slice(0, 32),
      },
      order: i,
      prio: sourcePriority(raw.source, preferredEngine),
    });
  }

  cleaned.sort((a, b) => (a.prio !== b.prio ? a.prio - b.prio : a.order - b.order));
  return cleaned.slice(0, Math.max(1, limit)).map((entry) => entry.item);
}

export interface RenderInvisiSearchPageParams {
  query: string;
  page: number;
  engine: InvisiSearchEngine;
  results: readonly SearchResultItem[];
  elapsedMs: number;
}

export function renderInvisiSearchPage(params: RenderInvisiSearchPageParams): string {
  const query = sanitizeSearchQuery(params.query);
  const page = normalizeSearchPage(params.page);
  const engine = normalizeSearchEngine(params.engine);
  const safeResults = rankAndDedupeSearchResults(params.results, engine, 15);
  const elapsedSeconds = Math.max(0.01, Math.round((params.elapsedMs / 1000) * 100) / 100).toFixed(2);
  const directFallback = getExternalEngineUrl(engine, query);

  const pageTitle = query ? `${query} - InvisiProxy Search` : 'InvisiProxy Search';

  const engineOptionsHtml = INVISI_SEARCH_ENGINES.map((opt) => {
    const selected = opt === engine ? ' selected' : '';
    return `<option value="${escapeHtml(opt)}"${selected}>${escapeHtml(opt)}</option>`;
  }).join('');

  const resultsHtml = safeResults
    .map((item) => {
      const safeUrl = escapeHtml(item.url);
      const safeTitle = escapeHtml(item.title);
      const safeDisplay = escapeHtml(item.displayUrl || item.url);
      const safeSnippet = escapeHtml(item.snippet || 'Open this website directly inside InvisiProxy.');
      const safeSource = escapeHtml(item.source || 'Web');
      return `<article class="result-card">
  <div class="result-meta">
    <span class="result-url">${safeDisplay}</span>
    <span class="result-source">${safeSource}</span>
  </div>
  <h2 class="result-title">
    <a class="result-link" href="${safeUrl}" data-target-url="${safeUrl}" rel="noopener noreferrer">${safeTitle}</a>
  </h2>
  <p class="result-snippet">${safeSnippet}</p>
</article>`;
    })
    .join('\n');

  const directLinkHtml = directFallback
    ? `<a class="direct-engine-link" href="${escapeHtml(directFallback.url)}" data-target-url="${escapeHtml(
        directFallback.url
      )}" rel="noopener noreferrer">Open directly on ${escapeHtml(directFallback.label)} via Proxy</a>`
    : '';

  const emptyStateHtml = !query
    ? `<section class="empty-card">
  <h1>Search the Web Privately</h1>
  <p>Enter any topic or website name above. Clicking any result opens the live site through InvisiProxy LTS.</p>
</section>`
    : `<section class="empty-card">
  <h1>No results found for &ldquo;${escapeHtml(query)}&rdquo;</h1>
  <p>Try fewer or broader search terms, or enter a full website address (such as <code>wikipedia.org</code>) directly in the top bar.</p>
  ${
    directFallback
      ? `<p class="empty-actions"><a class="action-btn" href="${escapeHtml(
          directFallback.url
        )}" data-target-url="${escapeHtml(directFallback.url)}" rel="noopener noreferrer">Try on ${escapeHtml(
          directFallback.label
        )}</a></p>`
      : ''
  }
</section>`;

  const prevHref =
    page > 1
      ? `/invisiproxy/search?q=${encodeURIComponent(query)}&engine=${encodeURIComponent(engine)}&page=${page - 1}`
      : '';
  const nextHref =
    query && safeResults.length >= 6 && page < MAX_PAGE
      ? `/invisiproxy/search?q=${encodeURIComponent(query)}&engine=${encodeURIComponent(engine)}&page=${page + 1}`
      : '';

  const paginationHtml =
    query && (prevHref || nextHref)
      ? `<nav class="pagination" aria-label="Search results pagination">
  ${prevHref ? `<a class="page-btn" href="${escapeHtml(prevHref)}">Previous</a>` : '<span class="page-btn is-disabled">Previous</span>'}
  <span class="page-indicator">Page ${page}</span>
  ${nextHref ? `<a class="page-btn" href="${escapeHtml(nextHref)}">Next</a>` : '<span class="page-btn is-disabled">Next</span>'}
</nav>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0f131a;
      --surface: #171c26;
      --surface-hover: #1e2533;
      --border: #2a3345;
      --text: #eef2f7;
      --muted: #9aa7bd;
      --accent: #e64553;
      --accent-hover: #f05a67;
      --link: #7ab8ff;
      --link-hover: #a5d0ff;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .search-header {
      position: sticky;
      top: 0;
      z-index: 10;
      background: rgba(15, 19, 26, 0.94);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
      padding: 14px 20px;
    }
    body.is-embedded .search-header {
      position: static;
      padding-top: 122px;
      padding-bottom: 14px;
      background: transparent;
      backdrop-filter: none;
    }
    .search-header-inner {
      max-width: 880px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.01em;
      color: var(--text);
      text-decoration: none;
      margin-right: 4px;
      white-space: nowrap;
    }
    .brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--accent);
      display: inline-block;
    }
    .search-form {
      display: flex;
      flex: 1 1 320px;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .engine-select {
      height: 40px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 500;
      outline: none;
      cursor: pointer;
    }
    .engine-select:focus {
      border-color: var(--accent);
    }
    .query-input {
      flex: 1 1 auto;
      min-width: 0;
      height: 40px;
      padding: 0 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 15px;
      outline: none;
    }
    .query-input:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 2px rgba(230, 69, 83, 0.2);
    }
    .submit-btn {
      height: 40px;
      padding: 0 18px;
      border: none;
      border-radius: 8px;
      background: var(--accent);
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background 120ms ease;
    }
    .submit-btn:hover {
      background: var(--accent-hover);
    }
    .search-main {
      max-width: 880px;
      margin: 0 auto;
      padding: 18px 20px 44px;
    }
    .summary-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 16px;
      font-size: 13px;
      color: var(--muted);
    }
    .direct-engine-link {
      color: var(--link);
      text-decoration: none;
      font-weight: 500;
    }
    .direct-engine-link:hover {
      text-decoration: underline;
    }
    .results-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .result-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 15px 18px;
      transition: border-color 120ms ease, background 120ms ease;
    }
    .result-card:hover {
      background: var(--surface-hover);
      border-color: #3a4760;
    }
    .result-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 6px;
      font-size: 12px;
      color: var(--muted);
    }
    .result-url {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .result-source {
      flex-shrink: 0;
      font-size: 11px;
      color: #b7c3d9;
      background: rgba(255, 255, 255, 0.06);
      padding: 2px 7px;
      border-radius: 4px;
    }
    .result-title {
      margin: 0 0 6px;
      font-size: 18px;
      font-weight: 600;
      line-height: 1.3;
    }
    .result-link {
      color: var(--link);
      text-decoration: none;
    }
    .result-link:hover {
      color: var(--link-hover);
      text-decoration: underline;
    }
    .result-snippet {
      margin: 0;
      font-size: 14px;
      line-height: 1.55;
      color: #c7d1e3;
    }
    .empty-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 28px 24px;
      text-align: center;
    }
    .empty-card h1 {
      margin: 0 0 10px;
      font-size: 20px;
      font-weight: 600;
    }
    .empty-card p {
      margin: 0;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.6;
    }
    .empty-actions {
      margin-top: 16px !important;
    }
    .action-btn {
      display: inline-block;
      padding: 9px 16px;
      border-radius: 8px;
      background: var(--accent);
      color: #ffffff;
      text-decoration: none;
      font-size: 14px;
      font-weight: 600;
    }
    .action-btn:hover {
      background: var(--accent-hover);
    }
    .pagination {
      margin-top: 22px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
    }
    .page-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 90px;
      height: 36px;
      padding: 0 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      text-decoration: none;
      font-size: 13px;
      font-weight: 600;
    }
    .page-btn:hover:not(.is-disabled) {
      border-color: var(--accent);
      background: var(--surface-hover);
    }
    .page-btn.is-disabled {
      opacity: 0.45;
      pointer-events: none;
    }
    .page-indicator {
      font-size: 13px;
      color: var(--muted);
    }
    @media (max-width: 600px) {
      .search-header { padding: 12px 14px; }
      .search-main { padding: 14px 14px 36px; }
      .result-card { padding: 13px 14px; }
      .result-title { font-size: 16px; }
    }
  </style>
</head>
<body>
  <header class="search-header">
    <div class="search-header-inner">
      <a class="brand" href="/invisiproxy/search">
        <span class="brand-dot" aria-hidden="true"></span>
        <span>InvisiSearch</span>
      </a>
      <form class="search-form" action="/invisiproxy/search" method="GET" role="search">
        <select class="engine-select" name="engine" aria-label="Search Engine">
          ${engineOptionsHtml}
        </select>
        <input
          class="query-input"
          type="search"
          name="q"
          value="${escapeHtml(query)}"
          placeholder="Search the web..."
          aria-label="Search query"
          autocomplete="off"
          spellcheck="false"
        />
        <button class="submit-btn" type="submit">Search</button>
      </form>
    </div>
  </header>
  <main class="search-main">
    ${
      query && safeResults.length > 0
        ? `<div class="summary-bar">
      <span>Showing ${safeResults.length} results for <strong>${escapeHtml(query)}</strong> (${elapsedSeconds}s)</span>
      ${directLinkHtml}
    </div>
    <section class="results-list" aria-label="Search results">
      ${resultsHtml}
    </section>
    ${paginationHtml}`
        : emptyStateHtml
    }
  </main>
  <script>
    (function() {
      try {
        if (window.parent && window.parent !== window) {
          document.body.classList.add('is-embedded');
        }
      } catch (e) {}
      document.addEventListener('click', function(event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        var link = event.target && event.target.closest ? event.target.closest('a[data-target-url]') : null;
        if (!link) return;
        var targetUrl = link.getAttribute('data-target-url') || '';
        if (!/^https?:\\/\\//i.test(targetUrl)) return;
        try {
          if (window.parent && window.parent !== window && typeof window.parent.$invisiFrameNavigate === 'function') {
            event.preventDefault();
            window.parent.$invisiFrameNavigate(targetUrl);
          }
        } catch (e) {}
      });
    })();
  </script>
</body>
</html>`;
}
