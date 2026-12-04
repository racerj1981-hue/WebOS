/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type BillingPlanId = 'free' | 'pro_monthly' | 'pro_lifetime';

export type ProFeatureId =
  | 'ad_shield_pro'
  | 'unlimited_workspaces'
  | 'media_speed_booster'
  | 'dark_reader_pro'
  | 'stealth_ua_spoofer'
  | 'page_capture_hud'
  | 'studio_themes';

export interface BillingPlan {
  id: BillingPlanId;
  name: string;
  tagline: string;
  priceCents: number;
  interval: 'free' | 'month' | 'one_time';
  badge?: string;
  highlights: string[];
}

export interface ProEntitlementState {
  tier: 'free' | 'pro';
  planId: BillingPlanId;
  verified: boolean;
  mode: 'free' | 'live' | 'preview';
  expiresAt?: number | null;
  features: ProFeatureId[];
}

export interface ProFeatureMeta {
  id: ProFeatureId;
  title: string;
  description: string;
}

export const PRO_FEATURE_CATALOG: Record<ProFeatureId, ProFeatureMeta> = {
  ad_shield_pro: {
    id: 'ad_shield_pro',
    title: 'Chrome Shield Pro (Ad & Tracker Blocker)',
    description: 'Blocks ads, popups, and analytics trackers automatically across proxied websites.',
  },
  unlimited_workspaces: {
    id: 'unlimited_workspaces',
    title: 'Unlimited Chrome Workspaces & Vertical Tabs',
    description: 'Save unlimited tab sessions and switch to a pro Vertical Tabs sidebar.',
  },
  media_speed_booster: {
    id: 'media_speed_booster',
    title: 'Video Speed Booster & Cinema Mode',
    description: 'Control real YouTube & video playback from 0.5x to 3.0x with distraction-free Cinema Dimmer.',
  },
  dark_reader_pro: {
    id: 'dark_reader_pro',
    title: 'Universal Force Dark Reader',
    description: 'Apply smooth dark mode styling to any bright website automatically.',
  },
  stealth_ua_spoofer: {
    id: 'stealth_ua_spoofer',
    title: 'Stealth User-Agent & Privacy Spoofer',
    description: 'Switch browser fingerprints between Windows, macOS, iPhone, and Android presets.',
  },
  page_capture_hud: {
    id: 'page_capture_hud',
    title: 'Full-Page Capture & Live Performance HUD',
    description: 'Capture webpage snapshots to Downloads and monitor live latency & memory metrics.',
  },
  studio_themes: {
    id: 'studio_themes',
    title: 'Windows 11 Studio Themes & Pro Badge',
    description: 'Unlock curated desktop themes, custom Pro accents, and priority updates.',
  },
};

export const ALL_PRO_FEATURES: ProFeatureId[] = Object.keys(PRO_FEATURE_CATALOG) as ProFeatureId[];

export const BILLING_PLANS: BillingPlan[] = [
  {
    id: 'free',
    name: 'WebOS Free',
    tagline: 'Core Windows 11 desktop & full web browsing',
    priceCents: 0,
    interval: 'free',
    highlights: [
      'Real YouTube, Google Search & full web browsing',
      'Tabbed Chrome, Bookmarks, History & Split Screen',
      'Basic Chrome DevTools & Command Palette (Ctrl+K)',
      '1 saved Chrome Workspace + standard Windows 11 apps',
    ],
  },
  {
    id: 'pro_monthly',
    name: 'WebOS Pro Monthly',
    tagline: 'Cancel anytime via Stripe',
    priceCents: 499,
    interval: 'month',
    highlights: [
      'Chrome Shield Pro (Ad & Tracker Blocker)',
      'Unlimited Chrome Workspaces & Vertical Tabs Sidebar',
      'YouTube & Video Speed Controller (0.5x – 3x) + Cinema Dimmer',
      'Universal Force Dark Reader & Stealth User-Agent Spoofer',
      'Page Capture Studio, Live Performance HUD & Studio Themes',
    ],
  },
  {
    id: 'pro_lifetime',
    name: 'WebOS Pro Lifetime',
    tagline: 'Pay once, own every Pro feature forever',
    priceCents: 1999,
    interval: 'one_time',
    badge: 'Best Value',
    highlights: [
      'Everything in WebOS Pro Monthly — no recurring fees',
      'Lifetime updates to Chrome Power Tools & Stealth Engine',
      'All Windows 11 Studio Themes & verified Pro badge',
      'Priority access to future WebOS Pro extensions',
    ],
  },
];

