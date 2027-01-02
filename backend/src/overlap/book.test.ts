import { unitScale } from "../public/unit-scale.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPositions, compareInvestors, plausibleValue, type FundRow, type InsiderRow, type PoliticianRow } from "./book.js";

const fund = (ticker: string, day: string, value: number, activity = "Held", investor = "baupost"): FundRow => ({ investor, ticker, day, filedOn: "2026-11-14", value, shares: value / 10, activity, sourceUrl: "x" });
const insider = (day: string, code: string, sharesLeft: number | null, account = "d"): InsiderRow => ({ investor: "jensen-huang", ticker: "NVDA", day, filedOn: day, code, acquired: code === "P" || code === "A", account, sharesLeft, sourceUrl: null });
const ptr = (day: string, type: "buy" | "sell" | "partial", low: number | null = 1_001, high: number | null = 15_000): PoliticianRow => ({ investor: "nancy-pelosi", ticker: "NVDA", day, filedOn: day, bought: type === "buy", partial: type === "partial", low, high, sourceUrl: null });
const build = (rows: { funds?: FundRow[]; insiders?: InsiderRow[]; politicians?: PoliticianRow[] }, asOf = "2026-12-31") => buildPositions({ funds: [], insiders: [], politicians: [], ...rows }, asOf);

test("a stock missing from the next 13F is an exit, and weights use the newest quarter only", () => {
  const out = build({ funds: [fund("AAPL", "2026-06-30", 500), fund("KO", "2026-06-30", 300), fund("AAPL", "2026-09-30", 750, "Increased stake"), fund("MSFT", "2026-09-30", 250, "New position")] });
  const at = (t: string) => out.find((p) => p.ticker === t)!;
  assert.deepEqual([at("AAPL").held, at("AAPL").change, at("AAPL").weight], [true, "added", 0.75]);
  assert.equal(at("MSFT").change, "new");
  assert.deepEqual([at("KO").held, at("KO").change, at("KO").value, at("KO").weight], [false, "exited", 300, null]);
});

test("a partial or amended 13F does not read as the fund selling everything", () => {
  const full = ["A", "B", "C", "D", "E"].map((t) => fund(t, "2026-06-30", 100));
  const out = build({ funds: [...full, fund("A", "2026-09-30", 100)] }, "2026-11-10");
  assert.equal(out.filter((p) => p.held).length, 5);
  assert.ok(out.every((p) => p.change !== "exited"));
});

test("a fund that stopped filing has no current holdings", () => {
  assert.equal(build({ funds: [fund("AAPL", "2026-03-31", 100)] }).length, 0);
});

test("one trust reaching zero is not an exit, and only balances on the newest form are added up", () => {
  const [p] = build({ insiders: [insider("2026-10-01", "S", 900, "i:trust"), insider("2026-12-01", "S", 0, "d")] });
  assert.deepEqual([p!.held, p!.change, p!.shares], [true, "reduced", null]);
  const [q] = build({ insiders: [insider("2026-12-01", "S", 40, "d"), insider("2026-12-01", "S", 30, "d"), insider("2026-12-01", "S", 200, "i:trust")] });
  assert.equal(q!.shares, 230);
});

test("an award without a balance says nothing, and pay is not a purchase", () => {
  assert.equal(build({ insiders: [insider("2026-12-01", "A", null)] }).length, 0);
  const [p] = build({ insiders: [insider("2026-12-01", "A", 500)] });
  assert.deepEqual([p!.held, p!.change, p!.shares, p!.value], [true, null, 500, null]);
});

test("a stock that no longer trades is not a holding, and its sale is still news", () => {
  const gone = () => false;
  const of = (rows: PoliticianRow[], trades?: () => boolean) => buildPositions({ funds: [], insiders: [], politicians: rows }, "2026-12-31", trades);
  assert.equal(of([ptr("2026-01-05", "buy")]).length, 1);
  assert.equal(of([ptr("2026-01-05", "buy")], gone).length, 0);
  assert.equal(of([ptr("2026-12-01", "sell")], gone)[0]!.change, "exited");
});

test("a politician's purchases add up until a full sale, and a range with no top stays open", () => {
  const [p] = build({ politicians: [ptr("2026-01-05", "buy"), ptr("2026-02-05", "sell"), ptr("2026-10-20", "buy"), ptr("2026-11-20", "buy", 50_000_001, null), ptr("2026-12-01", "partial")] });
  assert.deepEqual([p!.held, p!.change, p!.value, p!.valueHigh], [true, "reduced", 50_001_002, null]);
});

test("the first purchase on record is new, an old full sale is forgotten, a fresh one is an exit", () => {
  assert.equal(build({ politicians: [ptr("2026-12-01", "buy")] })[0]!.change, "new");
  assert.equal(build({ politicians: [ptr("2026-01-01", "sell")] }).length, 0);
  assert.equal(build({ politicians: [ptr("2026-12-01", "sell")] })[0]!.change, "exited");
});

test("the past is read as it was then", () => {
  const rows = { politicians: [ptr("2026-05-01", "buy"), ptr("2026-11-01", "sell")] };
  assert.equal(build(rows, "2026-06-30")[0]!.held, true);
  assert.equal(build(rows)[0]!.held, false);
});

test("values stored a thousand times too high are corrected, except for Berkshire's A shares", () => {
  assert.equal(plausibleValue("AAPL", 200_000_000, 1_000), 200_000);
  assert.equal(plausibleValue("BRK.A", 700_000_000, 1_000), 700_000_000);
});

test("rare shared stocks bring investors together more than common ones", () => {
  const ids = ["a", "b", "c", "d"];
  const own: Record<string, string[]> = { a: ["ALL", "R1", "R2"], b: ["ALL", "R1", "R2"], c: ["ALL", "X"], d: ["ALL", "Y"] };
  const held = ids.flatMap((id) => own[id]!.map((t) => ({ ...build({ funds: [fund(t, "2026-09-30", 10, "Held", id)] })[0]! })));
  const { pairs, groups, order } = compareInvestors(held, ids.map((id) => ({ id, name: id, kind: "institution" as const })));
  assert.deepEqual([pairs[0]!.a, pairs[0]!.b, pairs[0]!.shared], ["a", "b", 3]);
  assert.ok(pairs[0]!.score > 0.99 && pairs.at(-1)!.score < 0.5);
  assert.ok(["a", "b"].every((id) => groups[0]!.investors.includes(id)));
  assert.equal(Math.abs(order.indexOf("a") - order.indexOf("b")), 1);
  assert.deepEqual([...order].sort(), ids);
});

test("values written in thousands are read from the prices they imply", () => {
  assert.equal(unitScale(0.053, 49), 1000);
  assert.equal(unitScale(130.5, 20), 1);
  assert.equal(unitScale(95_000, 30), 0.001);
  assert.equal(unitScale(0.4, 2), 1);
  assert.equal(unitScale(null, 0), 1);
});

test("a fund that sold most of its stocks shows the few it kept", () => {
  const before = ["AAPL", "MSFT", "NVDA", "AMZN", "META"].map((t) => fund(t, "2026-06-30", 100));
  const held = (original: boolean) => build({ funds: [...before, { ...fund("AAPL", "2026-09-30", 50), original }] }, "2027-01-02").filter((p) => p.held).map((p) => p.ticker);
  assert.deepEqual(held(true), ["AAPL"], "the full report lists one stock, so it holds one");
  assert.deepEqual(held(false), [], "an amendment with one line does not say what else it holds, and June is too long ago");
});
