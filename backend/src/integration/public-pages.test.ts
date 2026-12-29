import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { blockInternet, serve, startStubs, testDatabaseUrl, useTestEnvironment } from "./harness.js";

const databaseUrl = testDatabaseUrl();
const opts = { skip: databaseUrl ? false : "set TEST_DATABASE_URL to run" };
let stubs: Awaited<ReturnType<typeof startStubs>>;
let call: Awaited<ReturnType<typeof serve>>["call"];
let sample: typeof import("./sample-data.js");
let get: (path: string) => Promise<{ status: number; data: any; headers: Headers }>;
let close = () => {};

before(async () => {
  if (!databaseUrl) return;
  blockInternet();
  stubs = await startStubs();
  useTestEnvironment(databaseUrl, stubs);
  const { db } = await import("../core/db.js");
  await db.query("TRUNCATE filings, filers, issuers, companies CASCADE");
  sample = await import("./sample-data.js");
  await sample.loadSampleData();
  await sample.loadSamplePrices();
  const { handlePortfolioCheck, handlePublicReads } = await import("../public/api.js");
  const paths = ["investor", "stock", "latest", "sitemap", "research", "scoreboard", "waits"].map((p) => [`GET /api/public/${p}`, handlePublicReads]);
  const api = await serve({ ...Object.fromEntries(paths), "POST /check": handlePortfolioCheck });
  call = api.call;
  get = (path) => api.call("GET", path);
  close = api.close;
});

after(() => {
  if (!databaseUrl) return;
  close();
  stubs.close();
  setTimeout(() => process.exit(), 50).unref();
});

test("an investor page merges duplicate filers and keeps trade and filing dates apart", opts, async () => {
  const { status, data, headers } = await get("/api/public/investor?id=nancy-pelosi");
  assert.equal(status, 200);
  assert.match(headers.get("cache-control")!, /public/);
  assert.equal(data.lastYear.trades, 3);
  assert.equal(data.lastYear.buys, 2);
  const [first] = data.recent;
  assert.equal(first.ticker, "NVDA");
  assert.equal(first.company, "Nvidia", "the wrong stored name is not shown");
  assert.equal(first.option, true);
  assert.deepEqual([first.amountLow, first.amountHigh], [1_000_001, 5_000_000]);
  assert.ok(first.tradedTo < first.filedOn);
  assert.equal(data.recent[2].action, "sell", "a partial sale is a sale");
});

test("partial fills in one filing read as one trade, and fresh filings are held back for members", opts, async () => {
  const { data } = await get("/api/public/investor?id=jensen-huang");
  assert.equal(data.recent.length, 1);
  assert.equal(data.recent[0].amountLow, 3_500_000);
  assert.equal(data.recent[0].shares, 24_000);
  assert.match(data.recent[0].sourceUrl, /-index\.htm$/);
});

test("a stock page lists every tracked investor and nobody else", opts, async () => {
  const { data } = await get("/api/public/stock?ticker=aapl");
  assert.deepEqual(data.investors.map((i: any) => i.id).sort(), ["berkshire-hathaway", "tim-cook"]);
  assert.equal(data.recent.find((f: any) => f.form === "13F").action, "reduced");
});

test("latest and sitemap", opts, async () => {
  const latest = (await get("/api/public/latest")).data;
  assert.equal(latest.items[0].investor.id, "jensen-huang");
  assert.ok(latest.items.every((f: any, i: number) => i === 0 || f.filedOn <= latest.items[i - 1].filedOn));
  const map = (await get("/api/public/sitemap")).data;
  assert.deepEqual(map.stocks.map((s: any) => s.ticker).sort(), ["AAPL", "GOOGL", "NVDA"], "one-filing stocks are left out");
  assert.ok(map.investors.length > 30);
});

test("unknown pages are 404", opts, async () => {
  for (const path of ["investor?id=nobody", "investor", "stock?ticker=ZZZZ", "stock?ticker=../etc"]) {
    assert.equal((await get(`/api/public/${path}`)).status, 404, path);
  }
});

test("research days are filing days", opts, async () => {
  const { buildPublicResearchEvent, buildPublicResearchIndex } = await import("../public/research.js");
  const index = await buildPublicResearchIndex();
  const day: any = await buildPublicResearchEvent(index.days[0]!.day);
  assert.equal(day.filings[0].filedOn, index.days[0]!.day);
  assert.equal(day.newer, null);
  assert.equal(day.older, index.days[1]!.day);
  assert.equal(index.days[0]!.headline, "Jensen Huang sold Nvidia (NVDA)");
});

test("latest can be narrowed to one kind of investor", opts, async () => {
  const kinds = async (kind: string) => {
    const { data } = await get(`/api/public/latest?kind=${kind}`);
    return [...new Set(data.items.map((f: any) => f.investor.kind))];
  };
  assert.deepEqual(await kinds("politician"), ["politician"]);
  assert.deepEqual(await kinds("insider"), ["insider"]);
  assert.deepEqual(await kinds("institution"), ["institution"]);
  assert.equal((await get("/api/public/latest?kind=everyone")).status, 404);
});

