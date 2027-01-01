import { WhopClient } from "@whop/sdk";

import type { AuthUser } from "../core/auth-session.js";
import type { BillingRow } from "./store.js";
import { MONTHLY_USD, YEARLY_USD } from "./prices.js";

export function whopConfigured(): boolean {
  return Boolean(String(process.env.WHOP_API_KEY ?? "").trim());
}

/** @deprecated alias — gate + status still reference billing provider configured. */
export function stripeConfigured(): boolean {
  return whopConfigured();
}

export function getWhop(): WhopClient {
  const apiKey = String(process.env.WHOP_API_KEY ?? "").trim();
  if (!apiKey) throw new Error("WHOP_API_KEY is required");
  // Overridable so tests can run a full purchase against a local stub.
  const baseUrl = String(process.env.WHOP_API_BASE ?? "").trim();
  return new WhopClient({ token: apiKey, ...(baseUrl ? { baseUrl } : {}) });
}

export function whopCompanyId(): string | null {
  const id = String(process.env.WHOP_COMPANY_ID ?? "").trim();
  return id || null;
}

export function frontendOrigin(): string {
  const u = String(process.env.FRONTEND_URL ?? process.env.APP_URL ?? "http://localhost:5173").trim();
  return u.replace(/\/$/, "");
}

/**
 * Marketing lock: WAITLIST_MODE=1 → intro uses waitlist CTAs, no subscribe / app access.
 */
export function isWaitlistModeEnabled(): boolean {
  return String(process.env.WAITLIST_MODE ?? "").trim() === "1";
}

function envPlan(name: string): string {
  return String(process.env[name] ?? "").trim();
}

export type Plan = "monthly" | "yearly";
export const isPlan = (plan: string): plan is Plan => plan === "monthly" || plan === "yearly";

/**
 * The plans on sale. These have their own names: the older variables still hold plans at the old prices, and
 * selling one of those while the site says $10 would overcharge people.
 */
const SOLD: Record<Plan, string> = { monthly: "WHOP_PLAN_ID_MEMBER_MONTHLY", yearly: "WHOP_PLAN_ID_MEMBER_YEARLY" };

/** Plans no longer sold. Members who bought one keep it, so their payments must still be recognised. */
const RETIRED = ["", "_T2", "_T3", "_T4"].flatMap((tier) => ["", "_TRIAL"].map((trial) => [tier, trial] as const));

export function planId(plan: Plan): string | null {
  return envPlan(SOLD[plan]) || null;
}

/** Free-trial versions of a plan are separate Whop plans, so the trial only shows once both IDs are set. */
export function trialPlanId(plan: Plan): string | null {
  return envPlan(`${SOLD[plan]}_TRIAL`) || null;
}

/** Days promised on the site. Must match the trial length set on the Whop plans. */
export function trialDays(): number {
  if (!trialPlanId("monthly") || !trialPlanId("yearly")) return 0;
  const days = Math.floor(Number(process.env.WHOP_TRIAL_DAYS ?? 7));
  return Number.isFinite(days) && days > 0 ? days : 7;
}

/** Whop plan id to billing period, for plans on sale and every plan sold before. */
export function planFromWhopPlanId(id: string | null | undefined): Plan | null {
  if (!id) return null;
  for (const plan of ["monthly", "yearly"] as const) {
    const name = plan.toUpperCase();
    const old = RETIRED.map(([tier, trial]) => envPlan(`WHOP_PLAN_ID${tier}_${name}${trial}`));
    if ([planId(plan), trialPlanId(plan), ...old, envPlan(`WHOP_PLAN_ID_${name}_FOUNDERS`)].includes(id)) return plan;
  }
  return null;
}

/** What the site shows. */
export function publicPricingPayload() {
  return {
    ok: true as const,
    waitlist: isWaitlistModeEnabled(),
    currency: "usd" as const,
    monthly_usd: MONTHLY_USD,
    yearly_usd: YEARLY_USD,
    yearly_list_usd: MONTHLY_USD * 12,
    whop_configured: whopConfigured(),
    trial_days: trialDays(),
  };
}

/**
 * Whop statuses that grant app access. `past_due` is Whop's grace period while it retries a
 * declined renewal; cutting access then would push out people whose card merely expired.
 */
export const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing", "completed", "past_due"]);

export function isActiveStatus(status: string | null | undefined): boolean {
  return ACTIVE_SUBSCRIPTION_STATUSES.has(String(status ?? "").toLowerCase());
}

/** Paid subscription, or billing_exempt on the user row. */
export function hasBillingAccess(user: AuthUser, row: BillingRow | null): boolean {
  if (user.billingExempt) return true;
  return isActiveStatus(row?.status);
}

export function billingAccessPayload(user: AuthUser) {
  if (!user.billingExempt) return null;
  return {
    ok: true as const,
    active: true,
    status: "active",
    plan: "owner",
    current_period_end: null,
  };
}

export function whopPortalUrl(): string {
  return String(process.env.WHOP_PORTAL_URL ?? "https://whop.com/hub/memberships").trim();
}
