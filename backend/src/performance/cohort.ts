import { completedDay } from "./calendar.js";
import {
  allWatchlistSlugs,
  catalogIdForFiler,
  EXPLORE_WATCHLIST_CATALOG,
  normalizeTrackedName,
} from "../explore/watchlist-catalog.js";
import { ensureExploreHomeSnapshotTable } from "../explore/home-snapshot.js";
import { db } from "../core/db.js";
import { holdingsFrom, insiderOwnership, withFundExits, type InsiderLine, type OwnershipRow } from "./holdings.js";

type Exposure = { kind: string; filer_id: string; ticker: string; first_day?: string; last_day?: string };

const COHORT_SNAPSHOT_KEY = "cohort_multi_v7";

const EXPLORE_RETURN_RANGES = ["1M", "3M", "6M", "1Y", "YTD"] as const;
type ExploreReturnRange = (typeof EXPLORE_RETURN_RANGES)[number];

function catalogNameKeys(): string[] {
  const keys = new Set<string>();
  for (const entry of EXPLORE_WATCHLIST_CATALOG) {
    keys.add(normalizeTrackedName(entry.name));
    for (const n of entry.matchNames) keys.add(normalizeTrackedName(n));
  }
  return [...keys].filter(Boolean);
}

/** Prefer the realistic twin when one filer is inflated / double-counted vs another. */
function mergeInvestedUsd(a: number | null | undefined, b: number | null | undefined): number | null {
  const left = a != null && Number.isFinite(a) && a > 0 ? a : null;
  const right = b != null && Number.isFinite(b) && b > 0 ? b : null;
  if (left == null) return right;
  if (right == null) return left;
  const hi = Math.max(left, right);
  const lo = Math.min(left, right);
  const ratio = hi / lo;
  // Common failure: one twin kept raw 13F dollars, the other is 10–1000× inflated or summed.
  if (hi >= 200_000_000_000 && ratio >= 8) return lo;
  if (ratio > 80 && ratio < 2000) return lo;
  return hi;
}

export function averageInvestorReturns(exposures: Exposure[], returns: Map<string, number>) {
  const people = new Map<string, { kind: string; filerId: string; stocks: Map<string, number> }>();
  for (const e of exposures) {
    const value = returns.get(e.ticker);
    if (value == null || !Number.isFinite(value)) continue;
    const key = e.kind + ":" + e.filer_id;
    const person = people.get(key) ?? { kind: e.kind, filerId: e.filer_id, stocks: new Map() };
    person.stocks.set(e.ticker, value);
    people.set(key, person);
  }
  return ["insiders", "politicians", "institutions"].map((kind) => {
    const ranked = [...people.values()]
      .filter((p) => p.kind === kind)
      .map((p) => ({
        filerId: p.filerId,
        returnFraction: [...p.stocks.values()].reduce((a, b) => a + b, 0) / p.stocks.size,
        stocks: p.stocks.size,
      }))
      .sort((a, b) => b.returnFraction - a.returnFraction || a.filerId.localeCompare(b.filerId));
    const values = ranked.map((p) => p.returnFraction);
    return {
      kind,
      returnFraction: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
      investors: values.length,
      leaders: ranked.slice(0, 3),
      members: ranked,
    };
  });
}
export function annualWindow(days: string[]) {
  const ordered = [...new Set(days)].sort();
  const end = ordered.at(-1);
  if (!end) throw Error("market_history_pending");
  const target = new Date(end + "T00:00:00Z");
  target.setUTCFullYear(target.getUTCFullYear() - 1);
  const start = ordered.find((day) => day >= target.toISOString().slice(0, 10));
  if (!start || new Date(start + "T00:00:00Z").getTime() - target.getTime() > 7 * 86400000)
    throw Error("annual_history_pending");
  return { start, end };
}

