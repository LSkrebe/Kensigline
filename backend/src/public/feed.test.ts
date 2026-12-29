import assert from "node:assert/strict";
import test from "node:test";
import { groupFeed, onList } from "./feed.js";

const trade = (id: string, who: string, ticker: string, filedOn: string, amountLow: number | null = 1000) => ({
  id,
  investor: { id: who, name: who, kind: "politician" as const },
  ticker,
  filedOn,
  tradedTo: null,
  amountLow,
});

test("a filing with many trades is one entry, biggest first, with the rest counted", () => {
  const rows = ["A", "B", "C", "D", "E"].map((t, i) => trade(t, "ann", t, "2026-12-20", i * 1000));
  const [entry, next] = groupFeed([...rows, trade("x", "bob", "NVDA", "2026-12-19")], 10);
  assert.deepEqual(entry!.trades.map((t) => t.ticker), ["E", "D", "C"]);
  assert.equal(entry!.more, 2);
  assert.equal(next!.investor.id, "bob");
  assert.equal(next!.more, 0);
});

test("the same person on two days is two entries, and the limit counts entries", () => {
  const rows = [trade("1", "ann", "A", "2026-12-20"), trade("2", "ann", "A", "2026-12-18"), trade("3", "bob", "B", "2026-12-17")];
  assert.deepEqual(groupFeed(rows, 2).map((e) => e.filedOn), ["2026-12-20", "2026-12-18"]);
});

test("a member's list has the people they follow and anyone trading their stocks", () => {
  const rows = [trade("1", "ann", "A", "2026-12-20"), trade("2", "bob", "NVDA", "2026-12-19"), trade("3", "cat", "C", "2026-12-18")];
  assert.deepEqual(onList(rows, { investors: ["ann"], tickers: ["NVDA"] }).map((t) => t.id), ["1", "2"]);
  assert.deepEqual(onList(rows, { investors: [], tickers: [] }), []);
});

test("a small trade in a stock the member owns is listed before larger ones", () => {
  const rows = ["A", "B", "C", "NVDA"].map((t, i) => trade(t, "ann", t, "2026-12-20", 9000 - i * 1000));
  assert.equal(groupFeed(rows, 1, ["NVDA"])[0]!.trades[0]!.ticker, "NVDA");
});
