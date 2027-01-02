/**
 * Senate stock reports (STOCK Act).
 *
 * The Senate's own site (efdsearch.senate.gov) refuses servers like ours, so we do not ask it. Several people collect the
 * same public reports and publish them as open data. We read three of those copies and use a report only when at least two
 * of them say exactly the same thing, so a mistake or a bad edit in one copy never reaches the site.
 * Every report keeps the link to the original on the Senate's site.
 */

export type SenatePtrTransaction = {
  owner: string | null;
  asset_name: string | null;
  ticker: string | null;
  asset_type: string | null;
  transaction_type: string | null;
  transaction_date: string | null;
  notification_date: string | null;
  amount_range: string | null;
  description: string | null;
};

export type SenateReport = { id: string; url: string; name: string; filedAt: string; transactions: SenatePtrTransaction[] };
export type SenateCopy = { updatedAt: Date | null; reports: Map<string, SenateReport> };

const GITHUB = "https://raw.githubusercontent.com";
const NEEDED = 2;
const STALE_MS = 3 * 86_400_000;

/** Accepts 2026-12-30 and 12/30/2026, and nothing that is not a real day. */
function isoDay(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const day = us ? `${us[3]}-${us[1]!.padStart(2, "0")}-${us[2]!.padStart(2, "0")}` : s;
  const time = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day ? day : null;
}

const text = (raw: unknown) => {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim();
  return s && s !== "--" ? s : null;
};

const SIDES: [RegExp, string][] = [
  [/purchase/i, "P"],
  [/sale/i, "S"],
  [/exchange/i, "E"],
];

type RawLine = { date: unknown; owner: unknown; ticker: unknown; asset: unknown; kind: unknown; label: unknown; range: string | null };

function toTransaction(line: RawLine, filedAt: string): SenatePtrTransaction {
  const label = text(line.label);
  const kind = text(line.kind);
  const ticker = text(line.ticker)?.toUpperCase() ?? null;
  return {
    owner: text(line.owner),
    asset_name: text(line.asset),
    ticker: ticker && /^[A-Z]{1,6}(?:[.-][A-Z]{1,2})?$/.test(ticker) ? ticker : null,
    // Only listed stock and its options count. "Non-Public Stock" must not become one.
    asset_type: kind && /^stock$/i.test(kind) ? "ST" : kind && /^(stock )?option$/i.test(kind) ? "OP" : kind,
    transaction_type: SIDES.find(([re]) => re.test(label ?? ""))?.[1] ?? null,
    transaction_date: isoDay(line.date),
    notification_date: filedAt,
    amount_range: line.range,
    description: label,
  };
}

function toReport(url: unknown, name: string, filed: unknown, lines: RawLine[]): SenateReport | null {
  const id = String(url ?? "").match(/\/ptr\/([0-9a-f-]{36})/i)?.[1]?.toLowerCase();
  const filedAt = isoDay(filed);
  if (!id || !filedAt || !name.trim()) return null;
  return {
    id,
    url: `https://efdsearch.senate.gov/search/view/ptr/${id}/`,
    name: name.replace(/\s+/g, " ").trim(),
    filedAt,
    transactions: lines.map((l) => toTransaction(l, filedAt)),
  };
}

const list = (v: any): any[] => (Array.isArray(v) ? v : []);
const byId = (reports: (SenateReport | null)[]) => new Map(reports.filter((r) => r != null).map((r) => [r.id, r]));
const dateOf = (raw: unknown) => {
  const d = new Date(String(raw ?? ""));
  return Number.isNaN(d.getTime()) ? null : d;
};
const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;

/** One object per report, with the amounts as printed. */
export const readKasper = (filings: any, status: any): SenateCopy => ({
  updatedAt: dateOf(status?.last_success),
  reports: byId(
    list(filings?.filings ?? filings).map((f) =>
      toReport(f.url, `${f.first ?? ""} ${f.last ?? ""}`, f.filed, list(f.transactions).map((t) => ({ date: t.date, owner: t.owner, ticker: t.ticker, asset: t.asset, kind: t.asset_type, label: t.type, range: text(t.amount) }))),
    ),
  ),
});

/** One object per report, with the amounts as numbers. */
export const readMatr = (data: any): SenateCopy => ({
  updatedAt: dateOf(data?.updated),
  reports: byId(
    list(data?.reports).map((f) =>
      toReport(f.url, String(f.name ?? ""), f.filed, list(f.trades).map((t) => ({ date: t.date, owner: t.owner, ticker: t.ticker, asset: t.asset, kind: t.asset_type, label: t.type, range: t.lo == null ? null : t.hi == null ? `Over ${dollars(t.lo)}` : `${dollars(t.lo)} - ${dollars(t.hi)}` }))),
    ),
  ),
});