/** Calendar trailing windows aligned to available market days (same end as 1Y). */
export function exploreReturnWindow(days: string[], range: ExploreReturnRange) {
  const ordered = [...new Set(days)].sort();
  const end = ordered.at(-1);
  if (!end) throw Error("market_history_pending");
  if (range === "1Y") return annualWindow(ordered);
  if (range === "YTD") {
    const yearStart = `${end.slice(0, 4)}-01-01`;
    const start = ordered.find((day) => day >= yearStart) ?? ordered[0]!;
    return { start, end };
  }
  const months = range === "1M" ? 1 : range === "3M" ? 3 : 6;
  const target = new Date(end + "T00:00:00Z");
  target.setUTCMonth(target.getUTCMonth() - months);
  const want = target.toISOString().slice(0, 10);
  const start = ordered.find((day) => day >= want) ?? ordered[0]!;
  return { start, end };
}
export function availableHistoryReturns(
  exposures: Exposure[],
  histories: Map<string, { day: string; close: number }[]>,
  start: string,
  end: string,
) {
  const { held, values } = stockReturns(exposures, histories, start, end);
  return averageInvestorReturns(held, values);
}

/**
 * What the index did on exactly the days each stock was owned, by person. Comparing three months in a stock
 * with a full year of the index would make people look worse, or better, than they were.
 */
export function sameDaysIndexReturns(
  exposures: Exposure[],
  histories: Map<string, { day: string; close: number }[]>,
  start: string,
  end: string,
) {
  const { held, indexValues } = stockReturns(exposures, histories, start, end);
  return averageInvestorReturns(held, indexValues);
}

function stockReturns(
  exposures: Exposure[],
  histories: Map<string, { day: string; close: number }[]>,
  start: string,
  end: string,
) {
  // Equal-weight averages blow up when one ticker has broken bars (penny→dollars, bad splits).
  // Cap single-name moves so Explore / intro leaderboards stay believable.
  const MAX_ABS_RETURN = 3; // 300%
  const MIN_BASE_CLOSE = 0.5;
  const growth = new Map<string, number>();
  const indexGrowth = new Map<string, number>();
  const newestFirst = (histories.get("SPY") ?? []).filter((b) => b.close > 0).reverse();
  const indexAt = (day: string) => newestFirst.find((b) => b.day <= day)?.close ?? NaN;
  const eligible = new Map<string, Exposure>();
  for (const e of exposures) {
    const bars = histories.get(e.ticker) ?? [];
    const from = e.first_day && e.first_day > start ? e.first_day : start;
    const until = e.last_day && e.last_day < end ? e.last_day : end;
    if (from >= until) continue;
    const first = bars.find((b) => b.day >= from && b.day <= until && b.close > 0);
    // Use the last available session on/before the end — bars may lag SPY's calendar.
    let last: { day: string; close: number } | undefined;
    for (let i = bars.length - 1; i >= 0; i--) {
      const bar = bars[i]!;
      if (bar.day > until || !(bar.close > 0)) continue;
      last = bar;
      break;
    }
    if (!first || !last || first.day >= last.day) continue;
    if (!(first.close >= MIN_BASE_CLOSE)) continue;
    const key = e.kind + ":" + e.filer_id + ":" + e.ticker;
    // Sold and bought again: the two spells compound, and the time in between earns nothing.
    growth.set(key, (growth.get(key) ?? 1) * (last.close / first.close));
    indexGrowth.set(key, (indexGrowth.get(key) ?? 1) * (indexAt(last.day) / indexAt(first.day)));
    eligible.set(key, { ...e, ticker: key });
  }
  const values = new Map<string, number>();
  const indexValues = new Map<string, number>();
  for (const [key, total] of growth) {
    if (!Number.isFinite(total) || Math.abs(total - 1) > MAX_ABS_RETURN) continue;
    values.set(key, total - 1);
    const market = indexGrowth.get(key)!;
    if (Number.isFinite(market)) indexValues.set(key, market - 1);
  }
  return { held: [...eligible.values()], values, indexValues };
}

type WindowPoint = { day: string; investors: number; spy: number };

/**
 * Daily path for the homepage month chart, plus SPY. Both series start at 0.
 * Every tracked investor with a priced stock counts, whether they beat the market or not:
 * choosing the winners after the month is over would show a return nobody could have followed.
 */
