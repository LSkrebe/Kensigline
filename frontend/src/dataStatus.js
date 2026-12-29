import { EXPLORE_WATCHLIST_CATALOG } from './exploreWatchlistCatalog.js'

/** Sources we cannot read right now. Remove an entry once its filings arrive again. */
const GAPS = {
  executive: { source: 'White House', since: 'August 13, 2026' },
  senate: { source: 'Senate', since: 'October 1, 2026' },
}

/** One line for any place that promises fresh filings. Empty when every source works. */
export const GAP_NOTE = Object.keys(GAPS).length
  ? `Not arriving right now: ${Object.values(GAPS)
      .map((g) => `${g.source} filings since ${g.since}`)
      .join(', and ')}.`
  : ''

/** What to tell people about this investor, or null when their filings arrive normally. */
export function investorGap(slug) {
  const person = EXPLORE_WATCHLIST_CATALOG.find((p) => p.slug === slug)
  const gap = person ? GAPS[person.chamber] : null
  return gap
    ? `We have not received ${gap.source} filings since ${gap.since}. ${person.name} may have reported newer trades that are not shown here.`
    : null
}

export const GAP_NAMES = EXPLORE_WATCHLIST_CATALOG.filter((p) => GAPS[p.chamber]).map((p) => p.name)

/** The weekly email waits for the postal address that the law requires in it. Set to true once the server has one. */
const WEEKLY_EMAIL_LIVE = false
export const WEEKLY_NOTE = WEEKLY_EMAIL_LIVE
  ? 'Once a week. One click to leave.'
  : 'The weekly email has not started yet. Join now and you get the first one. One click to leave.'
export const CONFIRMED_NOTE = WEEKLY_EMAIL_LIVE
  ? 'Your first email arrives within a week.'
  : 'You are on the list for the first weekly email. We have not set a start date yet.'
