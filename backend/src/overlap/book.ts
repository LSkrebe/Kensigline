/**
 * Who owns what, on a given day, as far as filings show. Pure functions: no database and no network.
 *
 * Three forms prove three different things, and the numbers are never mixed without saying so:
 * - 13F: everything a fund held on the last day of a quarter, with its value. A stock missing from the next one was sold.
 * - Form 4: the shares an insider had left after a trade.
 * - PTR: only the trades a politician made, in dollar ranges. Nobody outside knows the size of the holding.
 */
import type { InvestorKind, PublicInvestor } from "../public/filings.js";

export type Basis = "13F" | "Form 4" | "PTR";
export type Change = "new" | "added" | "reduced" | "exited";

export type Position = {
  investor: string;
  kind: InvestorKind;
  ticker: string;
  basis: Basis;
  held: boolean;
  /** What changed in the period: since the quarter before for a fund, in the last 90 days for a person. */
  change: Change | null;
  changedOn: string | null;
  /** The day the filing speaks for. */
  asOf: string;
  filedOn: string | null;
  /** 13F: value held. Form 4: null, only shares are reported. PTR: purchases reported, low end. */
  value: number | null;
  valueHigh: number | null;
  shares: number | null;
  /** Part of the stocks in that fund's 13F that this one makes up. */
  weight: number | null;
  sourceUrl: string | null;
};

export type FundRow = {
  investor: string;
  ticker: string;
  day: string;
  filedOn: string | null;
  value: number | null;
  shares: number | null;
  activity: string | null;
  /** From the full 13F, not from an amendment, which may list only the lines it corrects. */
  original?: boolean;
  sourceUrl: string | null;
};
export type InsiderRow = {
  investor: string;
  ticker: string;
  day: string;
  filedOn: string | null;
  code: string;
  acquired: boolean;
  account: string;
  sharesLeft: number | null;
  sourceUrl: string | null;
};
export type PoliticianRow = {
  investor: string;
  ticker: string;
  day: string;
  filedOn: string | null;
  bought: boolean;
  partial: boolean;
  low: number | null;
  high: number | null;
  sourceUrl: string | null;
};

const DAY = 86_400_000;
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** A quarter end is reported again at most one quarter and 45 days later. After that, we no longer know. */
const FUND_PROOF_DAYS = 92 + 45;
export const RECENT_DAYS = 90;

/** Some older 13Fs were stored a thousand times too high. Only Berkshire's A shares really cost over $100,000. */
export function plausibleValue(ticker: string, value: number | null, shares: number | null): number | null {
  if (value == null || !(value > 0)) return null;
  if (shares && !/^BRK[.-]?A$/.test(ticker) && value / shares > 100_000) return value / 1000;
  return value;
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const list = out.get(key(row));
    if (list) list.push(row);
    else out.set(key(row), [row]);
  }
  return out;
}

const CHANGES: [RegExp, Change][] = [[/new/i, "new"], [/increase/i, "added"], [/reduce/i, "reduced"]];
export const fundChange = (activity: string | null): Change | null => CHANGES.find(([re]) => re.test(activity ?? ""))?.[1] ?? null;

/**
 * The fund's newest complete 13F on that day, and the one before it. A full 13F is complete however short it is: funds do sell most of what they own.
 * For a quarter known only from an amendment, under half the usual lines means the rest is missing.
 */
export function fundQuarters(days: Map<string, number>, asOf: string, originals: ReadonlySet<string> = new Set()): { now: string; before: string | null } | null {
  const sorted = [...days].filter(([day]) => day <= asOf).sort(([a], [b]) => b.localeCompare(a));
  for (let i = 0; i < sorted.length; i++) {
    const [now, lines] = sorted[i]!;
    const next = sorted[i + 1];
    if (next && !originals.has(now) && lines * 2 < next[1]) continue;
    if (addDays(now, FUND_PROOF_DAYS) < asOf) return null;
    return { now, before: next && next[0] >= addDays(now, -FUND_PROOF_DAYS) ? next[0] : null };
  }
  return null;
}

