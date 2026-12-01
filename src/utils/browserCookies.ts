/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CookiePolicy = 'all' | 'block-third-party' | 'block-all';

export interface StoredCookieEntry {
  name: string;
  value: string;
  domain: string;
  path: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax' | 'strict' | 'none';
  expiresAt?: number;
}

export function getRegistrableDomain(hostname: string): string {
  const clean = hostname.toLowerCase().replace(/^\.+|\.+$/g, '');
  const parts = clean.split('.').filter(Boolean);
  if (parts.length <= 2) return clean;
  // Handle common 2-level public suffixes cleanly (co.uk, com.au, etc.)
  const lastTwo = parts.slice(-2).join('.');
  if (parts.length >= 3 && /^(?:co|com|org|net|gov|edu)\.[a-z]{2}$/.test(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function isCookieExpired(
  entry: Pick<StoredCookieEntry, 'expiresAt'>,
  now: number = Date.now()
): boolean {
  return typeof entry.expiresAt === 'number' && entry.expiresAt <= now;
}

export function domainMatchesCookie(requestHost: string, cookieDomain: string): boolean {
  const req = requestHost.toLowerCase().replace(/^\.+/, '');
  const dom = cookieDomain.toLowerCase().replace(/^\.+/, '');
  if (!req || !dom) return false;
  return req === dom || req.endsWith(`.${dom}`);
}

export function pathMatchesCookie(requestPath: string, cookiePath: string): boolean {
  const reqP = requestPath || '/';
  const cPath = cookiePath || '/';
  if (cPath === '/') return true;
  if (reqP === cPath) return true;
  if (reqP.startsWith(cPath)) {
    return cPath.endsWith('/') || reqP.charAt(cPath.length) === '/';
  }
  return false;
}

export function shouldAcceptCookieForPolicy(
  policy: CookiePolicy,
  cookieDomain: string,
  pageHostname: string,
  isThirdPartyRequest: boolean = false
): boolean {
  if (policy === 'block-all') return false;
  if (policy === 'block-third-party') {
    if (isThirdPartyRequest) return false;
    if (pageHostname && cookieDomain) {
      const pageBase = getRegistrableDomain(pageHostname);
      const cookieBase = getRegistrableDomain(cookieDomain);
      if (pageBase && cookieBase && pageBase !== cookieBase) {
        return false;
      }
    }
  }
  return true;
}

export function parseSetCookieHeader(
  rawCookie: string,
  requestUrl: string,
  now: number = Date.now()
): { action: 'set' | 'delete' | 'ignore'; entry?: StoredCookieEntry } {
  try {
    const parsedUrl = new URL(requestUrl);
    const reqHostname = parsedUrl.hostname.toLowerCase();
    const parts = rawCookie.split(';');
    const nameVal = (parts[0] || '').trim();
    const eqIdx = nameVal.indexOf('=');
    if (eqIdx <= 0) return { action: 'ignore' };

    const name = nameVal.slice(0, eqIdx).trim();
    const value = nameVal.slice(eqIdx + 1).trim();
    if (!name) return { action: 'ignore' };

    let domain = reqHostname;
    let path = '/';
    let httpOnly = false;
    let secure = false;
    let sameSite: 'lax' | 'strict' | 'none' = 'lax';
    let expiresAt: number | undefined;

    for (let i = 1; i < parts.length; i++) {
      const attr = parts[i].trim();
      if (!attr) continue;
      const attrEq = attr.indexOf('=');
      const attrKey = (attrEq === -1 ? attr : attr.slice(0, attrEq)).trim().toLowerCase();
      const attrVal = attrEq === -1 ? '' : attr.slice(attrEq + 1).trim();

      if (attrKey === 'domain' && attrVal) {
        const cleaned = attrVal.replace(/^\.+/, '').toLowerCase();
        if (domainMatchesCookie(reqHostname, cleaned)) {
          domain = cleaned;
        }
      } else if (attrKey === 'path' && attrVal) {
        path = attrVal.startsWith('/') ? attrVal : `/${attrVal}`;
      } else if (attrKey === 'httponly') {
        httpOnly = true;
      } else if (attrKey === 'secure') {
        secure = true;
      } else if (attrKey === 'samesite') {
        const lower = attrVal.toLowerCase();
        if (lower === 'strict' || lower === 'none' || lower === 'lax') {
          sameSite = lower;
        }
      } else if (attrKey === 'max-age') {
        const secs = Number(attrVal);
        if (Number.isFinite(secs)) {
          expiresAt = secs <= 0 ? 0 : now + secs * 1000;
        }
      } else if (attrKey === 'expires' && expiresAt === undefined) {
        const ts = Date.parse(attrVal);
        if (Number.isFinite(ts)) {
          expiresAt = ts;
        }
      }
    }

    const entry: StoredCookieEntry = {
      name,
      value,
      domain,
      path,
      httpOnly,
      secure,
      sameSite,
      ...(expiresAt !== undefined ? { expiresAt } : {}),
    };

    if (isCookieExpired(entry, now)) {
      return { action: 'delete', entry };
    }
    return { action: 'set', entry };
  } catch {
    return { action: 'ignore' };
  }
}

export function matchCookiesForUrl(
  entries: Iterable<StoredCookieEntry>,
  targetUrl: string,
  includeHttpOnly: boolean,
  now: number = Date.now()
): StoredCookieEntry[] {
  try {
    const parsed = new URL(targetUrl);
    const reqHost = parsed.hostname.toLowerCase();
    const reqPath = parsed.pathname || '/';
    const matched = new Map<string, StoredCookieEntry>();

    for (const entry of entries) {
      if (!includeHttpOnly && entry.httpOnly) continue;
      if (isCookieExpired(entry, now)) continue;
      if (!domainMatchesCookie(reqHost, entry.domain)) continue;
      if (!pathMatchesCookie(reqPath, entry.path)) continue;

      const existing = matched.get(entry.name);
      // More specific domain or longer path wins
      if (
        !existing ||
        entry.domain.length > existing.domain.length ||
        (entry.domain.length === existing.domain.length && entry.path.length >= existing.path.length)
      ) {
        matched.set(entry.name, entry);
      }
    }

    return Array.from(matched.values());
  } catch {
    return [];
  }
}

export function formatCookieHeader(entries: StoredCookieEntry[]): string {
  return entries.map((e) => `${e.name}=${e.value}`).join('; ');
}

export interface CookieDomainSummary {
  domain: string;
  count: number;
  cookies: { name: string; value: string; httpOnly: boolean }[];
}

export function summarizeCookieDomains(
  entries: Iterable<StoredCookieEntry>,
  now: number = Date.now()
): CookieDomainSummary[] {
  const byDomain = new Map<string, { name: string; value: string; httpOnly: boolean }[]>();
  for (const entry of entries) {
    if (isCookieExpired(entry, now)) continue;
    const list = byDomain.get(entry.domain) || [];
    list.push({ name: entry.name, value: entry.value, httpOnly: entry.httpOnly });
    byDomain.set(entry.domain, list);
  }
  return Array.from(byDomain.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([domain, cookies]) => ({
      domain,
      count: cookies.length,
      cookies,
    }));
}
