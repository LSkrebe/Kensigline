/** Reads filings into ownership books. Each book is one day's view of every tracked investor, kept in memory for a while. */
import { db } from "../core/db.js";
import { getSecTickerTitleMap } from "../core/sec.js";
import { curatedFilers, OPEN_TO_ALL, parseAmountRange, PUBLIC_INVESTORS, type InvestorKind, type PublicInvestor } from "../public/filings.js";
import { fundScales, reportKey } from "../public/fund-units.js";
import { resolveInvestigateFeedCompanyName } from "../research/feed-display.js";
import { readableSource } from "../tracker/data.js";
import {
  addDays, buildPositions, compareInvestors, fundQuarters, plausibleValue,
  type FundRow, type InsiderRow, type PoliticianRow, type Position, type Similarity,
} from "./book.js";

const TTL_MS = 15 * 60_000;
const TIMEOUT_MS = 30_000;
const PEOPLE_YEARS = 3;
const SHOWN_PERIODS = 8;

export const today = () => new Date().toISOString().slice(0, 10);
export const investorsById = new Map(PUBLIC_INVESTORS.map((i) => [i.id, i]));

/** Shares one load between everyone who asks at once. A failed load is not kept, and old answers are served while it refreshes. */
function keep<T>(max: number, ttl = TTL_MS) {
  const entries = new Map<string, { at: number; value: Promise<T>; next?: Promise<unknown> | undefined }>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const hit = entries.get(key);
    if (hit) {
      if (Date.now() - hit.at > ttl && !hit.next) {
        hit.next = load()
          .then((fresh) => entries.set(key, { at: Date.now(), value: Promise.resolve(fresh) }))
          .catch((err) => {
            hit.next = undefined;
            hit.at = Date.now() - ttl + 60_000;
            console.warn("[overlap] refresh_failed", key, err instanceof Error ? err.message : err);
          });
      }
      return hit.value;
    }
    const value = load();
    entries.set(key, { at: Date.now(), value });
    value.catch(() => entries.delete(key));
    if (entries.size > max) entries.delete(entries.keys().next().value!);
    return value;
  };
}

async function filersOf(kind: InvestorKind): Promise<{ ids: string[]; who: Map<string, PublicInvestor> }> {
  const who = await curatedFilers();
  return { who, ids: [...who].filter(([, i]) => i.kind === kind).map(([id]) => id) };
}

const DOC = `coalesce(d.filed_at, d.parsed_at)::date::text AS filed_on, coalesce(d.pdf_url, d.index_url, d.url) AS url`;
/** `$2` is the delay in hours. Members wait for nothing. */
const OPEN = `d.show_on_ticker AND (d.parsed_at <= now()) AND ($2::float8 = 0 OR ${OPEN_TO_ALL}) AND length(trim(i.ticker)) BETWEEN 1 AND 10`;
/** A full 13F, and every line of it is stored. An amendment may list only what it corrects. */
const WHOLE_13F = `d.form = '13F' AND q.status = 'parsed'`;
const FUND_LINES = `t.data_quality_version >= 1 AND coalesce(t.instrument_type, 'shares') = 'shares'`;

type Names = Map<string, string>;
type Raw = Record<string, any>;

function rememberNames(rows: Raw[], names: Names) {
  for (const r of rows) if (!names.has(r.ticker)) names.set(r.ticker, r.company);
}

