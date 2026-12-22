/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import { isBotChallengePage } from './searchParsers';
import { DEFAULT_DESKTOP_CHROME_UA } from './linwizeFeatures';

export interface BridgeReadyProbe {
  finalUrl: string;
  title: string;
  textLen: number;
  htmlLen: number;
  hasSearchResults: boolean;
  hasChallengeMarker: boolean;
}

/**
 * Determines whether a live CDP page probe is still displaying a WAF/anti-bot challenge
 * (Cloudflare, AWS WAF HTTP 202 gokuProps, PerimeterX, DataDome) rather than real site content.
 */
export function isChallengeProbeActive(
  probe: BridgeReadyProbe,
  mainResponseStatus: number
): boolean {
  if (probe.hasChallengeMarker) return true;
  if (mainResponseStatus === 202 && probe.textLen < 80) return true;
  return false;
}

/**
 * Only cache Chromium bridge snapshots that resolved past any bot/WAF challenge so a temporary
 * 202/403 challenge shell is never pinned in cache for 60s.
 */
export function shouldCacheBridgeResult(status: number, html: string): boolean {
  if (!html || html.length < 400) return false;
  return !isBotChallengePage(status, html);
}

export interface ChromiumBridgeCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
}

export interface ChromiumBridgeResult {
  html: string;
  finalUrl: string;
  cookies: ChromiumBridgeCookie[];
  status: number;
}

export interface ChromiumBridgeSubresourceResult {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

/**
 * Determines whether a 403/429/503 subresource response (CSS, JS, font, image, WASM)
 * from Node fetch should be retried via Chromium's native BoringSSL TLS stack (`Network.loadNetworkResource`),
 * allowing Cloudflare-protected asset CDNs (e.g. cdn.sstatic.net, chess.com/r2/assets-chess) to load cleanly.
 */
export function shouldEscalateSubresourceToChromiumBridge(
  url: string,
  status: number,
  contentType: string,
  secFetchDest: string
): boolean {
  if (!isSafeBridgeTargetUrl(url)) return false;
  if (status !== 403 && status !== 429 && status !== 503) return false;
  const dest = String(secFetchDest || '').toLowerCase();
  if (dest === 'document' || dest === 'iframe') return false;
  if (
    dest === 'style' ||
    dest === 'script' ||
    dest === 'worker' ||
    dest === 'font' ||
    dest === 'image'
  ) {
    return true;
  }
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (/\.(?:css|m?js|woff2?|ttf|otf|eot|svg|png|jpe?g|gif|webp|avif|ico|wasm|json)$/i.test(pathname)) {
      return true;
    }
  } catch {
    return false;
  }
  const ct = String(contentType || '').toLowerCase();
  return ct.includes('text/html') && dest !== '' && dest !== 'empty';
}

const CHROMIUM_CANDIDATE_PATHS = [
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
];

const PRIVATE_IPV4_PATTERNS = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(?:1[6-9]|2\d|3[0-1])\./,
  /^100\.(?:6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./,
];

export function isPrivateOrReservedHost(rawHostname: string): boolean {
  const host = String(rawHostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1'
  ) {
    return true;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return PRIVATE_IPV4_PATTERNS.some((re) => re.test(host));
  }
  if (host.includes(':')) {
    const lower = host.toLowerCase();
    if (
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.') ||
      /^::ffff:172\.(?:1[6-9]|2\d|3[0-1])\./.test(lower)
    ) {
      return true;
    }
  }
  return false;
}

