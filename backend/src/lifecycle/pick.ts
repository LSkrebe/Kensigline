import type { PublicFiling } from "../public/filings.js";
import { filingAmount, filingDates, filingHeadline } from "../public/format.js";
import type { EmailItem } from "../email/layout.js";

const DAY = 86_400_000;

/** A 13F amount is the size of a whole holding, so it cannot be ranked against a single trade. */
const tradeSize = (f: PublicFiling) => (f.form === "13F" ? 0 : (f.amountLow ?? 0));

/** What someone asked for comes first, then the largest trades by everyone else. At most two per person. */
export function pickForReader(filings: PublicFiling[], followed: string[], max = 8, tickers: string[] = []): PublicFiling[] {
  const investors = new Set(followed);
  const stocks = new Set(tickers);
  const wanted = (f: PublicFiling) => investors.has(f.investor.id) || stocks.has(f.ticker);
  const perInvestor = new Map<string, number>();
  const take = (f: PublicFiling) => {
    const n = perInvestor.get(f.investor.id) ?? 0;
    if (n >= 2) return false;
    perInvestor.set(f.investor.id, n + 1);
    return true;
  };
  const bySize = [...filings].sort((a, b) => tradeSize(b) - tradeSize(a) || b.filedOn.localeCompare(a.filedOn));
  return [
    ...bySize.filter(wanted).filter(take),
    ...bySize.filter((f) => !wanted(f) && f.form !== "13F").filter(take),
  ].slice(0, max);
}

/** Every large fund reports nearly every large stock, so only a new position is worth an email about a stock. */
export const isStockNews = (f: PublicFiling) => f.form !== "13F" || f.action === "new_position";

/** Old filings also arrive when history is imported. Those must never go out as news. */
export function isNews(f: PublicFiling, now = Date.now()): boolean {
  const age = (day: string | null) => (day ? (now - Date.parse(`${day}T00:00:00Z`)) / DAY : 0);
  // The law allows 45 days for politicians and quarter end plus 45 days for funds.
  return age(f.filedOn) <= 5 && age(f.tradedTo) <= (f.form === "13F" ? 145 : 60);
}

export function filingItem(f: PublicFiling, url: string): EmailItem {
  return { title: filingHeadline(f), detail: [filingAmount(f), filingDates(f)].filter(Boolean).join(" · "), url };
}

/** Monday of the current UTC week, used so each reader gets one email a week. */
export function weekKey(now = new Date()): string {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
