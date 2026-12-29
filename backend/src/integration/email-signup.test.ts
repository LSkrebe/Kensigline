import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { blockInternet, linkToken, serve, startStubs, testDatabaseUrl, until, useTestEnvironment } from "./harness.js";

const databaseUrl = testDatabaseUrl();
const opts = { skip: databaseUrl ? false : "set TEST_DATABASE_URL to run" };
let stubs: Awaited<ReturnType<typeof startStubs>>;
let api: Awaited<ReturnType<typeof serve>>;
let db: (typeof import("../core/db.js"))["db"];
let n = 0;
const fresh = (name: string) => `${name}-${Date.now()}-${++n}@example.com`;
const mailTo = (email: string) => stubs.emails.filter((e) => e.to[0] === email);
const waitLonger = (email: string) =>
  db.query("UPDATE email_subscribers SET asked_at = asked_at - interval '11 minutes' WHERE email = $1", [email]);

before(async () => {
  if (!databaseUrl) return;
  blockInternet();
  stubs = await startStubs();
  useTestEnvironment(databaseUrl, stubs);
  ({ db } = await import("../core/db.js"));
  const auth = await import("../core/auth-http.js");
  const life = await import("../lifecycle/api.js");
  api = await serve({
    "POST /signup": auth.handleAuthSignup,
    "POST /link": auth.handleAuthLink,
    "POST /password": auth.handleAuthPassword,
    "POST /subscribe": life.handleSubscribe,
    "POST /confirm": life.handleConfirmEmail,
    "GET /unsubscribe": life.handleUnsubscribe,
    "POST /unsubscribe": life.handleUnsubscribe,
    "GET /follows": life.handleFollows,
    "PUT /follows": life.handleFollows,
  });
});

after(() => {
  if (!databaseUrl) return;
  api.close();
  stubs.close();
  setTimeout(() => process.exit(), 50).unref();
});

test("subscribing sends one confirmation and only the link confirms it", opts, async () => {
  const email = fresh("reader");
  const body = { email, investors: ["nancy-pelosi", "nobody", "nancy-pelosi"], source: "home" };
  assert.equal((await api.call("POST", "/subscribe", body)).status, 200);
  await api.call("POST", "/subscribe", body);
  assert.equal(mailTo(email).length, 1, "a second click does not send a second email");
  assert.match(mailTo(email)[0]!.text, /Nancy Pelosi/);
  const row = () => db.oneApi<any>("SELECT * FROM email_subscribers WHERE email = $1", [email]);
  assert.equal((await row()).confirmed_at, null);
  assert.equal((await api.call("POST", "/confirm", { token: "nonsense" })).status, 400);
  const ok = await api.call("POST", "/confirm", { token: linkToken(mailTo(email)[0]) });
  assert.deepEqual(ok.data.investors, ["nancy-pelosi"]);
  assert.ok((await row()).confirmed_at);
  await waitLonger(email);
  await api.call("POST", "/subscribe", { email, investors: ["tim-cook"], tickers: ["nvda", "bad ticker!"] });
  assert.deepEqual((await row()).investors, ["nancy-pelosi"], "a stranger cannot change a confirmed reader's picks");
  assert.equal(mailTo(email).length, 2);
  assert.match(mailTo(email)[1]!.subject, /Update your Mercerline list/);
  await api.call("POST", "/confirm", { token: linkToken(mailTo(email)[1]) });
  assert.deepEqual([(await row()).investors, (await row()).tickers], [["tim-cook"], ["NVDA"]], "the mailbox owner can");
  await waitLonger(email);
  await api.call("POST", "/subscribe", { email, investors: ["tim-cook"] });
  assert.equal(mailTo(email).length, 2, "no email when nothing would change");
});

test("bad addresses are refused and form bots are ignored", opts, async () => {
  assert.equal((await api.call("POST", "/subscribe", { email: "nope" })).status, 400);
  const email = fresh("bot");
  assert.equal((await api.call("POST", "/subscribe", { email, website: "http://spam" })).status, 200);
  assert.equal(mailTo(email).length, 0);
});