export function isSafeBridgeTargetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (!parsed.hostname || isPrivateOrReservedHost(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isDomainMatchForCookie(cookieDomain: string, targetHost: string): boolean {
  const cleanCookie = String(cookieDomain || '')
    .trim()
    .toLowerCase()
    .replace(/^\.+/, '');
  const cleanTarget = String(targetHost || '')
    .trim()
    .toLowerCase()
    .replace(/^\.+/, '');
  if (!cleanCookie || !cleanTarget) return false;
  if (cleanTarget === cleanCookie) return true;
  if (cleanTarget.endsWith(`.${cleanCookie}`)) return true;
  return false;
}

export function selectChromiumExecutablePath(envOverride?: string): string | null {
  const candidates = envOverride ? [envOverride, ...CHROMIUM_CANDIDATE_PATHS] : CHROMIUM_CANDIDATE_PATHS;
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {}
  }
  return null;
}

export function shouldEscalateToChromiumBridge(url: string, status: number, html: string): boolean {
  if (!isSafeBridgeTargetUrl(url)) return false;
  if (isBotChallengePage(status, html)) return true;

  const lowerHtml = String(html || '').toLowerCase();
  if (status === 429 && lowerHtml.length < 25000 && (lowerHtml.includes('too many requests') || lowerHtml.includes('rate limit') || lowerHtml.includes('429'))) {
    return true;
  }
  let hostname = '';
  let pathname = '';
  try {
    const parsed = new URL(url);
    hostname = parsed.hostname.toLowerCase();
    pathname = parsed.pathname.toLowerCase();
  } catch {
    return false;
  }

  // Bing search sometimes serves a 200 OK page gated by Cloudflare Turnstile before rendering #b_results
  if (
    (hostname === 'bing.com' || hostname.endsWith('.bing.com')) &&
    pathname.startsWith('/search') &&
    (lowerHtml.includes('challenges.cloudflare.com/turnstile') ||
      lowerHtml.includes('turnstile/v0/api.js') ||
      (!lowerHtml.includes('id="b_results"') && !lowerHtml.includes("id='b_results'")))
  ) {
    return true;
  }

  // Google Search JS enablement gate
  if (
    (hostname === 'google.com' || hostname.endsWith('.google.com')) &&
    pathname.startsWith('/search') &&
    (lowerHtml.includes('/httpservice/retry/enablejs') || lowerHtml.includes('sg_ss='))
  ) {
    return true;
  }

  // Generic lightweight JS WAF / anti-bot interstitials on 200/202/403/503 responses
  if (
    (lowerHtml.length < 40000 &&
      (lowerHtml.includes('__cf_chl_opt') ||
        lowerHtml.includes('/cdn-cgi/challenge-platform/') ||
        lowerHtml.includes('challenges.cloudflare.com/turnstile') ||
        lowerHtml.includes('ddos-guard') ||
        lowerHtml.includes('awswafintegration') ||
        lowerHtml.includes('window.gokuprops') ||
        lowerHtml.includes('awswafcookiedomainlist'))) ||
    (lowerHtml.length < 4500 &&
      (lowerHtml.includes('checking your browser') ||
        lowerHtml.includes('verifying you are human') ||
        lowerHtml.includes('please enable javascript and cookies')))
  ) {
    return true;
  }

  return false;
}

export function shouldBlockBridgeSubresource(reqUrl: string, resourceType: string): boolean {
  const urlStr = String(reqUrl || '').trim();
  if (!urlStr) return true;
  if (urlStr.startsWith('data:') || urlStr.startsWith('blob:') || urlStr === 'about:blank') {
    return false;
  }
  if (!isSafeBridgeTargetUrl(urlStr)) {
    return true;
  }
  if (resourceType === 'Media') {
    return true;
  }
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (
      host.endsWith('doubleclick.net') ||
      host.endsWith('googlesyndication.com') ||
      host.endsWith('googleadservices.com') ||
      host.endsWith('google-analytics.com') ||
      host === 'play.google.com' ||
      host === 'ogs.google.com' ||
      path.startsWith('/gen_204') ||
      path.startsWith('/generate_204') ||
      path.startsWith('/client_204') ||
      path.startsWith('/log') ||
      path.startsWith('/pagead/') ||
      path.startsWith('/pcs/activeview')
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

export function isGoogleSearchUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return (
      (parsed.hostname === 'google.com' ||
        parsed.hostname.endsWith('.google.com') ||
        /(^|\.)google\.[a-z]{2,3}(?:\.[a-z]{2})?$/i.test(parsed.hostname)) &&
      parsed.pathname.startsWith('/search')
    );
  } catch {
    return false;
  }
}

/**
 * Unwraps Google search result redirect paths (`/url?q=https://...` or `https://www.google.com/url?url=...`)
 * directly to the real public HTTP(S) destination URL so links open cleanly without tracker hops.
 */
export function unwrapGoogleSearchResultUrl(rawHref: string): string {
  const trimmed = String(rawHref || '').trim();
  if (!trimmed) return trimmed;
  try {
    const parsed = new URL(trimmed, 'https://www.google.com');
    if (
      /(^|\.)google\.[a-z.]+$/i.test(parsed.hostname) &&
      (parsed.pathname === '/url' || parsed.pathname === '/aclk')
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url') || '';
      if (target && isSafeBridgeTargetUrl(target)) {
        return target;
      }
    }
  } catch {}
  return trimmed;
}

/**
 * Cleans an already-hydrated Google Search DOM snapshot captured by the headless Chromium bridge:
 * - Removes duplicate re-hydrating `/xjs/_/js/` script bundles and inline `google.ml` error handlers
 *   that throw dozens of TypeErrors when re-executed on already-rendered DOM.
 * - Unwraps `/url?q=...` links to direct public URLs.
 * - Injects a tiny native interaction helper so the Google search input, clear button, and filter tabs
 *   continue working seamlessly inside Chrome with zero console errors.
 */
export function cleanHydratedGoogleSearchHtml(html: string, pageUrl: string): string {
  if (!html || !isGoogleSearchUrl(pageUrl)) return html;

  let cleaned = html
    // Remove external /xjs/ bundles and /_/js/ Google bundles that crash on already-hydrated DOM
    .replace(
      /<script\b[^>]*\bsrc\s*=\s*(?:"[^"]*(?:\/xjs\/|\/_\/js\/|gstatic\.com\/og\/|apis\.google\.com)[^"]*"|'[^']*(?:\/xjs\/|\/_\/js\/|gstatic\.com\/og\/|apis\.google\.com)[^']*')[^>]*>[\s\S]*?<\/script>/gi,
      ''
    )
    // Remove inline Google hydration/xjs scripts while preserving JSON-LD / non-JS script tags
    .replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs: string, body: string) => {
      if (/\btype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attrs)) return full;
      if (/\bdata-linwize-/i.test(attrs)) return full;
      if (!/\bsrc\s*=/i.test(attrs)) {
        // Strip inline Google runtime bootstrap scripts so already-hydrated DOM stays crisp & error-free
        return '';
      }
      return full;
    })
    // Unwrap /url?q=... redirect hrefs directly to real destination URLs
    .replace(/\bhref\s*=\s*(?:"([^"]*\/url\?[^"]*)"|'([^']*\/url\?[^']*)')/gi, (full, dVal, sVal) => {
      const raw = (dVal ?? sVal ?? '').replace(/&amp;/g, '&');
      const unwrapped = unwrapGoogleSearchResultUrl(raw);
      if (unwrapped === raw) return full;
      const escaped = unwrapped.replace(/"/g, '&quot;');
      return `href="${escaped}"`;
    });

  // Inject lightweight interactive helper for Google search box, clear button, and tabs
  const helperScript = `<script data-linwize-google-srp="true">(function(){
    var lwKey = [90,51,113,31,108,45,75,119];
    function lwEncodeStealth(raw){
      var bytes = new TextEncoder().encode(raw);
      var bin = '';
      for(var i=0;i<bytes.length;i++) bin += String.fromCharCode(bytes[i] ^ lwKey[i % lwKey.length]);
      return '/c/' + btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    }
    function wireGoogleSrp(){
      try{
        var forms = document.querySelectorAll('form[action*="/search"], form[role="search"]');
        for(var i=0;i<forms.length;i++){
          if(forms[i].__lwSrpBound) continue;
          forms[i].__lwSrpBound = true;
          forms[i].addEventListener('submit', function(ev){
            var inp = this.querySelector('textarea[name="q"], input[name="q"]');
            var q = inp ? String(inp.value || '').trim() : '';
            if(!q) return;
            ev.preventDefault();
            var nextUrl = 'https://www.google.com/search?q=' + encodeURIComponent(q);
            if(window.parent && window.parent !== window){
              window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: nextUrl, title: q + ' - Google Search' }, '*');
            } else {
              window.location.assign(lwEncodeStealth(nextUrl));
            }
          }, true);
        }
        var inputs = document.querySelectorAll('textarea[name="q"], input[name="q"]');
        for(var j=0;j<inputs.length;j++){
          if(inputs[j].__lwSrpKeyBound) continue;
          inputs[j].__lwSrpKeyBound = true;
          inputs[j].addEventListener('keydown', function(ev){
            if(ev.key === 'Enter' && !ev.shiftKey){
              var q = String(this.value || '').trim();
              if(!q) return;
              ev.preventDefault();
              var nextUrl = 'https://www.google.com/search?q=' + encodeURIComponent(q);
              if(window.parent && window.parent !== window){
                window.parent.postMessage({ type: 'LINWIZE_PROXY_NAVIGATE', url: nextUrl, title: q + ' - Google Search' }, '*');
              } else {
                window.location.assign(lwEncodeStealth(nextUrl));
              }
            }
          });
        }
        var clearBtns = document.querySelectorAll('[aria-label="Clear"], [jsname="pkjasb"]');
        for(var k=0;k<clearBtns.length;k++){
          if(clearBtns[k].__lwClearBound) continue;
          clearBtns[k].__lwClearBound = true;
          clearBtns[k].addEventListener('click', function(ev){
            ev.preventDefault();
            var inp = document.querySelector('textarea[name="q"], input[name="q"]');
            if(inp){ inp.value = ''; inp.focus(); }
          });
        }
      }catch(e){}
    }
    if(document.readyState === 'loading'){ document.addEventListener('DOMContentLoaded', wireGoogleSrp); }
    else { wireGoogleSrp(); }
  })();</script>`;

  if (/<\/body>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<\/body>/i, `${helperScript}</body>`);
  } else {
    cleaned += helperScript;
  }
  return cleaned;
}

