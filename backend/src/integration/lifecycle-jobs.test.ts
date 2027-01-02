import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { blockInternet, startStubs, testDatabaseUrl, useTestEnvironment } from "./harness.js";

const databaseUrl = testDatabaseUrl();
const opts = { skip: databaseUrl ? false : "set TEST_DATABASE_URL to run" };
let stubs: Awaited<ReturnType<typeof startStubs>>;
let db: (typeof import("../core/db.js"))["db"];
let jobs: typeof import("../lifecycle/jobs.js");
let sample: typeof import("./sample-data.js");
let n = 0;
const fresh = (name: string) => `${name}-${Date.now()}-${++n}@example.com`;
const mailTo = (email: string) => stubs.emails.filter((e) => e.to[0] === email);

async function member(name: string, status: string | null, follows: string[], followedHoursAgo = 48, stocks: string[] = []) {
  const email = fresh(name);
  const user = await db.oneApi<{ id: string }>(
    `INSERT INTO app_users (email) VALUES ($1) RETURNING id::text`,
    [email],
  );
  if (status) {
    await db.query(`INSERT INTO billing_accounts (user_id, email, status) VALUES ($1, $2, $3)`, [user!.id, email, status]);
  }
  for (const id of follows) {
    await db.query(
      `INSERT INTO investor_follows (user_id, investor_id, created_at) VALUES ($1, $2, now() - make_interval(hours => $3::int))`,
      [user!.id, id, followedHoursAgo],
    );
  }
  for (const ticker of stocks) {
    await db.query(
      `INSERT INTO stock_follows (user_id, ticker, created_at) VALUES ($1, $2, now() - make_interval(hours => $3::int))`,
      [user!.id, ticker, followedHoursAgo],
    );
  }
  return { id: user!.id, email };
}

before(async () => {
  if (!databaseUrl) return;
  blockInternet();
  stubs = await startStubs();
  useTestEnvironment(databaseUrl, stubs);
  process.env.LIFECYCLE_EMAILS_ENABLED = "1";
  process.env.EMAIL_DAILY_CAP = "1000";
  ({ db } = await import("../core/db.js"));
  await db.query("TRUNCATE filings, filers, issuers, companies CASCADE");
  sample = await import("./sample-data.js");
  await sample.loadSampleData();
  jobs = await import("../lifecycle/jobs.js");
  await (await import("../core/auth-users.js")).ensureAuthSchema();
  await (await import("../lifecycle/subscribers.js")).ensureSubscriberTables();
  await (await import("../lifecycle/billing-events.js")).ensureBillingEvents();
  await db.query("TRUNCATE email_subscribers, investor_follows, stock_follows, email_sends, email_suppressions, billing_events, billing_accounts");
});

after(() => {
  if (!databaseUrl) return;
  stubs.close();
  setTimeout(() => process.exit(), 50).unref();
});

test("follow alerts reach paying followers once, and nobody else", opts, async () => {
  const paying = await member("paying", "active", ["nancy-pelosi"]);
  const trial = await member("trial", "trialing", ["nancy-pelosi"]);
  const lapsed = await member("lapsed", "canceled", ["nancy-pelosi"]);
  const free = await member("free", null, ["nancy-pelosi"]);
  const other = await member("other", "active", ["tim-cook"]);
  const late = await member("late", "active", ["nancy-pelosi"], 0);
  await jobs.runFollowAlerts();
  assert.equal(mailTo(paying.email).length, 0, "nothing new was stored for this investor");

  await sample.addFreshFiling("nancy-pelosi", "AAPL", 5);
  await jobs.runFollowAlerts();
  await jobs.runFollowAlerts();
  assert.equal(mailTo(paying.email).length, 1);
  assert.match(mailTo(paying.email)[0]!.subject, /Nancy Pelosi bought Apple/);
  assert.equal(mailTo(trial.email).length, 1);
  for (const person of [lapsed, free, other, late]) assert.equal(mailTo(person.email).length, 0, person.email);

  await db.query(
    `INSERT INTO alert_preferences (user_id, email, follow_alerts) VALUES ($1, $2, false)
     ON CONFLICT (user_id) DO UPDATE SET follow_alerts = false`,
    [paying.id, paying.email],
  );
  await sample.addFreshFiling("nancy-pelosi", "GOOGL", 4);
  await jobs.runFollowAlerts();
  assert.equal(mailTo(paying.email).length, 1, "turned off in settings");
  assert.equal(mailTo(trial.email).length, 2);
});

