/** Who to ask the official sources about, taken from the one catalog. */
import { EXPLORE_WATCHLIST_CATALOG, type ExploreWatchlistCatalogEntry } from "./watchlist-catalog.js";

/** Form types to look for, and the queue each belongs to. */
export const SEC_FORMS = {
  insiders: [
    { forms: ["4", "4/A"], sourceType: "sec_form4" },
    { forms: ["3", "3/A"], sourceType: "sec_form3" },
    { forms: ["5", "5/A"], sourceType: "sec_form5" },
  ],
  institutions: [{ forms: ["13F-HR", "13F-HR/A"], sourceType: "sec_13f" }],
} as const;

export const entriesOf = (mode: ExploreWatchlistCatalogEntry["mode"]) => EXPLORE_WATCHLIST_CATALOG.filter((e) => e.mode === mode);

/** The family name to search by. "Debbie Wasserman Schultz" is filed under "Wasserman Schultz", and a search for its last word finds it too. */
export const searchName = (entry: ExploreWatchlistCatalogEntry) => entry.name.trim().split(/\s+/).at(-1)!;