// ---------- Pooled Headless Chromium CDP Client (Zero External Deps) ----------

interface PendingCdpCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface CachedBridgeEntry {
  result: ChromiumBridgeResult;
  expiresAt: number;
}

class PooledCdpBrowser {
  private proc: ChildProcess | null = null;
  private ws: WebSocket | null = null;
  private connectPromise: Promise<void> | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCdpCall>();
  private eventListeners = new Set<(msg: { method?: string; params?: Record<string, unknown>; sessionId?: string }) => void>();
  private activePages = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxConcurrentPages = 3;
  private readonly idleShutdownMs = 240_000;
  private readonly responseCache = new Map<string, CachedBridgeEntry>();
  private readonly inFlightPages = new Map<string, Promise<ChromiumBridgeResult | null>>();
  private readonly subresourceCache = new Map<string, { result: ChromiumBridgeSubresourceResult; expiresAt: number }>();
  private readonly inFlightSubresources = new Map<string, Promise<ChromiumBridgeSubresourceResult | null>>();
  private assetSession: { targetId: string; sessionId: string; frameId: string } | null = null;
  private assetSessionPromise: Promise<{ targetId: string; sessionId: string; frameId: string }> | null = null;
  private activeSubresources = 0;
  private readonly maxConcurrentSubresources = 8;
  private readonly subresourceCacheTtlMs = 180_000;
  private readonly subresourceCacheMaxEntries = 100;
  private readonly cacheTtlMs = 120_000;
  private readonly cacheMaxEntries = 80;

