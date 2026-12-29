/**
 * Works out when a person owned a stock from what they filed. A stock counts towards someone's return only
 * while filings show they owned it: a sale of everything ends it, and a stock they only sold never starts.
 */

export type OwnershipRow = {
  kind: string;
  filer_id: string;
  ticker: string;
  /** Trade day, or quarter end for funds. */
  day: string;
  /** Day the report was filed, when the report says. */
  filed: string | null;
  /** true: they owned it after this day's trades. false: they sold everything. */
  owns: boolean;
};

/** Owned from `first_day` until `last_day`, or still owned when there is no `last_day`. */
export type Holding = { kind: string; filer_id: string; ticker: string; first_day: string; last_day?: string };

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const addDay = (day: string) => addDays(day, 1);

/** A quarter end is reported again at most one quarter and 45 days later. After that, we no longer know. */
const FUND_PROOF_DAYS = 92 + 45;

/**
 * Each 13F lists everything the fund held at quarter end, so a stock missing from the next one was sold.
 * A filing with under half the usual lines is an amendment or a partial read, and proves nothing.
 * If the next filing never reached us, ownership stops counting when it was due.
 */
export function withFundExits(rows: OwnershipRow[]): OwnershipRow[] {
  const byFund = new Map<string, Map<string, OwnershipRow[]>>();
  for (const row of rows) {
    if (row.kind !== "institutions") continue;
    const quarters = byFund.get(row.filer_id) ?? new Map<string, OwnershipRow[]>();
    const lines = quarters.get(row.day) ?? [];
    lines.push(row);
    quarters.set(row.day, lines);
    byFund.set(row.filer_id, quarters);
  }
  const exits: OwnershipRow[] = [];
  for (const quarters of byFund.values()) {
    let held: OwnershipRow[] = [];
    let provenUntil = "";
    const lapse = () => held.forEach((r) => exits.push({ ...r, day: provenUntil, filed: provenUntil, owns: false }));
    for (const [day, now] of [...quarters].sort(([a], [b]) => a.localeCompare(b))) {
      if (now.length * 2 < held.length) continue;
      if (held.length && day > provenUntil) {
        lapse();
        held = [];
      }
      const tickers = new Set(now.map((r) => r.ticker));
      const filed = now.map((r) => r.filed).find(Boolean) ?? null;
      for (const r of held) if (!tickers.has(r.ticker)) exits.push({ ...r, day, filed, owns: false });
      held = now;
      provenUntil = addDays(day, FUND_PROOF_DAYS);
    }
    lapse();
  }
  return rows.concat(exits);
}

export type InsiderLine = Omit<OwnershipRow, "kind" | "owns"> & {
  /** Direct, or which trust or company holds the shares. */
  account: string;
  bought: boolean;
  /** Shares left in that account after the trade, when the form says. */
  shares_left: number | null;
};

/**
 * Executives often hold through several trusts. One trust reaching zero does not mean they are out, so each
 * account keeps its own balance. A sale with no balance on the form is read as "still holds the rest".
 * Lines must arrive in filing order.
 */
export function insiderOwnership(lines: InsiderLine[]): OwnershipRow[] {
  const accounts = new Map<string, Map<string, number>>();
  const out = new Map<string, OwnershipRow>();
  for (const line of [...lines].sort((a, b) => a.day.localeCompare(b.day))) {
    const key = `${line.filer_id}:${line.ticker}`;
    const balances = accounts.get(key) ?? new Map<string, number>();
    balances.set(line.account, line.bought ? Math.max(1, line.shares_left ?? 1) : (line.shares_left ?? 1));
    accounts.set(key, balances);
    const seen = out.get(`${key}:${line.day}`);
    out.set(`${key}:${line.day}`, {
      kind: "insiders",
      filer_id: line.filer_id,
      ticker: line.ticker,
      day: line.day,
      filed: [seen?.filed, line.filed].filter((d): d is string => Boolean(d)).sort()[0] ?? null,
      owns: [...balances.values()].some((n) => n > 0),
    });
  }
  return [...out.values()];
}

/**
 * basis "traded" follows the person. basis "filed" follows a reader who acts at the first close after the
 * filing day, which is the best anyone outside could have done.
 */
export function holdingsFrom(rows: OwnershipRow[], basis: "traded" | "filed" = "traded"): Holding[] {
  const days = new Map<string, Map<string, boolean>>();
  const meta = new Map<string, OwnershipRow>();
  for (const row of rows) {
    const day = basis === "traded" ? row.day : row.filed && row.filed >= row.day ? addDay(row.filed) : null;
    if (!day) continue;
    const key = `${row.kind}:${row.filer_id}:${row.ticker}`;
    meta.set(key, row);
    const own = days.get(key) ?? new Map<string, boolean>();
    // Two accounts can move on one day. If either still holds the stock, the person does.
    own.set(day, (own.get(day) ?? false) || row.owns);
    days.set(key, own);
  }
  const out: Holding[] = [];
  for (const [key, own] of days) {
    const { kind, filer_id, ticker } = meta.get(key)!;
    let open: string | null = null;
    for (const [day, owns] of [...own].sort(([a], [b]) => a.localeCompare(b))) {
      if (owns) open ??= day;
      else if (open) {
        out.push({ kind, filer_id, ticker, first_day: open, last_day: day });
        open = null;
      }
    }
    if (open) out.push({ kind, filer_id, ticker, first_day: open });
  }
  return out;
}
