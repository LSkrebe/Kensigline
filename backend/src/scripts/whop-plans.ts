/**
 * Creates the plans on sale in Whop, at the prices in billing/prices.ts, and prints the env lines for the server.
 * Without --create it only shows what it would do. It copies the product from the plan that is sold today.
 */
import "../load-env.js";
import { getWhop, whopCompanyId } from "../billing/config.js";
import { MONTHLY_USD, YEARLY_USD } from "../billing/prices.js";

const TRIAL_DAYS = Number(process.env.WHOP_TRIAL_DAYS ?? 7) || 7;
const PLANS = [
  { env: "WHOP_PLAN_ID_MEMBER_MONTHLY", price: MONTHLY_USD, days: 30, trial: 0 },
  { env: "WHOP_PLAN_ID_MEMBER_YEARLY", price: YEARLY_USD, days: 365, trial: 0 },
  { env: "WHOP_PLAN_ID_MEMBER_MONTHLY_TRIAL", price: MONTHLY_USD, days: 30, trial: TRIAL_DAYS },
  { env: "WHOP_PLAN_ID_MEMBER_YEARLY_TRIAL", price: YEARLY_USD, days: 365, trial: TRIAL_DAYS },
];

const create = process.argv.includes("--create");
const company = whopCompanyId();
const current = String(process.env.WHOP_PLAN_ID_MONTHLY ?? "").trim();
if (!company || !current) throw new Error("WHOP_COMPANY_ID and WHOP_PLAN_ID_MONTHLY are needed to find the product");

const whop = getWhop();
const sold = (await whop.plans.retrieve({ id: current })) as { product?: { id?: string } | null; initial_price?: number; visibility?: string };
const product = sold.product?.id;
if (!product) throw new Error("Could not read the product from the current plan");

for (const plan of PLANS) {
  const label = `$${plan.price} every ${plan.days} days${plan.trial ? `, ${plan.trial} days free first` : ""}`;
  const done = String(process.env[plan.env] ?? "").trim();
  if (done) console.log(`${plan.env}=${done}   # already set`);
  else if (!create) console.log(`would create ${plan.env}: ${label}`);
  else {
    const made = (await whop.plans.create({
      account_id: company,
      product_id: product,
      plan_type: "renewal",
      currency: "usd",
      // Set up like the plan sold today, so the first charge works the same way.
      initial_price: sold.initial_price ? plan.price : 0,
      renewal_price: plan.price,
      billing_period: plan.days,
      ...(plan.trial ? { trial_period_days: plan.trial } : {}),
      unlimited_stock: true,
      // The store page cannot tell who already had a trial, so only the site offers one.
      visibility: plan.trial ? "hidden" : (sold.visibility ?? "hidden"),
      adaptive_pricing_enabled: false,
      internal_notes: `${plan.env} (${label})`,
    })) as { id: string };
    console.log(`${plan.env}=${made.id}   # ${label}`);
  }
}
if (!create) console.log("\nNothing was created. Run again with --create to make these plans in Whop.");
