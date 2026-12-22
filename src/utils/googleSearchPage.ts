/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { buildStealthApiUrl, encodeStealthProxyUrl, STEALTH_XOR_KEY } from './stealthTransport';

export type GoogleSearchTab = 'all' | 'images' | 'videos' | 'news';

export interface GoogleWebResultItem {
  title: string;
  url: string;
  displayUrl: string;
  snippet: string;
  source?: string;
}

export interface GoogleImageResultItem {
  title: string;
  src: string;
  fullSrc?: string;
  sourceUrl: string;
  sourceHost: string;
}

export interface GoogleVideoResultItem {
  title: string;
  url: string;
  channel: string;
  duration?: string;
  views?: string;
  published?: string;
  thumbSrc: string;
}

export interface GoogleNewsResultItem {
  title: string;
  url: string;
  source: string;
  publishedTime?: string;
  snippet?: string;
}

export interface GoogleKnowledgePanelData {
  title: string;
  subtitle?: string;
  extract: string;
  thumbSrc?: string;
  wikiUrl: string;
}

export interface AuthenticGoogleSearchParams {
  query: string;
  tab: GoogleSearchTab;
  page: number;
  results: GoogleWebResultItem[];
  images?: GoogleImageResultItem[];
  videos?: GoogleVideoResultItem[];
  news?: GoogleNewsResultItem[];
  knowledgePanel?: GoogleKnowledgePanelData | null;
  relatedSearches?: string[];
  elapsedSec?: number;
}

export function escapeSearchHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseGoogleSearchTabFromUrl(rawUrl: string): GoogleSearchTab {
  try {
    const parsed = new URL(rawUrl);
    const tbm = (parsed.searchParams.get('tbm') || '').toLowerCase();
    const udm = (parsed.searchParams.get('udm') || '').toLowerCase();
    if (tbm === 'isch' || udm === '2') return 'images';
    if (tbm === 'vid' || udm === '7') return 'videos';
    if (tbm === 'nws' || udm === '12') return 'news';
  } catch {
    // ignore malformed URL
  }
  return 'all';
}

export function buildGoogleTabCanonicalUrl(
  query: string,
  tab: GoogleSearchTab,
  page: number = 1
): string {
  const encodedQ = encodeURIComponent(query);
  const startParam = page > 1 ? `&start=${(page - 1) * 10}` : '';
  switch (tab) {
    case 'images':
      return `https://www.google.com/search?q=${encodedQ}&udm=2`;
    case 'videos':
      return `https://www.google.com/search?q=${encodedQ}&udm=7${startParam}`;
    case 'news':
      return `https://www.google.com/search?q=${encodedQ}&tbm=nws${startParam}`;
    case 'all':
    default:
      return `https://www.google.com/search?q=${encodedQ}${startParam}`;
  }
}

export function highlightSearchTermsHtml(rawText: string, rawQuery: string): string {
  const escaped = escapeSearchHtml(rawText);
  const terms = String(rawQuery || '')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((w) => w.length >= 3)
    .slice(0, 6);
  if (terms.length === 0) return escaped;
  const pattern = new RegExp(`\\b(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');
  return escaped.replace(pattern, '<strong>$1</strong>');
}

function formatGoogleBreadcrumb(rawUrl: string): { siteName: string; host: string; breadcrumb: string } {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '');
    const parts = host.split('.');
    const primary = parts.length >= 2 ? parts[parts.length - 2] : host;
    const siteName = primary.charAt(0).toUpperCase() + primary.slice(1);
    const segs = u.pathname
      .split('/')
      .filter(Boolean)
      .slice(0, 3)
      .map((s) => {
        try {
          return decodeURIComponent(s).slice(0, 28);
        } catch {
          return s.slice(0, 28);
        }
      });
    const breadcrumb = segs.length > 0 ? `${u.protocol}//${u.hostname} › ${segs.join(' › ')}` : `${u.protocol}//${u.hostname}`;
    return { siteName, host, breadcrumb };
  } catch {
    return { siteName: 'Web', host: rawUrl, breadcrumb: rawUrl };
  }
}

function sanitizeSafeHttpUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function estimateResultCount(query: string, resultLen: number): string {
  if (resultLen === 0) return '0';
  let hash = 0;
  for (let i = 0; i < query.length; i++) {
    hash = ((hash << 5) - hash + query.charCodeAt(i)) | 0;
  }
  const base = 12_400_000 + (Math.abs(hash) % 480_000_000);
  return base.toLocaleString('en-US');
}

