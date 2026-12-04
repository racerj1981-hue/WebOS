/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import {
  BILLING_PLANS,
  createFreeEntitlement,
  hasProFeature,
  isValidStripeSessionId,
  type BillingPlan,
  type ProEntitlementState,
  type ProFeatureId,
} from './monetization';
import { isStaticHostingWithoutBackend, resolveBackendUrl } from './githubHosting';

const BILLING_TOKEN_STORAGE_KEY = 'webos_pro_entitlement_token_v1';
const BILLING_SYNC_EVENT = 'webos:billing-updated';

export interface BillingConfigResponse {
  stripeConfigured: boolean;
  webhookConfigured: boolean;
  currency: string;
  plans: BillingPlan[];
}

export interface CheckoutSessionResult {
  ok: boolean;
  checkoutUrl?: string;
  sessionId?: string;
  code?: string;
  error?: string;
}

function readStoredToken(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return '';
    return window.localStorage.getItem(BILLING_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (token) {
      window.localStorage.setItem(BILLING_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(BILLING_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function broadcastBillingUpdate(entitlement: ProEntitlementState): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BILLING_SYNC_EVENT, { detail: entitlement }));
    }
  } catch {
    // ignore
  }
}

export async function fetchBillingConfig(): Promise<BillingConfigResponse> {
  if (isStaticHostingWithoutBackend()) {
    return {
      stripeConfigured: false,
      webhookConfigured: false,
      currency: 'usd',
      plans: BILLING_PLANS,
    };
  }
  try {
    const res = await fetch(resolveBackendUrl('/api/billing/config'));
    if (!res.ok) throw new Error('Billing config unavailable');
    const data = (await res.json()) as Partial<BillingConfigResponse>;
    return {
      stripeConfigured: Boolean(data.stripeConfigured),
      webhookConfigured: Boolean(data.webhookConfigured),
      currency: typeof data.currency === 'string' ? data.currency : 'usd',
      plans: Array.isArray(data.plans) && data.plans.length > 0 ? data.plans : BILLING_PLANS,
    };
  } catch {
    return {
      stripeConfigured: false,
      webhookConfigured: false,
      currency: 'usd',
      plans: BILLING_PLANS,
    };
  }
}

export async function fetchVerifiedEntitlement(): Promise<ProEntitlementState> {
  const token = readStoredToken();
  if (!token || isStaticHostingWithoutBackend()) {
    return createFreeEntitlement();
  }
  try {
    const res = await fetch(resolveBackendUrl('/api/billing/entitlement'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      writeStoredToken(null);
      return createFreeEntitlement();
    }
    const data = (await res.json()) as ProEntitlementState;
    if (data && data.tier === 'pro' && data.verified) {
      return data;
    }
    writeStoredToken(null);
    return createFreeEntitlement();
  } catch {
    return createFreeEntitlement();
  }
}

export async function startStripeCheckout(
  planId: 'pro_monthly' | 'pro_lifetime'
): Promise<CheckoutSessionResult> {
  if (isStaticHostingWithoutBackend()) {
    return {
      ok: false,
      code: 'BACKEND_REQUIRED',
      error: 'Connect your WebOS Node backend server to start Stripe Checkout.',
    };
  }
  try {
    const returnBase = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    const res = await fetch(resolveBackendUrl('/api/billing/create-checkout-session'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId, returnBaseUrl: returnBase }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        code: typeof data?.code === 'string' ? data.code : 'CHECKOUT_ERROR',
        error: typeof data?.error === 'string' ? data.error : 'Unable to start Stripe Checkout.',
      };
    }
    return {
      ok: true,
      checkoutUrl: typeof data?.checkoutUrl === 'string' ? data.checkoutUrl : undefined,
      sessionId: typeof data?.sessionId === 'string' ? data.sessionId : undefined,
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: 'Could not reach the billing server.',
    };
  }
}