function fundPositions(rows: FundRow[], asOf: string): Position[] {
  const out: Position[] = [];
  for (const mine of groupBy(rows, (r) => r.investor).values()) {
    const byDay = groupBy(mine, (r) => r.day);
    const quarter = fundQuarters(new Map([...byDay].map(([day, list]) => [day, list.length])), asOf, new Set(mine.filter((r) => r.original).map((r) => r.day)));
    if (!quarter) continue;
    const now = byDay.get(quarter.now)!;
    const total = now.reduce((sum, r) => sum + (plausibleValue(r.ticker, r.value, r.shares) ?? 0), 0);
    const filedOn = now.map((r) => r.filedOn).filter(Boolean).sort()[0] ?? null;
    const base = { kind: "institution" as const, basis: "13F" as const, valueHigh: null };
    for (const r of now) {
      const value = plausibleValue(r.ticker, r.value, r.shares);
      const change = fundChange(r.activity);
      out.push({
        ...base, investor: r.investor, ticker: r.ticker, held: true, change, changedOn: change ? r.day : null,
        asOf: r.day, filedOn: r.filedOn, value, shares: r.shares, weight: value && total ? value / total : null, sourceUrl: r.sourceUrl,
      });
    }
    const tickers = new Set(now.map((r) => r.ticker));
    for (const r of quarter.before ? byDay.get(quarter.before)! : []) {
      if (tickers.has(r.ticker)) continue;
      // The amounts are the last ones reported, from the quarter before.
      out.push({
        ...base, investor: r.investor, ticker: r.ticker, held: false, change: "exited", changedOn: quarter.now,
        asOf: quarter.now, filedOn, value: plausibleValue(r.ticker, r.value, r.shares), shares: r.shares, weight: null, sourceUrl: now[0]!.sourceUrl,
      });
    }
  }
  return out;
}

const byDay = <T extends { day: string }>(rows: T[]) => [...rows].sort((a, b) => a.day.localeCompare(b.day));

/** Executives hold through several trusts, and one trust reaching zero does not mean they are out. */
function insiderPositions(rows: InsiderRow[], asOf: string, recentFrom: string): Position[] {
  const out: Position[] = [];
  for (const list of groupBy(rows, (r) => `${r.investor}:${r.ticker}`).values()) {
    // Outside open-market trades, only a line that states the balance says anything about ownership.
    const lines = byDay(list).filter((r) => r.code === "P" || r.code === "S" || r.sharesLeft != null);
    const last = lines.at(-1);
    if (!last) continue;
    const accounts = new Map<string, number>();
    for (const r of lines) accounts.set(r.account, r.acquired ? Math.max(1, r.sharesLeft ?? 1) : (r.sharesLeft ?? 1));
    const held = [...accounts.values()].some((n) => n > 0);
    // Only balances printed on the newest form: older accounts may have been merged or renamed since.
    const latest = new Map<string, number>();
    for (const r of lines) if (r.day === last.day && r.sharesLeft != null) latest.set(r.account, r.sharesLeft);
    const shares = [...latest.values()].reduce((a, b) => a + b, 0);
    const trade = lines.filter((r) => (r.code === "P" || r.code === "S") && r.day >= recentFrom).at(-1);
    if (!held && !trade) continue;
    out.push({
      investor: last.investor, kind: "insider", ticker: last.ticker, basis: "Form 4", held,
      change: !held ? "exited" : trade ? (trade.code === "P" ? "added" : "reduced") : null,
      changedOn: trade?.day ?? null, asOf: last.day, filedOn: last.filedOn,
      value: null, valueHigh: null, shares: shares > 0 ? shares : null, weight: null, sourceUrl: last.sourceUrl,
    });
  }
  return out.filter((p) => p.asOf <= asOf);
}

/** `trades` says whether a stock can still be bought today. Someone who bought Twitter was paid out when it went private, and never reports a sale. */
function politicianPositions(rows: PoliticianRow[], recentFrom: string, trades: (ticker: string) => boolean): Position[] {
  const out: Position[] = [];
  for (const list of groupBy(rows, (r) => `${r.investor}:${r.ticker}`).values()) {
    const days = [...groupBy(byDay(list), (r) => r.day).values()];
    let low = 0;
    let high: number | null = 0;
    let held = false;
    let ever = false;
    let firstBuy = false;
    for (const day of days) {
      // Accounts of a spouse or child can move on one day. If either still holds the stock, they do.
      const owns = day.some((r) => r.bought || r.partial);
      if (!owns) {
        held = false;
        low = 0;
        high = 0;
        continue;
      }
      firstBuy = !ever && day.some((r) => r.bought);
      ever = true;
      held = true;
      for (const r of day) {
        if (!r.bought) continue;
        low += r.low ?? 0;
        high = high == null || r.high == null ? null : high + r.high;
      }
    }
    const last = days.at(-1)!;
    const recent = last[0]!.day >= recentFrom;
    // A stock they only ever sold was owned before our records start. It is news only while it is recent.
    if (!held && !recent) continue;
    if (held && !trades(last[0]!.ticker)) continue;
    const row = last.find((r) => r.sourceUrl) ?? last[0]!;
    out.push({
      investor: row.investor, kind: "politician", ticker: row.ticker, basis: "PTR", held,
      change: !recent ? null : !held ? "exited" : last.some((r) => r.bought) ? (firstBuy ? "new" : "added") : "reduced",
      changedOn: recent ? row.day : null, asOf: row.day, filedOn: last.map((r) => r.filedOn).filter(Boolean).sort()[0] ?? null,
      value: held && low > 0 ? low : null, valueHigh: held && low > 0 && high ? high : null,
      shares: null, weight: null, sourceUrl: row.sourceUrl,
    });
  }
  return out;
}

