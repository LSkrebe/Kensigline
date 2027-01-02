import assert from "node:assert/strict";
import { test } from "node:test";
import { agreedReports, readCapitolWatch, readKasper, readMatr, type SenateCopy } from "./senate.js";

const ID = "3018731b-fdd3-4f8a-9646-62d4a653b979";
const url = `https://efdsearch.senate.gov/search/view/ptr/${ID}/`;
const kasper = (trade: object = {}) => readKasper({ filings: [{ first: "Test", last: "Senator", filed: "2026-07-01", url, transactions: [{ date: "2026-06-23", owner: "Spouse", ticker: "BRK.B", asset: "Berkshire Hathaway", asset_type: "Stock", type: "Sale (Partial)", amount: "$15,001 - $50,000", ...trade }] }] }, { last_success: "2026-07-02T00:00:00Z" });
const matr = (trade: object = {}) => readMatr({ updated: "2026-07-02T00:00:00Z", reports: [{ name: "Test Senator", filed: "2026-07-01", url, trades: [{ date: "2026-06-23", owner: "Spouse", ticker: "BRK.B", asset: "Berkshire  Hathaway\n", asset_type: "Stock", type: "Sale (Partial)", lo: 15001, hi: 50000, ...trade }] }] });
const watch = (trade: object = {}) => readCapitolWatch([{ senator: "Senator, Test", disclosure_date: "07/01/2026", ptr_link: url, transaction_date: "06/23/2026", owner: "Spouse", ticker: "BRK.B", asset_description: "Berkshire Hathaway", asset_type: "Stock", type: "Sale (Partial)", amount: "$15,001 - $50,000", ...trade }], { updated_utc: "2026-07-02T00:00:00Z" });
const only = (copy: SenateCopy) => copy.reports.get(ID)!;

test("the three copies read into the same report", () => {
  for (const copy of [matr(), watch()]) assert.deepEqual(only(copy), only(kasper()));
  const [trade] = only(kasper()).transactions;
  assert.deepEqual([trade!.ticker, trade!.asset_type, trade!.transaction_type, trade!.description, trade!.amount_range], ["BRK.B", "ST", "S", "Sale (Partial)", "$15,001 - $50,000"]);
  assert.equal(only(kasper()).url, url);
});

test("a report counts only when two copies agree on every line", () => {
  assert.equal(agreedReports([kasper()]).reports.length, 0);
  assert.equal(agreedReports([kasper(), matr()]).reports.length, 1);
  for (const change of [{ ticker: "AAPL" }, { type: "Purchase" }, { date: "2026-06-24" }, { lo: 50001 }]) {
    const { reports, disputed } = agreedReports([kasper(), matr(change)]);
    assert.deepEqual([reports.length, disputed], [0, [ID]], JSON.stringify(change));
  }
  // Two against one: the odd one out is ignored.
  assert.equal(only({ updatedAt: null, reports: new Map(agreedReports([kasper({ ticker: "AAPL" }), matr(), watch()]).reports.map((r) => [r.id, r])) }).transactions[0]!.ticker, "BRK.B");
});

test("private stock never becomes a listed one, and a day that does not exist is not guessed", () => {
  assert.equal(only(kasper({ asset_type: "Non-Public Stock" })).transactions[0]!.asset_type, "Non-Public Stock");
  assert.equal(only(kasper({ date: "2026-02-30" })).transactions[0]!.transaction_date, null);
  assert.equal(only(kasper({ ticker: "--" })).transactions[0]!.ticker, null);
});

test("scanned paper reports are left out", () => {
  const paper = readKasper({ filings: [{ first: "Test", last: "Senator", filed: "2026-07-01", url, transactions: [] }] }, {});
  assert.deepEqual(agreedReports([paper, paper]), { reports: [], disputed: [] });
});
