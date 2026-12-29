import { db } from "../core/db.js";
import { ensureUserForPurchase, findUserById } from "../core/auth-users.js";
import { sendAuthLink } from "../core/auth-links.js";
import { recordBillingEvent, transitionKind } from "../lifecycle/billing-events.js";
import { identifyBuyer } from "./buyer.js";
import { isActiveStatus, planFromWhopPlanId } from "./config.js";
import { ensureAlertPreferences } from "../alerts/store.js";

export type BillingRow = {
  user_id: string;
  email: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  whop_membership_id: string | null;
  whop_user_id: string | null;
  referral_ref: string | null;
  manage_url: string | null;
  status: string;
  plan: string | null;
  price_id: string | null;
  current_period_end: string | null;
};

type AccessCacheEntry = {
  at: number;
  row: BillingRow | null;
  active: boolean;
};

const ACCESS_TTL_MS = Math.max(
  5_000,
  Math.min(300_000, Number(process.env.BILLING_ACCESS_CACHE_TTL_MS ?? 60_000) || 60_000),
);

const accessCache = new Map<string, AccessCacheEntry>();

function cacheKey(userId: string) {
  return String(userId ?? "").trim();
}

export function peekBillingAccessCache(userId: string): AccessCacheEntry | null {
  const key = cacheKey(userId);
  if (!key) return null;
  const hit = accessCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > ACCESS_TTL_MS) {
    accessCache.delete(key);
    return null;
  }
  return hit;
}

export function rememberBillingAccess(userId: string, row: BillingRow | null, active: boolean) {
  const key = cacheKey(userId);
  if (!key) return;
  accessCache.set(key, { at: Date.now(), row, active });
}

export function invalidateBillingAccessCache(userId: string) {
  const key = cacheKey(userId);
  if (!key) return;
  accessCache.delete(key);
}

const BILLING_SELECT = `
  SELECT user_id, email, stripe_customer_id, stripe_subscription_id,
         whop_membership_id, whop_user_id, referral_ref, manage_url,
         status, plan, price_id, current_period_end::text AS current_period_end
  FROM billing_accounts
`;

export async function getBillingByUserId(userId: string): Promise<BillingRow | null> {
  return db.oneApi<BillingRow>(`${BILLING_SELECT} WHERE user_id = $1`, [userId], 4_000);
}

export async function getBillingByWhopMembershipId(membershipId: string): Promise<BillingRow | null> {
  return db.oneApi<BillingRow>(`${BILLING_SELECT} WHERE whop_membership_id = $1`, [membershipId], 4_000);
}

/** The purchase made from the browser that holds this secret, once Whop has told us about it. */
export async function getBillingByClaimHash(claimHash: string): Promise<BillingRow | null> {
  return db.oneApi<BillingRow>(`${BILLING_SELECT} WHERE purchase_claim_hash = $1`, [claimHash], 4_000);
}