const GOOGLE_WORDMARK_SVG = `<svg width="92" height="30" viewBox="0 0 272 92" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Google"><path d="M115.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18C71.25 34.32 81.24 25 93.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44S80.99 39.2 80.99 47.18c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z" fill="#EA4335"/><path d="M163.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18c0-12.85 9.99-22.18 22.25-22.18s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z" fill="#FBBC05"/><path d="M209.75 26.34v39.82c0 16.38-9.66 23.07-21.08 23.07-10.75 0-17.22-7.19-19.66-13.07l8.48-3.53c1.51 3.61 5.21 7.87 11.17 7.87 7.31 0 11.84-4.51 11.84-13v-3.19h-.34c-2.18 2.69-6.38 5.04-11.68 5.04-11.09 0-21.25-9.66-21.25-22.09 0-12.52 10.16-22.26 21.25-22.26 5.29 0 9.49 2.35 11.68 4.96h.34v-3.61h9.25zm-8.56 20.92c0-7.81-5.21-13.52-11.84-13.52-6.72 0-12.35 5.71-12.35 13.52 0 7.73 5.63 13.36 12.35 13.36 6.63 0 11.84-5.63 11.84-13.36z" fill="#4285F4"/><path d="M225 3v65h-9.5V3h9.5z" fill="#34A853"/><path d="M262.02 54.48l7.56 5.04c-2.44 3.61-8.32 9.83-18.48 9.83-12.6 0-22.01-9.74-22.01-22.18 0-13.19 9.49-22.18 20.92-22.18 11.51 0 17.14 9.16 18.98 14.11l1.01 2.52-29.65 12.28c2.27 4.45 5.8 6.72 10.75 6.72 4.96 0 8.4-2.44 10.92-6.14zm-23.27-7.98l19.82-8.23c-1.09-2.77-4.37-4.7-8.23-4.7-4.95 0-11.84 4.37-11.59 12.93z" fill="#EA4335"/><path d="M35.29 41.41V32H67c.31 1.64.47 3.58.47 5.68 0 7.06-1.93 15.79-8.15 22.01-6.05 6.3-13.78 9.66-24.02 9.66C16.32 69.35.36 53.89.36 34.91.36 15.93 16.32.47 35.3.47c10.5 0 17.98 4.12 23.6 9.49l-6.64 6.64c-4.03-3.78-9.49-6.72-16.97-6.72-13.86 0-24.7 11.17-24.7 25.03 0 13.86 10.84 25.03 24.7 25.03 8.99 0 14.11-3.61 17.39-6.89 2.66-2.66 4.41-6.46 5.1-11.65l-22.49.01z" fill="#4285F4"/></svg>`;