test("stock alerts reach members who own the stock, once, with people they follow", opts, async () => {
  const owner = await member("owner", "active", [], 48, ["PANW"]);
  const both = await member("both", "active", ["tim-cook"], 48, ["PANW"]);
  const elsewhere = await member("elsewhere", "active", [], 48, ["MSFT"]);
  await sample.addFreshFiling("cook-timothy-d", "PANW", 2);
  await jobs.runFollowAlerts();
  await jobs.runFollowAlerts();
  assert.equal(mailTo(owner.email).length, 1);
  assert.match(mailTo(owner.email)[0]!.subject, /Tim Cook bought Palo Alto/);
  assert.equal(mailTo(both.email).length, 1, "following the person and the stock is still one email");
  assert.equal(mailTo(elsewhere.email).length, 0);
});

test("a failed alert is tried again on the next run", opts, async () => {
  const person = await member("flaky", "active", ["josh-gottheimer"]);
  await sample.addFreshFiling("josh-gottheimer", "PANW", 3);
  stubs.control.emailStatus = 500;
  await jobs.runFollowAlerts();
  stubs.control.emailStatus = 200;
  assert.equal(mailTo(person.email).length, 0);
  await jobs.runFollowAlerts();
  assert.equal(mailTo(person.email).length, 1);
});

test("weekly email: confirmed readers only, once a week, followed investors first, inside the daily cap", opts, async () => {
  const add = (email: string, confirmed: boolean, investors: string[] = []) =>
    db.query(`INSERT INTO email_subscribers (email, investors, confirmed_at) VALUES ($1, $2, $3)`, [
      email,
      investors,
      confirmed ? new Date().toISOString() : null,
    ]);
  const [reader, fan, unconfirmed, payer] = ["reader", "fan", "unconfirmed", "payer"].map(fresh) as string[];
  await add(reader!, true);
  await add(fan!, true, ["josh-gottheimer"]);
  await add(unconfirmed!, false);
  await add(payer!, true);
  await db.query(`INSERT INTO billing_accounts (user_id, email, status) VALUES ($1, $2, 'active')`, [fresh("id"), payer]);

  const before = Number((await db.oneApi<{ n: number }>("SELECT count(*)::int AS n FROM email_sends"))!.n);
  process.env.EMAIL_DAILY_CAP = String(before + 1);
  assert.equal((await jobs.runWeeklyEmail()).stopped, "daily_cap");
  assert.equal(mailTo(reader!).length + mailTo(fan!).length, 1);
  process.env.EMAIL_DAILY_CAP = "1000";
  await jobs.runWeeklyEmail();
  await jobs.runWeeklyEmail();
  assert.equal(mailTo(reader!).length, 1);
  assert.equal(mailTo(fan!).length, 1);
  assert.equal(mailTo(unconfirmed!).length, 0);
  assert.equal(mailTo(payer!).length, 0, "members are not sold what they have");
  assert.match(mailTo(fan!)[0]!.subject, /Josh Gottheimer/);
  assert.match(mailTo(reader!)[0]!.subject, /Jensen Huang sold Nvidia/);

  const holder = fresh("holder");
  await db.query(`INSERT INTO email_subscribers (email, tickers, confirmed_at) VALUES ($1, '{PANW}', now())`, [holder]);
  await sample.addFreshFiling("cook-timothy-d", "PANW", 2 * 1440);
  await jobs.runWeeklyEmail();
  assert.match(mailTo(holder)[0]!.subject, /Tim Cook bought Palo Alto/, "their own stock comes first");
});

