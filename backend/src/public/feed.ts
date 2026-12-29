/** What a member sees first: the newest filings, one entry per person and day. */
import type { InvestorKind } from "./filings.js";

type Trade = {
  id: string;
  investor: { id: string; name: string; kind: InvestorKind };
  ticker: string;
  filedOn: string;
  tradedTo: string | null;
  amountLow: number | null;
};

export type FeedEntry<T extends Trade> = {
  investor: T["investor"];
  filedOn: string;
  trades: T[];
  /** Trades filed that day by this person that are not listed. */
  more: number;
};

const SHOWN = 3;

/** `trades` must be newest filing first. With `tickers`, trades in those stocks are listed first. */
export function groupFeed<T extends Trade>(trades: T[], limit: number, tickers: string[] = []): FeedEntry<T>[] {
  const owned = new Set(tickers);
  const groups = new Map<string, T[]>();
  for (const trade of trades) {
    const key = `${trade.investor.id}:${trade.filedOn}`;
    const group = groups.get(key);
    if (group) group.push(trade);
    else groups.set(key, [trade]);
  }
  return [...groups.values()].slice(0, limit).map((group) => {
    const first = group[0]!;
    const sorted = [...group].sort(
      (a, b) => Number(owned.has(b.ticker)) - Number(owned.has(a.ticker)) || (b.amountLow ?? 0) - (a.amountLow ?? 0),
    );
    return {
      investor: first.investor,
      filedOn: first.filedOn,
      trades: sorted.slice(0, SHOWN),
      more: Math.max(0, group.length - SHOWN),
    };
  });
}

/** Everything by followed people, plus anyone's trades in followed stocks. */
export function onList<T extends Trade>(trades: T[], follows: { investors: string[]; tickers: string[] }): T[] {
  const people = new Set(follows.investors);
  const stocks = new Set(follows.tickers);
  return trades.filter((t) => people.has(t.investor.id) || stocks.has(t.ticker));
}
