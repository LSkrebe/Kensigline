/** Figures only we can publish: how the tracked investors did against the market, and how late filings are. */
import { db } from "../core/db.js";
import { getCohortPerformance } from "../performance/cohort.js";
import { curatedFilers, publicInvestor, type InvestorKind, type PublicInvestor } from "./filings.js";

const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

type Person = {
  investor: PublicInvestor;
  stocks: number;
  /** Their stocks, and the S&P 500 on the same days. */
  traded: number;
  index: number;
  /** The same two figures for someone who acted after each filing. */
  filed: number | null;
  filedIndex: number | null;
};

const against = (pairs: [own: number, index: number][]) => ({
  average: average(pairs.map(([own]) => own)),
  index: average(pairs.map(([, index]) => index)),
  beat: pairs.filter(([own, index]) => own > index).length,
  people: pairs.length,
});

/** One year against the S&P 500, for the person and for someone who only acted after each filing. */
export async function scoreboardPage() {
  const board = (await getCohortPerformance())?.scoreboard;
  if (!board) return null;
  const people: Person[] = board.people.flatMap((p: any) => {
    const investor = publicInvestor(p.slug);
    const { stocks, traded, index, filed, filedIndex } = p;
    return investor && index != null ? [{ investor, stocks, traded, index, filed, filedIndex }] : [];
  });
  if (people.length < 5) return null;
  people.sort((a, b) => b.traded - b.index - (a.traded - a.index));
  // Compared on the same people, or a missing filing date would look like a difference in returns.
  const both = people.filter((p) => p.filed != null && p.filedIndex != null);
  return {
    ok: true,
    start: board.start as string,
    end: board.end as string,
    spy: board.spy as number,
    traded: against(people.map((p) => [p.traded, p.index])),
    follower:
      both.length < 5
        ? null
        : { ...against(both.map((p) => [p.filed!, p.filedIndex!])), tradedAverage: average(both.map((p) => p.traded)) },
    people,
  };
}

type WaitRow = { filer_id: string; days: number; trades: number };

/** Longest wait we accept as real. Beyond this the date on the form is usually a typing mistake. */
const MAX_WAIT_DAYS = 365;
const CONGRESS_LIMIT_DAYS = 45;

/** Days from trade to filing over the last year. A fund's wait runs from the end of the quarter. */
export async function waitsPage() {
  const filers = await curatedFilers();
  const tables: Record<InvestorKind, string> = {
    politician: `politician_transactions t WHERE t.transaction_type ~* '^(p|b|s)'`,
    insider: `insider_transactions t WHERE t.transaction_code IN ('P','S') AND NOT t.is_derivative`,
    institution: `institution_transactions t WHERE t.data_quality_version >= 1`,
  };
  const waits: { investor: PublicInvestor; days: number; trades: number }[] = [];
  for (const kind of Object.keys(tables) as InvestorKind[]) {
    const ids = [...filers].filter(([, i]) => i.kind === kind).map(([id]) => id);
    const rows = await db.queryApi<WaitRow>(
      // One 13F lists thousands of stocks but is a single wait.
      `SELECT x.filer_id::text, (d.filed_at::date - x.day) AS days, ${kind === "institution" ? "1" : "x.trades"} AS trades
       FROM (SELECT t.filing_id, t.filer_id, t.transaction_at::date AS day, count(*)::int AS trades FROM ${tables[kind]}
             AND t.filer_id = ANY($1::uuid[]) GROUP BY 1, 2, 3) x
       JOIN filings d ON d.id = x.filing_id
       WHERE d.filed_at >= now() - interval '1 year' AND d.filed_at::date - x.day BETWEEN 0 AND $2::int`,
      [ids, MAX_WAIT_DAYS],
      15_000,
    );
    for (const r of rows) waits.push({ investor: filers.get(r.filer_id)!, days: Number(r.days), trades: Number(r.trades) });
  }
  const perTrade = (list: typeof waits) => list.flatMap((w) => Array<number>(w.trades).fill(w.days));
  const groups = (Object.keys(tables) as InvestorKind[]).flatMap((kind) => {
    const days = perTrade(waits.filter((w) => w.investor.kind === kind));
    return days.length ? [{ kind, trades: days.length, median: median(days), longest: Math.max(...days.slice(0, 50_000)) }] : [];
  });
  const congress = perTrade(waits.filter((w) => w.investor.kind === "politician"));
  const people = new Map<string, typeof waits>();
  for (const w of waits) if (w.investor.kind === "politician") people.set(w.investor.id, [...(people.get(w.investor.id) ?? []), w]);
  if (!groups.length) return null;
  return {
    ok: true,
    groups,
    overLimit: congress.length ? { days: CONGRESS_LIMIT_DAYS, trades: congress.filter((d) => d > CONGRESS_LIMIT_DAYS).length, of: congress.length } : null,
    // A person with a couple of trades has no "usual" wait.
    politicians: [...people.values()]
      .map((list) => ({ investor: list[0]!.investor, trades: perTrade(list).length, median: median(perTrade(list)) }))
      .filter((p) => p.trades >= 5)
      .sort((a, b) => b.median - a.median || a.investor.name.localeCompare(b.investor.name)),
  };
}
