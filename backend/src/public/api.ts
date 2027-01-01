/** Read-only endpoints behind the free pages. No sign-in, cached, and a day behind members. */
import type http from "node:http";
import { db } from "../core/db.js";
import { corsResponseHeaders } from "../core/cors.js";
import { json, sendJson } from "../core/http.js";
import { clientIp, createRateLimiter } from "../core/rate-limit.js";
import { getSecTickerTitleMap } from "../core/sec.js";
import { resolveInvestigateFeedCompanyName } from "../research/feed-display.js";
import {
  cleanTicker,
  cleanTickers,
  curatedFilers,
  listFilings,
  PUBLIC_INVESTORS,
  OPEN_TO_ALL,
  publicDelayHours,
  publicInvestor,
  type InvestorKind,
  type PublicFiling,
} from "./filings.js";
import { cachedPublic } from "./cache.js";
import { forPage } from "./format.js";
import { scoreboardPage, waitsPage } from "./insights.js";
import { overlapPreview } from "../overlap/api.js";
import { buildPublicResearchEvent, buildPublicResearchIndex } from "./research.js";

const FREE_ROWS = 10;
const YEAR_DAYS = 365;
function sendPublicJson(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    ...corsResponseHeaders(res),
    "content-type": "application/json; charset=utf-8",
    "cache-control": status === 200 ? "public, max-age=300, stale-while-revalidate=3600" : "no-store",
  });
  res.end(JSON.stringify(body));
}

function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
}

const isBuy = (f: PublicFiling) => f.action === "buy" || f.action === "new_position" || f.action === "increased";

export async function investorPage(id: string) {
  const investor = publicInvestor(id);
  if (!investor) return null;
  const year = await listFilings({ investorId: investor.id, limit: 2_000, filedWithinDays: YEAR_DAYS });
  // Quiet investors still get a page: show their latest filings even if older than a year.
  const recent = year.length ? year : await listFilings({ investorId: investor.id, limit: FREE_ROWS });
  const names = new Map(recent.map((f) => [f.ticker, f.company]));
  const topStocks = [...countBy(recent, (f) => f.ticker)]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([ticker, filings]) => ({ ticker, company: names.get(ticker) ?? ticker, filings }));
  return {
    ok: true,
    investor,
    lastYear: {
      trades: year.length,
      buys: year.filter(isBuy).length,
      sells: year.filter((f) => !isBuy(f)).length,
      stocks: new Set(year.map((f) => f.ticker)).size,
    },
    lastFiledOn: recent[0]?.filedOn ?? null,
    recent: recent.slice(0, FREE_ROWS).map(forPage),
    topStocks,
    delayHours: publicDelayHours(),
  };
}

export async function stockPage(ticker: string) {
  const filings = await listFilings({ tickers: [ticker], limit: 500 });
  if (!filings.length) return null;
  const byInvestor = [...countBy(filings, (f) => f.investor.id)]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([id, count]) => ({ ...publicInvestor(id)!, filings: count }));
  const price = await db
    .oneApi<{ day: string; close: number }>(
      `SELECT day::date::text AS day, close::float8 AS close FROM bars WHERE ticker = $1 ORDER BY day DESC LIMIT 1`,
      [ticker],
    )
    .catch(() => null);
  return {
    ok: true,
    ticker,
    company: filings[0]!.company,
    price,
    totals: {
      trades: filings.length,
      buys: filings.filter(isBuy).length,
      sells: filings.filter((f) => !isBuy(f)).length,
      investors: new Set(filings.map((f) => f.investor.id)).size,
    },
    lastFiledOn: filings[0]!.filedOn,
    recent: filings.slice(0, FREE_ROWS).map(forPage),
    investors: byInvestor,
    delayHours: publicDelayHours(),
  };
}

export async function latestPage(limit = 12, kind?: InvestorKind) {
  const only = kind ? { kind } : {};
  const recent = await listFilings({ limit: 400, filedWithinDays: 30, ...only });
  // Funds file four times a year, so most months have nothing new.
  const items = recent.length ? recent : await listFilings({ limit: limit * 10, ...only });
  // One busy filer must not fill the whole list.
  const perInvestor = new Map<string, number>();
  const varied = items.filter((f) => {
    const n = (perInvestor.get(f.investor.id) ?? 0) + 1;
    perInvestor.set(f.investor.id, n);
    return n <= 3;
  });
  return {
    ok: true,
    items: varied.slice(0, limit).map(forPage),
    tradesLast30Days: recent.length,
    investorsLast30Days: new Set(recent.map((f) => f.investor.id)).size,
    delayHours: publicDelayHours(),
  };
}

/** Which of these stocks did the tracked investors file trades in over the last year? Nothing is stored. */
export async function portfolioCheck(raw: unknown) {
  const tickers = cleanTickers(raw);
  if (!tickers.length) return null;
  const filings = await listFilings({ tickers, limit: 3_000, filedWithinDays: YEAR_DAYS });
  const matches = tickers.flatMap((ticker) => {
    const rows = filings.filter((f) => f.ticker === ticker);
    if (!rows.length) return [];
    const investors = [...new Map(rows.map((f) => [f.investor.id, f.investor])).values()];
    // A fund's quarterly change is weaker news than a dated trade by a person.
    const latest = rows.find((f) => f.form !== "13F") ?? rows[0]!;
    return [
      {
        ticker,
        company: latest.company,
        buys: rows.filter(isBuy).length,
        sells: rows.filter((f) => !isBuy(f)).length,
        investors: investors.slice(0, 5),
        moreInvestors: Math.max(0, investors.length - 5),
        latest: forPage(latest),
      },
    ];
  });
  const found = new Set(matches.map((m) => m.ticker));
  return { ok: true, checked: tickers.length, matches, none: tickers.filter((t) => !found.has(t)) };
}

