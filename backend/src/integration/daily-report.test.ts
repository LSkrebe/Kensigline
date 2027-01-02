import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { blockInternet, startStubs, testDatabaseUrl, useTestEnvironment } from "./harness.js";

const databaseUrl = testDatabaseUrl();
const opts = { skip: databaseUrl ? false : "set TEST_DATABASE_URL to run" };
let stubs: Awaited<ReturnType<typeof startStubs>>;
let run: typeof import("../attribution/daily-report.js").runAttributionDailyReport;
let db: any;
const now = new Date("2026-12-29T07:05:00Z");

before(async () => {
  if (!databaseUrl) return;
  blockInternet();
  stubs = await startStubs();
  useTestEnvironment(databaseUrl, stubs);
  ({ db } = await import("../core/db.js"));
  run = (await import("../attribution/daily-report.js")).runAttributionDailyReport;
  await (await import("../attribution/store.js")).dailyVisitors(now, now, "Europe/Vilnius");
  const visit = (id: string, visitor: string, at: string, active: number, scroll = 0) =>
    db.query(`INSERT INTO analytics_sessions (id, visitor_id, started_at, active_ms, max_scroll_pct) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [id, visitor, at, active, scroll]);
  await visit("rep-session-1", "rep-reader", "2026-12-28T09:00:00Z", 9000);
  await visit("rep-session-2", "rep-reader", "2026-12-28T15:00:00Z", 4000);
  await visit("rep-session-3", "rep-scroller", "2026-12-27T22:30:00Z", 300, 40);
  await visit("rep-session-4", "rep-robot", "2026-12-28T12:00:00Z", 3);
  await visit("rep-session-5", "rep-today", "2026-12-28T22:30:00Z", 9000);
});

after(async () => {
  if (!databaseUrl) return;
  stubs.close();
  await db.end?.();
  setTimeout(() => process.exit(), 50).unref();
});

test("yesterday's people and payments go out once", opts, async () => {
  stubs.payments.set("pay_a", { id: "pay_a", status: "paid", paid_at: "2026-12-28T10:00:00Z", total: 37.6, usd_total: 37.6, amount_after_fees: 35, refunded_amount: 0, user: { id: "u1" } });
  stubs.payments.set("pay_b", { id: "pay_b", status: "open", paid_at: null, total: 37.6, user: { id: "u2" } });
  const first = await run({ now, to: "owner@example.com" });
  assert.deepEqual([first.ok, (first as any).visited, (first as any).paid], [true, 2, 1]);
  assert.equal(stubs.emails.at(-1)!.subject, "28 Dec: 2 visited, 1 paid, $35");
  assert.match(stubs.emails.at(-1)!.text, /Last 7 days\n- Visitors who gave an email: 0\.0% \(0 of 2\)/, "robots and today's visitors stay out of the week too");
  const [graph] = (stubs.emails.at(-1) as any).attachments;
  assert.ok(stubs.emails.at(-1)!.html.includes(`cid:${graph.content_id}`) && graph.content.length > 1000);
  assert.deepEqual(await run({ now, to: "owner@example.com" }), { ok: false, reason: "already_sent" });
  assert.equal(stubs.emails.length, 1);
});

test("a failed send can be tried again, and Whop being down does not stop the email", opts, async () => {
  stubs.control.emailStatus = 500;
  assert.equal((await run({ now, to: "owner@example.com", force: true })).ok, false);
  stubs.control.emailStatus = 200;
  stubs.control.whopStatus = 403;
  assert.equal((await run({ now, to: "owner@example.com" })).ok, true);
  assert.equal(stubs.emails.at(-1)!.subject, "28 Dec: 2 visited, ? paid, ?");
});
