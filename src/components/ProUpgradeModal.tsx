/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Crown,
  X,
  Check,
  ShieldCheck,
  Sparkles,
  ExternalLink,
  Lock,
  Layers,
  Gauge,
  Moon,
  Camera,
  Palette,
  CreditCard,
  AlertCircle,
  KeyRound,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  BILLING_PLANS,
  PRO_FEATURE_CATALOG,
  formatPriceUsd,
  type ProEntitlementState,
  type ProFeatureId,
} from '../utils/monetization';
import {
  startStripeCheckout,
  toggleOwnerPreviewPro,
  type BillingConfigResponse,
} from '../utils/billingClient';

interface ProUpgradeModalProps {
  isOpen: boolean;
  isDark?: boolean;
  entitlement: ProEntitlementState;
  billingConfig: BillingConfigResponse;
  highlightedFeature?: ProFeatureId | null;
  onClose: () => void;
}

const FEATURE_ICONS: Record<ProFeatureId, React.ReactNode> = {
  ad_shield_pro: <ShieldCheck size={15} className="text-emerald-500" />,
  unlimited_workspaces: <Layers size={15} className="text-[#1a73e8]" />,
  media_speed_booster: <Gauge size={15} className="text-amber-500" />,
  dark_reader_pro: <Moon size={15} className="text-indigo-500" />,
  stealth_ua_spoofer: <KeyRound size={15} className="text-cyan-500" />,
  page_capture_hud: <Camera size={15} className="text-rose-500" />,
  studio_themes: <Palette size={15} className="text-violet-500" />,
};

