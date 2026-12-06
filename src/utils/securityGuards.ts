/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  '0.0.0.0',
  '::',
  '::1',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  '169.254.169.254',
  '169.254.170.2',
  'fd00:ec2::254',
]);

const BLOCKED_HOST_SUFFIXES = [
  '.local',
  '.internal',
  '.localhost',
  '.home.arpa',
];

/**
 * Parses an IPv4 string (standard dotted quad) into 4 octets, or returns null.
 */
function parseIpv4Octets(raw: string): [number, number, number, number] | null {
  const m = raw.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = Number(m[3]);
  const d = Number(m[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return null;
  return [a, b, c, d];
}

/**
 * Checks whether a normalized IPv4 or IPv6 literal belongs to a private,
 * loopback, link-local, carrier-grade NAT, multicast, or cloud metadata range.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = String(rawIp || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0];

  if (!ip) return true;

  const v4 = parseIpv4Octets(ip);
  if (v4) {
    const [a, b] = v4;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
    if (a === 192 && b === 0 && v4[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && v4[2] === 2) return true; // TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmark)
    if (a >= 224) return true; // Multicast (224/4) & reserved (240/4)
    return false;
  }

  // IPv6 checks
  if (ip.includes(':')) {
    if (ip === '::' || ip === '::1') return true;
    // All-zeros or loopback expanded form (e.g. 0:0:0:0:0:0:0:1)
    if (/^(?:0{1,4}:){7}0{0,3}[01]$/.test(ip)) return true;

    // IPv4-mapped IPv6 dotted form (e.g. ::ffff:127.0.0.1 or 0:0:0:0:0:ffff:169.254.169.254)
    const mappedDotted = ip.match(/::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
    if (mappedDotted) {
      return isPrivateOrReservedIp(mappedDotted[1]);
    }
    const expandedMappedDotted = ip.match(
      /^(?:0{1,4}:){5}ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/
    );
    if (expandedMappedDotted) {
      return isPrivateOrReservedIp(expandedMappedDotted[1]);
    }

    // IPv4-mapped IPv6 hex form (e.g. ::ffff:7f00:1 or ::ffff:a9fe:a9fe)
    const mappedHex = ip.match(/(?:::|^0{1,4}:(?:0{1,4}:){4})ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const lo = parseInt(mappedHex[2], 16);
      const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrReservedIp(dotted);
    }

    // Unique-local (fc00::/7), link-local (fe80::/10), site-local (fec0::/10), multicast (ff00::/8)
    const firstHextet = ip.split(':')[0] || '';
    if (firstHextet) {
      const val = parseInt(firstHextet, 16);
      if (Number.isFinite(val)) {
        if ((val & 0xfe00) === 0xfc00) return true; // fc00::/7
        if ((val & 0xffc0) === 0xfe80) return true; // fe80::/10
        if ((val & 0xffc0) === 0xfec0) return true; // fec0::/10
        if ((val & 0xff00) === 0xff00) return true; // ff00::/8
      }
    }
  }

  return false;
}

/**
 * Strictly validates that a URL is a public http/https destination and rejects
 * loopback, private networks, cloud metadata endpoints, embedded credentials,
 * and obfuscated numeric/hex/octal IP representations.
 */
export function isSafePublicHttpUrl(raw: string): boolean {
  try {
    const trimmed = String(raw || '').trim();
    if (!trimmed || trimmed.length > 4096) return false;
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    // Block embedded user:pass@ credentials in proxy URLs
    if (parsed.username || parsed.password) return false;

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
    if (!host) return false;

    if (BLOCKED_HOSTNAMES.has(host)) return false;
    if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return false;

    // Reject single-integer or hex/octal IPv4 obfuscations (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
    if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return false;
    if (/^(?:0[0-7]+|0x[0-9a-f]+|\d+)(?:\.(?:0[0-7]+|0x[0-9a-f]+|\d+)){1,3}$/i.test(host)) {
      const parts = host.split('.');
      const hasNonStandardOctet = parts.some(
        (p) => /^0x/i.test(p) || (p.length > 1 && p.startsWith('0'))
      );
      if (hasNonStandardOctet || parts.length !== 4) return false;
    }

    if (isPrivateOrReservedIp(host)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Sanitizes an untrusted HTML fragment (such as parsed Wikipedia HTML) before
 * rendering it into the DOM: removes active/executable elements, inline event
 * handlers, and dangerous URL protocols while preserving safe reading markup.
 */
export function sanitizeHtmlFragment(rawHtml: string): string {
  let html = String(rawHtml || '');
  if (!html) return '';

  // 1. Strip dangerous paired tags and their inner payloads
  html = html.replace(
    /<\s*(script|style|iframe|object|embed|applet|svg|math|form|noscript|template)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );

  // 2. Strip dangerous standalone / unclosed tags
  html = html.replace(
    /<\s*\/?\s*(script|style|iframe|object|embed|applet|base|meta|link|form|input|textarea|button|select|option|svg|math|frame|frameset)\b[^>]*>/gi,
    ''
  );

  // 3. Remove HTML comments (can conceal conditional/parser-differential payloads)
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  // 4. Strip inline event handler attributes (onclick, onerror, onload, etc.) and srcdoc
  html = html.replace(
    /\s+(?:on[a-z0-9_-]+|srcdoc|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );

  // 5. Neutralize javascript:, vbscript:, data:text/html, and data:image/svg+xml in URL attributes
  html = html.replace(
    /\b(href|src|poster|action|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (full, attr: string, dq?: string, sq?: string, bare?: string) => {
      const val = (dq ?? sq ?? bare ?? '').trim();
      const normalized = val.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
      if (
        normalized.startsWith('javascript:') ||
        normalized.startsWith('vbscript:') ||
        normalized.startsWith('data:text/html') ||
        normalized.startsWith('data:image/svg') ||
        normalized.startsWith('data:application/')
      ) {
        return `${attr}=""`;
      }
      return full;
    }
  );

  return html;
}

function passesLuhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) return false;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/**
 * Detects personal identifying information (PII) in chat messages to prevent
 * accidental or malicious sharing/harvesting of sensitive personal data.
 */
export function containsSensitivePersonalInfo(
  rawText: string
): { matched: boolean; reason?: string } {
  const text = String(rawText || '');
  if (!text.trim()) return { matched: false };

  // 1. US Social Security Number format (XXX-XX-XXXX)
  if (/\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/.test(text)) {
    return {
      matched: true,
      reason: 'Personal ID numbers (such as SSNs) are blocked for your privacy.',
    };
  }

  // 2. Credit / debit card numbers (13–19 digits with spaces/hyphens passing Luhn)
  const cardCandidates = text.match(/(?:\d[ -]?){13,19}/g);
  if (cardCandidates) {
    for (const candidate of cardCandidates) {
      const digits = candidate.replace(/\D/g, '');
      if (digits.length >= 13 && digits.length <= 19 && passesLuhnCheck(digits)) {
        return {
          matched: true,
          reason: 'Payment card numbers are blocked for your privacy and safety.',
        };
      }
    }
  }

  // 3. Email addresses
  if (/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/.test(text)) {
    return {
      matched: true,
      reason: 'Email addresses are blocked in chat to protect personal privacy.',
    };
  }

  // 4. Phone numbers (e.g. (555) 234-5678, 555-234-5678, +1 555 234 5678)
  if (/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/.test(text)) {
    return {
      matched: true,
      reason: 'Phone numbers are blocked in chat to protect personal privacy.',
    };
  }

  return { matched: false };
}

/**
 * Verifies that sensitive browser-control endpoints (cookies/config) are only
 * invoked from the app's own origin (or an explicit non-cross-site browser fetch),
 * blocking cross-site CSRF reads/mutations from external websites.
 */
export function isAllowedSameOriginControlRequest(headers: {
  origin?: string;
  host?: string;
  forwardedHost?: string;
  secFetchSite?: string;
}): boolean {
  const secFetchSite = String(headers.secFetchSite || '').trim().toLowerCase();
  const origin = String(headers.origin || '').trim();
  const host = String(headers.forwardedHost || headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (host && originHost === host) return true;
      // Allow static hosting companion frontends (GitHub Pages, Cloudflare Pages, etc.)
      if (
        originHost.endsWith('.github.io') ||
        originHost.endsWith('.pages.dev') ||
        originHost.endsWith('.netlify.app') ||
        originHost.endsWith('.vercel.app') ||
        originHost.endsWith('.surge.sh') ||
        originHost.endsWith('.gitlab.io')
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  if (secFetchSite === 'cross-site') {
    return false;
  }

  return true;
}
