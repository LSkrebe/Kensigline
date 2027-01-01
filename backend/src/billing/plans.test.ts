import assert from "node:assert/strict";
import { test } from "node:test";
import { planFromWhopPlanId, planId, publicPricingPayload, trialDays, trialPlanId } from "./config.js";

for (const key of Object.keys(process.env)) if (key.startsWith("WHOP_PLAN_ID")) delete process.env[key];

test("one price for everyone: $10 a month, and a fifth less by the year", () => {
  const p = publicPricingPayload();
  assert.deepEqual([p.monthly_usd, p.yearly_usd, p.yearly_list_usd], [10, 96, 120]);
  assert.ok(!("tier" in p) && !("country" in p));
});

test("old plans are never sold at the new price, and still count as memberships", () => {
  process.env.WHOP_PLAN_ID_MONTHLY = "old_48";
  process.env.WHOP_PLAN_ID_T3_YEARLY = "old_264";
  process.env.WHOP_PLAN_ID_T4_MONTHLY_TRIAL = "old_trial";
  assert.equal(planId("monthly"), null);
  assert.deepEqual(["old_48", "old_264", "old_trial", "nope", "", null].map(planFromWhopPlanId), ["monthly", "yearly", "monthly", null, null, null]);
});

test("the trial needs both plans", () => {
  process.env.WHOP_PLAN_ID_MEMBER_MONTHLY_TRIAL = "m";
  assert.equal(trialDays(), 0);
  process.env.WHOP_PLAN_ID_MEMBER_YEARLY_TRIAL = "y";
  assert.deepEqual([trialDays(), trialPlanId("yearly"), planFromWhopPlanId("y")], [7, "y", "yearly"]);
});