export function buildPositions(rows: { funds: FundRow[]; insiders: InsiderRow[]; politicians: PoliticianRow[] }, asOf: string, trades: (ticker: string) => boolean = () => true): Position[] {
  const recentFrom = addDays(asOf, -RECENT_DAYS);
  return [
    ...fundPositions(rows.funds, asOf),
    ...insiderPositions(rows.insiders.filter((r) => r.day <= asOf), asOf, recentFrom),
    ...politicianPositions(rows.politicians.filter((r) => r.day <= asOf), recentFrom, trades),
  ];
}

export type Pair = { a: string; b: string; shared: number; score: number };
export type Similarity = { pairs: Pair[]; groups: { investors: string[]; tickers: string[] }[]; order: string[] };

const GROUP_AT = 0.16;

/**
 * How alike two portfolios are. A stock that few investors hold says more than one that everybody holds, so each
 * shared stock counts by how rare it is (cosine similarity with inverse-frequency weights). Groups join the most
 * alike first and stop when the average likeness falls too low.
 */
export function compareInvestors(held: Position[], investors: PublicInvestor[]): Similarity {
  const books = new Map<string, Set<string>>(investors.map((i) => [i.id, new Set<string>()]));
  const holders = new Map<string, string[]>();
  for (const p of held) {
    const book = books.get(p.investor);
    if (!p.held || !book || book.has(p.ticker)) continue;
    book.add(p.ticker);
    holders.set(p.ticker, [...(holders.get(p.ticker) ?? []), p.investor]);
  }
  const ids = [...books].filter(([, book]) => book.size).map(([id]) => id).sort();
  const at = new Map(ids.map((id, i) => [id, i]));
  const size = ids.length;
  const norm = new Float64Array(size);
  const dot = new Float64Array(size * size);
  const count = new Uint32Array(size * size);
  for (const list of holders.values()) {
    const w = Math.log(1 + size / list.length) ** 2;
    const seats = list.map((id) => at.get(id)!);
    for (const i of seats) {
      norm[i]! += w;
      for (const j of seats) if (i !== j) (dot[i * size + j]! += w), (count[i * size + j]! += 1);
    }
  }
  const like = (i: number, j: number) => dot[i * size + j]! / Math.sqrt(norm[i]! * norm[j]!);
  const pairs: Pair[] = [];
  for (let i = 0; i < size; i++)
    for (let j = i + 1; j < size; j++) {
      const shared = count[i * size + j]!;
      if (shared) pairs.push({ a: ids[i]!, b: ids[j]!, shared, score: Math.round(like(i, j) * 1000) / 1000 });
    }
  pairs.sort((x, y) => y.score - x.score || y.shared - x.shared || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));

  let clusters = ids.map((_, i) => [i]);
  let groups: number[][] | null = null;
  while (clusters.length > 1) {
    let best = { score: -1, i: 0, j: 1 };
    for (let i = 0; i < clusters.length; i++)
      for (let j = i + 1; j < clusters.length; j++) {
        let sum = 0;
        for (const x of clusters[i]!) for (const y of clusters[j]!) sum += like(x, y);
        const score = sum / (clusters[i]!.length * clusters[j]!.length);
        if (score > best.score) best = { score, i, j };
      }
    if (best.score < GROUP_AT) groups ??= clusters;
    const joined = [...clusters[best.i]!, ...clusters[best.j]!];
    clusters = [...clusters.filter((_, k) => k !== best.i && k !== best.j), joined];
  }
  const named = (groups ?? clusters)
    .filter((g) => g.length > 1)
    .map((g) => {
      const members = g.map((i) => ids[i]!);
      const inside = new Set(members);
      const tickers = [...holders]
        .map(([ticker, list]) => ({ ticker, n: list.filter((id) => inside.has(id)).length, all: list.length }))
        .filter((t) => t.n * 2 >= members.length && t.n > 1)
        .sort((a, b) => b.n - a.n || a.all - b.all || a.ticker.localeCompare(b.ticker))
        .slice(0, 8)
        .map((t) => t.ticker);
      return { investors: members, tickers };
    })
    .filter((g) => g.tickers.length)
    .sort((a, b) => b.investors.length - a.investors.length || a.investors[0]!.localeCompare(b.investors[0]!));
  return { pairs, groups: named, order: (clusters[0] ?? []).map((i) => ids[i]!) };
}
