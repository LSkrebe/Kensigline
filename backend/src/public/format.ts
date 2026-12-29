import type { PublicFiling } from "./filings.js";

export type FilingText = Omit<PublicFiling, "storedAt">;

export const ACTION_WORDS: Record<PublicFiling["action"], string> = {
  buy: "bought",
  sell: "sold",
  new_position: "opened a position in",
  increased: "added to",
  reduced: "reduced",
};

export function filingHeadline(f: FilingText): string {
  return `${f.investor.name} ${ACTION_WORDS[f.action]} ${f.option ? "options on " : ""}${f.company} (${f.ticker})`;
}

export function shortUsd(n: number): string {
  const units: [number, string][] = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
  for (const [size, unit] of units) {
    if (n >= size) return `$${(n / size).toFixed(n / size >= 100 ? 0 : 1).replace(/\.0$/, "")}${unit}`;
  }
  return `$${Math.round(n)}`;
}

/** 13F amounts are the value of the whole holding, not the size of the trade, and must say so. */
export function filingAmount(f: FilingText): string | null {
  if (f.amountLow == null) return null;
  // Disclosure ranges start at $1,001, $15,001 and so on.
  if (f.form === "PTR") {
    const low = shortUsd(f.amountLow - (f.amountLow % 1000 === 1 ? 1 : 0));
    return f.amountHigh == null ? `over ${low}` : f.amountHigh === f.amountLow ? low : `${low} to ${shortUsd(f.amountHigh)}`;
  }
  return f.form === "13F" ? `${shortUsd(f.amountLow)} held` : shortUsd(f.amountLow);
}

export function longDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function filingDates(f: FilingText): string {
  if (f.form === "13F") return `Held at ${f.tradedTo ? longDate(f.tradedTo) : "quarter end"}, filed ${longDate(f.filedOn)}`;
  return `${f.tradedTo ? `Traded ${longDate(f.tradedTo)}, ` : ""}filed ${longDate(f.filedOn)}`;
}

/** Wording for a filing is decided here, so pages, emails and cards always agree. */
export function forPage({ storedAt: _storedAt, ...f }: PublicFiling) {
  return { ...f, headline: filingHeadline(f), amountText: filingAmount(f) };
}
