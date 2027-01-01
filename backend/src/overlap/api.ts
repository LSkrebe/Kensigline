/** Members' read-only endpoints for the overlap, the directories and the detail pages, and the small public preview. */
import type http from "node:http";
import { sendJson } from "../core/http.js";
import { getCohortPerformance } from "../performance/cohort.js";
import { cleanTicker, listFilings, PUBLIC_INVESTORS, publicDelayHours, type InvestorKind } from "../public/filings.js";
import { addDays, RECENT_DAYS, type Change, type Position } from "./book.js";
import { getBook, getFundCalendar, holdersByQuarter, investorsById, portfolioByQuarter, stakeByQuarter, today, type Book } from "./load.js";
import { listActivity, TYPES } from "./activity.js";

const KINDS: InvestorKind[] = ["politician", "insider", "institution"];
const held = (list: Position[] | undefined) => (list ?? []).filter((p) => p.held);
const byValue = (a: Position, b: Position) => (b.value ?? 0) - (a.value ?? 0) || (b.shares ?? 0) - (a.shares ?? 0) || a.ticker.localeCompare(b.ticker);
const sum = (list: Position[]) => list.reduce((n, p) => n + (p.basis === "13F" ? (p.value ?? 0) : 0), 0);
const named = (book: Book, ticker: string) => ({ ticker, company: book.names.get(ticker) ?? ticker });
const withName = (book: Book) => (p: Position) => ({ ...p, company: book.names.get(p.ticker) ?? p.ticker });

class BadRequest extends Error {}

const int = (raw: string | null, fallback: number, min: number, max: number) => {
  const n = Math.floor(Number(raw ?? fallback));
  return raw && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const day = (raw: string | null) => {
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) throw new BadRequest("invalid_date");
  return raw;
};
const pick = <T extends string>(raw: string | null, allowed: readonly T[]): T | null => allowed.find((a) => a === raw) ?? null;

async function bookFor(params: URLSearchParams): Promise<Book> {
  const asked = day(params.get("asOf"));
  if (!asked) return getBook();
  const { periods } = await getFundCalendar();
  if (!periods.includes(asked)) throw new BadRequest("unknown_period");
  return getBook(asked);
}

const CHANGES: Change[] = ["new", "added", "reduced", "exited"];

type GridQuery = { kinds: InvestorKind[]; change: Change | null; min: number; q: string; investors: string[]; sort: string; limit: number };

/** The companies worth a column, and every tracked investor's position in them. */
export function overlapGrid(book: Book, q: GridQuery) {
  const shown = new Set(PUBLIC_INVESTORS.filter((i) => q.kinds.includes(i.kind) && (!q.investors.length || q.investors.includes(i.id))).map((i) => i.id));
  const words = q.q.trim().toLowerCase();
  const rows: { ticker: string; company: string; holders: number; value: number; changed: number; positions: Position[] }[] = [];
  for (const [ticker, all] of book.byTicker) {
    const company = book.names.get(ticker) ?? ticker;
    if (words && !ticker.toLowerCase().startsWith(words) && !company.toLowerCase().includes(words)) continue;
    const positions = all.filter((p) => shown.has(p.investor));
    const owners = held(positions);
    const changed = q.change ? positions.filter((p) => p.change === q.change).length : 0;
    if (q.change ? !changed : !owners.length) continue;
    // An exit leaves no holder behind, so the smallest count then applies to everyone who was involved.
    if ((q.change === "exited" ? positions.length : owners.length) < q.min) continue;
    rows.push({ ticker, company, holders: owners.length, value: sum(owners), changed, positions });
  }
  const order: Record<string, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
    holders: (a, b) => b.changed - a.changed || b.holders - a.holders || b.value - a.value,
    value: (a, b) => b.value - a.value || b.holders - a.holders,
    company: (a, b) => a.company.localeCompare(b.company),
  };
  rows.sort((a, b) => (order[q.sort] ?? order.holders!)(a, b) || a.ticker.localeCompare(b.ticker));
  const top = rows.slice(0, q.limit);
  return {
    companies: top.map(({ positions: _positions, changed: _changed, ...c }) => c),
    total: rows.length,
    positions: top.flatMap((c) => c.positions),
  };
}

