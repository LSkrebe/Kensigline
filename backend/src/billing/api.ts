import type http from "node:http";
import { randomBytes } from "node:crypto";
import type { AuthUser } from "../core/auth-session.js";
import { authConfigured, bearerToken, verifyAccessToken } from "../core/auth-session.js";
import { json, sendJson } from "../core/http.js";
import { clientIp, createRateLimiter } from "../core/rate-limit.js";
import { findUserById, hashClaimToken, redeemPurchaseClaim } from "../core/auth-users.js";
import {
  billingAccessPayload,
  frontendOrigin,
  getWhop,
  isActiveStatus,
  isWaitlistModeEnabled,
  planIdForTierPlan,
  trialDaysForTier,
  trialPlanId,
  publicPricingPayload,
  resolveConfiguredTier,
  resolveVisitorPricing,
  whopCompanyId,
  whopConfigured,
  whopPortalUrl,
} from "./config.js";
import {
  billingStatusPayload,
  getBillingByClaimHash,
  getBillingByUserId,
  peekBillingAccessCache,
  rememberBillingAccess,
  syncFromWhopMembership,
} from "./store.js";
import { logAttributionCheckout } from "../attribution/api.js";
import { membershipBelongsToUser } from './membership-owner.js';
import { normalizeMembership } from "./membership-shape.js";
import { handleBillingWebhook } from "./webhook.js";

export { handleBillingWebhook };

