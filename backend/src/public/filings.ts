/**
 * The free tier's view of the data: recent filings by the curated investors, a day behind members.
 * Trade date and filing date are always separate fields. A trade can be 45 days older than its filing.
 */
import { db } from "../core/db.js";
import { getSecTickerTitleMap } from "../core/sec.js";
import { resolveInvestigateFeedCompanyName } from "../research/feed-display.js";
import {
  EXPLORE_WATCHLIST_CATALOG,
  normalizeTrackedName,
  type ExploreWatchlistCatalogEntry,
} from "../explore/watchlist-catalog.js";
import { fundScales, reportKey } from "./fund-units.js";
import { readableSource } from "../tracker/data.js";

export type InvestorKind = "politician" | "insider" | "institution";

export type PublicInvestor = { id: string; name: string; kind: InvestorKind };

export type PublicFiling = {
  id: string;
  investor: PublicInvestor;
  role: string | null;
  ticker: string;
  company: string;
  action: "buy" | "sell" | "new_position" | "increased" | "reduced";
  form: "Form 4" | "PTR" | "13F";
  option: boolean;
  amountLow: number | null;
  amountHigh: number | null;
  shares: number | null;
  tradedFrom: string | null;
  tradedTo: string | null;
  filedOn: string;
  /** When it reached our database. */
  storedAt: string;
  sourceUrl: string | null;
};

const KIND: Record<ExploreWatchlistCatalogEntry["mode"], InvestorKind> = {
  politicians: "politician",
  insiders: "insider",
  institutions: "institution",
};

export const PUBLIC_INVESTORS: PublicInvestor[] = EXPLORE_WATCHLIST_CATALOG.map((e) => ({
  id: e.id,
  name: e.name,
  kind: KIND[e.mode],
}));

export function publicInvestor(id: string | null | undefined): PublicInvestor | null {
  const wanted = String(id ?? "").trim().toLowerCase();
  return PUBLIC_INVESTORS.find((i) => i.id === wanted) ?? null;
}

/** Hours that free pages and free email stay behind members. */
export function publicDelayHours(): number {
  const n = Number(process.env.PUBLIC_DELAY_HOURS ?? 24);
  return Number.isFinite(n) && n >= 0 ? n : 24;
}

export function cleanTicker(raw: unknown): string | null {
  const ticker = String(raw ?? "").trim().toUpperCase();
  return /^[A-Z][A-Z0-9.-]{0,9}$/.test(ticker) ? ticker : null;
}

type FilerMap = Map<string, PublicInvestor>;
let filerCache: { at: number; map: FilerMap } | null = null;

/** Database filer id to curated investor. One person can have several filer rows. */
export async function curatedFilers(): Promise<FilerMap> {
  if (filerCache && Date.now() - filerCache.at < 10 * 60_000) return filerCache.map;
  const bySlug = new Map<string, PublicInvestor>();
  const byName = new Map<string, PublicInvestor>();
  EXPLORE_WATCHLIST_CATALOG.forEach((entry, i) => {
    const investor = PUBLIC_INVESTORS[i]!;
    for (const slug of [entry.id, ...entry.slugs]) bySlug.set(slug.toLowerCase(), investor);
    for (const name of [entry.name, ...entry.matchNames]) byName.set(normalizeTrackedName(name), investor);
  });
  const rows = await db.queryApi<{ id: string; slug: string; name: string; kind: InvestorKind }>(
    `SELECT id::text, lower(slug) AS slug, display_name AS name, filer_type::text AS kind FROM filers`,
    [],
    8_000,
  );
  const map: FilerMap = new Map();
  for (const row of rows) {
    const investor =
      bySlug.get(row.slug) ??
      bySlug.get(row.slug.replace(/-(institution|insider|politician)-[a-f0-9]+$/, "")) ??
      byName.get(normalizeTrackedName(row.name));
    if (investor && investor.kind === row.kind) map.set(row.id, investor);
  }
  filerCache = { at: Date.now(), map };
  return map;
}

/** "$1,001 - $15,000" becomes [1001, 15000]; "Over $50,000,000" has no upper end. */
export function parseAmountRange(raw: string | null | undefined): [number, number | null] | null {
  const numbers = [...String(raw ?? "").matchAll(/\$\s*([\d,]+)/g)].map((m) => Number(m[1]!.replace(/,/g, "")));
  const low = numbers[0];
  if (low == null || !Number.isFinite(low)) return null;
  return [low, numbers[1] ?? null];
}

type RawRow = {
  id: string;
  filer_id: string;
  role: string | null;
  ticker: string;
  company: string | null;
  action: PublicFiling["action"];
  option: boolean;
  amount: number | null;
  ranges: (string | null)[] | null;
  shares: number | null;
  traded_from: string | null;
  traded_to: string | null;
  filed_on: string;
  stored_at: string;
  source_url: string | null;
};