function unixToIso(value: unknown): string | null {
  if (value == null) return null;
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) {
    return new Date(n * 1000).toISOString();
  }
  const s = String(value).trim();
  if (!s) return null;
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function metaString(meta: Record<string, unknown> | null | undefined, key: string): string | null {
  const v = meta?.[key];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export type WhopMembershipLike = {
  id?: string | null;
  status?: string | null;
  metadata?: Record<string, unknown> | null;
  checkout_id?: string | null;
  manage_url?: string | null;
  renewal_period_end?: string | null;
  plan?: { id?: string | null } | null;
  user?: { id?: string | null; email?: string | null } | null;
};

/** Returns the account the membership belongs to. */
export async function syncFromWhopMembership(
  raw: WhopMembershipLike,
  userIdHint?: string | null,
): Promise<string | null> {
  const membershipId = String(raw?.id ?? "").trim();
  if (!membershipId) {
    console.warn("[billing] sync membership: missing id");
    return null;
  }

  if (!planFromWhopPlanId(raw.plan?.id)) {
    throw new Error('unrecognized_membership_plan');
  }
  const knownUserId = userIdHint || (await getBillingByWhopMembershipId(membershipId))?.user_id || null;
  const membership = knownUserId ? raw : await identifyBuyer(raw);
  const meta = membership.metadata ?? null;
  let userId = userIdHint || metaString(meta, "supabase_user_id") || knownUserId;

  const email = membership.user?.email?.trim().toLowerCase() ?? null;
  if (!userId && email) {
    // Only the login that owns this address. A billing row's email is whatever its buyer typed at checkout.
    try {
      userId = (await ensureUserForPurchase(email, metaString(meta, "purchase_token")))?.id ?? null;
    } catch (err) {
      console.warn("[billing] sync membership: provision user failed", err);
      throw err;
    }
  }
  if (!userId) {
    console.warn("[billing] sync membership: missing user id", membershipId);
    throw new Error('billing_user_unresolved');
  }

  const planId = membership.plan?.id ?? null;
  const plan = planFromWhopPlanId(planId);
  const periodEnd = unixToIso(membership.renewal_period_end);
  const referralRef = metaString(meta, "ref") ?? metaString(meta, "r");
  const whopUserId = membership.user?.id ?? null;
  const manageUrl = membership.manage_url ?? null;
  const status = String(membership.status ?? "none").toLowerCase();

  const priorMembership = await getBillingByWhopMembershipId(membershipId);
  const priorUser = await getBillingByUserId(userId);
  const isOtherMembership = Boolean(
    priorUser?.whop_membership_id && priorUser.whop_membership_id !== membershipId,
  );
  if (isOtherMembership && isActiveStatus(priorUser?.status) && !isActiveStatus(status)) {
    // An old or abandoned membership ending must not switch off the one that is paid for.
    return userId;
  }
  const transition = transitionKind(priorMembership?.status ?? priorUser?.status, status);

  await db.query(
    `
    INSERT INTO billing_accounts (
      user_id, email, whop_membership_id, whop_user_id, referral_ref, manage_url,
      status, plan, price_id, current_period_end, purchase_claim_hash, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11, now())
    ON CONFLICT (user_id) DO UPDATE SET
      email = COALESCE(EXCLUDED.email, billing_accounts.email),
      whop_membership_id = EXCLUDED.whop_membership_id,
      whop_user_id = COALESCE(EXCLUDED.whop_user_id, billing_accounts.whop_user_id),
      referral_ref = COALESCE(EXCLUDED.referral_ref, billing_accounts.referral_ref),
      manage_url = COALESCE(EXCLUDED.manage_url, billing_accounts.manage_url),
      status = EXCLUDED.status,
      plan = COALESCE(EXCLUDED.plan, billing_accounts.plan),
      price_id = EXCLUDED.price_id,
      current_period_end = COALESCE(EXCLUDED.current_period_end, billing_accounts.current_period_end),
      purchase_claim_hash = COALESCE(EXCLUDED.purchase_claim_hash, billing_accounts.purchase_claim_hash),
      updated_at = now()
    `,
    [
      userId, email, membershipId, whopUserId, referralRef, manageUrl, status, plan, planId, periodEnd,
      metaString(meta, "purchase_token"),
    ],
  );
  invalidateBillingAccessCache(userId);

  const firstTime = transition
    ? await recordBillingEvent({ membershipId, kind: transition, userId, email, plan }).catch((err) => {
        console.warn("[billing] event_log_failed", err instanceof Error ? err.message : err);
        return false;
      })
    : false;

  if (firstTime && transition !== "canceled") {
    try {
      const account = await findUserById(userId);
      // One welcome per membership: a trial already sent it before the first charge.
      if (account && !account.password_hash) await sendAuthLink(account, "welcome");
    } catch (err) {
      console.warn("[billing] welcome_link_failed", err instanceof Error ? err.message : err);
    }
  }

  if (firstTime && transition === "paid") {
    try {
      const { logAttributionPaid } = await import("../attribution/api.js");
      await logAttributionPaid({
        ref: referralRef,
        userId,
        visitorId: metaString(meta, "visitor_id") ?? metaString(meta, "visitorId"),
      });
    } catch (err) {
      console.warn("[billing] attribution paid log failed", err);
    }
  }

  // Filing brief on by default for every member.
  if (email) {
    try {
      await ensureAlertPreferences(userId, email);
    } catch (err) {
      console.warn("[billing] digest_prefs_bootstrap_failed", err instanceof Error ? err.message : err);
    }
  }
  return userId;
}

export function billingStatusPayload(row: BillingRow | null) {
  const status = row?.status ?? "none";
  const active = isActiveStatus(status);
  return {
    ok: true,
    active,
    status,
    plan: row?.plan ?? null,
    current_period_end: row?.current_period_end ?? null,
    manage_url: row?.manage_url ?? null,
  };
}