async function fundRows(where: string, params: unknown[], delay: number, names: Names): Promise<FundRow[]> {
  const { ids, who } = await filersOf("institution");
  if (!ids.length) return [];
  // An amended 13F repeats the quarter. Only the newest filing for each stock and quarter counts.
  const scales = await fundScales(ids);
  const rows = await db.queryApi<Raw>(
    `SELECT DISTINCT ON (t.filer_id, t.issuer_id, t.transaction_at::date) t.filer_id::text, i.ticker, i.name AS company,
       t.transaction_at::date::text AS day, t.amount_usd::float8 AS value, t.shares::float8 AS shares, t.activity, coalesce(${WHOLE_13F}, false) AS original, ${DOC}
     FROM institution_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id LEFT JOIN document_queue q ON q.id = d.queue_id
     WHERE t.filer_id = ANY($1::uuid[]) AND ${OPEN} AND ${FUND_LINES} AND ${where}
     ORDER BY t.filer_id, t.issuer_id, t.transaction_at::date, coalesce(d.filed_at, d.parsed_at) DESC`,
    [ids, delay, ...params],
    TIMEOUT_MS,
  );
  rememberNames(rows, names);
  // One fund can have two filer records for the same report.
  const seen = new Map<string, FundRow>();
  for (const r of rows) {
    const investor = who.get(r.filer_id)!.id;
    const key = `${investor}:${r.ticker}:${r.day}`;
    const old = seen.get(key);
    if (old && (old.filedOn ?? "") >= r.filed_on) continue;
    seen.set(key, { investor, ticker: r.ticker, day: r.day, filedOn: r.filed_on, value: r.value && r.value * (scales.get(reportKey(r.filer_id, r.day)) ?? 1), shares: r.shares, activity: r.activity, original: r.original, sourceUrl: readableSource(r.url) });
  }
  return [...seen.values()];
}

async function insiderRows(from: string, delay: number, names: Names): Promise<InsiderRow[]> {
  const { ids, who } = await filersOf("insider");
  if (!ids.length) return [];
  const rows = await db.queryApi<Raw>(
    `SELECT t.filer_id::text, i.ticker, i.name AS company, t.transaction_at::date::text AS day, upper(coalesce(t.transaction_code, '')) AS code,
       CASE WHEN t.transaction_code IN ('P','S') THEN t.transaction_code = 'P' ELSE upper(coalesce(t.acquired_disposed, 'D')) = 'A' END AS acquired,
       lower(concat_ws(':', t.performance_meta->>'ownership', t.performance_meta->>'ownershipNature')) AS account,
       CASE WHEN t.performance_meta->>'sharesAfter' ~ '^[0-9.]+$' THEN (t.performance_meta->>'sharesAfter')::float8 END AS shares_left, ${DOC}
     FROM insider_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id
     WHERE t.filer_id = ANY($1::uuid[]) AND ${OPEN} AND NOT t.is_derivative AND t.transaction_at >= $3::date AND t.transaction_at <= now()
     ORDER BY t.transaction_at, d.filed_at NULLS LAST,
       CASE WHEN t.performance_meta->>'ordinal' ~ '^[0-9]+$' THEN (t.performance_meta->>'ordinal')::int END NULLS LAST`,
    [ids, delay, from],
    TIMEOUT_MS,
  );
  rememberNames(rows, names);
  return rows.map((r) => ({
    investor: who.get(r.filer_id)!.id, ticker: r.ticker, day: r.day, filedOn: r.filed_on, code: r.code, acquired: r.acquired,
    account: r.account, sharesLeft: r.shares_left, sourceUrl: readableSource(r.url),
  }));
}

/** Shares only. An option is a bet on a stock, not ownership of it. */
const PTR_SHARES = `(t.asset_name LIKE '%[ST]%' OR (t.asset_name NOT LIKE '%[OP]%' AND t.asset_name ~* '(common stock|ordinary shares|class [a-c] common|\\([A-Z]{1,5}\\))'))`;

async function politicianRows(from: string, delay: number, names: Names): Promise<PoliticianRow[]> {
  const { ids, who } = await filersOf("politician");
  if (!ids.length) return [];
  const rows = await db.queryApi<Raw>(
    `SELECT t.filer_id::text, i.ticker, i.name AS company, t.transaction_at::date::text AS day, t.transaction_type ~* '^(p|b)' AS bought,
       concat_ws(' ', t.transaction_type, t.description) ~* 'partial' AS partial, t.amount_range, ${DOC}
     FROM politician_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id
     WHERE t.filer_id = ANY($1::uuid[]) AND ${OPEN} AND ${PTR_SHARES}
       AND t.transaction_type ~* '^(p|purchase|buy|s|sale|sell)( |$|\\()' AND t.transaction_at >= $3::date AND t.transaction_at <= now()`,
    [ids, delay, from],
    TIMEOUT_MS,
  );
  rememberNames(rows, names);
  return rows.map((r) => {
    const range = parseAmountRange(r.amount_range);
    return {
      investor: who.get(r.filer_id)!.id, ticker: r.ticker, day: r.day, filedOn: r.filed_on, bought: r.bought, partial: r.partial,
      low: range?.[0] ?? null, high: range?.[1] ?? null, sourceUrl: readableSource(r.url),
    };
  });
}

