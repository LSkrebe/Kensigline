import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { blockInternet, linkToken, serve, startStubs, testDatabaseUrl, until, useTestEnvironment } from "./harness.js";

const databaseUrl = testDatabaseUrl();
const opts = { skip: databaseUrl ? false : "set TEST_DATABASE_URL to run" };
let stubs: Awaited<ReturnType<typeof startStubs>>;
let api: Awaited<ReturnType<typeof serve>>;
let sync: typeof import("../billing/store.js").syncFromWhopMembership;
let n = 0;

before(async () => {
  if (!databaseUrl) return;
  blockInternet();
  stubs = await startStubs();
  useTestEnvironment(databaseUrl, stubs);
  const auth = await import("../core/auth-http.js");
  const billing = await import("../billing/api.js");
  const { bearerToken, verifyAccessToken } = await import("../core/auth-session.js");
  sync = (await import("../billing/store.js")).syncFromWhopMembership;
  api = await serve({
    "POST /signup": auth.handleAuthSignup,
    "POST /login": auth.handleAuthLogin,
    "POST /link": auth.handleAuthLink,
    "POST /password": auth.handleAuthPassword,
    "POST /checkout": billing.handleBillingCheckout,
    "POST /claim": billing.handleBillingClaim,
    "POST /activate": billing.handleBillingActivate,
    "GET /status": billing.handleBillingStatus,
    "GET /me": async (req, res) => {
      const user = await verifyAccessToken(bearerToken(req) ?? "");
      res.writeHead(user ? 200 : 401).end("{}");
    },
  });
});

after(async () => {
  if (!databaseUrl) return;
  api.close();
  stubs.close();
  const { db } = await import("../core/db.js");
  await (db as any).end?.();
  setTimeout(() => process.exit(), 50).unref();
});

/** A purchase as Whop's API really describes it: flat membership, email only on the payment. */
function pay(email: string, metadata: Record<string, unknown>, status = "active") {
  const id = `${Date.now()}_${++n}`;
  stubs.memberships.set(`mem_${id}`, {
    id: `mem_${id}`,
    status,
    plan_id: "plan_month",
    user_id: "user_1",
    metadata,
    current_period_end: "2027-01-29T00:00:00Z",
  });
  stubs.payments.set(`pay_${id}`, {
    id: `pay_${id}`,
    membership: { id: `mem_${id}`, status },
    plan: { id: "plan_month" },
    user: { id: "user_1", email },
    metadata,
  });
  return { receiptId: `pay_${id}`, membershipId: `mem_${id}` };
}

async function checkout() {
  const res = await api.call("POST", "/checkout", { plan: "monthly" });
  assert.equal(res.status, 200, res.text);
  return { claimToken: res.data.claimToken as string, metadata: stubs.checkouts.at(-1).metadata };
}
const fresh = (name: string) => `${name}-${Date.now()}-${++n}@example.com`;

test("a new buyer gets straight in, then sets a password", opts, async () => {
  const email = fresh("buyer");
  const { claimToken, metadata } = await checkout();
  assert.notEqual(metadata.purchase_token, claimToken, "Whop only ever sees the hash");
  const { receiptId } = pay(email, metadata);

  const claim = await api.call("POST", "/claim", { claimToken, receiptId });
  assert.equal(claim.status, 200, claim.text);
  assert.equal(claim.data.user.email, email);
  const status = await api.call("GET", "/status", undefined, claim.data.access_token);
  assert.equal(status.data.active, true);
  assert.match(String(status.data.current_period_end), /^2027-01-29/);
  assert.equal(stubs.emails.filter((e) => e.to[0] === email).length, 1, "one welcome email");

  assert.equal((await api.call("POST", "/claim", { claimToken, receiptId })).data.access_token, undefined, "works once");
  const set = await api.call("POST", "/password", { password: "correct horse" }, claim.data.access_token);
  assert.equal(set.status, 200, set.text);
  assert.equal((await api.call("POST", "/login", { email, password: "correct horse" })).status, 200);
});

test("a free trial opens the account without a receipt, even when Whop leaves out who bought it", opts, async () => {
  const email = fresh("trial");
  const res = await api.call("POST", "/checkout", { plan: "monthly" });
  const { claimToken, sessionId, url } = res.data;
  assert.equal(url, `https://whop.com/checkout/${sessionId}/`);
  const early = await api.call("POST", "/claim", { claimToken });
  assert.equal(early.status, 202, "still waiting for Whop");

  // No payment, no email and none of our data: only the buyer's Whop id and the checkout it came from.
  const id = `mem_trial_${++n}`;
  stubs.members.push({ id: "mber_1", email, user: { id: `user_${id}` } });
  const { normalizeMembership } = await import("../billing/membership-shape.js");
  await sync(
    normalizeMembership({ id, status: "trialing", plan_id: "plan_month", user_id: `user_${id}`, metadata: {}, checkout_configuration_id: sessionId })!,
  );

  assert.equal((await api.call("POST", "/claim", { claimToken: "guess" })).status, 202, "a wrong secret finds nothing");
  const claim = await api.call("POST", "/claim", { claimToken });
  assert.equal(claim.status, 200, claim.text);
  assert.equal(claim.data.user.email, email);
  assert.equal((await api.call("GET", "/status", undefined, claim.data.access_token)).data.active, true);
  assert.equal((await api.call("POST", "/claim", { claimToken })).data.access_token, undefined, "works once");
});