export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = ({
  isOpen,
  isDark = false,
  entitlement,
  billingConfig,
  highlightedFeature,
  onClose,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'pro_monthly' | 'pro_lifetime'>('pro_lifetime');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutLink, setCheckoutLink] = useState<string | null>(null);
  const [showOwnerGuide, setShowOwnerGuide] = useState<boolean>(false);

  if (!isOpen) return null;

  const isPro = entitlement.tier === 'pro' && entitlement.verified;
  const plans = billingConfig.plans?.length ? billingConfig.plans : BILLING_PLANS;
  const paidPlans = plans.filter((p) => p.id === 'pro_monthly' || p.id === 'pro_lifetime');
  const highlightMeta = highlightedFeature ? PRO_FEATURE_CATALOG[highlightedFeature] : null;

  const handleCheckout = async () => {
    setErrorMsg(null);
    setCheckoutLink(null);
    setSubmitting(true);
    try {
      const result = await startStripeCheckout(selectedPlan);
      if (result.ok && result.checkoutUrl) {
        setCheckoutLink(result.checkoutUrl);
        // Only auto-navigate top window when not sandboxed inside an iframe
        try {
          if (window.self === window.top) {
            window.location.assign(result.checkoutUrl);
          }
        } catch {
          // Embedded iframe: user clicks the secure Stripe Checkout button below
        }
      } else {
        setErrorMsg(result.error || 'Stripe Checkout is not configured yet.');
        if (result.code === 'STRIPE_NOT_CONFIGURED') {
          setShowOwnerGuide(true);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewToggle = async (enable: boolean) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const result = await toggleOwnerPreviewPro(enable, selectedPlan);
      if (!result.ok) {
        setErrorMsg(result.error || 'Could not update preview mode.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="pro-upgrade-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade to WebOS Pro"
      onClick={onClose}
      className="fixed inset-0 z-[240] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[88vh] overflow-hidden rounded-2xl border shadow-2xl flex flex-col win11-menu-pop ${
          isDark
            ? 'bg-[#202124] border-white/12 text-neutral-100'
            : 'bg-white border-black/10 text-neutral-900'
        }`}
      >
        {/* Pinned Header */}
        <div
          className={`px-6 py-4 border-b flex items-start justify-between gap-4 shrink-0 ${
            isDark
              ? 'bg-gradient-to-r from-[#292a2d] via-[#242834] to-[#292a2d] border-white/10'
              : 'bg-gradient-to-r from-[#f8f9fa] via-[#eef4ff] to-[#fef7e0] border-black/[0.08]'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shrink-0">
              <Crown size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold tracking-tight">WebOS &amp; Chrome Pro</h2>
                {isPro && (
                  <span
                    data-testid="pro-active-status-badge"
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                  >
                    {entitlement.mode === 'preview' ? 'Pro Active (Owner Preview)' : 'Pro Active'}
                  </span>
                )}
              </div>
              <p className="text-xs opacity-75 mt-0.5">
                Core browsing, real YouTube, and Windows 11 apps stay free forever. Upgrade for pro Chrome power tools.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="p-5 flex-1 min-h-0 overflow-y-auto flex flex-col gap-4">
          {/* Highlighted locked feature banner */}
          {highlightMeta && !isPro && (
            <div
              data-testid="pro-highlighted-feature"
              className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                isDark
                  ? 'bg-amber-500/10 border-amber-400/25 text-amber-100'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <Lock size={15} className="text-amber-500 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <span className="font-semibold">{highlightMeta.title}</span> is a WebOS Pro feature —{' '}
                {highlightMeta.description}
              </div>
            </div>
          )}

          {/* Plan Selection Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {paidPlans.map((plan) => {
              const isSelected = selectedPlan === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  data-testid={`pro-plan-${plan.id}`}
                  onClick={() => {
                    setSelectedPlan(plan.id as 'pro_monthly' | 'pro_lifetime');
                    setCheckoutLink(null);
                    setErrorMsg(null);
                  }}
                  className={`relative p-3.5 rounded-2xl border text-left transition cursor-pointer flex flex-col gap-2 ${
                    isSelected
                      ? isDark
                        ? 'border-[#8ab4f8] bg-[#1a73e8]/15 ring-1 ring-[#8ab4f8]'
                        : 'border-[#1a73e8] bg-[#edf2fa]/70 ring-1 ring-[#1a73e8]'
                      : isDark
                      ? 'border-white/10 hover:border-white/25 bg-white/[0.02]'
                      : 'border-black/10 hover:border-black/25 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{plan.name}</span>
                    {plan.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500 text-white">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold tabular-nums">
                      {formatPriceUsd(plan.priceCents)}
                    </span>
                    <span className="text-xs opacity-65">
                      {plan.interval === 'month' ? '/ month' : 'one-time'}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-75">{plan.tagline}</p>
                  <ul className="space-y-1 pt-1 border-t border-black/[0.06] dark:border-white/[0.08]">
                    {plan.highlights.slice(0, 3).map((item) => (
                      <li key={item} className="flex items-start gap-1.5 text-[11px] opacity-85">
                        <Check size={12} className="text-emerald-500 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {/* Complete Pro Feature Breakdown */}
          <div
            className={`rounded-2xl border p-3.5 ${
              isDark ? 'bg-white/[0.02] border-white/10' : 'bg-[#f8f9fa] border-black/[0.08]'
            }`}
          >
            <div className="text-xs font-semibold mb-2.5 flex items-center gap-1.5">
              <Sparkles size={13} className="text-amber-500" />
              <span>Included with WebOS Pro</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(Object.keys(PRO_FEATURE_CATALOG) as ProFeatureId[]).map((featId) => {
                const feat = PRO_FEATURE_CATALOG[featId];
                const isFocused = highlightedFeature === featId;
                return (
                  <div
                    key={featId}
                    className={`flex items-start gap-2 p-1.5 rounded-xl ${
                      isFocused ? 'bg-[#1a73e8]/10 ring-1 ring-[#1a73e8]/40' : ''
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">{FEATURE_ICONS[featId]}</div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium leading-snug">{feat.title}</div>
                      <div className="text-[10.5px] opacity-70 leading-snug mt-0.5">
                        {feat.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Owner Monetization Setup Guide */}
          <div
            className={`rounded-xl border text-xs overflow-hidden ${
              isDark ? 'border-white/10 bg-white/[0.02]' : 'border-black/[0.08] bg-[#f8f9fa]'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowOwnerGuide((v) => !v)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-left font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    billingConfig.stripeConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span>
                  {billingConfig.stripeConfigured
                    ? 'Live Stripe Payments Active'
                    : 'Site Owner: Connect Your Stripe Account to Accept Real Payouts'}
                </span>
              </span>
              {showOwnerGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showOwnerGuide && (
              <div className="px-3.5 pb-3 pt-1.5 space-y-1.5 text-[11.5px] opacity-85 border-t border-black/[0.06] dark:border-white/[0.08]">
                <p>
                  Payments go straight to your own Stripe bank account — keys are stored only on the server and never sent to browsers:
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Create a free Stripe account at <strong>dashboard.stripe.com</strong> and copy your{' '}
                    <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">sk_live_...</code> (or{' '}
                    <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">sk_test_...</code>) key.
                  </li>
                  <li>
                    Add <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">STRIPE_SECRET_KEY</code> in
                    your app Secrets / hosting environment variables (and optionally{' '}
                    <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">STRIPE_WEBHOOK_SECRET</code>).
                  </li>
                  <li>
                    Restart the server — real Stripe Checkout turns on automatically and Owner Preview locks itself off.
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>

        {/* Pinned Footer CTA Bar — always visible above the fold */}
        <div
          className={`px-5 py-3.5 border-t shrink-0 flex flex-col gap-2.5 ${
            isDark ? 'bg-[#292a2d] border-white/10' : 'bg-[#f8f9fa] border-black/[0.08]'
          }`}
        >
          {checkoutLink && (
            <div
              data-testid="stripe-checkout-link-box"
              className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                isDark
                  ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-100'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}
            >
              <div className="text-xs">
                <div className="font-semibold">Stripe Checkout Session Ready</div>
                <div className="opacity-80 mt-0.5">
                  Complete your secure payment on Stripe. You will be unlocked automatically when you return.
                </div>
              </div>
              <a
                href={checkoutLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 transition"
              >
                <span>Open Stripe Checkout</span>
                <ExternalLink size={13} />
              </a>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs flex items-start gap-2">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {isPro ? (
              <div className="flex items-center justify-between w-full gap-3 flex-wrap">
                <div className="text-xs flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                  <Check size={15} />
                  <span>
                    All Pro tools are unlocked ({entitlement.planId === 'pro_lifetime' ? 'Lifetime' : 'Monthly'}).
                  </span>
                </div>
                {entitlement.mode === 'preview' && !billingConfig.stripeConfigured && (
                  <button
                    type="button"
                    data-testid="pro-preview-disable-btn"
                    disabled={submitting}
                    onClick={() => void handlePreviewToggle(false)}
                    className="px-3.5 py-2 rounded-xl border border-black/15 dark:border-white/15 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Switch Back to Free View
                  </button>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="pro-stripe-checkout-btn"
                  disabled={submitting}
                  onClick={() => void handleCheckout()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                >
                  <CreditCard size={15} />
                  <span>
                    {submitting
                      ? 'Connecting to Stripe…'
                      : selectedPlan === 'pro_lifetime'
                      ? 'Buy WebOS Pro Lifetime · $19.99'
                      : 'Subscribe to WebOS Pro · $4.99/mo'}
                  </span>
                </button>

                {!billingConfig.stripeConfigured && (
                  <button
                    type="button"
                    data-testid="pro-preview-enable-btn"
                    disabled={submitting}
                    onClick={() => void handlePreviewToggle(true)}
                    className={`px-4 py-2.5 rounded-xl border text-xs font-medium transition cursor-pointer ${
                      isDark
                        ? 'border-amber-400/35 text-amber-300 hover:bg-amber-400/10'
                        : 'border-amber-400/60 text-amber-800 bg-amber-50 hover:bg-amber-100'
                    }`}
                  >
                    Test Pro (Owner Preview)
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