const overCheckLimit = createRateLimiter(30, 10 * 60_000);

export async function handlePortfolioCheck(req: http.IncomingMessage, res: http.ServerResponse) {
  if (overCheckLimit(clientIp(req))) {
    sendJson(res, 429, { ok: false, error: "rate_limited", message: "Too many checks. Wait a few minutes." });
    return;
  }
  try {
    const result = await portfolioCheck(((await json(req)) as { tickers?: unknown } | null)?.tickers);
    if (result) sendJson(res, 200, result);
    else sendJson(res, 400, { ok: false, error: "no_tickers", message: "Type at least one stock symbol, such as NVDA." });
  } catch (err) {
    console.warn("[public] portfolio_check_failed", err instanceof Error ? err.message : err);
    sendJson(res, 503, { ok: false, error: "try_again", message: "We could not check that. Try again in a minute." });
  }
}

const KINDS: InvestorKind[] = ["politician", "insider", "institution"];

/** Pages worth indexing. A stock needs at least two filings its page can show, so the tests here match listFilings. */
export async function publicSitemap() {
  const filers = [...(await curatedFilers()).keys()];
  const titles = await getSecTickerTitleMap();
  const rows = await db.queryApi<{ ticker: string; company: string; filings: number; last_filed: string }>(
    `WITH tx AS (
       SELECT issuer_id, filing_id FROM insider_transactions
         WHERE filer_id = ANY($1::uuid[]) AND transaction_code IN ('P','S') AND NOT is_derivative AND transaction_at <= now()
       UNION SELECT issuer_id, filing_id FROM politician_transactions
         WHERE filer_id = ANY($1::uuid[]) AND transaction_type ~* '^(p|purchase|buy|s|sale|sell)( |$|\\()' AND transaction_at <= now()
       UNION SELECT issuer_id, filing_id FROM institution_transactions
         WHERE filer_id = ANY($1::uuid[]) AND data_quality_version >= 1 AND activity ~* '(new|increase|reduce)'
         AND coalesce(instrument_type,'shares') = 'shares' AND transaction_at <= now()
     )
     SELECT i.ticker, max(i.name) AS company, count(*)::int AS filings, max(coalesce(d.filed_at, d.parsed_at))::date::text AS last_filed
     FROM tx JOIN issuers i ON i.id = tx.issuer_id JOIN filings d ON d.id = tx.filing_id
     WHERE d.show_on_ticker AND ${OPEN_TO_ALL}
     GROUP BY i.ticker HAVING count(*) >= 2
     ORDER BY count(*) DESC, i.ticker LIMIT 3000`,
    [filers, publicDelayHours()],
    15_000,
  );
  return {
    ok: true,
    investors: PUBLIC_INVESTORS,
    stocks: rows
      .filter((r) => cleanTicker(r.ticker) === r.ticker)
      .map((r) => ({
        ticker: r.ticker,
        company: resolveInvestigateFeedCompanyName(r.ticker, r.company, titles.get(r.ticker) ?? null, null),
        filings: r.filings,
        lastFiledOn: r.last_filed,
      })),
  };
}

/** Returns true when it answered the request. */
export async function handlePublicReads(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
): Promise<boolean> {
  if (req.method !== "GET") return false;
  const loaders: Record<string, () => Promise<unknown>> = {
    "/api/public/latest": async () => {
      const kind = url.searchParams.get("kind");
      if (!kind) return cachedPublic("latest", () => latestPage());
      const known = KINDS.find((k) => k === kind);
      return known ? cachedPublic(`latest:${known}`, () => latestPage(20, known)) : null;
    },
    "/api/public/scoreboard": () => cachedPublic("scoreboard", scoreboardPage),
    "/api/public/overlap": () => cachedPublic("overlap", overlapPreview),
    "/api/public/waits": () => cachedPublic("waits", waitsPage),
    "/api/public/sitemap": () => cachedPublic("sitemap", publicSitemap),
    "/api/public/research": async () => {
      const day = url.searchParams.get("day");
      const result = await (day ? buildPublicResearchEvent(day) : buildPublicResearchIndex());
      return result.ok ? result : null;
    },
    "/api/public/investor": async () => {
      const id = String(url.searchParams.get("id") ?? "").trim().toLowerCase();
      return publicInvestor(id) ? cachedPublic(`investor:${id}`, () => investorPage(id)) : null;
    },
    "/api/public/stock": async () => {
      const ticker = cleanTicker(url.searchParams.get("ticker"));
      return ticker ? cachedPublic(`stock:${ticker}`, () => stockPage(ticker)) : null;
    },
  };
  const load = loaders[url.pathname];
  if (!load) return false;
  try {
    const data = await load();
    if (data) sendPublicJson(res, 200, data);
    else sendPublicJson(res, 404, { ok: false, error: "not_found" });
  } catch (err) {
    console.warn("[public] read_failed", url.pathname, err instanceof Error ? err.message : err);
    sendPublicJson(res, 503, { ok: false, error: "temporarily_unavailable" });
  }
  return true;
}