export async function verifyStripeReturnSession(
  sessionId: string
): Promise<{ verified: boolean; entitlement: ProEntitlementState; error?: string }> {
  if (!isValidStripeSessionId(sessionId) || isStaticHostingWithoutBackend()) {
    return { verified: false, entitlement: createFreeEntitlement(), error: 'Invalid session ID.' };
  }
  try {
    const res = await fetch(
      resolveBackendUrl(`/api/billing/verify-session?session_id=${encodeURIComponent(sessionId)}`)
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.verified || typeof data?.token !== 'string') {
      return {
        verified: false,
        entitlement: createFreeEntitlement(),
        error: typeof data?.error === 'string' ? data.error : 'Payment could not be verified yet.',
      };
    }
    writeStoredToken(data.token);
    const entitlement = data.entitlement as ProEntitlementState;
    broadcastBillingUpdate(entitlement);
    return { verified: true, entitlement };
  } catch {
    return {
      verified: false,
      entitlement: createFreeEntitlement(),
      error: 'Verification request failed.',
    };
  }
}

export async function toggleOwnerPreviewPro(
  enable: boolean,
  planId: 'pro_monthly' | 'pro_lifetime' = 'pro_lifetime'
): Promise<{ ok: boolean; entitlement: ProEntitlementState; error?: string }> {
  if (!enable) {
    writeStoredToken(null);
    const free = createFreeEntitlement();
    broadcastBillingUpdate(free);
    return { ok: true, entitlement: free };
  }
  if (isStaticHostingWithoutBackend()) {
    return {
      ok: false,
      entitlement: createFreeEntitlement(),
      error: 'Owner preview requires the WebOS server backend.',
    };
  }
  try {
    const res = await fetch(resolveBackendUrl('/api/billing/preview-toggle'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enable: true, planId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data?.token !== 'string') {
      return {
        ok: false,
        entitlement: createFreeEntitlement(),
        error:
          typeof data?.error === 'string'
            ? data.error
            : 'Preview mode is disabled when live Stripe billing is active.',
      };
    }
    writeStoredToken(data.token);
    const entitlement = data.entitlement as ProEntitlementState;
    broadcastBillingUpdate(entitlement);
    return { ok: true, entitlement };
  } catch {
    return {
      ok: false,
      entitlement: createFreeEntitlement(),
      error: 'Could not reach the billing server.',
    };
  }
}

export function useProBilling() {
  const [entitlement, setEntitlement] = useState<ProEntitlementState>(() => createFreeEntitlement());
  const [config, setConfig] = useState<BillingConfigResponse>({
    stripeConfigured: false,
    webhookConfigured: false,
    currency: 'usd',
    plans: BILLING_PLANS,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [checkoutBanner, setCheckoutBanner] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, ent] = await Promise.all([fetchBillingConfig(), fetchVerifiedEntitlement()]);
      setConfig(cfg);
      setEntitlement(ent);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      // Check for Stripe Checkout return query parameter (?billing_session_id=cs_...)
      try {
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search || '');
          const sessionId = params.get('billing_session_id');
          if (sessionId && isValidStripeSessionId(sessionId)) {
            const verified = await verifyStripeReturnSession(sessionId);
            if (active && verified.verified) {
              setEntitlement(verified.entitlement);
              setCheckoutBanner('Payment verified! Welcome to WebOS Pro.');
            }
            params.delete('billing_session_id');
            const nextQuery = params.toString();
            const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
            window.history.replaceState({}, '', cleanUrl);
          }
        }
      } catch {
        // ignore URL parse issues
      }
      if (active) {
        await refresh();
      }
    };
    void init();

    const onSync = (ev: Event) => {
      const detail = (ev as CustomEvent<ProEntitlementState>).detail;
      if (detail && typeof detail === 'object') {
        setEntitlement(detail);
      } else {
        void refresh();
      }
    };
    window.addEventListener(BILLING_SYNC_EVENT, onSync);
    return () => {
      active = false;
      window.removeEventListener(BILLING_SYNC_EVENT, onSync);
    };
  }, [refresh]);

  const isPro = entitlement.tier === 'pro' && entitlement.verified;
  const canUse = useCallback(
    (featureId: ProFeatureId) => hasProFeature(entitlement, featureId),
    [entitlement]
  );

  return {
    entitlement,
    config,
    isPro,
    loading,
    checkoutBanner,
    dismissCheckoutBanner: () => setCheckoutBanner(null),
    canUse,
    refresh,
  };
}
