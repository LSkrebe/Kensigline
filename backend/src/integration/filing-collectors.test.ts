import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { trackedPolitician } from "../explore/watchlist-catalog.js";
import { startStubs, testDatabaseUrl, useTestEnvironment } from "./harness.js";

const databaseUrl = testDatabaseUrl();
const opts = { skip: databaseUrl ? false : "set TEST_DATABASE_URL to run" };
let stubs: Awaited<ReturnType<typeof startStubs>>;
let db: any;
const realFetch = globalThis.fetch;
const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });
const TIGER = { cik: "1167483", groups: [{ forms: ["13F-HR"], sourceType: "sec_13f" }], since: "2026-01-01", priority: 4 } as const;
const folder = (cik: string, n: string) => `https://www.sec.gov/Archives/edgar/data/${cik}/${n}/index.json`;

before(async () => {
  if (!databaseUrl) return;
  stubs = await startStubs();
  useTestEnvironment(databaseUrl, stubs);
  process.env.SEC_USER_AGENT = "test test@example.com";
  // Only what these tests need, and nothing leaves this computer.
  globalThis.fetch = (async (input: any) => {
    const url = String(input?.url ?? input);
    if (url.endsWith("company_tickers.json")) return json({ 0: { cik_str: 1, ticker: "BRK-B", title: "BERKSHIRE HATHAWAY INC" }, 1: { cik_str: 2, ticker: "NVDA", title: "NVIDIA CORP" } });
    if (url.includes("/submissions/CIK0001167483")) return json({ name: "TIGER GLOBAL", filings: { recent: { form: ["13F-HR", "13F-HR", "13F-HR", "4", "13F-HR"], accessionNumber: ["0000000001-26-000001", "0000000001-26-000002", "0000000001-26-000003", "0000000001-26-000004", "0000000001-25-000005"], filingDate: ["2026-11-16", "2026-08-14", "2026-05-15", "2026-05-01", "2025-11-14"] } } });
    throw new Error(`test_blocked_internet ${url}`);
  }) as typeof fetch;
  ({ db } = await import("../core/db.js"));
  await db.query(`TRUNCATE document_queue, filings, filers, issuers CASCADE`);
});
after(async () => {
  if (!databaseUrl) return;
  globalThis.fetch = realFetch;
  stubs.close();
  await db.end?.();
  setTimeout(() => process.exit(), 50).unref();
});

const line = (ticker: string, asset: string, type = "S") => ({ owner: "SP", asset_name: asset, ticker, asset_type: "ST", transaction_type: type, transaction_date: "2026-10-07", notification_date: "2026-10-07", amount_range: "$50,001 - $100,000", description: null });
async function save(name: string, transactions: any[], url: string) {
  const { persistPoliticianFiling } = await import("../investigate/politicians/pipeline.js");
  const queue = await db.one(`INSERT INTO document_queue (url, source_type, status) VALUES ($1, 'house_ptr', 'parsing') RETURNING id`, [url]);
  return persistPoliticianFiling({ queueId: queue.id, url, chamber: "house", source: "house_ptr", promptVersion: "x", model: null, contentSha256: url, entry: trackedPolitician(name)!, filing: { filer: { name, office: null, state_district: null }, filing_id: null, filed_at: "2026-11-06", source: "house_ptr", pdf_url: url, transactions, context_sentences: [] } });
}

test("a sale is kept when the SEC writes the ticker differently or no longer lists the company", opts, async () => {
  const ids = await save("Hon. Nancy Pelosi", [line("WBD", "Warner Bros. Discovery, Inc. - Series A Common Stock (WBD) [ST]"), line("BRK.B", "Berkshire Hathaway Inc. New Common Stock (BRK.B) [ST]"), line("NVDA", "NVIDIA Corporation [ST]"), line("ZZZQ", "garbled text [ST]")], "https://x/1.pdf");
  assert.equal(ids.length, 3);
  assert.deepEqual((await db.query(`SELECT ticker, name FROM issuers ORDER BY 1`)).map((r: any) => [r.ticker, r.name]), [["BRK.B", "BERKSHIRE HATHAWAY INC"], ["NVDA", "NVIDIA CORP"], ["WBD", "Warner Bros. Discovery, Inc. - Series A Common Stock"]]);
});