/** One row per trade. The name is written "Blumenthal, Richard". */
export function readCapitolWatch(rows: any, metadata: any): SenateCopy {
  const groups = new Map<string, any[]>();
  for (const row of list(rows)) groups.set(row.ptr_link, [...(groups.get(row.ptr_link) ?? []), row]);
  return {
    updatedAt: dateOf(metadata?.updated_utc),
    reports: byId(
      [...groups].map(([url, lines]) =>
        toReport(url, String(lines[0].senator ?? "").split(",").reverse().join(" "), lines[0].disclosure_date, lines.map((t) => ({ date: t.transaction_date, owner: t.owner, ticker: t.ticker, asset: t.asset_description, kind: t.asset_type, label: t.type, range: text(t.amount) }))),
      ),
    ),
  };
}

/** What a report says, in a form that two copies can be compared by. */
function fingerprint(report: SenateReport): string {
  const low = (range: string | null) => range?.match(/[\d,]+/)?.[0].replace(/,/g, "") ?? "";
  return [
    report.filedAt,
    ...report.transactions
      .map((t) => [t.transaction_date, t.transaction_type, t.ticker, t.asset_type, low(t.amount_range), t.owner].join("|"))
      .sort(),
  ].join("\n");
}

/** The reports that at least two copies agree on. Scanned paper reports have no lines and are left out. */
export function agreedReports(copies: SenateCopy[]): { reports: SenateReport[]; disputed: string[] } {
  const reports: SenateReport[] = [];
  const disputed: string[] = [];
  for (const id of new Set(copies.flatMap((c) => [...c.reports.keys()]))) {
    const versions = new Map<string, SenateReport[]>();
    for (const report of copies.flatMap((c) => c.reports.get(id) ?? [])) {
      if (!report.transactions.length) continue;
      const key = fingerprint(report);
      versions.set(key, [...(versions.get(key) ?? []), report]);
    }
    const agreed = [...versions.values()].find((v) => v.length >= NEEDED);
    if (agreed) reports.push(agreed[0]!);
    else if (versions.size > 1) disputed.push(id);
  }
  return { reports, disputed };
}

async function getJson(path: string): Promise<any> {
  const r = await fetch(`${GITHUB}/${path}`, { headers: { "user-agent": "filings-reader/1.0" }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`senate_copy_failed_${r.status} ${path}`);
  return r.json();
}

const COPIES: (() => Promise<SenateCopy>)[] = [
  async () => readKasper(...((await Promise.all(["KasperSK-DK/senate-ptr-data/main/data/filings.json", "KasperSK-DK/senate-ptr-data/main/data/status.json"].map(getJson))) as [any, any])),
  async () => readCapitolWatch(...((await Promise.all(["IcarusxFell/capitol-watch-data/main/data/senate_transactions.json", "IcarusxFell/capitol-watch-data/main/data/metadata.json"].map(getJson))) as [any, any])),
  async () => readMatr(await getJson("matr-co/senate-ptr/main/senate_ptrs.json")),
];

export type SenateReports = { reports: SenateReport[]; disputed: string[]; copiesRead: number; upToDate: boolean };
let cached: { at: number; result: Promise<SenateReports> } | null = null;

/** Read at most once an hour. `upToDate` is false when fewer than two copies were refreshed in the last three days. */
export function loadSenateReports(now = Date.now()): Promise<SenateReports> {
  if (cached && now - cached.at < 3_600_000) return cached.result;
  const result = (async () => {
    const read = await Promise.allSettled(COPIES.map((load) => load()));
    for (const r of read) if (r.status === "rejected") console.warn("[senate] copy not read", r.reason instanceof Error ? r.reason.message : r.reason);
    // A copy that changed its layout reads as empty. That is a failure, not "no reports".
    const copies = read.flatMap((r) => (r.status === "fulfilled" && r.value.reports.size ? [r.value] : []));
    if (copies.length < NEEDED) throw new Error("senate_too_few_copies");
    const { reports, disputed } = agreedReports(copies);
    const fresh = copies.filter((c) => c.updatedAt && now - c.updatedAt.getTime() < STALE_MS).length;
    return { reports, disputed, copiesRead: copies.length, upToDate: fresh >= NEEDED };
  })();
  cached = { at: now, result };
  result.catch(() => (cached = null));
  return result;
}