/** Symbols as people type them: "$nvda", "BRK.B", commas or spaces between. */
export function cleanTickers(raw: unknown, max = 50): string[] {
  const parts = Array.isArray(raw) ? raw : String(raw ?? "").split(/[\s,;]+/);
  return [...new Set(parts.slice(0, 500).flatMap((t) => cleanTicker(String(t ?? "").replace(/^\$/, "")) ?? []))].slice(0, max);
}

/** Free pages wait `$2` hours after we store a filing. One filed over a week ago is old news, however late we got it. */
export const OPEN_TO_ALL = `(d.parsed_at <= now() - make_interval(secs => $2::float8 * 3600) OR d.filed_at < now() - interval '7 days')`;

type FilingQuery = {
  investorId?: string;
  kind?: InvestorKind;
  tickers?: string[];
  limit: number;
  /** Only filings filed in the last N days. */
  filedWithinDays?: number;
  delayHours?: number;
  /** Only filings stored after this moment. Used by instant alerts. */
  storedAfter?: Date;
  actions?: PublicFiling["action"][];
  /** Filing days, both included. */
  filedFrom?: string;
  filedTo?: string;
};

const DATES = `
  coalesce(d.filed_at, d.parsed_at)::date::text AS filed_on,
  to_char(d.parsed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS stored_at,
  max(coalesce(d.pdf_url, d.index_url, d.url)) AS source_url`;

/** Rows are grouped so one filing with forty partial fills reads as one trade. */
const SELECTS: Record<InvestorKind, string> = {
  insider: `
    SELECT t.filing_id::text || ':' || t.issuer_id::text || ':' || t.transaction_code AS id,
      t.filer_id::text, max(t.role) AS role, i.ticker, i.name AS company,
      CASE t.transaction_code WHEN 'P' THEN 'buy' ELSE 'sell' END AS action,
      false AS option, sum(t.amount_usd)::float8 AS amount, NULL::text[] AS ranges, sum(t.shares)::float8 AS shares,
      min(t.transaction_at)::date::text AS traded_from, max(t.transaction_at)::date::text AS traded_to, ${DATES}
    FROM insider_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id
    WHERE t.transaction_code IN ('P','S') AND NOT t.is_derivative AND {filters}
    GROUP BY t.filing_id, t.issuer_id, t.filer_id, t.transaction_code, i.ticker, i.name, d.filed_at, d.parsed_at`,
  politician: `
    SELECT t.filing_id::text || ':' || t.issuer_id::text || ':' || (t.transaction_type ~* '^(p|b)')::text || ':' || (coalesce(t.asset_name,'') LIKE '%[OP]%')::text AS id,
      t.filer_id::text, max(t.chamber) AS role, i.ticker, i.name AS company,
      CASE WHEN t.transaction_type ~* '^(p|b)' THEN 'buy' ELSE 'sell' END AS action,
      coalesce(t.asset_name,'') LIKE '%[OP]%' AS option, NULL::float8 AS amount, array_agg(t.amount_range) AS ranges, NULL::float8 AS shares,
      min(t.transaction_at)::date::text AS traded_from, max(t.transaction_at)::date::text AS traded_to, ${DATES}
    FROM politician_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id
    WHERE t.transaction_type ~* '^(p|purchase|buy|s|sale|sell)( |$|\\()' AND {filters}
    GROUP BY t.filing_id, t.issuer_id, t.filer_id, (t.transaction_type ~* '^(p|b)'), (coalesce(t.asset_name,'') LIKE '%[OP]%'), i.ticker, i.name, d.filed_at, d.parsed_at`,
  institution: `
    SELECT t.filing_id::text || ':' || t.issuer_id::text || ':' || lower(t.activity) AS id,
      t.filer_id::text, NULL::text AS role, i.ticker, i.name AS company,
      CASE WHEN t.activity ILIKE '%new%' THEN 'new_position' WHEN t.activity ILIKE '%increase%' THEN 'increased' ELSE 'reduced' END AS action,
      false AS option, sum(t.amount_usd)::float8 AS amount, NULL::text[] AS ranges, sum(t.shares)::float8 AS shares,
      NULL::text AS traded_from, max(t.transaction_at)::date::text AS traded_to, ${DATES}
    FROM institution_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id
    WHERE t.data_quality_version >= 1 AND coalesce(t.instrument_type,'shares') = 'shares'
      AND t.activity ~* '(new|increase|reduce)' AND {filters}
    GROUP BY t.filing_id, t.issuer_id, t.filer_id, lower(t.activity), (CASE WHEN t.activity ILIKE '%new%' THEN 'new_position' WHEN t.activity ILIKE '%increase%' THEN 'increased' ELSE 'reduced' END), i.ticker, i.name, d.filed_at, d.parsed_at`,
};
/** The same tests the SELECTs use to name an action, for filtering before the rows are grouped. */
const ACTION_FILTERS: Record<InvestorKind, Partial<Record<PublicFiling["action"], string>>> = {
  insider: { buy: "t.transaction_code = 'P'", sell: "t.transaction_code = 'S'" },
  politician: { buy: "t.transaction_type ~* '^(p|b)'", sell: "t.transaction_type !~* '^(p|b)'" },
  institution: {
    new_position: "t.activity ILIKE '%new%'",
    increased: "(t.activity ILIKE '%increase%' AND t.activity NOT ILIKE '%new%')",
    reduced: "(t.activity ILIKE '%reduce%' AND t.activity NOT ILIKE '%new%' AND t.activity NOT ILIKE '%increase%')",
  },
};
const FORMS: Record<InvestorKind, PublicFiling["form"]> = { insider: "Form 4", politician: "PTR", institution: "13F" };