const investorTotals = (book: Book) =>
  PUBLIC_INVESTORS.map((i) => {
    const mine = held(book.byInvestor.get(i.id));
    return { ...i, stocks: mine.length, value: i.kind === "institution" ? sum(mine) : null };
  });

async function overlap(params: URLSearchParams) {
  const [book, calendar] = await Promise.all([bookFor(params), getFundCalendar()]);
  const kinds = (params.get("kinds") ?? "").split(",").filter((k): k is InvestorKind => KINDS.includes(k as InvestorKind));
  const grid = overlapGrid(book, {
    kinds: kinds.length ? kinds : KINDS,
    change: pick(params.get("change"), CHANGES),
    min: int(params.get("min"), 2, 1, 20),
    q: (params.get("q") ?? "").slice(0, 60),
    investors: (params.get("investors") ?? "").split(",").filter((id) => investorsById.has(id)),
    sort: params.get("sort") ?? "holders",
    limit: int(params.get("limit"), 60, 1, 200),
  });
  return {
    ok: true,
    asOf: book.asOf,
    periods: calendar.periods,
    investors: investorTotals(book),
    ...grid,
    pairs: book.similar.pairs,
    // One stock in common is a coincidence, not a group.
    groups: book.similar.groups.filter((g) => g.tickers.length > 1).map((g) => ({ ...g, companies: g.tickers.map((t) => named(book, t)) })),
    order: book.similar.order,
  };
}

/** The stocks two investors both own, largest first. */
async function compare(params: URLSearchParams) {
  const a = investorsById.get(params.get("a") ?? "");
  const b = investorsById.get(params.get("b") ?? "");
  if (!a || !b || a.id === b.id) return null;
  const book = await bookFor(params);
  const theirs = new Map(held(book.byInvestor.get(b.id)).map((p) => [p.ticker, p]));
  const mine = held(book.byInvestor.get(a.id));
  const shared = mine.filter((p) => theirs.has(p.ticker)).sort(byValue);
  return {
    ok: true, asOf: book.asOf, a: { ...a, stocks: mine.length }, b: { ...b, stocks: theirs.size }, total: shared.length,
    shared: shared.slice(0, 200).map((p) => ({ ...named(book, p.ticker), a: p, b: theirs.get(p.ticker)!, holders: held(book.byTicker.get(p.ticker)).length })),
  };
}

function connections(book: Book, id: string) {
  const mine = new Set(held(book.byInvestor.get(id)).map((p) => p.ticker));
  return book.similar.pairs
    .filter((p) => p.a === id || p.b === id)
    .slice(0, 12)
    .map((p) => {
      const other = p.a === id ? p.b : p.a;
      // The rarest shared stocks say the most about why two portfolios look alike.
      const common = held(book.byInvestor.get(other))
        .filter((x) => mine.has(x.ticker))
        .map((x) => ({ ticker: x.ticker, holders: held(book.byTicker.get(x.ticker)).length }))
        .sort((x, y) => x.holders - y.holders || x.ticker.localeCompare(y.ticker));
      return { investor: investorsById.get(other)!, shared: p.shared, score: p.score, tickers: common.slice(0, 6).map((c) => c.ticker) };
    });
}

const SHOWN_POSITIONS = 300;