export function buildAuthenticGoogleSearchHtml(params: AuthenticGoogleSearchParams): string {
  const {
    query,
    tab,
    page,
    results,
    images = [],
    videos = [],
    news = [],
    knowledgePanel = null,
    relatedSearches = [],
    elapsedSec = 0.28,
  } = params;

  const safeQuery = escapeSearchHtml(query);
  const canonicalUrl = buildGoogleTabCanonicalUrl(query, tab, page);
  const pageTitleText = `${query} - Google Search`;
  const googleHomeUrl = 'https://www.google.com/';

  const tabItems: Array<{ id: GoogleSearchTab; label: string; url: string }> = [
    { id: 'all', label: 'All', url: buildGoogleTabCanonicalUrl(query, 'all', 1) },
    { id: 'images', label: 'Images', url: buildGoogleTabCanonicalUrl(query, 'images', 1) },
    { id: 'videos', label: 'Videos', url: buildGoogleTabCanonicalUrl(query, 'videos', 1) },
    { id: 'news', label: 'News', url: buildGoogleTabCanonicalUrl(query, 'news', 1) },
  ];

  const tabsHtml = tabItems
    .map((t) => {
      const href = encodeStealthProxyUrl(t.url);
      const activeCls = t.id === tab ? ' active' : '';
      return `<a class="g-tab${activeCls}" href="${escapeSearchHtml(href)}" data-real-href="${escapeSearchHtml(t.url)}">${t.label}</a>`;
    })
    .join('\n');

  let mainContentHtml = '';

  if (tab === 'images') {
    const tilesHtml =
      images.length > 0
        ? images
            .map((img, idx) => {
              const safeSourceUrl = sanitizeSafeHttpUrl(img.sourceUrl) || googleHomeUrl;
              const proxiedHref = encodeStealthProxyUrl(safeSourceUrl);
              const iconSrc = buildStealthApiUrl(`/api/favicon?domain=${encodeURIComponent(img.sourceHost)}&fv=2`);
              const fullSrc = img.fullSrc || img.src;
              return `<figure class="gi-tile" data-idx="${idx}" data-src="${escapeSearchHtml(fullSrc)}" data-title="${escapeSearchHtml(img.title)}" data-host="${escapeSearchHtml(img.sourceHost)}" data-url="${escapeSearchHtml(safeSourceUrl)}">
  <div class="gi-thumb-wrap">
    <img class="gi-thumb" src="${escapeSearchHtml(img.src)}" alt="${escapeSearchHtml(img.title)}" loading="lazy" onerror="this.closest('.gi-tile').style.display='none'" />
  </div>
  <figcaption class="gi-cap">
    <div class="gi-src"><img class="gi-ico" src="${escapeSearchHtml(iconSrc)}" alt="" onerror="this.style.display='none'" /><span>${escapeSearchHtml(img.sourceHost)}</span></div>
    <a class="gi-title" href="${escapeSearchHtml(proxiedHref)}" data-real-href="${escapeSearchHtml(safeSourceUrl)}">${escapeSearchHtml(img.title.slice(0, 56))}</a>
  </figcaption>
</figure>`;
            })
            .join('\n')
        : `<div class="g-empty">No images found for <strong>${safeQuery}</strong>. Try another search term.</div>`;

    mainContentHtml = `<section class="gi-grid-wrap">
  <div class="gi-grid" id="giGrid">${tilesHtml}</div>
</section>
<div class="gi-modal" id="giModal" hidden>
  <div class="gi-modal-backdrop" id="giModalClose"></div>
  <div class="gi-modal-card">
    <button type="button" class="gi-modal-x" id="giModalX" aria-label="Close">&times;</button>
    <div class="gi-modal-img-box"><img id="giModalImg" src="" alt="" /></div>
    <div class="gi-modal-foot">
      <div>
        <div class="gi-modal-host" id="giModalHost"></div>
        <div class="gi-modal-title" id="giModalTitle"></div>
      </div>
      <a class="gi-visit-btn" id="giModalVisit" href="#" data-real-href="">Visit</a>
    </div>
  </div>
</div>`;
  } else if (tab === 'videos') {
    const cardsHtml =
      videos.length > 0
        ? videos
            .map((vid) => {
              const safeUrl = sanitizeSafeHttpUrl(vid.url);
              if (!safeUrl) return '';
              const proxiedHref = encodeStealthProxyUrl(safeUrl);
              const { host } = formatGoogleBreadcrumb(safeUrl);
              const iconSrc = buildStealthApiUrl(`/api/favicon?domain=${encodeURIComponent(host)}&fv=2`);
              const metaParts = [vid.channel, vid.views, vid.published].filter(Boolean).join(' · ');
              return `<article class="gv-card">
  <div class="g-site">
    <span class="g-ico-wrap"><img class="g-ico" src="${escapeSearchHtml(iconSrc)}" alt="" loading="lazy" onerror="this.style.display='none'" /></span>
    <div class="g-site-meta">
      <div class="g-site-name">${escapeSearchHtml(host === 'youtube.com' ? 'YouTube' : host)}</div>
      <div class="g-site-url">${escapeSearchHtml(vid.channel || host)}</div>
    </div>
  </div>
  <a class="g-title" href="${escapeSearchHtml(proxiedHref)}" data-real-href="${escapeSearchHtml(safeUrl)}">${escapeSearchHtml(vid.title)}</a>
  <div class="gv-body">
    <a class="gv-thumb-link" href="${escapeSearchHtml(proxiedHref)}" data-real-href="${escapeSearchHtml(safeUrl)}">
      <img class="gv-thumb" src="${escapeSearchHtml(vid.thumbSrc)}" alt="${escapeSearchHtml(vid.title)}" loading="lazy" />
      ${vid.duration ? `<span class="gv-dur">${escapeSearchHtml(vid.duration)}</span>` : ''}
      <span class="gv-play" aria-hidden="true">&#9654;</span>
    </a>
    <div class="gv-meta">${escapeSearchHtml(metaParts || 'Watch video')}</div>
  </div>
</article>`;
            })
            .join('\n')
        : `<div class="g-empty">No videos matched <strong>${safeQuery}</strong>. Try different keywords.</div>`;

    mainContentHtml = `<div class="g-layout">
  <div class="g-col-main">
    <div class="g-stats">About ${estimateResultCount(query + ' video', videos.length)} results (${elapsedSec.toFixed(2)} seconds)</div>
    ${cardsHtml}
  </div>
</div>`;
  } else if (tab === 'news') {
    const cardsHtml =
      news.length > 0
        ? news
            .map((item) => {
              const safeUrl = sanitizeSafeHttpUrl(item.url);
              if (!safeUrl) return '';
              const proxiedHref = encodeStealthProxyUrl(safeUrl);
              const { host } = formatGoogleBreadcrumb(safeUrl);
              const iconSrc = buildStealthApiUrl(`/api/favicon?domain=${encodeURIComponent(host)}&fv=2`);
              return `<article class="gn-card">
  <div class="gn-pub">
    <img class="gn-ico" src="${escapeSearchHtml(iconSrc)}" alt="" loading="lazy" onerror="this.style.display='none'" />
    <span>${escapeSearchHtml(item.source || host)}</span>
  </div>
  <a class="g-title" href="${escapeSearchHtml(proxiedHref)}" data-real-href="${escapeSearchHtml(safeUrl)}">${escapeSearchHtml(item.title)}</a>
  ${item.snippet ? `<p class="g-snip">${highlightSearchTermsHtml(item.snippet, query)}</p>` : ''}
  ${item.publishedTime ? `<div class="gn-time">${escapeSearchHtml(item.publishedTime)}</div>` : ''}
</article>`;
            })
            .join('\n')
        : `<div class="g-empty">No recent news matched <strong>${safeQuery}</strong>.</div>`;

    mainContentHtml = `<div class="g-layout">
  <div class="g-col-main">
    <div class="g-stats">About ${estimateResultCount(query + ' news', news.length)} results (${elapsedSec.toFixed(2)} seconds)</div>
    ${cardsHtml}
  </div>
</div>`;
  } else {
    // Authentic Google All tab
    const cardsHtml =
      results.length > 0
        ? results
            .map((item) => {
              const safeUrl = sanitizeSafeHttpUrl(item.url);
              if (!safeUrl) return '';
              const { siteName, host, breadcrumb } = formatGoogleBreadcrumb(safeUrl);
              const proxiedHref = encodeStealthProxyUrl(safeUrl);
              const iconSrc = buildStealthApiUrl(`/api/favicon?domain=${encodeURIComponent(host)}&fv=2`);
              return `<article class="g-card">
  <div class="g-site">
    <span class="g-ico-wrap"><img class="g-ico" src="${escapeSearchHtml(iconSrc)}" alt="" loading="lazy" onerror="this.style.display='none'" /></span>
    <div class="g-site-meta">
      <div class="g-site-name">${escapeSearchHtml(siteName)}</div>
      <div class="g-site-url">${escapeSearchHtml(breadcrumb.slice(0, 76))}</div>
    </div>
  </div>
  <a class="g-title" href="${escapeSearchHtml(proxiedHref)}" data-real-href="${escapeSearchHtml(safeUrl)}"><h3>${escapeSearchHtml(item.title)}</h3></a>
  <p class="g-snip">${highlightSearchTermsHtml(item.snippet || '', query)}</p>
</article>`;
            })
            .join('\n')
        : `<div class="g-empty">Your search - <strong>${safeQuery}</strong> - did not match any documents.<br/><br/>Suggestions: Make sure all words are spelled correctly, or try more general keywords.</div>`;

    const cleanRelated = relatedSearches
      .filter((s) => s && s.toLowerCase() !== query.toLowerCase())
      .slice(0, 6);
    const relatedHtml =
      cleanRelated.length > 0
        ? `<section class="g-related">
  <h2 class="g-related-h">People also search for</h2>
  <div class="g-related-grid">
    ${cleanRelated
      .map((term) => {
        const relUrl = buildGoogleTabCanonicalUrl(term, 'all', 1);
        const relHref = encodeStealthProxyUrl(relUrl);
        return `<a class="g-rel-chip" href="${escapeSearchHtml(relHref)}" data-real-href="${escapeSearchHtml(relUrl)}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#5f6368" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><span>${escapeSearchHtml(term)}</span></a>`;
      })
      .join('\n')}
  </div>
</section>`
        : '';

    const startPage = Math.max(1, page - 2);
    const pageNums = Array.from({ length: 6 }, (_, i) => startPage + i);
    const prevUrl = page > 1 ? buildGoogleTabCanonicalUrl(query, 'all', page - 1) : '';
    const nextUrl = buildGoogleTabCanonicalUrl(query, 'all', page + 1);
    const pagerHtml = `<nav class="g-pager" aria-label="Pagination">
  <div class="g-pager-brand" aria-hidden="true">
    <span style="color:#4285f4">G</span>${pageNums
      .map((p) => `<span style="color:${p === page ? '#ea4335' : '#fbbc05'}">o</span>`)
      .join('')}<span style="color:#4285f4">g</span><span style="color:#34a853">l</span><span style="color:#ea4335">e</span>
  </div>
  <div class="g-pager-links">
    ${prevUrl ? `<a class="g-pg-nav" href="${escapeSearchHtml(encodeStealthProxyUrl(prevUrl))}" data-real-href="${escapeSearchHtml(prevUrl)}">&lsaquo; Previous</a>` : ''}
    ${pageNums
      .map((p) => {
        if (p === page) return `<span class="g-pg-cur">${p}</span>`;
        const pUrl = buildGoogleTabCanonicalUrl(query, 'all', p);
        return `<a class="g-pg-num" href="${escapeSearchHtml(encodeStealthProxyUrl(pUrl))}" data-real-href="${escapeSearchHtml(pUrl)}">${p}</a>`;
      })
      .join('')}
    <a class="g-pg-nav" href="${escapeSearchHtml(encodeStealthProxyUrl(nextUrl))}" data-real-href="${escapeSearchHtml(nextUrl)}">Next &rsaquo;</a>
  </div>
</nav>`;

    const kpHtml =
      knowledgePanel && page === 1
        ? `<aside class="g-kp" aria-label="Knowledge panel">
  <div class="g-kp-head">
    <div class="g-kp-titles">
      <div class="g-kp-title">${escapeSearchHtml(knowledgePanel.title)}</div>
      ${knowledgePanel.subtitle ? `<div class="g-kp-sub">${escapeSearchHtml(knowledgePanel.subtitle)}</div>` : ''}
    </div>
    ${
      knowledgePanel.thumbSrc
        ? `<img class="g-kp-thumb" src="${escapeSearchHtml(knowledgePanel.thumbSrc)}" alt="${escapeSearchHtml(knowledgePanel.title)}" loading="lazy" onerror="this.style.display='none'" />`
        : ''
    }
  </div>
  <div class="g-kp-body">
    <p>${escapeSearchHtml(knowledgePanel.extract.slice(0, 420))}${knowledgePanel.extract.length > 420 ? '…' : ''}</p>
    <a class="g-kp-wiki" href="${escapeSearchHtml(encodeStealthProxyUrl(knowledgePanel.wikiUrl))}" data-real-href="${escapeSearchHtml(knowledgePanel.wikiUrl)}">Wikipedia</a>
  </div>
</aside>`
        : '';

    mainContentHtml = `<div class="g-layout">
  <div class="g-col-main" id="rso">
    <div class="g-stats">About ${estimateResultCount(query, results.length)} results (${elapsedSec.toFixed(2)} seconds)</div>
    ${cardsHtml}
    ${relatedHtml}
    ${pagerHtml}
  </div>
  ${kpHtml}
</div>`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeSearchHtml(pageTitleText)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, Roboto, 'Segoe UI', system-ui, -apple-system, sans-serif; background: #fff; color: #202124; }
  .g-header { position: sticky; top: 0; z-index: 30; background: #fff; border-bottom: 1px solid #ebebeb; padding: 18px 24px 0; }
  .g-top { display: flex; align-items: center; gap: 28px; max-width: 1120px; }
  .g-logo { display: inline-flex; align-items: center; text-decoration: none; flex-shrink: 0; }
  .g-search-wrap { position: relative; flex: 1; max-width: 690px; }
  .g-form { display: flex; align-items: center; background: #fff; border: 1px solid #dfe1e5; border-radius: 24px; padding: 0 12px 0 18px; height: 46px; box-shadow: 0 2px 5px 1px rgba(64,60,67,0.12); transition: box-shadow .15s, border-color .15s; }
  .g-form:hover, .g-form:focus-within { box-shadow: 0 2px 8px 1px rgba(64,60,67,0.22); border-color: rgba(223,225,229,0); }
  .g-form.ac-open { border-radius: 24px 24px 0 0; border-bottom: 1px solid #e8eaed; }
  .g-input { flex: 1; border: none; outline: none; font-size: 16px; color: #202124; background: transparent; min-width: 0; }
  .g-clear { border: none; background: transparent; color: #70757a; font-size: 20px; line-height: 1; cursor: pointer; padding: 4px 8px; display: inline-flex; align-items: center; }
  .g-clear:hover { color: #202124; }
  .g-divider { width: 1px; height: 24px; background: #dadce0; margin: 0 6px; }
  .g-submit { border: none; background: transparent; color: #4285f4; cursor: pointer; padding: 6px 8px; display: inline-flex; align-items: center; border-radius: 50%; }
  .g-submit:hover { background: #f1f3f4; }
  .g-ac { position: absolute; top: 46px; left: 0; right: 0; background: #fff; border-radius: 0 0 24px 24px; box-shadow: 0 6px 12px rgba(32,33,36,0.22); padding: 6px 0 12px; z-index: 50; }
  .g-ac-item { display: flex; align-items: center; gap: 12px; padding: 7px 18px; font-size: 15px; color: #202124; cursor: pointer; }
  .g-ac-item:hover, .g-ac-item.active { background: #f1f3f4; }
  .g-tabs { display: flex; gap: 22px; margin-top: 12px; padding-left: 120px; font-size: 14px; color: #5f6368; }
  .g-tab { padding: 0 4px 11px; text-decoration: none; color: #5f6368; border-bottom: 3px solid transparent; font-weight: 500; }
  .g-tab:hover { color: #202124; }
  .g-tab.active { color: #1a73e8; border-bottom-color: #1a73e8; }
  .g-layout { display: flex; align-items: flex-start; gap: 44px; max-width: 1180px; margin: 12px 0 56px 144px; padding: 0 20px 0 0; }
  .g-col-main { flex: 1; min-width: 0; max-width: 652px; }
  .g-stats { font-size: 13px; color: #70757a; margin: 4px 0 18px; }
  .g-card { margin-bottom: 28px; }
  .g-site { display: flex; align-items: center; gap: 11px; margin-bottom: 4px; }
  .g-ico-wrap { width: 28px; height: 28px; border-radius: 50%; background: #f1f3f4; border: 1px solid #e8eaed; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden; }
  .g-ico { width: 18px; height: 18px; object-fit: contain; }
  .g-site-meta { min-width: 0; }
  .g-site-name { font-size: 14px; color: #202124; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .g-site-url { font-size: 12px; color: #4d5156; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .g-title { display: inline-block; color: #1a0dab; text-decoration: none; margin: 2px 0 3px; }
  .g-title h3 { margin: 0; font-size: 20px; font-weight: 400; line-height: 1.3; }
  .g-title:hover { text-decoration: underline; }
  .g-title:visited { color: #681da8; }
  .g-snip { margin: 0; font-size: 14px; line-height: 1.58; color: #4d5156; }
  .g-snip strong { color: #3c4043; font-weight: 700; }
  .g-kp { width: 344px; flex-shrink: 0; border: 1px solid #dadce0; border-radius: 12px; overflow: hidden; background: #fff; margin-top: 24px; }
  .g-kp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px 16px 12px; border-bottom: 1px solid #ebebeb; }
  .g-kp-title { font-size: 24px; font-weight: 400; line-height: 1.2; color: #202124; }
  .g-kp-sub { font-size: 13px; color: #5f6368; margin-top: 4px; }
  .g-kp-thumb { width: 84px; height: 84px; border-radius: 8px; object-fit: cover; flex-shrink: 0; background: #f1f3f4; }
  .g-kp-body { padding: 14px 16px 16px; font-size: 13.5px; line-height: 1.58; color: #4d5156; }
  .g-kp-body p { margin: 0 0 10px; }
  .g-kp-wiki { color: #1a0dab; text-decoration: none; font-weight: 500; }
  .g-kp-wiki:hover { text-decoration: underline; }
  .g-related { margin: 30px 0 24px; padding-top: 18px; border-top: 1px solid #ebebeb; }
  .g-related-h { margin: 0 0 14px; font-size: 20px; font-weight: 400; color: #202124; }
  .g-related-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .g-rel-chip { display: flex; align-items: center; gap: 10px; padding: 11px 16px; border-radius: 24px; background: #f1f3f4; color: #202124; text-decoration: none; font-size: 14px; font-weight: 500; }
  .g-rel-chip:hover { background: #e8eaed; }
  .g-pager { margin-top: 34px; text-align: center; }
  .g-pager-brand { font-size: 30px; font-weight: 700; letter-spacing: 2px; margin-bottom: 6px; user-select: none; }
  .g-pager-links { display: inline-flex; align-items: center; gap: 14px; font-size: 14px; }
  .g-pg-num, .g-pg-nav { color: #1a73e8; text-decoration: none; font-weight: 500; }
  .g-pg-num:hover, .g-pg-nav:hover { text-decoration: underline; }
  .g-pg-cur { color: #202124; font-weight: 700; }
  .g-empty { padding: 28px; border-radius: 12px; background: #f8f9fa; border: 1px solid #e8eaed; font-size: 14px; color: #3c4043; line-height: 1.6; }
  .gi-grid-wrap { padding: 20px 24px 48px; }
  .gi-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 16px; }
  .gi-tile { margin: 0; cursor: pointer; display: flex; flex-direction: column; }
  .gi-thumb-wrap { height: 168px; border-radius: 12px; overflow: hidden; background: #f1f3f4; display: flex; align-items: center; justify-content: center; transition: box-shadow .15s, transform .15s; }
  .gi-tile:hover .gi-thumb-wrap { box-shadow: 0 4px 14px rgba(32,33,36,0.2); transform: translateY(-1px); }
  .gi-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }
  .gi-cap { padding: 6px 2px 0; }
  .gi-src { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #5f6368; }
  .gi-ico { width: 14px; height: 14px; border-radius: 2px; object-fit: contain; }
  .gi-title { display: block; font-size: 13px; color: #202124; text-decoration: none; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gi-title:hover { text-decoration: underline; }
  .gi-modal { position: fixed; inset: 0; z-index: 100; display: flex; align-items: center; justify-content: center; }
  .gi-modal[hidden] { display: none; }
  .gi-modal-backdrop { position: absolute; inset: 0; background: rgba(0,0,0,0.68); }
  .gi-modal-card { position: relative; z-index: 1; width: min(720px, 92vw); max-height: 88vh; background: #202124; color: #e8eaed; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
  .gi-modal-x { position: absolute; top: 10px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: none; background: rgba(0,0,0,0.55); color: #fff; font-size: 22px; cursor: pointer; z-index: 2; }
  .gi-modal-img-box { background: #131314; display: flex; align-items: center; justify-content: center; max-height: 62vh; overflow: hidden; padding: 12px; }
  .gi-modal-img-box img { max-width: 100%; max-height: 58vh; object-fit: contain; border-radius: 6px; }
  .gi-modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 18px; }
  .gi-modal-host { font-size: 12px; color: #9aa0a6; }
  .gi-modal-title { font-size: 15px; font-weight: 500; color: #fff; margin-top: 2px; }
  .gi-visit-btn { padding: 9px 20px; border-radius: 20px; background: #8ab4f8; color: #202124; text-decoration: none; font-size: 13.5px; font-weight: 600; flex-shrink: 0; }
  .gv-card { margin-bottom: 24px; padding-bottom: 18px; border-bottom: 1px solid #f1f3f4; }
  .gv-body { display: flex; align-items: flex-start; gap: 14px; margin-top: 8px; }
  .gv-thumb-link { position: relative; width: 178px; height: 100px; border-radius: 10px; overflow: hidden; background: #000; flex-shrink: 0; display: block; }
  .gv-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }
  .gv-dur { position: absolute; bottom: 6px; right: 6px; padding: 2px 6px; border-radius: 4px; background: rgba(0,0,0,0.8); color: #fff; font-size: 11px; font-weight: 600; }
  .gv-play { position: absolute; inset: 0; margin: auto; width: 34px; height: 34px; border-radius: 50%; background: rgba(0,0,0,0.62); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 13px; }
  .gv-meta { font-size: 13px; color: #5f6368; line-height: 1.5; }
  .gn-card { margin-bottom: 22px; padding-bottom: 18px; border-bottom: 1px solid #ebebeb; }
  .gn-pub { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #3c4043; font-weight: 500; margin-bottom: 4px; }
  .gn-ico { width: 16px; height: 16px; border-radius: 3px; object-fit: contain; }
  .gn-time { font-size: 12px; color: #70757a; margin-top: 6px; }
  @media (max-width: 980px) { .g-layout { margin-left: 24px; flex-direction: column; } .g-kp { width: 100%; max-width: 652px; } .g-tabs { padding-left: 0; } }
  @media (max-width: 600px) { .g-top { gap: 12px; } .g-related-grid { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<header class="g-header">
  <div class="g-top">
    <a class="g-logo" href="${escapeSearchHtml(encodeStealthProxyUrl(googleHomeUrl))}" data-real-href="${escapeSearchHtml(googleHomeUrl)}" aria-label="Go to Google Home">${GOOGLE_WORDMARK_SVG}</a>
    <div class="g-search-wrap">
      <form class="g-form" id="gSearchForm" role="search">
        <input class="g-input" id="gSearchInput" name="q" type="text" value="${safeQuery}" aria-label="Search" autocomplete="off" spellcheck="false" />
        <button class="g-clear" id="gClearBtn" type="button" aria-label="Clear">&times;</button>
        <span class="g-divider" aria-hidden="true"></span>
        <button class="g-submit" type="submit" aria-label="Google Search">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </button>
      </form>
      <div class="g-ac" id="gAcList" hidden></div>
    </div>
  </div>
  <nav class="g-tabs" aria-label="Search modes">
    ${tabsHtml}
  </nav>
</header>
<main>
  ${mainContentHtml}
</main>
<script>
(function(){
  var canonical = ${JSON.stringify(canonicalUrl).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')};
  var pageTitle = ${JSON.stringify(pageTitleText).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')};
  var activeTab = ${JSON.stringify(tab).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')};
  var k = ${JSON.stringify(STEALTH_XOR_KEY)};
  function encodeStealth(raw){
    var bytes = new TextEncoder().encode(raw);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ^ k[i % k.length]);
    return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  }
  function goToUrl(nextUrl){
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: nextUrl }, '*');
        return;
      }
    } catch (e) {}
    window.location.assign('/c/' + encodeStealth(nextUrl));
  }
  function buildQueryUrl(q){
    var enc = encodeURIComponent(q);
    if (activeTab === 'images') return 'https://www.google.com/search?q=' + enc + '&udm=2';
    if (activeTab === 'videos') return 'https://www.google.com/search?q=' + enc + '&udm=7';
    if (activeTab === 'news') return 'https://www.google.com/search?q=' + enc + '&tbm=nws';
    return 'https://www.google.com/search?q=' + enc;
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'LINWIZE_PROXY_READY', url: canonical, title: pageTitle }, '*');
      window.parent.postMessage({ type: 'LINWIZE_PROXY_TITLE', url: canonical, title: pageTitle }, '*');
    }
  } catch (e) {}

  var form = document.getElementById('gSearchForm');
  var input = document.getElementById('gSearchInput');
  var clearBtn = document.getElementById('gClearBtn');
  var acList = document.getElementById('gAcList');
  var acItems = [];
  var acIdx = -1;
  var acTimer = null;

  function closeAc(){
    if (acList) { acList.hidden = true; acList.innerHTML = ''; }
    if (form) form.classList.remove('ac-open');
    acItems = [];
    acIdx = -1;
  }
  function renderAc(items){
    acItems = items.slice(0, 7);
    acIdx = -1;
    if (!acList || acItems.length === 0) { closeAc(); return; }
    acList.innerHTML = '';
    for (var i = 0; i < acItems.length; i++) {
      var row = document.createElement('div');
      row.className = 'g-ac-item';
      row.textContent = acItems[i];
      (function(term){
        row.addEventListener('mousedown', function(ev){
          ev.preventDefault();
          if (input) input.value = term;
          closeAc();
          goToUrl(buildQueryUrl(term));
        });
      })(acItems[i]);
      acList.appendChild(row);
    }
    acList.hidden = false;
    if (form) form.classList.add('ac-open');
  }

  if (clearBtn && input) {
    clearBtn.addEventListener('click', function(){
      input.value = '';
      input.focus();
      closeAc();
    });
  }
  if (input) {
    input.addEventListener('input', function(){
      var val = String(input.value || '').trim();
      if (acTimer) clearTimeout(acTimer);
      if (val.length < 2) { closeAc(); return; }
      acTimer = setTimeout(function(){
        var tok = encodeStealth('q=' + encodeURIComponent(val));
        fetch('/s/ac?t=' + tok)
          .then(function(r){ return r.ok ? r.json() : { suggestions: [] }; })
          .then(function(d){
            if (document.activeElement === input && Array.isArray(d && d.suggestions)) {
              renderAc(d.suggestions);
            }
          })
          .catch(function(){});
      }, 150);
    });
    input.addEventListener('keydown', function(ev){
      if (!acList || acList.hidden || acItems.length === 0) return;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        acIdx = (acIdx + 1) % acItems.length;
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        acIdx = (acIdx - 1 + acItems.length) % acItems.length;
      } else if (ev.key === 'Escape') {
        closeAc();
        return;
      } else {
        return;
      }
      var nodes = acList.querySelectorAll('.g-ac-item');
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].classList.toggle('active', i === acIdx);
      }
      if (acIdx >= 0 && acItems[acIdx]) input.value = acItems[acIdx];
    });
    input.addEventListener('blur', function(){ setTimeout(closeAc, 160); });
  }
  if (form && input) {
    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      var q = String(input.value || '').trim();
      if (!q) return;
      closeAc();
      goToUrl(buildQueryUrl(q));
    });
  }

  // Image preview modal for Images tab
  var giModal = document.getElementById('giModal');
  var giModalImg = document.getElementById('giModalImg');
  var giModalHost = document.getElementById('giModalHost');
  var giModalTitle = document.getElementById('giModalTitle');
  var giModalVisit = document.getElementById('giModalVisit');
  function closeGiModal(){ if (giModal) giModal.hidden = true; }
  var giClose = document.getElementById('giModalClose');
  var giX = document.getElementById('giModalX');
  if (giClose) giClose.addEventListener('click', closeGiModal);
  if (giX) giX.addEventListener('click', closeGiModal);

  document.addEventListener('click', function(ev){
    var a = ev.target && ev.target.closest ? ev.target.closest('a[data-real-href]') : null;
    if (a) {
      var realHref = a.getAttribute('data-real-href');
      if (realHref && /^https?:\\/\\//i.test(realHref)) {
        ev.preventDefault();
        goToUrl(realHref);
        return;
      }
    }
    var tile = ev.target && ev.target.closest ? ev.target.closest('.gi-tile') : null;
    if (tile && giModal && giModalImg && giModalHost && giModalTitle && giModalVisit) {
      giModalImg.src = tile.getAttribute('data-src') || '';
      giModalHost.textContent = tile.getAttribute('data-host') || '';
      giModalTitle.textContent = tile.getAttribute('data-title') || '';
      var u = tile.getAttribute('data-url') || '';
      giModalVisit.setAttribute('data-real-href', u);
      giModalVisit.href = u ? '/c/' + encodeStealth(u) : '#';
      giModal.hidden = false;
    }
  });
})();
</script>
</body>
</html>`;
}
