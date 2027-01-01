import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { blockInternet, serve, startStubs, testDatabaseUrl, useTestEnvironment } from "./harness.js";

const databaseUrl = testDatabaseUrl();
const opts = { skip: databaseUrl ? false : "set TEST_DATABASE_URL to run" };
let stubs: Awaited<ReturnType<typeof startStubs>>;
let get: (path: string) => Promise<{ status: number; data: any }>;
let close = () => {};

before(async () => {
  if (!databaseUrl) return;
  blockInternet();
  stubs = await startStubs();
  useTestEnvironment(databaseUrl, stubs);
  const { db } = await import("../core/db.js");
  await db.query("TRUNCATE filings, filers, issuers, companies CASCADE");
  await (await import("./sample-data.js")).loadSampleData();
  const { handleOverlap } = await import("../overlap/api.js");
  const read = (_req: unknown, res: any, url: URL) => handleOverlap(res, url);
  const api = await serve(Object.fromEntries(["grid", "position", "investors", "investor", "companies", "company", "activity", "discover"].map((p) => [`GET /api/overlap/${p}`, read])));
  get = (path) => api.call("GET", `/api/overlap/${path}`);
  close = api.close;
});

after(() => {
  if (!databaseUrl) return;
  close();
  stubs.close();
  setTimeout(() => process.exit(), 50).unref();
});

test("the overlap is who holds what, and a full sale leaves it", opts, async () => {
  const { status, data } = await get("grid?min=1");
  assert.equal(status, 200);
  const holds = (investor: string, ticker: string) => data.positions.some((p: any) => p.held && p.investor === investor && p.ticker === ticker);
  assert.ok(holds("berkshire-hathaway", "GOOGL") && holds("nancy-pelosi", "GOOGL"), "a fund and a politician share a stock");
  assert.ok(!holds("josh-gottheimer", "NVDA"), "sold in full");
  assert.ok(!holds("nancy-pelosi", "NVDA"), "options are not ownership");
  assert.equal(data.companies.find((c: any) => c.ticker === "GOOGL").holders, 2);
  const shared = (await get("grid?min=2")).data;
  assert.ok(shared.companies.every((c: any) => c.holders >= 2));
});

test("every page answers, and nonsense is refused", opts, async () => {
  for (const path of ["discover", "investors", "investor?id=berkshire-hathaway", "companies", "company?ticker=GOOGL", "activity", "position?investor=berkshire-hathaway&ticker=GOOGL"]) {
    assert.equal((await get(path)).status, 200, path);
  }
  assert.equal((await get("investor?id=nobody")).status, 404);
  assert.equal((await get("activity?from=yesterday")).status, 400);
});
