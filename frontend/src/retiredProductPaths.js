import { EXPLORE_WATCHLIST_CATALOG, watchlistPersonSlugs } from './exploreWatchlistCatalog.js'

function cleanPath(pathname) {
  const raw = String(pathname || '/').split('?')[0].replace(/\/$/, '')
  return raw || '/'
}

function segmentOf(value) {
  try {
    return decodeURIComponent(String(value ?? '')).trim().toLowerCase()
  } catch {
    return String(value ?? '').trim().toLowerCase()
  }
}

function isKnownInvestorSlug(segment) {
  return EXPLORE_WATCHLIST_CATALOG.some((person) => watchlistPersonSlugs(person).includes(segment))
}

export function isInvestorExploreSlug(segment) {
  const slug = segmentOf(segment)
  if (!slug) return false
  return isKnownInvestorSlug(slug)
}

/** The tabs, and older addresses that lead to the first one. None of them is a stock symbol. */
const RESERVED = new Set(['overlap', 'investors', 'companies', 'activity', 'events', 'watchlist', 'actors', 'settings'])

/**
 * Company dossier segments: ticker-like paths that are not curated investor slugs.
 * Examples: /explore/nvda, /explore/brk.b, /explore/brk-b
 */
export function isCompanyExploreTicker(segment) {
  const ticker = segmentOf(segment)
  if (!ticker) return false
  if (isInvestorExploreSlug(ticker)) return false
  if (RESERVED.has(ticker)) return false
  return /^[a-z][a-z0-9.-]{0,9}$/i.test(ticker)
}

/**
 * Removed product URLs. They are not pages and must not bounce to Explore.
 * Live routes: /explore and its four tabs, /explore/:investor, /explore/:ticker, /settings.
 * /explore/events and /explore/watchlist open the first tab, because old emails link there.
 */
export function isRetiredProductPath(pathname = '/') {
  const path = cleanPath(pathname)
  if (path === '/macro' || path.startsWith('/macro/')) return true
  if (path === '/people' || path.startsWith('/people/')) return true
  if (path === '/activity' || path.startsWith('/activity/')) return true
  if (/^\/explore\/(overlap|companies|investors|activity)\/./.test(path)) return true
  if (path === '/explore/actors' || path.startsWith('/explore/actors/')) return true
  const one = path.match(/^\/explore\/([^/]+)$/i)
  if (!one) return false
  const segment = segmentOf(one[1])
  if (!segment || RESERVED.has(segment)) return false
  if (isInvestorExploreSlug(segment) || isCompanyExploreTicker(segment)) return false
  return true
}