export function cohortWindowSeries(
  exposures: Exposure[],
  histories: Map<string, { day: string; close: number }[]>,
  marketDays: string[],
  start: string,
  end: string,
) {
  const spy = [...(histories.get("SPY") ?? [])].filter((b) => b.close > 0).sort((a, b) => a.day.localeCompare(b.day));
  const spyBase = spy.find((b) => b.day >= start && b.day <= end);
  if (!spyBase) return null;
  const days = [...new Set(marketDays)].filter((d) => d > start && d <= end).sort();

  const points: WindowPoint[] = [{ day: start, investors: 0, spy: 0 }];
  let investorCount = 0;
  for (const day of days) {
    const people = availableHistoryReturns(exposures, histories, start, day).flatMap((g) => g.members ?? []);
    const spyLast = spy.filter((bar) => bar.day <= day).at(-1);
    if (!people.length || !spyLast || spyLast.day <= spyBase.day) continue;
    const investors = people.reduce((sum, person) => sum + person.returnFraction, 0) / people.length;
    const market = spyLast.close / spyBase.close - 1;
    if (!Number.isFinite(investors) || !Number.isFinite(market)) continue;
    points.push({ day, investors, spy: market });
    investorCount = people.length;
  }
  if (points.length < 3) return null;
  return { range: "1M" as const, start, end: points[points.length - 1]!.day, investorCount, points };
}

/** The same person can be filed under two names. Give all of their rows one id. */
export function oneIdPerPerson<T extends { kind: string; filer_id: string; slug: string; display_name: string }>(rows: T[]): T[] {
  const ids = new Map<string, string>();
  const person = (r: T) => `${r.kind}:${catalogIdForFiler(r.slug, r.display_name) ?? r.slug}`;
  for (const r of rows) {
    const seen = ids.get(person(r));
    if (!seen || r.filer_id < seen) ids.set(person(r), r.filer_id);
  }
  return rows.map((r) => ({ ...r, filer_id: ids.get(person(r))! }));
}

type Scoreboard = {
  start: string;
  end: string;
  spy: number;
  /** traded: from the day they bought. filed: from the first close after the filing day. Each has its index on the same days. */
  people: {
    slug: string;
    name: string;
    kind: string;
    stocks: number;
    traded: number;
    index: number | null;
    filed: number | null;
    filedIndex: number | null;
  }[];
};

function spyReturn(bars: { day: string; close: number }[], start: string, end: string): number | null {
  const inside = bars.filter((b) => b.day >= start && b.day <= end && b.close > 0);
  return inside.length > 1 ? inside.at(-1)!.close / inside[0]!.close - 1 : null;
}

let cached: any = null,
  refreshed = 0,
  pending: Promise<any> | null = null;

export function invalidateCohortCache() {
  cached = null;
  refreshed = 0;
}

async function readCohortSnapshot() {
  await ensureExploreHomeSnapshotTable();
  const row = await db.oneApi<{ payload: any; updated_at: string }>(
    `SELECT payload, updated_at::text FROM explore_home_snapshot WHERE cache_key = $1 LIMIT 1`,
    [COHORT_SNAPSHOT_KEY],
    8_000,
  );
  if (!row?.payload || typeof row.payload !== "object") return null;
  return row.payload;
}

async function writeCohortSnapshot(payload: unknown) {
  await ensureExploreHomeSnapshotTable();
  await db.queryApi(
    `
    INSERT INTO explore_home_snapshot (cache_key, payload, updated_at)
    VALUES ($1, $2::jsonb, now())
    ON CONFLICT (cache_key) DO UPDATE
      SET payload = EXCLUDED.payload, updated_at = now()
    `,
    [COHORT_SNAPSHOT_KEY, JSON.stringify(payload)],
    15_000,
  );
}

