/** Proxy /api/* on mercerline.com → api.mercerline.com (Hetzner). Static assets otherwise. */
import { isRetiredProductPath } from '../src/retiredProductPaths.js'
import { addLatestToHome, renderNotFound, renderPublicPage, renderSitemap } from '../src/public-pages/render.js'
import { cleanPath as cleanUrlPath, isAppPath } from '../src/public-pages/routes.js'

const API_ORIGIN = 'https://api.mercerline.com'

/**
 * Hermes and similar tools often cannot set Authorization headers.
 * Accept ?key= or ?content_api_key= on internal content routes, forward as headers,
 * and strip from the upstream URL so keys are less likely to appear in origin logs.
 */
function prepareInternalContentProxy(url, headers) {
  if (!url.pathname.startsWith('/api/internal/content')) {
    return url.pathname + url.search
  }

  const key = url.searchParams.get('key') ?? url.searchParams.get('content_api_key')
  if (!key) return url.pathname + url.search

  const upstream = new URL(url.pathname + url.search, API_ORIGIN)
  upstream.searchParams.delete('key')
  upstream.searchParams.delete('content_api_key')

  headers.set('Authorization', `Bearer ${key}`)
  headers.set('X-Content-Api-Key', key)

  return upstream.pathname + upstream.search
}

/** Public data for pages. Cloudflare keeps each answer for five minutes, so crawlers do not reach the database. */
async function publicApi(path) {
  const res = await fetch(new URL(path, API_ORIGIN), {
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 300, 404: 60, '500-599': 0 } },
    signal: AbortSignal.timeout(8_000),
  })
  return { status: res.status, data: await res.json().catch(() => null) }
}

const PAGE_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
}

function pageResponse(page, request) {
  const headers = new Headers(PAGE_HEADERS)
  headers.set('cache-control', page.status === 200 ? 'public, max-age=300' : 'no-store')
  if (page.status === 503) headers.set('retry-after', '120')
  if (page.status !== 200) headers.set('x-robots-tag', 'noindex')
  return new Response(request.method === 'HEAD' ? null : page.html, { status: page.status, headers })
}

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (req: Request) => Promise<Response> } }} env
   */
  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/') || url.pathname === '/health' || url.pathname.startsWith('/health/')) {
      const headers = new Headers(request.headers)
      headers.delete('host')
      // Ensure PPP geo reaches api.mercerline.com when the SPA proxies through this worker.
      const cfCountry = request.headers.get('CF-IPCountry') || request.cf?.country
      if (cfCountry) headers.set('CF-IPCountry', String(cfCountry))
      const targetPath = prepareInternalContentProxy(url, headers)
      const target = new URL(targetPath, API_ORIGIN)
      return fetch(
        new Request(target, {
          method: request.method,
          headers,
          body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
          redirect: 'manual',
        }),
      )
    }

    const aliases = {
      '/watchlist': '/explore',
      '/explore/watchlist': '/explore',
      '/account': '/settings',
      '/login': '/sign-in',
      '/signin': '/sign-in',
      '/pricing': '/#pricing',
      // Social referral short links → ?r= (attribution via referralRef.js)
      '/yt': '/?r=yt',
      '/youtube': '/?r=yt',
      '/twt': '/?r=twt',
      '/twitter': '/?r=twt',
      '/x': '/?r=twt',
      '/ig': '/?r=ig',
      '/instagram': '/?r=ig',
    };
    const cleanPath = url.pathname.replace(/\/$/,'') || '/';
    if (isRetiredProductPath(cleanPath)) {
      return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
    }
    if (aliases[cleanPath]) return Response.redirect(new URL(aliases[cleanPath],url.origin),302);
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (url.pathname === '/sitemap.xml') {
        return new Response(await renderSitemap(publicApi), {
          headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        })
      }
      const page = await renderPublicPage(url.pathname, { api: publicApi })
      if (page?.location) return Response.redirect(new URL(page.location + url.search, url.origin), page.status)
      if (page) return pageResponse(page, request)
    }

    const response = await env.ASSETS.fetch(request)
    // The asset server answers unknown addresses with the app and a 200. Those must be real 404s.
    if ((response.headers.get('content-type') ?? '').includes('text/html') && !isAppPath(url.pathname)) {
      return pageResponse(renderNotFound(cleanUrlPath(url.pathname)), request)
    }
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('text/html')) {
      const headers = new Headers(response.headers)
      headers.set('Cache-Control', 'no-cache, must-revalidate')
      headers.set('CDN-Cache-Control', 'no-cache')
      if (cleanPath !== '/') headers.set('X-Robots-Tag', 'noindex, follow')
      if (cleanPath === '/' && request.method === 'GET' && response.status === 200) {
        headers.delete('etag')
        headers.delete('content-length')
        return new Response(await addLatestToHome(await response.text(), publicApi), { status: 200, headers })
      }
      return new Response(response.body, { status: response.status, headers })
    }

    return response
  },
}
