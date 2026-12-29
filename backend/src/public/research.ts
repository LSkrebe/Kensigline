/** One page per filing day. Days are filing days: when the record became public, not when the trade happened. */
import { listFilings, type PublicFiling } from "./filings.js";
import { cachedPublic } from "./cache.js";
import { filingHeadline, forPage } from "./format.js";

const LOOKBACK_DAYS = 90;
function daysOf(filings: PublicFiling[]) {
  const days = new Map<string, PublicFiling[]>();
  for (const f of filings) days.set(f.filedOn, [...(days.get(f.filedOn) ?? []), f]);
  return [...days].sort((a, b) => b[0].localeCompare(a[0]));
}

const recentFilings = () =>
  cachedPublic("research", () => listFilings({ limit: 3_000, filedWithinDays: LOOKBACK_DAYS }));

export async function buildPublicResearchIndex() {
  const days = daysOf(await recentFilings());
  return {
    ok: true,
    days: days.slice(0, 60).map(([day, filings]) => ({
      day,
      headline: filingHeadline(filings[0]!),
      filings: filings.length,
      investors: new Set(filings.map((f) => f.investor.id)).size,
    })),
  };
}

export async function buildPublicResearchEvent(dayKey: string) {
  const day = String(dayKey ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false as const, error: "invalid_day" };
  const days = daysOf(await recentFilings());
  const index = days.findIndex(([d]) => d === day);
  if (index < 0) return { ok: false as const, error: "not_found" };
  const filings = days[index]![1];
  return {
    ok: true as const,
    day,
    headline: filingHeadline(filings[0]!),
    total: filings.length,
    filings: filings.slice(0, 25).map(forPage),
    newer: days[index - 1]?.[0] ?? null,
    older: days[index + 1]?.[0] ?? null,
  };
}