async function build() {
  const asOf = completedDay();
  const catalogSlugs = allWatchlistSlugs();
  const catalogNames = catalogNameKeys();
  const dates = await db.queryApi<{ day: string }>(
    `SELECT b->>'day' AS "day" FROM disclosure_price_history h CROSS JOIN LATERAL jsonb_array_elements(h.bars) b WHERE h.ticker='SPY' AND b->>'day'<=$1 ORDER BY "day" DESC LIMIT 380`,
    [asOf],
  );
  const { start, end } = annualWindow(dates.map((d) => d.day));
  const prices = await db.queryApi<{ ticker: string; bars: { day: string; close: number }[] }>(
    `SELECT h.ticker,
    jsonb_agg(b ORDER BY b->>'day') bars
    FROM disclosure_price_history h CROSS JOIN LATERAL jsonb_array_elements(h.bars) b
    WHERE h.basis='split_adjusted_close' AND b->>'day'>=$1 AND b->>'day'<=$2 GROUP BY h.ticker`,
    [start, end],
    30000,
  );
  type Named = { slug: string; display_name: string };
  const tracked = `(
        lower(f.slug) = ANY($3::text[])
        OR lower(trim(regexp_replace(
              regexp_replace(coalesce(f.display_name, ''), '^(the[[:space:]]+)?(honorable|hon\\.?|mr\\.?|mrs\\.?|ms\\.?)[[:space:]]+', '', 'i'),
              '[^a-zA-Z0-9]+', ' ', 'g'))) = ANY($4::text[])
        OR lower(regexp_replace(
              regexp_replace(coalesce(f.display_name, ''), '^(the[[:space:]]+)?(honorable|hon\\.?|mr\\.?|mrs\\.?|ms\\.?)[[:space:]]+', '', 'i'),
              '[^a-zA-Z0-9]+', '', 'g')) = ANY(
          SELECT replace(n, ' ', '') FROM unnest($4::text[]) AS n
        )
      )`;
  const params = [start, end, catalogSlugs, catalogNames];
  const tradedInRange = `t.transaction_at < $2::date + interval '1 day' AND t.transaction_at >= $1::date - interval '2 years'`;
  const insiderLines = await db.queryApi<InsiderLine & Named & { kind: string }>(
    `SELECT 'insiders' AS kind, t.filer_id, i.ticker, f.slug, f.display_name,
       t.transaction_at::date::text AS day, d.filed_at::date::text AS filed, t.transaction_code = 'P' AS bought,
       concat_ws(':', t.performance_meta->>'ownership', t.performance_meta->>'ownershipNature') AS account,
       CASE WHEN t.performance_meta->>'sharesAfter' ~ '^[0-9.]+$' THEN (t.performance_meta->>'sharesAfter')::float8 END AS shares_left
     FROM insider_transactions t
     JOIN issuers i ON i.id = t.issuer_id JOIN filers f ON f.id = t.filer_id JOIN filings d ON d.id = t.filing_id
     WHERE t.transaction_code IN ('P','S') AND t.is_derivative = false AND ${tradedInRange} AND ${tracked}
     ORDER BY t.transaction_at, d.filed_at NULLS LAST,
       CASE WHEN t.performance_meta->>'ordinal' ~ '^[0-9]+$' THEN (t.performance_meta->>'ordinal')::int END NULLS LAST`,
    params,
    30000,
  );
  const politicianRows = await db.queryApi<OwnershipRow & Named>(
    `SELECT 'politicians' AS kind, t.filer_id, i.ticker, f.slug, f.display_name,
       t.transaction_at::date::text AS day, min(d.filed_at)::date::text AS filed,
       bool_or(t.transaction_type ~* '^(p|b)' OR concat_ws(' ', t.transaction_type, t.description) ~* 'partial') AS owns
     FROM politician_transactions t
     JOIN issuers i ON i.id = t.issuer_id JOIN filers f ON f.id = t.filer_id JOIN filings d ON d.id = t.filing_id
     WHERE (
        t.asset_name LIKE '%[ST]%'
        OR (
          t.asset_name NOT LIKE '%[OP]%'
          AND t.asset_name ~* '(common stock|ordinary shares|class [a-c] common|\\([A-Z]{1,5}\\))'
        )
      )
      AND t.transaction_type ~* '^(p|purchase|buy|s|sale|sell)( |$|\\()' AND ${tradedInRange} AND ${tracked}
     GROUP BY t.filer_id, i.ticker, f.slug, f.display_name, t.transaction_at::date`,
    params,
    30000,
  );
  // Every 13F repeats the whole portfolio, so the last filing before the window is all the history needed.
  const fundRows = await db.queryApi<OwnershipRow & Named>(
    `SELECT 'institutions' AS kind, t.filer_id, i.ticker, f.slug, f.display_name,
       t.transaction_at::date::text AS day, min(d.filed_at)::date::text AS filed, true AS owns
     FROM institution_transactions t
     JOIN issuers i ON i.id = t.issuer_id JOIN filers f ON f.id = t.filer_id JOIN filings d ON d.id = t.filing_id
     WHERE t.data_quality_version >= 1 AND t.instrument_type = 'shares'
       AND t.transaction_at < $2::date + interval '1 day' AND t.transaction_at >= $1::date - interval '200 days' AND ${tracked}
     GROUP BY t.filer_id, i.ticker, f.slug, f.display_name, t.transaction_at::date`,
    params,
    30000,
  );
  const ownership: OwnershipRow[] = [
    ...insiderOwnership(oneIdPerPerson(insiderLines)),
    ...oneIdPerPerson(politicianRows),
    ...withFundExits(oneIdPerPerson(fundRows)),
  ];
  const exposures: Exposure[] = holdingsFrom(ownership);
  const dayList = dates.map((d) => d.day);
  const histories = new Map(prices.map((p) => [p.ticker, p.bars]));
  const byFiler = new Map<
    string,
    { kind: string; filerId: string; stocks: number; returns: Partial<Record<ExploreReturnRange, number>> }
  >();
  let groups1y = availableHistoryReturns(exposures, histories, start, end);

  for (const range of EXPLORE_RETURN_RANGES) {
    const win = exploreReturnWindow(dayList, range);
    const groups =
      range === "1Y" ? groups1y : availableHistoryReturns(exposures, histories, win.start, win.end);
    if (range === "1Y") groups1y = groups;
    for (const g of groups) {
      for (const m of g.members ?? g.leaders) {
        const prev = byFiler.get(m.filerId);
        byFiler.set(m.filerId, {
          kind: g.kind,
          filerId: m.filerId,
          stocks: Math.max(prev?.stocks ?? 0, m.stocks),
          returns: { ...(prev?.returns ?? {}), [range]: m.returnFraction },
        });
      }
    }
  }

  const ids = [...byFiler.keys()];
  const filers = ids.length
    ? await db.queryApi<{ id: string; display_name: string; slug: string }>(
        "SELECT id,display_name,slug FROM filers WHERE id=ANY($1::uuid[])",
        [ids],
      )
    : [];
  const identities = new Map(filers.map((f) => [f.id, f]));

  // Disclosed capital put to work. Politicians/insiders use a 3Y lookback from the cohort
  // end so Most Popular still labels people whose latest PTR/Form 4 sits just outside the
  // 1Y return window (common for quieter House filers). Institutions: latest filing-day
  // portfolio total, with a unit fix when historical 13Fs were stored 1000× high.
  const investedRows = await db.queryApi<{ filer_id: string; invested_usd: number }>(
    `
    WITH catalog AS (
      SELECT id FROM filers f
      WHERE lower(f.slug) = ANY($3::text[])
         OR lower(trim(regexp_replace(
              regexp_replace(coalesce(f.display_name, ''), '^(the[[:space:]]+)?(honorable|hon\\.?|mr\\.?|mrs\\.?|ms\\.?)[[:space:]]+', '', 'i'),
              '[^a-zA-Z0-9]+', ' ', 'g'))) = ANY($4::text[])
    ),
    sums AS (
      SELECT t.filer_id, sum(coalesce(t.amount_usd_mid, t.amount_usd, 0))::float8 AS invested_usd
      FROM politician_transactions t
      WHERE t.filer_id IN (SELECT id FROM catalog)
        AND t.issuer_id IS NOT NULL
        AND (
          t.asset_name LIKE '%[ST]%'
          OR (
            t.asset_name NOT LIKE '%[OP]%'
            AND t.asset_name ~* '(common stock|ordinary shares|class [a-c] common|\\([A-Z]{1,5}\\))'
          )
        )
        AND t.transaction_at >= ($2::date - interval '3 years')
        AND t.transaction_at < $2::date + interval '1 day'
        AND coalesce(t.amount_usd_mid, t.amount_usd, 0) > 0
      GROUP BY t.filer_id
      UNION ALL
      SELECT t.filer_id, sum(abs(coalesce(t.amount_usd, 0)))::float8
      FROM insider_transactions t
      WHERE t.filer_id IN (SELECT id FROM catalog)
        AND t.transaction_at >= ($2::date - interval '3 years')
        AND t.transaction_at < $2::date + interval '1 day'
        AND coalesce(t.amount_usd, 0) <> 0
      GROUP BY t.filer_id
      UNION ALL
      SELECT d.filer_id, sum(d.norm_usd)::float8
      FROM (
        SELECT DISTINCT ON (t.filer_id, t.issuer_id)
          t.filer_id,
          CASE
            WHEN abs(coalesce(t.amount_usd, 0)) > 1e11
            THEN abs(coalesce(t.amount_usd, 0)) / 1000.0
            WHEN coalesce(t.shares, 0) > 0
              AND abs(coalesce(t.amount_usd, 0)) / t.shares > 100000
              AND abs(coalesce(t.amount_usd, 0)) > 1e9
            THEN abs(coalesce(t.amount_usd, 0)) / 1000.0
            ELSE abs(coalesce(t.amount_usd, 0))
          END AS norm_usd
        FROM institution_transactions t
        INNER JOIN (
          SELECT filer_id, max(transaction_at::date) AS latest_day
          FROM institution_transactions
          WHERE filer_id IN (SELECT id FROM catalog)
            AND transaction_at >= $1::date
            AND transaction_at < $2::date + interval '1 day'
            AND data_quality_version >= 1
            AND coalesce(amount_usd, 0) <> 0
          GROUP BY filer_id
        ) latest
          ON latest.filer_id = t.filer_id
         AND t.transaction_at::date = latest.latest_day
        WHERE t.filer_id IN (SELECT id FROM catalog)
          AND t.data_quality_version >= 1
          AND coalesce(t.amount_usd, 0) <> 0
        ORDER BY t.filer_id, t.issuer_id, abs(coalesce(t.amount_usd, 0)) DESC
      ) d
      GROUP BY d.filer_id
    )
    SELECT filer_id, sum(invested_usd)::float8 AS invested_usd
    FROM sums
    GROUP BY filer_id
    HAVING sum(invested_usd) > 0
    `,
    [start, end, catalogSlugs, catalogNames],
    30_000,
  );
  const investedByFiler = new Map(investedRows.map((r) => [r.filer_id, Number(r.invested_usd)]));

  // Include invested-only filers so Most Popular can rank beyond return coverage.
  const extraInvestedIds = investedRows.map((r) => r.filer_id).filter((id) => !identities.has(id));
  if (extraInvestedIds.length) {
    const extra = await db.queryApi<{ id: string; display_name: string; slug: string }>(
      "SELECT id,display_name,slug FROM filers WHERE id=ANY($1::uuid[])",
      [extraInvestedIds],
    );
    for (const f of extra) identities.set(f.id, f);
  }

  const memberIds = new Set([...byFiler.keys(), ...investedByFiler.keys()]);
  const rawMembers = [...memberIds].flatMap((filerId) => {
    const f = identities.get(filerId);
    if (!f) return [];
    const slug = catalogIdForFiler(f.slug, f.display_name) ?? f.slug;
    if (!slug) return [];
    const perf = byFiler.get(filerId);
    const investedUsd = investedByFiler.get(filerId);
    const returnFraction = perf
      ? (perf.returns["1Y"] ?? perf.returns["6M"] ?? perf.returns["3M"] ?? null)
      : null;
    let kind = perf?.kind ?? null;
    if (!kind) {
      const entry = EXPLORE_WATCHLIST_CATALOG.find((e) => e.id === slug);
      kind =
        entry?.mode === "politicians"
          ? "politicians"
          : entry?.mode === "insiders"
            ? "insiders"
            : "institutions";
    }
    return [
      {
        kind,
        filerId,
        name: f.display_name,
        slug,
        stocks: perf?.stocks ?? 0,
        returnFraction,
        returns: perf?.returns ?? {},
        investedUsd: Number.isFinite(investedUsd) ? investedUsd : null,
      },
    ];
  });
  // One Explore row per catalog id: keep the record with more stocks behind it, not the higher return.
  const bySlug = new Map<string, (typeof rawMembers)[number]>();
  for (const m of rawMembers) {
    const prev = bySlug.get(m.slug);
    if (!prev) {
      bySlug.set(m.slug, m);
      continue;
    }
    bySlug.set(m.slug, {
      ...prev,
      stocks: Math.max(prev.stocks, m.stocks),
      returnFraction: m.stocks > prev.stocks ? m.returnFraction : prev.returnFraction,
      returns: m.stocks > prev.stocks ? m.returns : prev.returns,
      investedUsd: mergeInvestedUsd(prev.investedUsd, m.investedUsd),
    });
  }
  const members = [...bySlug.values()].sort(
    (a, b) =>
      (b.returnFraction ?? Number.NEGATIVE_INFINITY) - (a.returnFraction ?? Number.NEGATIVE_INFINITY) ||
      a.slug.localeCompare(b.slug),
  );
  const namedGroups = groups1y.map((g) => ({
    kind: g.kind,
    returnFraction: g.returnFraction,
    investors: g.investors,
    leaders: g.leaders.flatMap((l) => {
      const f = identities.get(l.filerId);
      const full = byFiler.get(l.filerId);
      if (!f) return [];
      const slug = catalogIdForFiler(f.slug, f.display_name) ?? f.slug;
      return slug
        ? [
            {
              ...l,
              name: f.display_name,
              slug,
              returns: full?.returns ?? { "1Y": l.returnFraction },
            },
          ]
        : [];
    }),
  }));
  const byPerson = (groups: ReturnType<typeof averageInvestorReturns>) =>
    new Map(groups.flatMap((g) => g.members.map((m) => [m.filerId, m.returnFraction] as const)));
  const followed = holdingsFrom(ownership, "filed");
  const filedReturns = byPerson(availableHistoryReturns(followed, histories, start, end));
  const filedIndex = byPerson(sameDaysIndexReturns(followed, histories, start, end));
  const tradedIndex = byPerson(sameDaysIndexReturns(exposures, histories, start, end));
  const spy = spyReturn(histories.get("SPY") ?? [], start, end);
  const scoreboard: Scoreboard | null =
    spy == null
      ? null
      : {
          start,
          end,
          spy,
          people: members.flatMap((m) =>
            m.returns["1Y"] == null
              ? []
              : [
                  {
                    slug: m.slug,
                    name: m.name,
                    kind: m.kind,
                    stocks: m.stocks,
                    traded: m.returns["1Y"],
                    index: tradedIndex.get(m.filerId) ?? null,
                    filed: filedReturns.get(m.filerId) ?? null,
                    filedIndex: filedIndex.get(m.filerId) ?? null,
                  },
                ],
          ),
        };
  const month = exploreReturnWindow(dayList, "1M");
  const window = cohortWindowSeries(exposures, histories, dayList, month.start, month.end);
  return {
    ok: true,
    period: "1Y",
    start,
    end,
    asOf,
    window,
    scoreboard,
    groups: namedGroups,
    members,
    methodology:
      "Mercerline curated investors only. A stock counts only while filings show the person owned it: from the first filing that shows it (or the start of the window) to the day they sold all of it. A stock they only sold never counts. Funds list all holdings each quarter, so a stock missing from the next 13F ends that quarter. Sold and bought again compounds the two spells. Shorter histories are not annualized. Each stock counts equally within an investor, and each investor equally in an average. The past-month chart includes investors who trailed the market, and is rebuilt after each close. Split-adjusted price returns, no dividends. Disclosed-stock reference, not actual holdings or personal P&L. Unpriced securities excluded. PTR sizing uses range midpoints where disclosed.",
  };
}

/** Rebuild + persist cohort snapshot (call after daily market refresh). */
export async function refreshCohortPerformanceSnapshot() {
  const payload = await build();
  cached = payload;
  refreshed = Date.now();
  try {
    await writeCohortSnapshot(payload);
  } catch (err) {
    console.warn("[cohort] snapshot_write_failed", err instanceof Error ? err.message : err);
  }
  return payload;
}

export async function getCohortPerformance() {
  if (cached && Date.now() - refreshed < 1800000) return cached;
  if (!pending) {
    pending = (async () => {
      try {
        const snap = await readCohortSnapshot();
        if (snap?.ok && snap?.end && Array.isArray(snap?.window?.points) && snap.window.points.length >= 3) {
          cached = snap;
          refreshed = Date.now();
          return snap;
        }
      } catch (err) {
        console.warn("[cohort] snapshot_read_failed", err instanceof Error ? err.message : err);
      }
      const payload = await build();
      cached = payload;
      refreshed = Date.now();
      void writeCohortSnapshot(payload).catch(() => undefined);
      return payload;
    })().finally(() => {
      pending = null;
    });
  }
  return pending;
}
