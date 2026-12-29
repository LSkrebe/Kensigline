/** Turns a request path into a finished page. The caller supplies `api(path)` returning { status, data }. */
import { TRACKS } from './content.js'
import { renderShell, scriptJson } from './html.js'
import * as insights from './insights.js'
import * as pages from './pages.js'
import { matchPublicPage, publicRedirect } from './routes.js'

const STATIC = {
  learn: pages.learnIndexPage,
  answers: pages.answersIndexPage,
  compare: insights.compareIndexPage,
  'portfolio-check': insights.portfolioCheckPage,
  methodology: pages.methodologyPage,
  'confirm-email': pages.confirmEmailPage,
  unsubscribe: pages.unsubscribePage,
  lesson: pages.lessonPage,
  answer: pages.answerPage,
  comparison: pages.comparisonPage,
}

const DATA = {
  scoreboard: () => ['/api/public/scoreboard', insights.scoreboardPage],
  'filing-delays': () => ['/api/public/waits', insights.filingDelaysPage],
  track: (id) => [`/api/public/latest?kind=${TRACKS.find((t) => t.id === id).kind}`, (data) => insights.trackPage(id, data)],
  investor: (id) => [`/api/public/investor?id=${encodeURIComponent(id)}`, pages.investorPage],
  stock: (id) => [`/api/public/stock?ticker=${encodeURIComponent(id)}`, pages.stockPage],
  stocks: () => ['/api/public/sitemap', pages.stocksPage],
  research: () => ['/api/public/research', pages.researchIndexPage],
  'research-day': (id) => [`/api/public/research?day=${id}`, pages.researchDayPage],
}

async function read(api, path) {
  try {
    const { status, data } = await api(path)
    if (status === 200 && data?.ok) return { status: 200, data }
    return { status: status === 404 || data?.error === 'not_found' || data?.error === 'invalid_day' ? 404 : 503, data: null }
  } catch {
    return { status: 503, data: null }
  }
}

export function renderNotFound(path, { clientSrc } = {}) {
  return { status: 404, html: renderShell({ ...pages.notFoundPage(path), clientSrc }) }
}

/** @returns {Promise<{ status: number, html?: string, location?: string } | null>} null when it is not a public page */
export async function renderPublicPage(pathname, { api, clientSrc }) {
  const location = publicRedirect(pathname)
  if (location) return { status: 301, location }
  const match = matchPublicPage(pathname)
  if (!match) return null
  const done = (page) =>
    page ? { status: 200, html: renderShell({ ...page, clientSrc }) } : renderNotFound(pathname, { clientSrc })

  if (STATIC[match.page]) return done(STATIC[match.page](match.id))
  if (match.page === 'investors') return done(pages.investorsPage((await read(api, '/api/public/latest')).data))
  if (match.page === 'investor') {
    const id = pages.canonicalInvestorId(match.id)
    if (!id) return renderNotFound(pathname, { clientSrc })
    if (id !== match.id) return { status: 301, location: `/investor/${id}` }
  }
  if (match.page === 'track' && !TRACKS.some((t) => t.id === match.id)) return renderNotFound(pathname, { clientSrc })
  const [path, build] = DATA[match.page](match.id)
  const { status, data } = await read(api, path)
  if (status === 404) return renderNotFound(pathname, { clientSrc })
  if (!data) return { status: 503, html: renderShell({ ...pages.unavailablePage(pathname), clientSrc }) }
  return done(build(data))
}

/** Puts today's filings into the homepage HTML. The page is still complete if the API is down. */
export async function addLatestToHome(html, api) {
  const { data } = await read(api, '/api/public/latest')
  if (!data?.items?.length) return html
  return html
    .replace('<!-- LATEST_FILINGS -->', () => pages.homeLatest(data))
    .replace('</head>', () => `<script type="application/json" id="ml-latest">${scriptJson(data)}</script></head>`)
}

export async function renderSitemap(api) {
  const [map, research] = await Promise.all([read(api, '/api/public/sitemap'), read(api, '/api/public/research')])
  return pages.sitemapXml(map.data, research.data?.days)
}