test("if the email provider fails, the reader can retry at once", opts, async () => {
  const email = fresh("retry");
  stubs.control.emailStatus = 500;
  assert.equal((await api.call("POST", "/subscribe", { email })).status, 503);
  stubs.control.emailStatus = 200;
  assert.equal((await api.call("POST", "/subscribe", { email })).status, 200);
  assert.equal(mailTo(email).length, 1);
});

test("marketing email carries working unsubscribe links, and leaving sticks", opts, async () => {
  const { sendOnce } = await import("../lifecycle/sends.js");
  const email = fresh("leaver");
  const send = (key: string) =>
    sendOnce({ dedupeKey: `${key}:${email}`, kind: "weekly", email, marketing: true, content: { subject: "s", title: "t" } });
  assert.equal(await send("a"), "sent");
  assert.equal(await send("a"), "duplicate");
  const mail = mailTo(email)[0]!;
  assert.match(mail.html, /1 Test Street/);
  assert.equal(mail.headers!["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  const token = linkToken(mail);
  const opened = await api.call("GET", `/unsubscribe?t=${token}`);
  assert.equal(opened.status, 302, "opening the link does not unsubscribe by itself");
  assert.equal(await send("b"), "sent");
  assert.equal((await api.call("POST", `/unsubscribe?t=${token}`)).status, 200);
  assert.equal(await send("c"), "suppressed");
  assert.equal((await api.call("POST", "/unsubscribe", { token: linkToken(mail).slice(0, -3) + "abc" })).status, 400);

  await api.call("POST", "/subscribe", { email });
  await api.call("POST", "/confirm", { token: linkToken(mailTo(email).at(-1)) });
  assert.equal(await send("d"), "sent", "asking again brings it back");
});

test("follows work without a subscription, and picks carry over only to a proven mailbox", opts, async () => {
  const email = fresh("picker");
  await api.call("POST", "/subscribe", { email, investors: ["tim-cook", "lisa-su"], tickers: ["AAPL"] });
  const signup = await api.call("POST", "/signup", { email, password: "some password" });
  const token = signup.data.access_token;
  assert.equal((await api.call("GET", "/follows")).status, 401);
  assert.deepEqual((await api.call("GET", "/follows", undefined, token)).data, {
    ok: true,
    investors: [],
    tickers: [],
    suggested: [],
    suggested_tickers: [],
    alerts: true,
  });

  await api.call("POST", "/link", { email });
  await until(() => mailTo(email).length === 2, "link");
  const proven = await api.call("POST", "/password", { token: linkToken(mailTo(email).at(-1)), password: "some password" });
  const session = proven.data.access_token;
  const offered = (await api.call("GET", "/follows", undefined, session)).data;
  assert.deepEqual([offered.suggested, offered.suggested_tickers], [["tim-cook", "lisa-su"], ["AAPL"]]);
  const stocks = await api.call("PUT", "/follows", { tickers: ["nvda", "NVDA", "BRK.B", "<script>"], heard_from: "ai" }, session);
  assert.deepEqual(stocks.data.tickers.sort(), ["BRK.B", "NVDA"]);
  await api.call("PUT", "/follows", { investors: ["lisa-su", "elon-musk", "made-up"] }, session);
  assert.deepEqual((await api.call("GET", "/follows", undefined, session)).data.investors.sort(), ["elon-musk", "lisa-su"]);
  const off = await api.call("PUT", "/follows", { alerts: false }, session);
  assert.equal(off.data.alerts, false);
  assert.equal(off.data.investors.length, 2, "switching emails off keeps the list");
  await api.call("PUT", "/follows", { investors: [] }, session);
  assert.deepEqual((await api.call("GET", "/follows", undefined, session)).data.investors, []);
});