test("one stock has one spelling, whoever reports it", opts, async () => {
  const { ensureIssuer } = await import("../v2/canonical.js");
  const ids = await Promise.all(["BRK-B", "BRK.B"].map(async (ticker) => (await ensureIssuer({ ticker, name: "BERKSHIRE HATHAWAY INC", preserveName: true })).id));
  assert.equal(ids[0], ids[1]);
  assert.equal((await ensureIssuer({ ticker: "T-PA", name: "AT&T INC" })).ticker, "T-PA");
  await db.query(`DELETE FROM issuers WHERE ticker = 'T-PA'`);
});

test("one person stays one person, however the report spells the name", opts, async () => {
  for (const [i, name] of ["Hon. Marjorie Taylor Greene", "Hon. Marjorie Taylor Mrs Greene", "Mrs. Marjorie Taylor Greene"].entries()) await save(name, [line("NVDA", "NVIDIA [ST]")], `https://x/g${i}.pdf`);
  assert.deepEqual((await db.query(`SELECT slug FROM filers WHERE slug LIKE '%greene%'`)).map((r: any) => r.slug), ["marjorie-taylor-greene"]);
});

test("filings we have are left alone, and ones turned away earlier come back", opts, async () => {
  const { enqueueFilerHistory } = await import("../core/sec.js");
  await db.query(`INSERT INTO filings (source_type, url) VALUES ('sec_13f', $1)`, [folder("999", "000000000126000001").replace("index.json", "0000000001-26-000001.txt")]);
  await db.query(`INSERT INTO document_queue (url, source_type, status, last_error) VALUES ($1, 'sec_13f', 'dead', 'skipped_outside_tracked_universe'), ($2, 'sec_13f', 'dead', 'skipped_no_holdings')`, [folder("999", "000000000126000002"), folder("7", "000000000126000009")]);
  const first = await enqueueFilerHistory(TIGER);
  assert.deepEqual([first.found, first.enqueued], [3, 2]);
  const waiting = await db.query(`SELECT url FROM document_queue WHERE status = 'ready_to_parse' ORDER BY 1`);
  assert.deepEqual(waiting.map((r: any) => r.url), [folder("1167483", "000000000126000003"), folder("999", "000000000126000002")].sort());
  assert.equal((await enqueueFilerHistory(TIGER)).enqueued, 0, "asking again queues nothing");
});

test("a politician's report turned away before we tracked them is queued again, once", opts, async () => {
  const { queueReports, NOT_TRACKED } = await import("../investigate/politicians/discover.js");
  await db.query(`INSERT INTO document_queue (url, source_type, status, last_error) VALUES ('https://x/old.pdf', 'house_ptr', 'dead', $1), ('https://x/bonds.pdf', 'house_ptr', 'dead', 'skipped_no_reportable_transactions')`, [NOT_TRACKED]);
  const urls = ["https://x/old.pdf", "https://x/bonds.pdf", "https://x/new.pdf", "https://x/g0.pdf"];
  assert.equal(await queueReports("house_ptr", urls), 2);
  assert.equal(await queueReports("house_ptr", urls), 0);
});

test("a source that was last read four days ago is reported", opts, async () => {
  const { markSourceRead, stoppedSources } = await import("../shared/source-health.js");
  await markSourceRead("house");
  await markSourceRead("senate");
  await db.query(`UPDATE ingest_cursors SET updated_at = now() - interval '4 days' WHERE pipeline = 'source-health' AND cursor_key = 'senate'`);
  assert.deepEqual((await stoppedSources()).map((s) => s.title), ["Filings stopped arriving: Senate"]);
});