async function investor(params: URLSearchParams) {
  const who = investorsById.get(params.get("id") ?? "");
  if (!who) return null;
  const book = await bookFor(params);
  const all = book.byInvestor.get(who.id) ?? [];
  const now = held(all).sort(byValue);
  const change = (kind: Change) => all.filter((p) => p.change === kind).sort(byValue);
  const label = (p: Position) => ({ ...withName(book)(p), holders: held(book.byTicker.get(p.ticker)).length });
  const [history, trades, returns] = await Promise.all([
    portfolioByQuarter(who.id),
    listActivity({ investor: who.id, limit: 30 }),
    yearReturns(),
  ]);
  return {
    ok: true, asOf: book.asOf, investor: who, yearReturn: returns.get(who.id) ?? null,
    totals: { stocks: now.length, value: who.kind === "institution" ? sum(now) : null, reportedFor: all[0] ? all.map((p) => p.asOf).sort().at(-1) : null, filedOn: all.map((p) => p.filedOn ?? "").sort().at(-1) || null },
    counts: Object.fromEntries(CHANGES.map((c) => [c, change(c).length])),
    holdings: now.slice(0, SHOWN_POSITIONS).map(label),
    opened: change("new").slice(0, 50).map(label),
    exited: change("exited").slice(0, 50).map(label),
    connections: connections(book, who.id),
    history, trades,
  };
}