export function toPublicFiling(row: RawRow, investor: PublicInvestor, company: string): PublicFiling {
  let low = row.amount;
  let high = row.amount;
  if (row.ranges) {
    const parsed = row.ranges.map(parseAmountRange);
    const complete = parsed.length > 0 && parsed.every((p) => p !== null);
    low = complete ? parsed.reduce((sum, p) => sum + p![0], 0) : null;
    high = complete && parsed.every((p) => p![1] != null) ? parsed.reduce((sum, p) => sum + p![1]!, 0) : null;
  }
  return {
    id: row.id,
    investor,
    role: row.role,
    ticker: row.ticker,
    company,
    action: row.action,
    form: FORMS[investor.kind],
    option: row.option,
    amountLow: low && low > 0 ? low : null,
    amountHigh: high && high > 0 ? high : null,
    shares: row.shares && row.shares > 0 ? row.shares : null,
    tradedFrom: row.traded_from,
    tradedTo: row.traded_to,
    filedOn: row.filed_on,
    storedAt: row.stored_at,
    sourceUrl: readableSource(row.source_url),
  };
}

const curatedIds = (filers: Map<string, PublicInvestor>, kind: InvestorKind) => [...filers].filter(([, i]) => i.kind === kind).map(([id]) => id);

export async function listFilings(q: FilingQuery): Promise<PublicFiling[]> {
  const filers = await curatedFilers();
  const titles = await getSecTickerTitleMap();
  const only = q.investorId ? publicInvestor(q.investorId)?.kind : q.kind;
  const wantedKinds = q.investorId || q.kind ? [only] : (Object.keys(SELECTS) as InvestorKind[]);
  const out: PublicFiling[] = [];
  for (const kind of wantedKinds) {
    if (!kind) continue;
    const ids = [...filers].filter(([, i]) => i.kind === kind && (!q.investorId || i.id === q.investorId)).map(([id]) => id);
    if (!ids.length) continue;
    const params: unknown[] = [ids, q.delayHours ?? publicDelayHours()];
    const filters = [
      "t.filer_id = ANY($1::uuid[])",
      "d.show_on_ticker",
      OPEN_TO_ALL,
      "length(trim(i.ticker)) BETWEEN 1 AND 10",
      "t.transaction_at <= now()",
    ];
    if (q.tickers) filters.push(`i.ticker = ANY($${params.push(q.tickers)}::text[])`);
    if (q.filedWithinDays) {
      filters.push(`coalesce(d.filed_at, d.parsed_at) >= now() - make_interval(days => $${params.push(q.filedWithinDays)}::int)`);
    }
    if (q.storedAfter) filters.push(`d.parsed_at > $${params.push(q.storedAfter.toISOString())}::timestamptz`);
    if (q.filedFrom) filters.push(`coalesce(d.filed_at, d.parsed_at) >= $${params.push(q.filedFrom)}::date`);
    if (q.filedTo) filters.push(`coalesce(d.filed_at, d.parsed_at) < $${params.push(q.filedTo)}::date + 1`);
    if (q.actions) {
      const tests = q.actions.flatMap((a) => ACTION_FILTERS[kind][a] ?? []);
      if (!tests.length) continue;
      filters.push(`(${tests.join(" OR ")})`);
    }
    const rows = await db.queryApi<RawRow>(
      `${SELECTS[kind].replace("{filters}", filters.join(" AND "))}
       ORDER BY coalesce(d.filed_at, d.parsed_at) DESC, 8 DESC NULLS LAST, 1 LIMIT $${params.push(q.limit)}`,
      params,
      12_000,
    );
    const scales = kind === "institution" && rows.length ? await fundScales(curatedIds(filers, kind)) : null;
    for (const row of rows) {
      const investor = filers.get(row.filer_id);
      if (!investor) continue;
      if (row.amount) row.amount *= scales?.get(reportKey(row.filer_id, row.traded_to ?? "")) ?? 1;
      out.push(
        toPublicFiling(row, investor, resolveInvestigateFeedCompanyName(row.ticker, row.company, titles.get(row.ticker) ?? null, null)),
      );
    }
  }
  return out
    .sort((a, b) => b.filedOn.localeCompare(a.filedOn) || (b.amountLow ?? 0) - (a.amountLow ?? 0) || a.id.localeCompare(b.id))
    .slice(0, q.limit);
}