export const FREE_WORKSPACE_LIMIT = 1;

export function getBillingPlanById(planId: string): BillingPlan | null {
  return BILLING_PLANS.find((p) => p.id === planId) || null;
}

export function isPaidPlanId(planId: string): planId is 'pro_monthly' | 'pro_lifetime' {
  return planId === 'pro_monthly' || planId === 'pro_lifetime';
}

export function formatPriceUsd(priceCents: number): string {
  if (!Number.isFinite(priceCents) || priceCents <= 0) return '$0';
  return `$${(priceCents / 100).toFixed(2)}`;
}

export function createFreeEntitlement(): ProEntitlementState {
  return {
    tier: 'free',
    planId: 'free',
    verified: true,
    mode: 'free',
    expiresAt: null,
    features: [],
  };
}

export function createProEntitlement(
  planId: 'pro_monthly' | 'pro_lifetime',
  mode: 'live' | 'preview',
  expiresAt?: number | null
): ProEntitlementState {
  return {
    tier: 'pro',
    planId,
    verified: true,
    mode,
    expiresAt: expiresAt ?? null,
    features: [...ALL_PRO_FEATURES],
  };
}

export function hasProFeature(
  entitlement: ProEntitlementState | null | undefined,
  featureId: ProFeatureId
): boolean {
  if (!entitlement || entitlement.tier !== 'pro' || !entitlement.verified) {
    return false;
  }
  if (entitlement.expiresAt && Date.now() > entitlement.expiresAt) {
    return false;
  }
  return entitlement.features.includes(featureId);
}

/**
 * Validates a checkout return URL so open redirects to third-party origins are impossible.
 * Only http(s) URLs matching the expected app origin are permitted.
 */
export function sanitizeCheckoutBaseUrl(candidate: string | undefined, fallbackOrigin: string): string {
  const cleanFallback = (() => {
    try {
      const parsed = new URL(fallbackOrigin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {}
    return 'http://localhost:3000';
  })();

  if (!candidate || typeof candidate !== 'string') return cleanFallback;
  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return cleanFallback;
    if (parsed.origin !== cleanFallback) return cleanFallback;
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return cleanFallback;
  }
}

export interface ParsedStripeSignature {
  timestamp: number;
  v1Signatures: string[];
}

/**
 * Parses Stripe's `Stripe-Signature` header (`t=1700000000,v1=abc...,v1=def...`).
 */
export function parseStripeSignatureHeader(headerValue: string | undefined): ParsedStripeSignature | null {
  if (!headerValue || typeof headerValue !== 'string') return null;
  let timestamp = 0;
  const v1Signatures: string[] = [];

  for (const part of headerValue.split(',')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 't') {
      const parsed = Number.parseInt(val, 10);
      if (Number.isFinite(parsed) && parsed > 0) timestamp = parsed;
    } else if (key === 'v1' && /^[a-f0-9]{64}$/i.test(val)) {
      v1Signatures.push(val.toLowerCase());
    }
  }

  if (!timestamp || v1Signatures.length === 0) return null;
  return { timestamp, v1Signatures };
}

/**
 * Constant-time hex string comparison usable in both Node and browser environments.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  if (left.length !== right.length || left.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidStripeSessionId(sessionId: string | undefined): boolean {
  if (!sessionId || typeof sessionId !== 'string') return false;
  return /^cs_(?:test|live)_[A-Za-z0-9_]{8,120}$/.test(sessionId.trim());
}