test("the portfolio check says who traded a stock, and which stocks nobody did", opts, async () => {
  const { status, data } = await call("POST", "/check", { tickers: "nvda, aapl\nMSFT nonsense!!" });
  assert.equal(status, 200);
  assert.deepEqual(data.matches.map((m: any) => m.ticker).sort(), ["AAPL", "NVDA"]);
  assert.ok(data.none.includes("MSFT"));
  const apple = data.matches.find((m: any) => m.ticker === "AAPL");
  assert.deepEqual(apple.investors.map((i: any) => i.id).sort(), ["berkshire-hathaway", "tim-cook"]);
  assert.equal(apple.sells, 2);
  assert.equal((await call("POST", "/check", { tickers: " " })).status, 400);
  assert.equal((await call("POST", "/check", {})).status, 400);
});

test("filing waits use the quarter for funds and one count per politician trade", opts, async () => {
  const { data } = await get("/api/public/waits");
  const by = Object.fromEntries(data.groups.map((g: any) => [g.kind, g]));
  assert.equal(by.politician.trades, 4);
  assert.equal(by.politician.longest, 35);
  assert.equal(by.insider.longest, 2);
  assert.equal(by.institution.median, 45);
  assert.deepEqual(data.overLimit, { days: 45, trades: 0, of: 4 });
  assert.deepEqual(data.politicians, [], "too few trades to publish a figure about one person");
});

test("the scoreboard counts what people owned, not what they only sold", opts, async () => {
  const { refreshCohortPerformanceSnapshot } = await import("../performance/cohort.js");
  const { scoreboardPage } = await import("../public/insights.js");
  await refreshCohortPerformanceSnapshot();
  assert.equal(await scoreboardPage(), null, "four people are too few to rank");

  await sample.addFreshFiling("josh-gottheimer", "AAPL");
  const payload = await refreshCohortPerformanceSnapshot();
  const board = (await scoreboardPage())!;
  assert.equal(board.people.length, 5);
  assert.ok(Math.abs(board.spy - 0.0645) < 0.006, `S&P 500 ${board.spy}`);
  const person = (id: string) => board.people.find((p: any) => p.investor.id === id)!;
  assert.equal(person("josh-gottheimer").stocks, 1, "the stock sold in full is not counted");
  assert.ok(person("josh-gottheimer").traded < 0, "only the Apple purchase counts, and Apple fell");
  assert.ok(person("jensen-huang").traded > 0, "still owns the rest after a sale that gives no balance");
  assert.ok(person("jensen-huang").traded < 0.01, "nothing is assumed about the time before the first filing");
  assert.equal(person("nancy-pelosi").stocks, 2, "options are left out, a partial sale keeps the stock");
  assert.ok(person("nancy-pelosi").filed! < person("nancy-pelosi").traded, "buying later in a rising stock earns less");
  assert.equal(board.traded.people, 5);
  for (const p of board.people) assert.ok(p.index < board.spy, "nobody here owned a stock all year, so nobody is held to the full-year index");
  assert.equal(person("nancy-pelosi").traded > person("nancy-pelosi").index, true);
  assert.equal(board.people[0]!.investor.id, "nancy-pelosi");
  assert.ok(payload.methodology.includes("sold all of it"));

  const { cardFor } = await import("../public/share-card.js");
  assert.match((await cardFor(new URLSearchParams("board=1")))!.title, /of 5 famous investors beat the S&P 500/);
});

test("search engines are told only about pages that changed, and only when switched on", opts, async () => {
  const { INDEX_NOW_KEY, pingIndexNow } = await import("../public/index-now.js");
  const { createServer } = await import("node:http");
  const { readFileSync } = await import("node:fs");
  assert.equal((await pingIndexNow()).stopped, "indexnow_disabled");
  const seen: any[] = [];
  const server = createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    seen.push({ path: req.url, ...JSON.parse(text) });
    res.writeHead(202).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.INDEXNOW_ENABLED = "1";
  process.env.INDEXNOW_API_BASE = `http://127.0.0.1:${(server.address() as any).port}`;
  await sample.addFreshFiling("nancy-pelosi", "PANW", 30 * 60);
  const result = await pingIndexNow();
  server.close();
  delete process.env.INDEXNOW_ENABLED;
  assert.equal(result.status, 202);
  assert.equal(seen[0].path, "/indexnow");
  assert.equal(seen[0].host, "mercerline.test");
  assert.ok(seen[0].urlList.includes("https://mercerline.test/stock/PANW"));
  assert.ok(!seen[0].urlList.some((u: string) => u.includes("berkshire")), "a filing from weeks ago is not news");
  const file = new URL(`../../../frontend/public/${INDEX_NOW_KEY}.txt`, import.meta.url);
  assert.equal(readFileSync(file, "utf8").trim(), INDEX_NOW_KEY);
});

test("a filing over a week old is open to everyone, even when it reached us just now", opts, async () => {
  const { listFilings } = await import("../public/filings.js");
  const stocks = async () => (await listFilings({ investorId: "nancy-pelosi", limit: 50 })).map((f) => f.ticker);
  await sample.addFreshFiling("nancy-pelosi", "AAPL");
  assert.ok(!(await stocks()).includes("AAPL"), "today's filing waits a day");
  await sample.addFreshFiling("nancy-pelosi", "AAPL", 1, 8);
  assert.ok((await stocks()).includes("AAPL"));
});