/** Other stocks these holders have in common, more telling first: many of the holders, few others. */
function heldAlongside(book: Book, ticker: string, holders: Position[]) {
  const counts = new Map<string, number>();
  for (const h of holders) for (const p of held(book.byInvestor.get(h.investor))) if (p.ticker !== ticker) counts.set(p.ticker, (counts.get(p.ticker) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n > 1)
    .map(([t, n]) => ({ ...named(book, t), shared: n, holders: held(book.byTicker.get(t)).length }))
    .sort((a, b) => (b.shared * b.shared) / b.holders - (a.shared * a.shared) / a.holders || b.shared - a.shared || a.ticker.localeCompare(b.ticker))
    .slice(0, 12);
}

async function company(params: URLSearchParams) {
  const ticker = cleanTicker(params.get("ticker"));
  if (!ticker) return null;
  const book = await bookFor(params);
  const all = book.byTicker.get(ticker) ?? [];
  const [trades, history] = await Promise.all([listActivity({ tickers: [ticker], limit: 30 }), holdersByQuarter(ticker)]);
  if (!all.length && !trades.items.length) return null;
  const holders = held(all).sort(byValue);
  return {
    ok: true, asOf: book.asOf, ticker, company: book.names.get(ticker) ?? trades.items[0]?.company ?? ticker,
    totals: { holders: holders.length, value: sum(holders), of: PUBLIC_INVESTORS.length },
    counts: Object.fromEntries(CHANGES.map((c) => [c, all.filter((p) => p.change === c).length])),
    holders, exited: all.filter((p) => !p.held).sort(byValue), alongside: heldAlongside(book, ticker, holders), history, trades,
  };
}

/** One investor and one company: what is known about the stake, and every record behind it. */
async function position(params: URLSearchParams) {
  const who = investorsById.get(params.get("investor") ?? "");
  const ticker = cleanTicker(params.get("ticker"));
  if (!who || !ticker) return null;
  const book = await bookFor(params);
  const now = (book.byInvestor.get(who.id) ?? []).find((p) => p.ticker === ticker) ?? null;
  const [history, trades] = await Promise.all([who.kind === "institution" ? stakeByQuarter(who.id, ticker) : [], listActivity({ investor: who.id, tickers: [ticker], limit: 50 })]);
  if (!now && !trades.items.length && !history.length) return null;
  const others = held(book.byTicker.get(ticker)).filter((p) => p.investor !== who.id).sort(byValue).map((p) => p.investor);
  return { ok: true, asOf: book.asOf, investor: who, ticker, company: book.names.get(ticker) ?? trades.items[0]?.company ?? ticker, position: now, history, trades, others };
}

const COMPANY_SORTS = ["holders", "value", "company", "buyers", "sellers"] as const;

async function companies(params: URLSearchParams) {
  const book = await getBook();
  const q = (params.get("q") ?? "").trim().toLowerCase().slice(0, 60);
  const kind = pick(params.get("kind"), KINDS);
  const sort = pick(params.get("sort"), COMPANY_SORTS) ?? "holders";
  const offset = int(params.get("offset"), 0, 0, 20_000);
  const limit = int(params.get("limit"), 50, 1, 100);
  const rows = [...book.byTicker].flatMap(([ticker, all]) => {
    const name = book.names.get(ticker) ?? ticker;
    if (q && !ticker.toLowerCase().startsWith(q) && !name.toLowerCase().includes(q)) return [];
    const mine = kind ? all.filter((p) => p.kind === kind) : all;
    const owners = held(mine);
    if (!owners.length) return [];
    return [{
      ticker, company: name, holders: owners.length, value: sum(owners),
      buyers: mine.filter((p) => p.change === "new" || p.change === "added").length,
      sellers: mine.filter((p) => p.change === "reduced" || p.change === "exited").length,
      investors: owners.sort(byValue).slice(0, 5).map((p) => p.investor),
    }];
  });
  const exact = (r: { ticker: string }) => Number(r.ticker.toLowerCase() === q);
  rows.sort((a, b) =>
    exact(b) - exact(a) ||
    (sort === "company" ? a.company.localeCompare(b.company) : b[sort] - a[sort]) ||
    b.holders - a.holders || b.value - a.value || a.ticker.localeCompare(b.ticker));
  return { ok: true, asOf: book.asOf, total: rows.length, items: rows.slice(offset, offset + limit), nextOffset: offset + limit < rows.length ? offset + limit : null };
}

/** One-year price change of the stocks each investor reported, from the nightly calculation. Missing figures stay missing. */
async function yearReturns(): Promise<Map<string, number>> {
  const cohort = await getCohortPerformance().catch(() => null);
  return new Map((cohort?.members ?? []).flatMap((m: any) => (Number.isFinite(m.returns?.["1Y"]) ? [[m.slug, m.returns["1Y"]] as const] : [])));
}

async function investors() {
  const [book, returns] = await Promise.all([getBook(), yearReturns()]);
  return {
    ok: true, asOf: book.asOf,
    items: PUBLIC_INVESTORS.map((i) => {
      const all = book.byInvestor.get(i.id) ?? [];
      const mine = held(all).sort(byValue);
      return {
        ...i, stocks: mine.length, value: i.kind === "institution" ? sum(mine) : null, yearReturn: returns.get(i.id) ?? null,
        buys: all.filter((p) => p.change === "new" || p.change === "added").length, sells: all.filter((p) => p.change === "reduced" || p.change === "exited").length,
        filedOn: all.map((p) => p.filedOn ?? "").sort().at(-1) || null, top: mine.slice(0, 4).map((p) => p.ticker),
      };
    }),
  };
}

const ATTENTION_DAYS = 60;

/** The front page: what moved lately, without judging what it means. */
async function discover() {
  const book = await getBook();
  const recent = await listFilings({ limit: 3_000, filedWithinDays: ATTENTION_DAYS, delayHours: 0 });
  // Funds all file in the same week, so their changes would drown out everybody else here. They have their own lists.
  const people = recent.filter((f) => f.form !== "13F");
  const byTicker = new Map<string, typeof people>();
  for (const f of people) byTicker.set(f.ticker, [...(byTicker.get(f.ticker) ?? []), f]);
  const ids = (list: typeof people, action: string) => [...new Set(list.filter((f) => f.action === action).map((f) => f.investor.id))];
  const attention = [...byTicker]
    .map(([ticker, list]) => ({ ticker, company: list[0]!.company, buyers: ids(list, "buy"), sellers: ids(list, "sell"), lastFiledOn: list[0]!.filedOn, investors: new Set(list.map((f) => f.investor.id)).size }))
    .filter((c) => c.investors > 1)
    .sort((a, b) => b.investors - a.investors || b.buyers.length - a.buyers.length || b.lastFiledOn.localeCompare(a.lastFiledOn) || a.ticker.localeCompare(b.ticker))
    .slice(0, 10);
  const label = withName(book);
  const funds = book.positions.filter((p) => p.basis === "13F");
  // By share of the portfolio, or the largest funds would fill every line with positions that are small for them.
  const opened = funds.filter((p) => p.change === "new" && p.weight).sort((a, b) => b.weight! - a.weight!).slice(0, 8).map(label);
  const exited = funds.filter((p) => p.change === "exited").sort(byValue).slice(0, 8).map(label);
  const top = overlapGrid(book, { kinds: KINDS, change: null, min: 2, q: "", investors: [], sort: "holders", limit: 8 });
  const owners = (ticker: string) => top.positions.filter((p) => p.ticker === ticker && p.held).map((p) => p.investor);
  return {
    ok: true, asOf: book.asOf, days: ATTENTION_DAYS,
    counts: { trades: people.length, investors: new Set(people.map((f) => f.investor.id)).size, companies: new Set(held(book.positions).map((p) => p.ticker)).size },
    attention, opened, exited, widelyHeld: top.companies.map((c) => ({ ...c, investors: owners(c.ticker) })), pairs: book.similar.pairs.filter((p) => p.shared > 1).slice(0, 6),
    fundsAsOf: funds.map((p) => p.asOf).sort().at(-1) ?? null,
  };
}

async function activity(params: URLSearchParams) {
  const ticker = params.get("ticker")?.trim();
  const clean = ticker ? cleanTicker(ticker) : null;
  if (ticker && !clean) throw new BadRequest("invalid_ticker");
  const id = params.get("investor");
  if (id && !investorsById.has(id)) throw new BadRequest("unknown_investor");
  const type = params.get("type");
  if (type && !Object.hasOwn(TYPES, type)) throw new BadRequest("unknown_type");
  const found = await listActivity({
    investor: id, kind: pick(params.get("kind"), KINDS), ...(clean ? { tickers: [clean] } : {}), type,
    from: day(params.get("from")), to: day(params.get("to")), offset: int(params.get("offset"), 0, 0, 2_000), limit: 50,
  });
  return { ok: true, ...found };
}

const ROUTES: Record<string, (params: URLSearchParams) => Promise<object | null>> = { discover, grid: overlap, compare, investor, investors, company, companies, position, activity };

/** Behind the billing gate. */
export async function handleOverlap(res: http.ServerResponse, url: URL) {
  const load = ROUTES[url.pathname.replace("/api/overlap/", "")];
  if (!load) return sendJson(res, 404, { ok: false, error: "not_found" });
  try {
    const data = await load(url.searchParams);
    sendJson(res, data ? 200 : 404, data ?? { ok: false, error: "not_found" });
  } catch (err) {
    if (err instanceof BadRequest) return sendJson(res, 400, { ok: false, error: err.message });
    console.warn("[overlap] read_failed", url.pathname, err instanceof Error ? err.message : err);
    sendJson(res, 503, { ok: false, error: "temporarily_unavailable" });
  }
}

const PREVIEW_COMPANIES = 16;
const PREVIEW_INVESTORS = 14;

/** A corner of the matrix for the homepage: the most widely held stocks and the investors who hold most of them, a day behind members. */
export async function overlapPreview() {
  const book = await getBook(null, publicDelayHours());
  const grid = overlapGrid(book, { kinds: KINDS, change: null, min: 3, q: "", investors: [], sort: "holders", limit: PREVIEW_COMPANIES });
  if (grid.companies.length < 4) return null;
  const counts = new Map<string, number>();
  for (const p of grid.positions) if (p.held) counts.set(p.investor, (counts.get(p.investor) ?? 0) + 1);
  const shown = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, PREVIEW_INVESTORS).map(([id]) => id);
  const keep = new Set(shown);
  return {
    ok: true, asOf: book.asOf, recentFrom: addDays(today(), -RECENT_DAYS),
    totals: { investors: new Set(held(book.positions).map((p) => p.investor)).size, companies: grid.total },
    investors: shown.map((id) => ({ ...investorsById.get(id)!, count: counts.get(id)! })),
    companies: grid.companies.map(({ ticker, company, holders }) => ({ ticker, company, holders })),
    positions: grid.positions.filter((p) => p.held && keep.has(p.investor)).map(({ investor, ticker, value, basis, change }) => ({ investor, ticker, value, basis, change })),
  };
}
