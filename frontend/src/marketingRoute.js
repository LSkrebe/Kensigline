import { useEffect, useState } from 'react'
import { matchPublicPage } from './public-pages/routes.js'

export function normalizeMarketingPath(pathname = '/') {
  const raw = String(pathname || '/').replace(/\/$/, '')
  return raw || '/'
}

export function readMarketingPath() {
  if (typeof window === 'undefined') return '/'
  return normalizeMarketingPath(window.location.pathname)
}

/** The current path, without react-router. */
export function useMarketingPath() {
  const [path, setPath] = useState(readMarketingPath)

  useEffect(() => {
    const onPop = () => setPath(readMarketingPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return path
}

export function navigateMarketing(path) {
  if (typeof window === 'undefined') return
  const next = path.startsWith('/') ? path : `/${path}`
  const url = new URL(next, window.location.origin)
  // The homepage, investor, stock and similar pages are plain HTML from the server, not part of this app.
  if (matchPublicPage(url.pathname)) {
    window.location.assign(url.href)
    return
  }
  const samePath = normalizeMarketingPath(window.location.pathname) === normalizeMarketingPath(url.pathname)
  const sameHash = window.location.hash === url.hash
  if (samePath && sameHash) return
  window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
