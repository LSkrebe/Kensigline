import { useSyncExternalStore } from 'react'
import { isCompanyExploreTicker, isInvestorExploreSlug } from '../retiredProductPaths.js'
import { lookupWatchlistPerson } from '../exploreWatchlistCatalog.js'

export const TABS = [
  { id: 'discover', label: 'Discover', path: '/explore' },
  { id: 'overlap', label: 'Overlap', path: '/explore/overlap' },
  { id: 'investors', label: 'Investors', path: '/explore/investors' },
  { id: 'companies', label: 'Companies', path: '/explore/companies' },
  { id: 'activity', label: 'Activity', path: '/explore/activity' },
]

/** Which screen an address opens. `tab` is the one to mark in the navigation. */
export function parseRoute(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/settings') return { page: 'settings', tab: null }
  const tab = TABS.find((t) => t.path === path)
  if (tab) return { page: tab.id, tab: tab.id }
  const segment = decodeURIComponent(path.match(/^\/explore\/([^/]+)$/)?.[1] ?? '').toLowerCase()
  if (isInvestorExploreSlug(segment)) return { page: 'investor', tab: 'investors', id: lookupWatchlistPerson(segment).slug }
  if (isCompanyExploreTicker(segment)) return { page: 'company', tab: 'companies', ticker: segment.toUpperCase().replace(/-/g, '.') }
  return { page: 'discover', tab: 'discover' }
}

const listen = (onChange) => {
  window.addEventListener('popstate', onChange)
  return () => window.removeEventListener('popstate', onChange)
}
const address = () => window.location.pathname + window.location.search

export function useAddress() {
  const now = useSyncExternalStore(listen, address)
  const at = now.indexOf('?')
  return { pathname: at < 0 ? now : now.slice(0, at), search: at < 0 ? '' : now.slice(at) }
}

export function go(to, { replace = false } = {}) {
  if (to === address()) return
  window.history[replace ? 'replaceState' : 'pushState'](null, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

/** The filters live in the address, so a view can be shared, reloaded and reached with the back button. */
export function useQuery() {
  const { pathname, search } = useAddress()
  const params = new URLSearchParams(search)
  const set = (patch, options) => {
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(patch)) {
      if (value == null || value === '') next.delete(key)
      else next.set(key, value)
    }
    const text = next.toString().replace(/%2C/g, ',')
    go(pathname + (text ? `?${text}` : ''), options)
  }
  return [params, set]
}

export const investorPath = (id) => `/explore/${id}`
export const companyPath = (ticker) => `/explore/${encodeURIComponent(ticker.toLowerCase().replace(/\./g, '-'))}`

/** One investor's stake in one company opens beside whatever page is showing. */
export const stakeKey = (investor, ticker) => `${investor}.${ticker}`
export function readStake(params) {
  const raw = params.get('stake') ?? ''
  const at = raw.indexOf('.')
  return at > 0 ? { investor: raw.slice(0, at), ticker: raw.slice(at + 1) } : null
}
export function openStake(investor, ticker) {
  const next = new URLSearchParams(window.location.search)
  next.set('stake', stakeKey(investor, ticker))
  go(`${window.location.pathname}?${next.toString().replace(/%2C/g, ',')}`)
}
