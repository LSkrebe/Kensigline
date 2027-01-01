/**
 * Which paths are plain HTML pages, which belong to the React app, and which moved.
 * Used by the Cloudflare worker, the Vite dev server and in-app links. Keep it free of heavy imports.
 */

export function cleanPath(pathname) {
  return String(pathname || '/').replace(/\/+$/, '') || '/'
}

const TICKER = /^[A-Za-z][A-Za-z0-9.-]{0,9}$/
const SLUG = /^[a-z0-9-]{1,80}$/

const INDEX_PAGES = new Set([
  '/investors',
  '/stocks',
  '/research',
  '/scoreboard',
  '/filing-delays',
  '/portfolio-check',
  '/learn',
  '/compare',
  '/answers',
  '/methodology',
  '/about',
  '/pricing',
  '/overlap',
  '/confirm-email',
  '/unsubscribe',
])

/** @returns {{ page: string, id?: string } | null} */
export function matchPublicPage(pathname) {
  const path = cleanPath(pathname)
  if (path === '/') return { page: 'home' }
  if (INDEX_PAGES.has(path)) return { page: path.slice(1) }
  const parts = path.split('/')
  if (parts.length !== 3) return null
  const [, section, id] = parts
  if (section === 'stock' && TICKER.test(id)) return { page: 'stock', id: id.toUpperCase() }
  if (section === 'research' && /^\d{4}-\d{2}-\d{2}$/.test(id)) return { page: 'research-day', id }
  if (section === 'investor' && SLUG.test(id)) return { page: 'investor', id }
  if (section === 'track' && SLUG.test(id)) return { page: 'track', id }
  if (section === 'learn' && SLUG.test(id)) return { page: 'lesson', id }
  if (section === 'compare' && SLUG.test(id)) return { page: 'comparison', id }
  if (section === 'answers' && SLUG.test(id)) return { page: 'answer', id }
  return null
}

/** Old public URLs keep working, and tickers have one spelling. */
export function publicRedirect(pathname) {
  const path = cleanPath(pathname)
  const old = path.match(/^\/(?:companies|research\/ticker)\/([^/]+)$/i)
  if (old && TICKER.test(old[1])) return `/stock/${old[1].toUpperCase()}`
  const stock = path.match(/^\/stock\/([^/]+)$/)
  if (stock && TICKER.test(stock[1]) && stock[1] !== stock[1].toUpperCase()) return `/stock/${stock[1].toUpperCase()}`
  if (path !== String(pathname) && matchPublicPage(path)) return path
  return null
}

/** Paths that load the React app. Anything else that is not a file is a real 404. */
export function isAppPath(pathname) {
  const path = cleanPath(pathname)
  return (
    ['/', '/sign-in', '/settings', '/subscribe', '/join', '/waitlist', '/set-password', '/welcome', '/explore'].includes(path) ||
    path.startsWith('/explore/')
  )
}