/** On the SEC's list of companies that trade now. Without the list we cannot tell, so nothing is left out. */
async function stillTrades(): Promise<(ticker: string) => boolean> {
  const listed = await getSecTickerTitleMap();
  return (ticker) => !listed.size || listed.has(ticker) || listed.has(ticker.replace(".", "-"));
}

export type Book = {
  asOf: string;
  positions: Position[];
  byInvestor: Map<string, Position[]>;
  byTicker: Map<string, Position[]>;
  names: Names;
  similar: Similarity;
};

function index(positions: Position[], key: (p: Position) => string) {
  const out = new Map<string, Position[]>();
  for (const p of positions) {
    const list = out.get(key(p));
    if (list) list.push(p);
    else out.set(key(p), [p]);
  }
  return out;
}

const books = keep<Book>(4);

/** `asOf` is a quarter end, or null for now. `delay` is how many hours free pages stay behind members. */
export function getBook(asOf: string | null = null, delay = 0): Promise<Book> {
  return books(`${asOf ?? "now"}:${delay}`, async () => {
    const day = asOf ?? today();
    const raw: Names = new Map();
    const from = addDays(day, -365 * PEOPLE_YEARS);
    const funds = await fundRows(`t.transaction_at >= $3::date AND t.transaction_at < $4::date + 1`, [addDays(day, asOf ? -200 : -330), day], delay, raw);
    const insiders = await insiderRows(from, delay, raw);
    const politicians = await politicianRows(from, delay, raw);
    const positions = buildPositions({ funds, insiders, politicians }, day, await stillTrades());
    const titles = await getSecTickerTitleMap();
    const names: Names = new Map();
    for (const p of positions) {
      if (!names.has(p.ticker)) names.set(p.ticker, resolveInvestigateFeedCompanyName(p.ticker, raw.get(p.ticker) ?? null, titles.get(p.ticker) ?? null, null));
    }
    return {
      asOf: day, positions, names,
      byInvestor: index(positions, (p) => p.investor),
      byTicker: index(positions, (p) => p.ticker),
      similar: compareInvestors(positions, PUBLIC_INVESTORS),
    };
  });
}

type FundCalendar = { periods: string[]; lines: Map<string, Map<string, number>>; totals: Map<string, Map<string, number>>; originals: Map<string, Set<string>> };
const calendars = keep<FundCalendar>(2, 60 * 60_000);

