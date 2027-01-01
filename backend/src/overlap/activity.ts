/** Every recorded trade, award, gift and holding change, filtered. Stocks that dropped out of a 13F are listed as exits. */
import { curatedFilers, listFilings, type InvestorKind, type PublicFiling } from "../public/filings.js";
import { forPage, shortUsd } from "../public/format.js";
import { db } from "../core/db.js";
import { readableSource } from "../tracker/data.js";
import { getBook, getFundCalendar, investorsById } from "./load.js";

export type Trade = Omit<ReturnType<typeof forPage>, "action" | "form"> & { action: string; form: string };

/** What people can filter by, and the recorded actions behind each. */
export const TYPES: Record<string, string[]> = {
  buy: ["buy"],
  sell: ["sell"],
  new: ["new_position"],
  added: ["increased"],
  reduced: ["reduced"],
  exited: ["exited"],
  other: ["award", "exercise", "tax", "gift", "other"],
};

const OTHER: Record<string, [action: string, words: string]> = {
  A: ["award", "was granted"],
  M: ["exercise", "exercised options in"],
  F: ["tax", "gave up for tax"],
  G: ["gift", "gave away"],
};

type Query = { investor?: string | null; kind?: InvestorKind | null; tickers?: string[]; type?: string | null; from?: string | null; to?: string | null; offset?: number; limit?: number };

/** Form 4 lines that are not open-market trades: pay, tax, gifts and option exercises. */
async function otherInsiderLines(q: Query, limit: number): Promise<Trade[]> {
  const who = await curatedFilers();
  const ids = [...who].filter(([, i]) => i.kind === "insider" && (!q.investor || i.id === q.investor)).map(([id]) => id);
  if (!ids.length) return [];
  const rows = await db.queryApi<Record<string, any>>(
    `SELECT t.filing_id::text || ':' || t.issuer_id::text || ':' || coalesce(t.transaction_code, '') AS id, t.filer_id::text, max(t.role) AS role, i.ticker, i.name AS company,
       upper(coalesce(t.transaction_code, '')) AS code, bool_or(t.is_derivative) AS option, sum(t.shares)::float8 AS shares,
       min(t.transaction_at)::date::text AS traded_from, max(t.transaction_at)::date::text AS traded_to,
       coalesce(d.filed_at, d.parsed_at)::date::text AS filed_on, max(coalesce(d.pdf_url, d.index_url, d.url)) AS url
     FROM insider_transactions t JOIN issuers i ON i.id = t.issuer_id JOIN filings d ON d.id = t.filing_id
     WHERE t.filer_id = ANY($1::uuid[]) AND d.show_on_ticker AND d.parsed_at <= now() AND t.transaction_at <= now()
       AND coalesce(t.transaction_code, '') NOT IN ('P', 'S') AND ($2::text[] IS NULL OR i.ticker = ANY($2::text[]))
       AND ($3::date IS NULL OR coalesce(d.filed_at, d.parsed_at) >= $3::date) AND ($4::date IS NULL OR coalesce(d.filed_at, d.parsed_at) < $4::date + 1)
     GROUP BY t.filing_id, t.issuer_id, t.filer_id, t.transaction_code, i.ticker, i.name, d.filed_at, d.parsed_at
     ORDER BY coalesce(d.filed_at, d.parsed_at) DESC, 1 LIMIT $5`,
    [ids, q.tickers ?? null, q.from ?? null, q.to ?? null, limit],
    15_000,
  );
  const { names } = await getBook();
  return rows.map((r) => {
    const investor = who.get(r.filer_id)!;
    const company = names.get(r.ticker) ?? r.company;
    const [action, words] = OTHER[r.code] ?? ["other", "reported a change in"];
    return {
      id: r.id, investor, role: r.role, ticker: r.ticker, company, action, form: "Form 4", option: r.option, amountLow: null, amountHigh: null,
      shares: r.shares > 0 ? r.shares : null, tradedFrom: r.traded_from, tradedTo: r.traded_to, filedOn: r.filed_on, sourceUrl: readableSource(r.url),
      headline: `${investor.name} ${words} ${company} (${r.ticker})`, amountText: null,
    };
  });
}

/** Stocks each fund held one quarter and not the next, for the quarters we show. */
async function exits(q: Query): Promise<Trade[]> {
  if (q.kind && q.kind !== "institution") return [];
  if (q.investor && investorsById.get(q.investor)?.kind !== "institution") return [];
  const { periods } = await getFundCalendar();
  const wanted = periods.filter((day) => (!q.to || day <= q.to) && (!q.from || day >= q.from.slice(0, 4) + "-01-01")).slice(0, 4);
  const out: Trade[] = [];
  for (const period of wanted) {
    const book = await getBook(period === periods[0] ? null : period);
    for (const p of book.positions) {
      if (p.change !== "exited" || p.basis !== "13F" || !p.filedOn) continue;
      if ((q.investor && p.investor !== q.investor) || (q.tickers && !q.tickers.includes(p.ticker))) continue;
      if ((q.from && p.filedOn < q.from) || (q.to && p.filedOn > q.to)) continue;
      const investor = investorsById.get(p.investor)!;
      const company = book.names.get(p.ticker) ?? p.ticker;
      out.push({
        id: `exit:${p.investor}:${p.ticker}:${p.asOf}`, investor, role: null, ticker: p.ticker, company, action: "exited", form: "13F", option: false,
        amountLow: p.value, amountHigh: p.value, shares: p.shares, tradedFrom: null, tradedTo: p.asOf, filedOn: p.filedOn, sourceUrl: p.sourceUrl,
        headline: `${investor.name} no longer lists ${company} (${p.ticker})`, amountText: p.value ? `was ${shortUsd(p.value)}` : null,
      });
    }
  }
  return [...new Map(out.map((t) => [t.id, t])).values()];
}

const MAX_OFFSET = 2_000;

export async function listActivity(q: Query) {
  const limit = Math.min(100, Math.max(1, q.limit ?? 50));
  const offset = Math.min(MAX_OFFSET, Math.max(0, q.offset ?? 0));
  const need = offset + limit + 1;
  const wanted = q.type && Object.hasOwn(TYPES, q.type) ? TYPES[q.type]! : null;
  const has = (actions: string[]) => !wanted || actions.some((a) => wanted.includes(a));
  const trades = ["buy", "sell", "new_position", "increased", "reduced"];
  const kind = q.investor ? investorsById.get(q.investor)?.kind : q.kind;
  const lists = await Promise.all([
    has(trades)
      ? listFilings({
          ...(q.investor ? { investorId: q.investor } : {}), ...(q.kind ? { kind: q.kind } : {}), ...(q.tickers ? { tickers: q.tickers } : {}),
          ...(wanted ? { actions: wanted as PublicFiling["action"][] } : {}), ...(q.from ? { filedFrom: q.from } : {}), ...(q.to ? { filedTo: q.to } : {}),
          limit: need, delayHours: 0,
        }).then((rows) => rows.map(forPage) as Trade[])
      : [],
    has(TYPES.other!) && (!kind || kind === "insider") ? otherInsiderLines(q, need) : [],
    has(["exited"]) ? exits(q) : [],
  ]);
  const all = lists.flat().sort((a, b) => b.filedOn.localeCompare(a.filedOn) || (b.amountLow ?? 0) - (a.amountLow ?? 0) || a.id.localeCompare(b.id));
  const items = all.slice(offset, offset + limit);
  return { items, offset, nextOffset: all.length > offset + limit && offset + limit <= MAX_OFFSET ? offset + limit : null };
}