function whopMetaString(meta: Record<string, unknown> | null | undefined, key: string): string | null {
  const v = meta?.[key];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** Public pricing for marketing pages (geo + waitlist aware). */
export function handleBillingPricing(req: http.IncomingMessage, res: http.ServerResponse) {
  sendJson(res, 200, publicPricingPayload(req));
}

async function requireUser(req: http.IncomingMessage): Promise<AuthUser | null> {
  const tok = bearerToken(req);
  if (!tok) return null;
  return verifyAccessToken(tok);
}

/** Subscription gate for the SPA. */
export async function handleBillingStatus(req: http.IncomingMessage, res: http.ServerResponse) {
  const user = await requireUser(req);
  if (!user) {
    sendJson(res, 401, { ok: false, error: "unauthorized" });
    return;
  }

  const identity = { user_id: user.sub, email: user.email };

  if (!whopConfigured()) {
    sendJson(res, 200, {
      ok: true,
      active: false,
      status: "none",
      plan: null,
      billing_enabled: true,
      whop_configured: false,
      stripe_configured: false,
      ...identity,
    });
    return;
  }

  const comped = billingAccessPayload(user);
  if (comped) {
    rememberBillingAccess(user.sub, null, true);
    sendJson(res, 200, {
      ...comped,
      billing_enabled: true,
      whop_configured: true,
      stripe_configured: false,
      ...identity,
    });
    return;
  }

  try {
    const row = await getBillingByUserId(user.sub);
    const payload = billingStatusPayload(row);
    rememberBillingAccess(user.sub, row, Boolean(payload.active));
    sendJson(res, 200, {
      ...payload,
      billing_enabled: true,
      whop_configured: true,
      stripe_configured: false,
      ...identity,
    });
  } catch (err) {
    const cached = peekBillingAccessCache(user.sub);
    if (cached) {
      sendJson(res, 200, {
        ok: true,
        active: cached.active,
        status: cached.row?.status ?? (cached.active ? "active" : "none"),
        plan: cached.row?.plan ?? null,
        current_period_end: cached.row?.current_period_end ?? null,
        manage_url: cached.row?.manage_url ?? null,
        billing_enabled: true,
        whop_configured: true,
        stripe_configured: false,
        stale: true,
        ...identity,
      });
      return;
    }
    console.warn("[billing/status] db_failed", err instanceof Error ? err.message : err);
    sendJson(res, 503, {
      ok: false,
      error: "billing_temporarily_unavailable",
      billing_enabled: true,
      whop_configured: true,
      stripe_configured: false,
      ...identity,
    });
  }
}

/** Create Whop checkout configuration with metadata (returns sessionId for embed). Auth optional. */
export async function handleBillingCheckout(req: http.IncomingMessage, res: http.ServerResponse) {
  const user = await requireUser(req);
  if (isWaitlistModeEnabled()) {
    sendJson(res, 503, { ok: false, error: "waitlist_mode" });
    return;
  }
  if (!whopConfigured()) {
    sendJson(res, 503, { ok: false, error: "whop_not_configured" });
    return;
  }
  if (!authConfigured()) {
    sendJson(res, 503, { ok: false, error: "auth_not_configured" });
    return;
  }

  let body: {
    plan?: string;
    ref?: string;
    r?: string;
    visitor_id?: string;
    visitorId?: string;
    session_id?: string;
    sessionId?: string;
  };
  try {
    body = (await json(req)) ?? {};
  } catch {
    sendJson(res, 400, { ok: false, error: "invalid_json" });
    return;
  }

  const plan = String(body.plan ?? "").trim();
  if (plan !== "monthly" && plan !== "yearly") {
    sendJson(res, 400, { ok: false, error: "invalid_plan" });
    return;
  }

  // Server geo only — ignore any client-sent tier/country/price.
  const detected = resolveVisitorPricing(req.headers);
  const tier = resolveConfiguredTier(detected.tier);
  const trialDays = trialDaysForTier(tier);
  const planId = (trialDays ? trialPlanId(tier, plan) : null) ?? planIdForTierPlan(tier, plan);
  if (!planId) {
    sendJson(res, 503, { ok: false, error: "whop_plan_not_configured" });
    return;
  }

  const companyId = whopCompanyId();
  if (!companyId) {
    sendJson(res, 503, { ok: false, error: "whop_company_not_configured" });
    return;
  }

  const ref = String(body.ref ?? body.r ?? "").trim().slice(0, 32) || null;
  const visitorId = String(body.visitor_id ?? body.visitorId ?? "").trim().slice(0, 64) || null;
  const sessionId = String(body.session_id ?? body.sessionId ?? "").trim().slice(0, 64) || null;
  const origin = frontendOrigin();
  // Only the hash goes to Whop. This browser keeps the token and can open the account it is about to pay for.
  const claimToken = user ? null : randomBytes(32).toString("base64url");
  const claimHash = claimToken ? hashClaimToken(claimToken) : null;

  try {
    await logAttributionCheckout(user?.sub ?? null, ref, {
      visitorId,
      sessionId,
      plan,
    });
  } catch (err) {
    console.warn("[attribution] checkout log failed", err);
  }

  try {
    const client = getWhop();
    const idempotencyKey = user
      ? `checkout-${user.sub}-${plan}-t${tier}-${Date.now() >> 16}`
      : `checkout-public-${claimHash}`;
    const checkout = await client.checkoutConfigurations.create(
      {
        account_id: companyId,
        plan_id: planId,
        mode: "payment",
        redirect_url: `${origin}/?checkout=success`,
        metadata: {
          ...(user?.sub ? { supabase_user_id: user.sub } : { purchase_token: claimHash ?? "" }),
          ...(ref ? { ref } : {}),
          ...(visitorId ? { visitor_id: visitorId } : {}),
          ...(sessionId ? { session_id: sessionId } : {}),
          pricing_tier: String(tier),
          ...(detected.country ? { billing_country: detected.country } : {}),
        },
      },
      { headers: { "Idempotency-Key": idempotencyKey } },
    );

    sendJson(res, 200, {
      ok: true,
      sessionId: checkout.id,
      url: checkout.purchase_url || `https://whop.com/checkout/${checkout.id}/`,
      claimToken,
      trialDays,
      planId,
      plan,
      tier,
      country: detected.country,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[billing] checkout session failed", err);
    sendJson(res, 500, { ok: false, error: "checkout_failed", message: msg });
  }
}

export async function handleBillingPortal(req: http.IncomingMessage, res: http.ServerResponse) {
  const user = await requireUser(req);
  if (!user) {
    sendJson(res, 401, { ok: false, error: "unauthorized" });
    return;
  }

  const row = await getBillingByUserId(user.sub);
  const url = row?.manage_url ?? whopPortalUrl();
  sendJson(res, 200, { ok: true, url });
}

/** Re-fetch membership from Whop (e.g. right after checkout success). */
export async function handleBillingRefresh(req: http.IncomingMessage, res: http.ServerResponse) {
  const user = await requireUser(req);
  if (!user) {
    sendJson(res, 401, { ok: false, error: "unauthorized" });
    return;
  }
  if (!whopConfigured()) {
    sendJson(res, 503, { ok: false, error: "whop_not_configured" });
    return;
  }

  let body: { receiptId?: string } = {};
  try {
    body = (await json(req)) ?? {};
  } catch {
    /* empty body ok */
  }

  const row = await getBillingByUserId(user.sub);
  const receiptId = String(body.receiptId ?? "").trim();

  try {
    const client = getWhop();
    if (receiptId) {
      const payment = await client.payments.retrieve({ id: receiptId });
      const membershipId = payment.membership?.id ?? null;
      if (membershipId) {
        const membership = normalizeMembership(await client.memberships.retrieve({ id: membershipId }), payment);
        const account = await findUserById(user.sub);
        const owner = { sub: user.sub, email: account?.email_verified_at ? account.email : null };
        const alreadyLinked = row?.whop_membership_id === membershipId;
        if (!membership || (!alreadyLinked && !membershipBelongsToUser(membership, owner))) {
          sendJson(res, 403, {ok:false,error:'membership_not_owned'});
          return;
        }
        await syncFromWhopMembership(membership, user.sub);
      }
    } else if (row?.whop_membership_id) {
      const membership = normalizeMembership(await client.memberships.retrieve({ id: row.whop_membership_id }));
      if (membership) await syncFromWhopMembership(membership, user.sub);
    }
  } catch (err) {
    console.warn("[billing] refresh failed", err);
    sendJson(res,503,{ok:false,error:'billing_temporarily_unavailable'});
    return;
  }

  const updated = await getBillingByUserId(user.sub);
  sendJson(res, 200, billingStatusPayload(updated));
}

const overClaimLimit = createRateLimiter(40, 15 * 60 * 1000);

function maskEmail(email: string | null | undefined): string | null {
  const [name, domain] = String(email ?? "").split("@");
  return name && domain ? `${name.slice(0, 1)}***@${domain}` : null;
}

/**
 * Open the product straight after paying, without a login.
 * The caller must hold the secret this server gave the browser that opened the checkout, and it only
 * opens an account that the same purchase created. A receipt is optional: free trials have none.
 */
export async function handleBillingClaim(req: http.IncomingMessage, res: http.ServerResponse) {
  if (overClaimLimit(clientIp(req))) {
    sendJson(res, 429, { ok: false, error: "rate_limited" });
    return;
  }
  if (!whopConfigured() || !authConfigured()) {
    sendJson(res, 503, { ok: false, error: "billing_not_configured" });
    return;
  }
  const body = ((await json(req)) ?? {}) as { claimToken?: unknown; receiptId?: unknown };
  const claimToken = String(body.claimToken ?? "").trim();
  const receiptId = String(body.receiptId ?? "").trim();
  if (!claimToken || claimToken.length > 100 || receiptId.length > 100) {
    sendJson(res, 400, { ok: false, error: "invalid_claim" });
    return;
  }

  try {
    const claimHash = hashClaimToken(claimToken);
    if (receiptId && !(await syncFromReceipt(receiptId, claimHash))) {
      sendJson(res, 403, { ok: false, error: "claim_not_accepted" });
      return;
    }
    const purchase = await getBillingByClaimHash(claimHash);
    if (!purchase || !isActiveStatus(purchase.status)) {
      sendJson(res, 202, { ok: true, active: false, pending: true });
      return;
    }
    const session = await redeemPurchaseClaim(purchase.user_id, claimHash);
    if (session) {
      sendJson(res, 200, { ok: true, active: true, access_token: session.access_token, user: session.user });
      return;
    }
    const account = await findUserById(purchase.user_id);
    sendJson(res, 200, {
      ok: true,
      active: true,
      next: account?.password_hash ? "sign_in" : "check_email",
      email_hint: maskEmail(account?.email),
    });
  } catch (err) {
    console.warn("[billing] claim_failed", err instanceof Error ? err.message : err);
    sendJson(res, 503, { ok: false, error: "billing_temporarily_unavailable" });
  }
}

/**
 * Whop's webhook records the purchase, usually within seconds. A receipt lets us ask sooner.
 * Returns false only when the receipt belongs to a different checkout.
 */
async function syncFromReceipt(receiptId: string, claimHash: string): Promise<boolean> {
  try {
    const client = getWhop();
    const payment = await client.payments.retrieve({ id: receiptId });
    const membershipId = payment.membership?.id ?? null;
    if (!membershipId) return true;
    const membership = normalizeMembership(await client.memberships.retrieve({ id: membershipId }), payment);
    if (!membership || !isActiveStatus(membership.status)) return true;
    if (whopMetaString(membership.metadata, "purchase_token") !== claimHash) return false;
    await syncFromWhopMembership(membership);
  } catch (err) {
    console.warn("[billing] receipt_lookup_failed", err instanceof Error ? err.message : err);
  }
  return true;
}

/** For people who are signed in. Receipts never mint login tokens; see handleBillingClaim. */
export async function handleBillingActivate(req: http.IncomingMessage, res: http.ServerResponse) {
  return handleBillingRefresh(req, res);
}
