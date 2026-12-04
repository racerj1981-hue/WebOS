/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BILLING_PLANS,
  ALL_PRO_FEATURES,
  getBillingPlanById,
  isPaidPlanId,
  formatPriceUsd,
  createFreeEntitlement,
  createProEntitlement,
  hasProFeature,
  sanitizeCheckoutBaseUrl,
  parseStripeSignatureHeader,
  timingSafeEqualHex,
  isValidStripeSessionId,
} from './monetization';

test('billing plan catalog defines free, monthly, and lifetime plans with server-authoritative pricing', () => {
  assert.equal(BILLING_PLANS.length, 3);
  assert.equal(getBillingPlanById('free')?.priceCents, 0);
  assert.equal(getBillingPlanById('pro_monthly')?.priceCents, 499);
  assert.equal(getBillingPlanById('pro_lifetime')?.priceCents, 1999);
  assert.equal(getBillingPlanById('nonexistent'), null);

  assert.equal(isPaidPlanId('pro_monthly'), true);
  assert.equal(isPaidPlanId('pro_lifetime'), true);
  assert.equal(isPaidPlanId('free'), false);
  assert.equal(isPaidPlanId('pro_hacked'), false);

  assert.equal(formatPriceUsd(0), '$0');
  assert.equal(formatPriceUsd(499), '$4.99');
  assert.equal(formatPriceUsd(1999), '$19.99');
});

test('hasProFeature enforces verified status, tier, and expiration strictly', () => {
  const free = createFreeEntitlement();
  assert.equal(hasProFeature(free, 'ad_shield_pro'), false);
  assert.equal(hasProFeature(null, 'unlimited_workspaces'), false);

  const pro = createProEntitlement('pro_lifetime', 'live', null);
  for (const feat of ALL_PRO_FEATURES) {
    assert.equal(hasProFeature(pro, feat), true);
  }

  const unverifiedPro = { ...pro, verified: false };
  assert.equal(hasProFeature(unverifiedPro, 'ad_shield_pro'), false);

  const expiredPro = createProEntitlement('pro_monthly', 'live', Date.now() - 10_000);
  assert.equal(hasProFeature(expiredPro, 'ad_shield_pro'), false);

  const validFuturePro = createProEntitlement('pro_monthly', 'live', Date.now() + 60_000);
  assert.equal(hasProFeature(validFuturePro, 'media_speed_booster'), true);
});

test('sanitizeCheckoutBaseUrl blocks open redirects to untrusted origins or non-http protocols', () => {
  assert.equal(
    sanitizeCheckoutBaseUrl('https://app.example.com/desktop/', 'https://app.example.com'),
    'https://app.example.com/desktop'
  );
  assert.equal(
    sanitizeCheckoutBaseUrl('https://evil.attacker.com/steal', 'https://app.example.com'),
    'https://app.example.com'
  );
  assert.equal(
    sanitizeCheckoutBaseUrl('javascript:alert(1)', 'https://app.example.com'),
    'https://app.example.com'
  );
  assert.equal(sanitizeCheckoutBaseUrl(undefined, 'http://localhost:3000'), 'http://localhost:3000');
});

test('parseStripeSignatureHeader, timingSafeEqualHex, and isValidStripeSessionId validate Stripe inputs', () => {
  const sig = 'a'.repeat(64);
  const parsed = parseStripeSignatureHeader(`t=1700000123,v1=${sig}`);
  assert.deepEqual(parsed, { timestamp: 1700000123, v1Signatures: [sig] });

  assert.equal(parseStripeSignatureHeader('invalid-header'), null);
  assert.equal(parseStripeSignatureHeader('t=1700000123,v1=short'), null);

  assert.equal(timingSafeEqualHex(sig, sig), true);
  assert.equal(timingSafeEqualHex(sig, 'b'.repeat(64)), false);
  assert.equal(timingSafeEqualHex('abc', 'abcd'), false);

  assert.equal(isValidStripeSessionId('cs_test_a1B2c3D4e5F6g7H8'), true);
  assert.equal(isValidStripeSessionId('cs_live_9876543210abcdef'), true);
  assert.equal(isValidStripeSessionId('cs_test_../../evil'), false);
  assert.equal(isValidStripeSessionId('not_a_session'), false);
});
