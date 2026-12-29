import test from "node:test";
import assert from "node:assert/strict";
import { holdingsFrom, insiderOwnership, withFundExits, type InsiderLine, type OwnershipRow } from "./holdings.js";

const row = (ticker: string, day: string, owns: boolean, filed: string | null = null, kind = "politicians"): OwnershipRow => ({
  kind,
  filer_id: "a",
  ticker,
  day,
  filed,
  owns,
});
const spells = (rows: OwnershipRow[], basis?: "traded" | "filed") =>
  holdingsFrom(rows, basis).map((h) => [h.ticker, h.first_day, h.last_day ?? null]);

test("a stock someone only sold is never theirs to be scored on", () => {
  assert.deepEqual(spells([row("NVDA", "2026-03-01", false)]), []);
});

test("buying starts it, a partial sale keeps it, selling out ends it, and buying again restarts it", () => {
  assert.deepEqual(
    spells([
      row("NVDA", "2026-06-01", false),
      row("NVDA", "2026-01-05", true),
      row("NVDA", "2026-03-01", true),
      row("NVDA", "2026-08-01", true),
      row("AAPL", "2026-02-01", true),
    ]),
    [
      ["NVDA", "2026-01-05", "2026-06-01"],
      ["NVDA", "2026-08-01", null],
      ["AAPL", "2026-02-01", null],
    ],
  );
});

test("one account selling out does not end it when another bought the same day", () => {
  assert.deepEqual(spells([row("X", "2026-01-01", true), row("X", "2026-02-01", false), row("X", "2026-02-01", true)]), [
    ["X", "2026-01-01", null],
  ]);
});

test("a reader starts the day after the filing, and needs a filing date that makes sense", () => {
  const rows = [
    row("X", "2026-01-01", true, "2026-02-10"),
    row("X", "2026-04-01", false, "2026-05-01"),
    row("NODATE", "2026-01-01", true, null),
    row("WRONG", "2026-01-01", true, "2025-01-01"),
  ];
  assert.deepEqual(spells(rows, "filed"), [["X", "2026-02-11", "2026-05-02"]]);
});

test("a stock missing from a fund's next quarter was sold, but a short amendment proves nothing", () => {
  const q = (day: string, tickers: string[]) => tickers.map((t) => row(t, day, true, day, "institutions"));
  const rows = withFundExits([
    ...q("2025-12-31", ["A", "B", "C", "D"]),
    ...q("2026-02-01", ["A"]),
    ...q("2026-03-31", ["A", "B", "C"]),
  ]);
  assert.deepEqual(spells(rows).sort(), [
    ["A", "2025-12-31", "2026-08-15"],
    ["B", "2025-12-31", "2026-08-15"],
    ["C", "2025-12-31", "2026-08-15"],
    ["D", "2025-12-31", "2026-03-31"],
  ]);
});

test("a fund whose next filing never reached us stops counting when that filing was due", () => {
  const q = (day: string, tickers: string[]) => tickers.map((t) => row(t, day, true, day, "institutions"));
  assert.deepEqual(spells(withFundExits([...q("2025-09-30", ["A", "B"]), ...q("2026-09-30", ["A"])])).sort(), [
    ["A", "2025-09-30", "2026-02-14"],
    ["A", "2026-09-30", "2027-02-14"],
    ["B", "2025-09-30", "2026-02-14"],
  ]);
});

test("an executive is out only when every account is empty", () => {
  const line = (day: string, account: string, shares_left: number | null, bought = false): InsiderLine => ({
    filer_id: "a",
    ticker: "NVDA",
    day,
    filed: day,
    account,
    shares_left,
    bought,
  });
  const owns = (lines: InsiderLine[]) => insiderOwnership(lines).map((r) => r.owns);
  assert.deepEqual(owns([line("2026-01-01", "D", 500), line("2026-02-01", "I:Trust", 0)]), [true, true]);
  assert.deepEqual(owns([line("2026-01-01", "D", 10), line("2026-01-01", "D", 0)]), [false]);
  assert.deepEqual(owns([line("2026-01-01", "D", null)]), [true], "a sale that does not state a balance is not an exit");
});