  constructor() {
    const cleanup = () => {
      this.shutdown();
    };
    process.once('exit', cleanup);
    process.once('SIGTERM', cleanup);
    process.once('SIGINT', cleanup);
  }

  private clearIdleTimer() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleIdleShutdown() {
    this.clearIdleTimer();
    if (this.activePages > 0 || this.activeSubresources > 0) return;
    this.idleTimer = setTimeout(() => {
      if (this.activePages === 0 && this.activeSubresources === 0) {
        this.shutdown();
      }
    }, this.idleShutdownMs);
    if (typeof this.idleTimer.unref === 'function') {
      this.idleTimer.unref();
    }
  }

  public shutdown() {
    this.clearIdleTimer();
    this.assetSession = null;
    this.assetSessionPromise = null;
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Chromium bridge shut down'));
    }
    this.pending.clear();
    this.eventListeners.clear();
    try {
      if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
        this.ws.close();
      }
    } catch {}
    this.ws = null;
    try {
      if (this.proc && !this.proc.killed) {
        this.proc.kill('SIGTERM');
      }
    } catch {}
    this.proc = null;
    this.connectPromise = null;
  }

  private async ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.proc && !this.proc.killed) {
      return;
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = (async () => {
      const execPath = selectChromiumExecutablePath(process.env.LINWIZE_CHROMIUM_PATH);
      if (!execPath) {
        throw new Error('Chromium executable unavailable');
      }

      const args = [
        '--headless',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-background-networking',
        '--disable-default-apps',
        '--disable-extensions',
        '--disable-sync',
        '--disable-translate',
        '--metrics-recording-only',
        '--mute-audio',
        '--no-first-run',
        '--disable-blink-features=AutomationControlled',
        '--remote-debugging-address=127.0.0.1',
        '--remote-debugging-port=0',
        '--window-size=1366,900',
        `--user-agent=${DEFAULT_DESKTOP_CHROME_UA}`,
        'about:blank',
      ];

      const child = spawn(execPath, args, {
        shell: false,
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      this.proc = child;

      const wsUrl = await new Promise<string>((resolve, reject) => {
        let stderrBuf = '';
        const bootTimer = setTimeout(() => {
          reject(new Error('Timed out waiting for Chromium DevTools endpoint'));
        }, 8000);

        child.stderr?.on('data', (chunk: Buffer) => {
          stderrBuf += chunk.toString('utf8');
          const match = stderrBuf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+)/);
          if (match?.[1]) {
            clearTimeout(bootTimer);
            resolve(match[1]);
          }
        });
        child.once('error', (err) => {
          clearTimeout(bootTimer);
          reject(err);
        });
        child.once('exit', (code) => {
          clearTimeout(bootTimer);
          if (this.proc === child) {
            this.proc = null;
            this.ws = null;
            this.connectPromise = null;
          }
          reject(new Error(`Chromium exited early with code ${code}`));
        });
      });

      const socket = new WebSocket(wsUrl);
      await new Promise<void>((resolve, reject) => {
        const openTimer = setTimeout(() => reject(new Error('CDP WebSocket open timeout')), 5000);
        socket.addEventListener('open', () => {
          clearTimeout(openTimer);
          resolve();
        });
        socket.addEventListener('error', () => {
          clearTimeout(openTimer);
          reject(new Error('CDP WebSocket error'));
        });
      });

      socket.addEventListener('message', (event) => {
        try {
          const parsed = JSON.parse(String(event.data || '{}')) as {
            id?: number;
            result?: unknown;
            error?: { message?: string };
            method?: string;
            params?: Record<string, unknown>;
            sessionId?: string;
          };
          if (typeof parsed.id === 'number') {
            const entry = this.pending.get(parsed.id);
            if (entry) {
              this.pending.delete(parsed.id);
              clearTimeout(entry.timer);
              if (parsed.error) {
                entry.reject(new Error(parsed.error.message || 'CDP command error'));
              } else {
                entry.resolve(parsed.result);
              }
            }
          } else if (parsed.method) {
            for (const listener of this.eventListeners) {
              try {
                listener(parsed);
              } catch {}
            }
          }
        } catch {}
      });

      socket.addEventListener('close', () => {
        if (this.ws === socket) {
          this.ws = null;
          this.connectPromise = null;
        }
      });

      this.ws = socket;
    })();

    try {
      await this.connectPromise;
    } catch (err) {
      this.shutdown();
      throw err;
    } finally {
      this.connectPromise = null;
    }
  }

  private send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
    timeoutMs = 8000
  ): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP socket not open'));
    }
    const id = this.nextId++;
    const payload: Record<string, unknown> = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });
      try {
        this.ws?.send(JSON.stringify(payload));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  public async warm(): Promise<void> {
    try {
      await this.ensureConnected();
      this.scheduleIdleShutdown();
    } catch {}
  }

  public async fetchPage(
    targetUrl: string,
    options?: {
      seedCookies?: Array<{ name: string; value: string; domain?: string; path?: string }>;
      timeoutMs?: number;
    }
  ): Promise<ChromiumBridgeResult | null> {
    if (!isSafeBridgeTargetUrl(targetUrl)) return null;

    const cached = this.responseCache.get(targetUrl);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    } else if (cached) {
      this.responseCache.delete(targetUrl);
    }

    const existingInFlight = this.inFlightPages.get(targetUrl);
    if (existingInFlight) {
      return existingInFlight;
    }

    const runPromise = this.fetchPageInternal(targetUrl, options);
    this.inFlightPages.set(targetUrl, runPromise);
    try {
      return await runPromise;
    } finally {
      if (this.inFlightPages.get(targetUrl) === runPromise) {
        this.inFlightPages.delete(targetUrl);
      }
    }
  }

  private async fetchPageInternal(
    targetUrl: string,
    options?: {
      seedCookies?: Array<{ name: string; value: string; domain?: string; path?: string }>;
      timeoutMs?: number;
    }
  ): Promise<ChromiumBridgeResult | null> {
    if (this.activePages >= this.maxConcurrentPages) return null;

    this.clearIdleTimer();
    this.activePages++;

    let browserContextId: string | null = null;
    let targetId: string | null = null;
    let sessionId: string | null = null;
    let removeListener: (() => void) | null = null;

    try {
      await this.ensureConnected();

      const ctxRes = await this.send<{ browserContextId: string }>('Target.createBrowserContext', {
        disposeOnDetach: true,
      });
      browserContextId = ctxRes.browserContextId;

      const targetRes = await this.send<{ targetId: string }>('Target.createTarget', {
        url: 'about:blank',
        browserContextId,
      });
      targetId = targetRes.targetId;

      const attachRes = await this.send<{ sessionId: string }>('Target.attachToTarget', {
        targetId,
        flatten: true,
      });
      sessionId = attachRes.sessionId;

      const isGoogleSearch = isGoogleSearchUrl(targetUrl);

      let domReady = false;
      let loadFired = false;
      let mainFrameId: string | null = null;
      let mainResponseStatus = 200;
      const listener = (msg: { method?: string; params?: Record<string, unknown>; sessionId?: string }) => {
        if (msg.sessionId !== sessionId) return;
        if (msg.method === 'Page.domContentEventFired') {
          domReady = true;
        } else if (msg.method === 'Page.loadEventFired') {
          domReady = true;
          loadFired = true;
        } else if (msg.method === 'Network.responseReceived') {
          const type = String(msg.params?.type || '');
          const frameId = typeof msg.params?.frameId === 'string' ? msg.params.frameId : '';
          const resp = msg.params?.response as { status?: number } | undefined;
          if (type === 'Document' && typeof resp?.status === 'number' && (!mainFrameId || !frameId || frameId === mainFrameId)) {
            mainResponseStatus = resp.status;
          }
        } else if (msg.method === 'Fetch.requestPaused') {
          const reqId = String(msg.params?.requestId || '');
          const reqObj = msg.params?.request as { url?: string } | undefined;
          const reqUrl = String(reqObj?.url || '');
          const resourceType = String(msg.params?.resourceType || '');
          if (!reqId) return;

          // During Google Search HTML capture, skip remote Image/Font/Media fetches so Chromium
          // resolves the hydrated search HTML in ~1-2s; the user's real browser loads images/fonts via /proxy/.
          const skipForFastHtmlCapture =
            isGoogleSearch && (resourceType === 'Image' || resourceType === 'Font' || resourceType === 'Media');

          if (skipForFastHtmlCapture || shouldBlockBridgeSubresource(reqUrl, resourceType)) {
            void this.send('Fetch.failRequest', { requestId: reqId, errorReason: 'BlockedByClient' }, sessionId).catch(() => {});
          } else {
            void this.send('Fetch.continueRequest', { requestId: reqId }, sessionId).catch(() => {});
          }
        }
      };

      this.eventListeners.add(listener);
      removeListener = () => this.eventListeners.delete(listener);

      // Parallelize initial CDP domain setup to eliminate sequential round-trips
      await Promise.all([
        this.send('Page.enable', {}, sessionId),
        this.send('Network.enable', {}, sessionId),
        this.send('Runtime.enable', {}, sessionId),
        this.send(
          'Emulation.setDeviceMetricsOverride',
          {
            width: 1366,
            height: 900,
            deviceScaleFactor: 1,
            mobile: false,
          },
          sessionId
        ),
        this.send(
          'Emulation.setUserAgentOverride',
          {
            userAgent: DEFAULT_DESKTOP_CHROME_UA,
            acceptLanguage: 'en-US,en;q=0.9',
            platform: 'Win32',
            userAgentMetadata: {
              brands: [
                { brand: 'Chromium', version: '134' },
                { brand: 'Not:A-Brand', version: '24' },
                { brand: 'Google Chrome', version: '134' },
              ],
              fullVersionList: [
                { brand: 'Chromium', version: '134.0.6998.89' },
                { brand: 'Not:A-Brand', version: '24.0.0.0' },
                { brand: 'Google Chrome', version: '134.0.6998.89' },
              ],
              fullVersion: '134.0.6998.89',
              platform: 'Windows',
              platformVersion: '15.0.0',
              architecture: 'x86',
              model: '',
              mobile: false,
              bitness: '64',
              wow64: false,
            },
          },
          sessionId
        ),
        this.send(
          'Network.setExtraHTTPHeaders',
          {
            headers: {
              'Accept-Language': 'en-US,en;q=0.9',
            },
          },
          sessionId
        ),
        this.send(
          'Page.addScriptToEvaluateOnNewDocument',
          {
            source: `
              try {
                Object.defineProperty(navigator, 'webdriver', { get: () => false });
                Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
                Object.defineProperty(navigator, 'vendor', { get: () => 'Google Inc.' });
                if (!window.chrome) window.chrome = { runtime: {} };
              } catch (e) {}
            `,
          },
          sessionId
        ),
        this.send(
          'Fetch.enable',
          {
            patterns: [{ urlPattern: '*', requestStage: 'Request' }],
          },
          sessionId
        ),
      ]);

      // Seed existing cookies for this origin in parallel if provided
      if (options?.seedCookies?.length) {
        const parsedTarget = new URL(targetUrl);
        await Promise.all(
          options.seedCookies
            .slice(0, 40)
            .filter((ck) => Boolean(ck.name))
            .map((ck) =>
              this.send(
                'Network.setCookie',
                {
                  name: ck.name,
                  value: ck.value,
                  domain: ck.domain || parsedTarget.hostname,
                  path: ck.path || '/',
                  secure: parsedTarget.protocol === 'https:',
                },
                sessionId || undefined
              ).catch(() => {})
            )
        );
      }

      const navRes = await this.send<{ frameId?: string }>('Page.navigate', { url: targetUrl }, sessionId, 8000);
      if (navRes?.frameId) {
        mainFrameId = navRes.frameId;
      }

      const totalBudgetMs = Math.min(Math.max(options?.timeoutMs ?? 11_000, 3500), 16_000);
      const startedAt = Date.now();

      // Wait briefly for DOMContentLoaded (do not stall on slow subresources)
      const initialWaitCap = isGoogleSearch ? 1100 : 2400;
      while (!domReady && !loadFired && Date.now() - startedAt < Math.min(initialWaitCap, totalBudgetMs - 1500)) {
        await new Promise((r) => setTimeout(r, 60));
      }

      // Phase 1: Lightweight readiness poll (~100 bytes over CDP) instead of serializing 1.7MB HTML every tick.
      // When a WAF/anti-bot challenge (Cloudflare or AWS WAF gokuProps) is detected, extend the settle window
      // within totalBudgetMs so challenge.js / Turnstile can finish and auto-reload to the real page.
      let settleDeadline = Math.min(startedAt + totalBudgetMs, Date.now() + (isGoogleSearch ? 3600 : 4500));
      let extendedForChallenge = false;
      let clickedAmazonContinue = false;
      let readyProbe: BridgeReadyProbe | null = null;

      while (Date.now() < settleDeadline) {
        const probeRes = await this.send<{ result?: { value?: string } }>(
          'Runtime.evaluate',
          {
            expression: `JSON.stringify({
              finalUrl: location.href,
              title: document.title || '',
              textLen: (document.body && document.body.innerText ? document.body.innerText.trim().length : 0),
              htmlLen: (document.documentElement ? document.documentElement.innerHTML.length : 0),
              hasSearchResults: Boolean(document.querySelector('#search h3, #rso h3, #main a h3, #b_results li')),
              hasAmazonContinue: Boolean(
                document.querySelector('form[action*="validateCaptcha"] button[type="submit"]') &&
                /continue shopping/i.test((document.body && document.body.innerText) || '')
              ),
              hasChallengeMarker: Boolean(
                typeof window.gokuProps !== 'undefined' ||
                typeof window.awsWafCookieDomainList !== 'undefined' ||
                document.querySelector('#cf-challenge-running, #challenge-running, #challenge-stage, .cf-browser-verification, #px-captcha, [data-sitekey], #challenge-container, script[src*="awswaf"], script[src*="token.awswaf.com"], script[src*="challenge.js"], form[action*="validateCaptcha"]') ||
                /just a moment|checking your browser|verifying you are human|enablejs/i.test((document.title || '') + ' ' + location.pathname)
              )
            })`,
            returnByValue: true,
          },
          sessionId,
          1500
        ).catch(() => null);

        if (probeRes?.result?.value) {
          try {
            const parsed = JSON.parse(probeRes.result.value) as BridgeReadyProbe & { hasAmazonContinue?: boolean };
            readyProbe = parsed;
            if (/google\.[^/]+\/sorry\//i.test(parsed.finalUrl || '')) {
              break;
            }
            if (parsed.hasAmazonContinue && !clickedAmazonContinue) {
              clickedAmazonContinue = true;
              extendedForChallenge = true;
              settleDeadline = Math.min(startedAt + totalBudgetMs, Date.now() + 9000);
              await this.send(
                'Runtime.evaluate',
                {
                  expression: `(function(){var btn=document.querySelector('form[action*="validateCaptcha"] button[type="submit"]');if(btn){btn.click();return true;}return false;})()`,
                  returnByValue: true,
                },
                sessionId,
                1500
              ).catch(() => null);
              await new Promise((r) => setTimeout(r, 400));
              continue;
            }
            const challengeActive = isChallengeProbeActive(parsed, mainResponseStatus);
            if (challengeActive && !extendedForChallenge) {
              extendedForChallenge = true;
              settleDeadline = Math.min(startedAt + totalBudgetMs, Date.now() + 9500);
            }
            if (
              !challengeActive &&
              parsed.htmlLen >= 1500 &&
              (parsed.hasSearchResults || (!isGoogleSearch && parsed.textLen > 120))
            ) {
              break;
            }
          } catch {}
        }
        await new Promise((r) => setTimeout(r, 110));
      }

      // Phase 2: Serialize full outerHTML ONCE when page is settled
      const snapRes = await this.send<{ result?: { value?: string } }>(
        'Runtime.evaluate',
        {
          expression: `JSON.stringify({
            html: document.documentElement ? document.documentElement.outerHTML : '',
            finalUrl: location.href
          })`,
          returnByValue: true,
        },
        sessionId,
        3000
      ).catch(() => null);

      let snapshot: { html: string; finalUrl: string } | null = null;
      if (snapRes?.result?.value) {
        try {
          snapshot = JSON.parse(snapRes.result.value) as { html: string; finalUrl: string };
        } catch {}
      }

      if (!snapshot || !snapshot.html) return null;
      const finalUrl = isSafeBridgeTargetUrl(snapshot.finalUrl) ? snapshot.finalUrl : targetUrl;
      const finalHost = new URL(finalUrl).hostname;

      const cookiesRes = await this.send<{ cookies?: ChromiumBridgeCookie[] }>(
        'Network.getCookies',
        { urls: [finalUrl, targetUrl] },
        sessionId,
        2000
      ).catch(() => ({ cookies: [] }));

      const scopedCookies = (cookiesRes.cookies || []).filter((ck) =>
        isDomainMatchForCookie(ck.domain, finalHost)
      );

      const finalHtml = cleanHydratedGoogleSearchHtml(`<!DOCTYPE html>\n${snapshot.html}`, finalUrl);

      const result: ChromiumBridgeResult = {
        html: finalHtml,
        finalUrl,
        cookies: scopedCookies,
        status: mainResponseStatus,
      };

      if (shouldCacheBridgeResult(mainResponseStatus, finalHtml)) {
        if (this.responseCache.size >= this.cacheMaxEntries) {
          const oldestKey = this.responseCache.keys().next().value;
          if (oldestKey) this.responseCache.delete(oldestKey);
        }
        this.responseCache.set(targetUrl, { result, expiresAt: Date.now() + this.cacheTtlMs });
      }

      return result;
    } catch {
      return null;
    } finally {
      if (removeListener) removeListener();
      if (targetId) {
        await this.send('Target.closeTarget', { targetId }, undefined, 1500).catch(() => {});
      }
      if (browserContextId) {
        await this.send('Target.disposeBrowserContext', { browserContextId }, undefined, 1500).catch(() => {});
      }
      this.activePages = Math.max(0, this.activePages - 1);
      this.scheduleIdleShutdown();
    }
  }

  private async ensureAssetSession(): Promise<{ targetId: string; sessionId: string; frameId: string }> {
    await this.ensureConnected();
    if (this.assetSession && this.ws && this.ws.readyState === WebSocket.OPEN) {
      return this.assetSession;
    }
    if (this.assetSessionPromise) {
      return this.assetSessionPromise;
    }
    this.assetSessionPromise = (async () => {
      const targetRes = await this.send<{ targetId: string }>('Target.createTarget', {
        url: 'about:blank',
      });
      const attachRes = await this.send<{ sessionId: string }>('Target.attachToTarget', {
        targetId: targetRes.targetId,
        flatten: true,
      });
      const sessionId = attachRes.sessionId;
      await Promise.all([
        this.send('Page.enable', {}, sessionId),
        this.send('Network.enable', {}, sessionId),
        this.send(
          'Emulation.setUserAgentOverride',
          {
            userAgent: DEFAULT_DESKTOP_CHROME_UA,
            acceptLanguage: 'en-US,en;q=0.9',
            platform: 'Win32',
            userAgentMetadata: {
              brands: [
                { brand: 'Chromium', version: '134' },
                { brand: 'Not:A-Brand', version: '24' },
                { brand: 'Google Chrome', version: '134' },
              ],
              fullVersionList: [
                { brand: 'Chromium', version: '134.0.6998.89' },
                { brand: 'Not:A-Brand', version: '24.0.0.0' },
                { brand: 'Google Chrome', version: '134.0.6998.89' },
              ],
              fullVersion: '134.0.6998.89',
              platform: 'Windows',
              platformVersion: '15.0.0',
              architecture: 'x86',
              model: '',
              mobile: false,
              bitness: '64',
              wow64: false,
            },
          },
          sessionId
        ),
      ]);
      const treeRes = await this.send<{ frameTree?: { frame?: { id?: string } } }>(
        'Page.getFrameTree',
        {},
        sessionId
      );
      const frameId = treeRes.frameTree?.frame?.id || '';
      if (!frameId) {
        throw new Error('Could not resolve asset session frameId');
      }
      const created = { targetId: targetRes.targetId, sessionId, frameId };
      this.assetSession = created;
      return created;
    })();
    try {
      return await this.assetSessionPromise;
    } catch (err) {
      this.assetSession = null;
      throw err;
    } finally {
      this.assetSessionPromise = null;
    }
  }

  public async fetchSubresource(
    targetUrl: string,
    options?: { maxBytes?: number; timeoutMs?: number }
  ): Promise<ChromiumBridgeSubresourceResult | null> {
    if (!isSafeBridgeTargetUrl(targetUrl)) return null;

    const cached = this.subresourceCache.get(targetUrl);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    } else if (cached) {
      this.subresourceCache.delete(targetUrl);
    }

    const existing = this.inFlightSubresources.get(targetUrl);
    if (existing) {
      return existing;
    }

    const runPromise = this.fetchSubresourceInternal(targetUrl, options);
    this.inFlightSubresources.set(targetUrl, runPromise);
    try {
      return await runPromise;
    } finally {
      if (this.inFlightSubresources.get(targetUrl) === runPromise) {
        this.inFlightSubresources.delete(targetUrl);
      }
    }
  }

  private async fetchSubresourceInternal(
    targetUrl: string,
    options?: { maxBytes?: number; timeoutMs?: number }
  ): Promise<ChromiumBridgeSubresourceResult | null> {
    // Wait briefly if many parallel subresources arrive together
    const queueStart = Date.now();
    while (this.activeSubresources >= this.maxConcurrentSubresources && Date.now() - queueStart < 3500) {
      await new Promise((r) => setTimeout(r, 45));
    }
    if (this.activeSubresources >= this.maxConcurrentSubresources) {
      return null;
    }

    this.clearIdleTimer();
    this.activeSubresources++;
    const maxBytes = Math.min(Math.max(options?.maxBytes ?? 5 * 1024 * 1024, 64 * 1024), 8 * 1024 * 1024);
    const timeoutMs = Math.min(Math.max(options?.timeoutMs ?? 8000, 2000), 12_000);
    let streamHandle = '';
    let activeSessionId = '';

    try {
      const session = await this.ensureAssetSession();
      activeSessionId = session.sessionId;
      const res = await this.send<{
        resource?: {
          success?: boolean;
          httpStatusCode?: number;
          headers?: Record<string, string>;
          stream?: string;
        };
      }>(
        'Network.loadNetworkResource',
        {
          frameId: session.frameId,
          url: targetUrl,
          options: { disableCache: false, includeCredentials: true },
        },
        session.sessionId,
        timeoutMs
      );

      const resource = res?.resource;
      const status = typeof resource?.httpStatusCode === 'number' ? resource.httpStatusCode : 0;
      if (!resource?.success || status < 200 || status >= 400 || !resource.stream) {
        return null;
      }
      streamHandle = resource.stream;

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      while (true) {
        const readRes = await this.send<{
          data?: string;
          base64Encoded?: boolean;
          eof?: boolean;
        }>('IO.read', { handle: streamHandle, size: 131_072 }, session.sessionId, timeoutMs);
        if (readRes.data) {
          const buf = readRes.base64Encoded
            ? Buffer.from(readRes.data, 'base64')
            : Buffer.from(readRes.data, 'utf8');
          totalBytes += buf.length;
          if (totalBytes > maxBytes) {
            return null;
          }
          chunks.push(buf);
        }
        if (readRes.eof) break;
      }

      const normalizedHeaders: Record<string, string> = {};
      if (resource.headers && typeof resource.headers === 'object') {
        for (const [k, v] of Object.entries(resource.headers)) {
          if (typeof v === 'string') {
            normalizedHeaders[k.toLowerCase()] = v;
          }
        }
      }

      const result: ChromiumBridgeSubresourceResult = {
        status,
        headers: normalizedHeaders,
        body: Buffer.concat(chunks),
      };

      if (result.body.length > 0 && result.body.length <= 1_500_000) {
        if (this.subresourceCache.size >= this.subresourceCacheMaxEntries) {
          const oldestKey = this.subresourceCache.keys().next().value;
          if (oldestKey) this.subresourceCache.delete(oldestKey);
        }
        this.subresourceCache.set(targetUrl, {
          result,
          expiresAt: Date.now() + this.subresourceCacheTtlMs,
        });
      }

      return result;
    } catch {
      this.assetSession = null;
      return null;
    } finally {
      if (streamHandle && activeSessionId) {
        await this.send('IO.close', { handle: streamHandle }, activeSessionId, 1500).catch(() => {});
      }
      this.activeSubresources = Math.max(0, this.activeSubresources - 1);
      this.scheduleIdleShutdown();
    }
  }
}

const sharedCdpBrowser = new PooledCdpBrowser();

export function warmChromiumBridge(): void {
  void sharedCdpBrowser.warm();
}

export async function fetchViaChromiumBridge(
  targetUrl: string,
  options?: {
    seedCookies?: Array<{ name: string; value: string; domain?: string; path?: string }>;
    timeoutMs?: number;
  }
): Promise<ChromiumBridgeResult | null> {
  return sharedCdpBrowser.fetchPage(targetUrl, options);
}

export async function fetchSubresourceViaChromiumBridge(
  targetUrl: string,
  options?: { maxBytes?: number; timeoutMs?: number }
): Promise<ChromiumBridgeSubresourceResult | null> {
  return sharedCdpBrowser.fetchSubresource(targetUrl, options);
}
