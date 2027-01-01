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
  // Two funds as the live database has them: every 13F line is a filing of its own. One states thousands, one changed its name.
  const quarter = `${new Date().getUTCFullYear() - (new Date().getUTCMonth() < 3 ? 1 : 0)}-${["12-31", "03-31", "06-30", "09-30"][Math.floor(new Date().getUTCMonth() / 3)]}`;
  for (const [slug, name, perShare] of [["baupost-group-llc-ma", "BAUPOST GROUP LLC/MA", 0.1], ["pershing-square-inc", "PERSHING SQUARE INC.", 100]] as const) {
    const [filer] = await db.query<{ id: string }>(`INSERT INTO filers (filer_type, display_name, slug) VALUES ('institution', $1, $2) RETURNING id`, [name, slug]);
    for (const ticker of ["NVDA", "AAPL", "GOOGL", "PANW", "SPY"]) {
      const [issuer] = await db.query<{ id: string }>(`SELECT id FROM issuers WHERE ticker = $1`, [ticker]);
      const [filing] = await db.query<{ id: string }>(
        `INSERT INTO filings (source_type, issuer_id, url, filed_at, event_at, parsed_at) VALUES ('sec_13f', $1, $2, $3::date + 1, $3, $3::date + 1) RETURNING id`,
        [issuer!.id, `https://www.sec.gov/Archives/edgar/data/1/${slug}/${ticker}.txt`, quarter],
      );
      await db.query(
        `INSERT INTO institution_transactions (filing_id, issuer_id, filer_id, transaction_at, activity, amount_usd, shares, instrument_type, data_quality_version)
         VALUES ($1, $2, $3, $4, 'New position', $5, 1000000, 'shares', 1)`,
        [filing!.id, issuer!.id, filer!.id, quarter, perShare * 1_000_000],
      );
    }
  }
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
  assert.equal(data.companies.find((c: any) => c.ticker === "GOOGL").holders, 4);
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

test("a 13F written in thousands is shown in dollars, and a fund that changed its name is still found", opts, async () => {
  for (const id of ["baupost", "pershing-square"]) {
    const { data } = await get(`investor?id=${id}`);
    assert.equal(data.totals.stocks, 5, id);
    assert.equal(data.totals.value, 500_000_000, id);
  }
  const { listFilings } = await import("../public/filings.js");
  assert.equal((await listFilings({ investorId: "baupost", limit: 1, delayHours: 0 }))[0]!.amountLow, 100_000_000);
});