test("a signed-in trial lands on that account, whatever email they paid with", opts, async () => {
  const signup = await api.call("POST", "/signup", { email: fresh("signedin"), password: "some password" });
  const token = signup.data.access_token;
  const { sessionId } = (await api.call("POST", "/checkout", { plan: "monthly" }, token)).data;
  assert.equal((await api.call("POST", "/activate", {}, token)).data.active, false);
  await sync({
    id: `mem_signed_${++n}`,
    status: "trialing",
    plan: { id: "plan_month" },
    user: { id: "u", email: "other@example.com" },
    checkout_id: sessionId,
  });
  assert.equal((await api.call("GET", "/status", undefined, token)).data.active, true);
});

test("a receipt without this browser's secret opens nothing", opts, async () => {
  const { metadata } = await checkout();
  const { receiptId } = pay(fresh("victim"), metadata);
  const res = await api.call("POST", "/claim", { claimToken: "guess", receiptId });
  assert.equal(res.status, 403);
  assert.equal(res.data.access_token, undefined);
});

test("paying with someone else's address does not open their existing account", opts, async () => {
  const email = fresh("owner");
  await api.call("POST", "/signup", { email, password: "owner password" });
  await api.call("POST", "/link", { email });
  await until(() => stubs.emails.some((e) => e.to[0] === email), "link email");
  await api.call("POST", "/password", { token: linkToken(stubs.emails.find((e) => e.to[0] === email)), password: "owner password" });

  const { claimToken, metadata } = await checkout();
  const { receiptId } = pay(email, metadata);
  const claim = await api.call("POST", "/claim", { claimToken, receiptId });
  assert.equal(claim.data.access_token, undefined);
  assert.equal(claim.data.next, "sign_in");
  assert.ok(!claim.text.includes(email), "address is masked");
  assert.equal((await api.call("POST", "/login", { email, password: "owner password" })).status, 200, "owner keeps their password");
});

test("nobody can claim a paid account by signing up with its email", opts, async () => {
  const email = fresh("paid");
  const { metadata } = await checkout();
  const { membershipId } = pay(email, metadata);
  await sync({ id: membershipId, status: "active", metadata, plan: { id: "plan_month" }, user: { id: "u", email } });
  const before = stubs.emails.length;
  const res = await api.call("POST", "/signup", { email, password: "attacker pass" });
  assert.equal(res.status, 202);
  assert.equal(res.data.access_token, undefined);
  assert.equal((await api.call("POST", "/login", { email, password: "attacker pass" })).status, 401);
  assert.equal(stubs.emails.length, before + 1, "the real owner is emailed instead");
  const set = await api.call("POST", "/password", { token: linkToken(stubs.emails.at(-1)), password: "real owner pw" });
  assert.equal((await api.call("GET", "/status", undefined, set.data.access_token)).data.active, true);
});

test("registering an address before its owner buys does not give access to the purchase", opts, async () => {
  const email = fresh("prehijack");
  const squatter = await api.call("POST", "/signup", { email, password: "squatter pass" });
  assert.equal(squatter.status, 200);
  assert.equal((await api.call("GET", "/me", undefined, squatter.data.access_token)).status, 200);
  const { claimToken, metadata } = await checkout();
  const { receiptId } = pay(email, metadata);
  const claim = await api.call("POST", "/claim", { claimToken, receiptId });
  assert.equal(claim.data.next, "check_email");
  assert.equal((await api.call("GET", "/me", undefined, squatter.data.access_token)).status, 401, "old session ended");
  assert.equal((await api.call("POST", "/login", { email, password: "squatter pass" })).status, 401);
});

test("an unverified signup cannot attach someone else's receipt", opts, async () => {
  const email = fresh("receipt");
  const signup = await api.call("POST", "/signup", { email, password: "some password" });
  const { receiptId } = pay(email, {});
  const res = await api.call("POST", "/activate", { receiptId }, signup.data.access_token);
  assert.equal(res.status, 403);
});

test("a signed-in member activates from the flat API shape", opts, async () => {
  const signup = await api.call("POST", "/signup", { email: fresh("member"), password: "some password" });
  const { receiptId } = pay("different@example.com", { supabase_user_id: signup.data.user.id });
  const res = await api.call("POST", "/activate", { receiptId }, signup.data.access_token);
  assert.equal(res.status, 200, res.text);
  assert.equal(res.data.active, true);
});

test("password reset ends old sessions and links work once", opts, async () => {
  const email = fresh("reset");
  const first = await api.call("POST", "/signup", { email, password: "old password" });
  await new Promise((r) => setTimeout(r, 1100));
  await api.call("POST", "/link", { email });
  await until(() => stubs.emails.at(-1)?.to[0] === email, "reset email");
  const token = linkToken(stubs.emails.at(-1));
  assert.equal((await api.call("POST", "/password", { token, password: "short" })).status, 400);
  const reset = await api.call("POST", "/password", { token, password: "new password" });
  assert.equal(reset.status, 200, "a rejected password does not burn the link");
  assert.equal((await api.call("POST", "/password", { token, password: "third password" })).status, 400);
  assert.equal((await api.call("GET", "/me", undefined, first.data.access_token)).status, 401);
  assert.equal((await api.call("GET", "/me", undefined, reset.data.access_token)).status, 200);
  assert.equal((await api.call("POST", "/login", { email, password: "old password" })).status, 401);
});

test("asking for a link answers the same for unknown addresses, and is throttled", opts, async () => {
  const email = fresh("throttle");
  await api.call("POST", "/signup", { email, password: "some password" });
  const known = await api.call("POST", "/link", { email });
  const unknown = await api.call("POST", "/link", { email: fresh("nobody") });
  assert.deepEqual(known.data, unknown.data);
  for (let i = 0; i < 5; i++) await api.call("POST", "/link", { email });
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(stubs.emails.filter((e) => e.to[0] === email).length, 3);
});