test("win-back goes out once per step and never to someone who came back", opts, async () => {
  const gone = await member("gone", "canceled", ["nancy-pelosi"]);
  const back = await member("back", "active", []);
  const recent = await member("recent", "canceled", []);
  const cancel = (p: { id: string; email: string }, days: number) =>
    db.query(
      `INSERT INTO billing_events (membership_id, kind, occurrence, user_id, email, created_at)
       VALUES ($1, 'canceled', 'x', $2, $3, now() - make_interval(days => $4::int))`,
      [`mem_${p.id}`, p.id, p.email, days],
    );
  await cancel(gone, 8);
  await cancel(back, 8);
  await cancel(recent, 2);
  await jobs.runWinBack();
  await jobs.runWinBack();
  assert.equal(mailTo(gone.email).length, 1);
  assert.match(mailTo(gone.email)[0]!.text, /Nancy Pelosi/);
  assert.equal(mailTo(back.email).length + mailTo(recent.email).length, 0);
});

test("without a postal address no marketing email leaves", opts, async () => {
  const email = fresh("nopostal");
  await db.query(`INSERT INTO email_subscribers (email, confirmed_at) VALUES ($1, now())`, [email]);
  const saved = process.env.MAIL_POSTAL_ADDRESS;
  delete process.env.MAIL_POSTAL_ADDRESS;
  assert.equal((await jobs.runWeeklyEmail()).stopped, "no_postal_address");
  process.env.MAIL_POSTAL_ADDRESS = saved;
  assert.equal(mailTo(email).length, 0);
});

test("the funnel counts seven days at a time and reports no data honestly", opts, async () => {
  const { weeklyFunnel, monthOneRetention } = await import("../lifecycle/weekly-funnel.js");
  const { funnelItems } = await import("../attribution/report-email.js");
  const end = new Date();
  await db.query(`UPDATE email_subscribers SET created_at = now() - interval '5 days'`);
  const total = (await db.oneApi<{ n: number }>("SELECT count(*)::int AS n FROM email_subscribers"))!.n;
  const weeks = await weeklyFunnel(3, end, "Europe/Vilnius");
  assert.equal(weeks.length, 3);
  assert.equal(weeks[0]!.emails, total);
  assert.equal(weeks[1]!.emails, 0);
  assert.ok(weeks[0]!.week > weeks[1]!.week, "newest first");
  assert.match(JSON.stringify(funnelItems({ weeks, retention: await monthOneRetention(), channels: [], heard: [] })), /no data yet/);
});

test("the report says which channel buyers came from, and what they told us", opts, async () => {
  const { channelFunnel, heardFrom, ownerFunnel } = await import("../lifecycle/weekly-funnel.js");
  const { funnelItems } = await import("../attribution/report-email.js");
  const { saveHeardFrom } = await import("../lifecycle/subscribers.js");
  const person = await member("teller", "active", []);
  const said = async () => (await heardFrom()).find((r) => r.answer === "ai")?.people ?? 0;
  const before = await said();
  await saveHeardFrom(person.id, "ai");
  await saveHeardFrom(person.id, "<b>nonsense</b>");
  assert.equal(await said(), before + 1, "an unknown answer does not replace a real one");
  await db.query("TRUNCATE analytics_sessions CASCADE");
  const visit = (id: string, referrer: string | null, utm: string | null) =>
    db.query(
      `INSERT INTO analytics_sessions (id, visitor_id, started_at, referrer_host, utm_source, active_ms)
       VALUES ($1, $2, now() - interval '10 days', $3, $4, $5)`,
      [`s-${id}`, id, referrer, utm, id === "bot" ? 0 : 5_000],
    );
  await visit("v1", null, "chatgpt.com");
  await visit("v2", "chatgpt.com", null);
  await visit("v3", "www.google.com", null);
  await visit("bot", "www.google.com", null);
  const channels = await channelFunnel(new Date());
  assert.equal(channels.find((c) => c.channel === "ChatGPT")?.visitors, 2);
  assert.equal(channels.find((c) => c.channel === "Google")?.visitors, 1);
  const mail = JSON.stringify(funnelItems(await ownerFunnel(new Date(), "Europe/Vilnius")));
  assert.match(mail, /AI/);
});