/** Which quarters each fund has reported, how many stocks were in each, and what they were worth together. */
export function getFundCalendar(): Promise<FundCalendar> {
  return calendars("all", async () => {
    const { ids, who } = await filersOf("institution");
    const scales = ids.length ? await fundScales(ids) : new Map<string, number>();
    const usd = `t.amount_usd * coalesce(u.scale, 1)`;
    const rows = ids.length
      ? await db.queryApi<Raw>(
          `SELECT t.filer_id::text, t.transaction_at::date::text AS day, count(DISTINCT t.issuer_id)::int AS lines, coalesce(bool_or(${WHOLE_13F}), false) AS original,
             sum(CASE WHEN t.shares > 0 AND ${usd} / t.shares > 100000 AND i.ticker !~ '^BRK[.-]?A$' THEN ${usd} / 1000 ELSE ${usd} END)::float8
               / greatest(count(*)::float8 / count(DISTINCT t.issuer_id), 1) AS total
           FROM institution_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id LEFT JOIN document_queue q ON q.id = d.queue_id
             LEFT JOIN unnest($2::text[], $3::float8[]) AS u(report, scale) ON u.report = t.filer_id::text || ':' || t.transaction_at::date::text
           WHERE t.filer_id = ANY($1::uuid[]) AND ${FUND_LINES} AND t.transaction_at >= now() - interval '5 years' AND t.transaction_at <= now()
           GROUP BY 1, 2`,
          [ids, [...scales.keys()], [...scales.values()]],
          TIMEOUT_MS,
        )
      : [];
    const lines = new Map<string, Map<string, number>>();
    const totals = new Map<string, Map<string, number>>();
    const originals = new Map<string, Set<string>>();
    for (const r of rows) {
      if (!/-(03-31|06-30|09-30|12-31)$/.test(r.day)) continue;
      const id = who.get(r.filer_id)!.id;
      if (r.original) originals.set(id, (originals.get(id) ?? new Set<string>()).add(r.day));
      const mine = lines.get(id) ?? new Map<string, number>();
      if ((mine.get(r.day) ?? 0) >= r.lines) continue;
      lines.set(id, mine.set(r.day, r.lines));
      totals.set(id, (totals.get(id) ?? new Map<string, number>()).set(r.day, r.total ?? 0));
    }
    const filers = new Map<string, number>();
    for (const days of lines.values()) for (const day of days.keys()) filers.set(day, (filers.get(day) ?? 0) + 1);
    // A quarter that only one or two funds have reported would read as everybody selling.
    const enough = Math.max(1, Math.ceil(lines.size / 2));
    const periods = [...filers].filter(([, n]) => n >= enough).map(([day]) => day).sort().reverse().slice(0, SHOWN_PERIODS);
    return { periods, lines, totals, originals };
  });
}

const stockHistories = keep<FundRow[]>(400);

/** Every quarter in which a tracked fund reported this stock. */
export const fundHistory = (ticker: string) =>
  stockHistories(ticker, () => fundRows(`i.ticker = $3 AND t.transaction_at >= now() - interval '5 years'`, [ticker], 0, new Map()));

/** Funds that held the stock at each quarter end, oldest first. A quarter a fund has not reported is left out of its count. */
export async function holdersByQuarter(ticker: string) {
  const [rows, calendar] = await Promise.all([fundHistory(ticker), getFundCalendar()]);
  return [...calendar.periods].reverse().map((day) => {
    const held = rows.filter((r) => r.day === day);
    return {
      day,
      funds: held.length,
      reporting: [...calendar.lines.values()].filter((days) => days.has(day)).length,
      value: held.reduce((sum, r) => sum + (plausibleValue(r.ticker, r.value, r.shares) ?? 0), 0),
    };
  });
}

/** One fund's stake in one stock at each quarter it reported. Zero means the stock was not in that 13F. */
export async function stakeByQuarter(investor: string, ticker: string) {
  const [rows, calendar] = await Promise.all([fundHistory(ticker), getFundCalendar()]);
  const days = calendar.lines.get(investor);
  if (!days) return [];
  const mine = new Map(rows.filter((r) => r.investor === investor).map((r) => [r.day, r]));
  const first = [...mine.keys()].sort()[0];
  return [...days.keys()]
    .sort()
    .filter((day) => first && day >= addDays(first, -95) && (mine.has(day) || fundQuarters(days, day, calendar.originals.get(investor))?.now === day))
    .slice(-12)
    .map((day) => {
      const r = mine.get(day);
      return { day, shares: r?.shares ?? 0, value: r ? plausibleValue(ticker, r.value, r.shares) : 0, filedOn: r?.filedOn ?? null, sourceUrl: r?.sourceUrl ?? null };
    });
}

export async function portfolioByQuarter(investor: string) {
  const calendar = await getFundCalendar();
  const days = calendar.lines.get(investor);
  if (!days) return [];
  return [...days.keys()]
    .sort()
    .filter((day) => fundQuarters(days, day, calendar.originals.get(investor))?.now === day)
    .slice(-12)
    .map((day) => ({ day, stocks: days.get(day)!, value: calendar.totals.get(investor)?.get(day) ?? 0 }));
}
