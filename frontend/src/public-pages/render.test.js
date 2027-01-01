import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALTERNATIVES, ANSWERS, COMPARISONS } from './content.js'
import { renderPublicPage, renderSitemap } from './render.js'

const EVIL = '</script><img src=x onerror=alert(1)>'
const filing = {
  id: 'a', investor: { id: 'nancy-pelosi', name: 'Nancy Pelosi', kind: 'politician' }, role: null, ticker: 'NVDA', company: EVIL,
  action: 'buy', form: 'PTR', option: false, tradedFrom: '2026-11-19', tradedTo: '2026-11-19', filedOn: '2026-12-24',
  sourceUrl: 'https://example.com/"onmouseover="x', headline: `Nancy Pelosi bought ${EVIL}`, amountText: '$1M to $5M',
}
const investorPage = {
  ok: true, delayHours: 24, investor: filing.investor, recent: [filing],
  lastYear: { trades: 1, stocks: 1, buys: 1, sells: 0 }, topStocks: [{ ticker: 'NVDA', company: EVIL, filings: 1 }],
}
const latest = { ok: true, items: [filing], investorsLast30Days: 1, tradesLast30Days: 1 }
const answers = (map) => async (path) => map[path] ?? { status: 404, data: { ok: false } }
const down = async () => {
  throw new Error('offline')
}

test('text from filings cannot inject markup', async () => {
  const page = await renderPublicPage('/investor/nancy-pelosi', { api: answers({ '/api/public/investor?id=nancy-pelosi': { status: 200, data: investorPage } }) })
  assert.equal(page.status, 200)
  assert.ok(!page.html.includes('<img src=x'))
  assert.ok(!page.html.includes('"onmouseover="'))
  const home = (await renderPublicPage('/', { api: answers({ '/api/public/latest': { status: 200, data: { ...latest, items: [filing, { ...filing, id: 'b', investor: { id: 'tim-cook', name: EVIL, kind: 'insider' } }] } } }) })).html
  assert.ok(home.includes('id="latest"') && !home.includes('<img src=x'))
})

test('unknown pages are 404, an outage is 503, and app routes are left alone', async () => {
  assert.equal((await renderPublicPage('/investor/nobody', { api: answers({}) })).status, 404)
  assert.equal((await renderPublicPage('/answers/nothing', { api: answers({}) })).status, 404)
  assert.equal((await renderPublicPage('/investor/nancy-pelosi', { api: down })).status, 503)
  assert.equal((await renderPublicPage('/methodology', { api: down })).status, 200)
  assert.equal(await renderPublicPage('/explore', { api: down }), null)
})

test('old addresses move for good', async () => {
  const page = await renderPublicPage('/companies/nvda', { api: down })
  assert.deepEqual([page.status, page.location], [301, '/stock/NVDA'])
})

test('the homepage and sitemap survive an outage', async () => {
  const { status, html } = await renderPublicPage('/', { api: down })
  assert.equal(status, 200)
  for (const part of ['<h1>', 'id="pricing"', 'data-plan', 'data-check', 'data-signup', '/investor/nancy-pelosi']) assert.ok(html.includes(part), part)
  assert.ok(!/undefined|NaN/.test(html))
  assert.match(await renderSitemap(down), /<loc>https:\/\/mercerline\.com\/methodology<\/loc>/)
})

test('the homepage draws the real overlap, and escapes what is in it', async () => {
  const ids = ['nancy-pelosi', 'tim-cook', 'berkshire-hathaway', 'donald-trump']
  const tickers = ['NVDA', 'AAPL', 'KO', 'MSFT']
  const overlap = {
    ok: true, totals: { investors: 33, companies: 43 },
    investors: ids.map((id) => ({ id, name: id === 'tim-cook' ? EVIL : id, kind: 'politician', count: 4 })),
    companies: tickers.map((ticker) => ({ ticker, company: EVIL, holders: 4 })),
    positions: ids.flatMap((investor, i) => tickers.map((ticker) => ({ investor, ticker, value: i ? 2e9 : null, basis: '13F', change: i === 2 ? 'reduced' : null }))),
  }
  const { html } = await renderPublicPage('/', { api: answers({ '/api/public/overlap': { status: 200, data: overlap } }) })
  assert.equal(html.match(/<line /g).length, 16)
  assert.equal(html.match(/<i class="sq sqOpen /g).length, 4)
  assert.ok(html.includes('all 33 investors') && !html.includes('<img src=x') && !/undefined|NaN/.test(html))
  // With nothing to draw, the pictures are left out.
  assert.ok(!(await renderPublicPage('/', { api: down })).html.includes('data-net'))
})

test('one price, the same everywhere', async () => {
  for (const path of ['/', '/compare', '/pricing', '/about']) {
    const { html } = await renderPublicPage(path, { api: down })
    assert.match(html, /\$10/)
    assert.match(html, /\$96/)
    assert.ok(!/48\.40|some countries/.test(html), path)
  }
})

const person = (id, name, traded, filed) => ({ investor: { id, name, kind: 'politician' }, stocks: 3, traded, index: 0.07, filed, filedIndex: filed && 0.05 })
const data = {
  '/api/public/scoreboard': {
    ok: true, start: '2025-12-29', end: '2026-12-28', spy: 0.07,
    traded: { average: 0.05, index: 0.07, beat: 1, people: 2 },
    follower: { average: 0.02, index: 0.05, beat: 0, people: 1, tradedAverage: 0.12 },
    people: [person('nancy-pelosi', EVIL, 0.12, 0.02), person('tim-cook', 'Tim Cook', -0.02, null)],
  },
  '/api/public/waits': {
    ok: true, groups: [{ kind: 'politician', trades: 900, median: 28, longest: 200 }],
    overLimit: { days: 45, trades: 90, of: 900 }, politicians: [{ investor: { id: 'nancy-pelosi', name: 'Nancy Pelosi' }, trades: 9, median: 21.5 }],
  },
  '/api/public/latest?kind=politician': { ...latest, delayHours: 24 },
}
const api = answers(Object.fromEntries(Object.entries(data).map(([path, body]) => [path, { status: 200, data: body }])))

test('the scoreboard states both figures and marks what is missing', async () => {
  const { status, html } = await renderPublicPage('/scoreboard', { api })
  assert.equal(status, 200)
  assert.ok(!html.includes('<img src=x'))
  assert.match(html, /1 of 2 beat the S&amp;P 500.*averaged \+5\.0%\. The index averaged \+7\.0% on the same days/)
  assert.match(html, /−2\.0%/)
  assert.match(html, /Not enough data/)
  assert.equal((await renderPublicPage('/scoreboard', { api: answers({}) })).status, 404)
})

test('new pages render, and only known ones exist', async () => {
  assert.match((await renderPublicPage('/filing-delays', { api })).html, /\(10%\).*does not prove a broken rule/s)
  assert.match((await renderPublicPage('/track/politicians', { api })).html, /Capitol Trades covers both chambers for free/)
  assert.equal((await renderPublicPage('/track/everything', { api })).status, 404)
  assert.match((await renderPublicPage('/portfolio-check', { api: down })).html, /data-check/)
  const compare = (await renderPublicPage('/compare', { api: down })).html
  for (const name of ['Mercerline', 'Quiver Quantitative', 'Unusual Whales', 'Capitol Trades']) assert.ok(compare.includes(name), name)
})

test('every link on a page we write by hand goes somewhere', async () => {
  const pages = ['/', '/about', '/pricing', '/compare/capitol-trades', ...ALTERNATIVES.map((a) => `/compare/${a.slug}`), ...ANSWERS.map((a) => `/answers/${a.slug}`), '/portfolio-check', '/compare', '/methodology', '/scoreboard', '/filing-delays', '/track/politicians', '/learn', '/answers']
  for (const path of pages) {
    const { html } = await renderPublicPage(path, { api })
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))
    for (const [, href] of html.matchAll(/href="(\/[^"#]*|#[^"]+)"/g)) {
      if (href.startsWith('#')) assert.ok(ids.has(href.slice(1)), `${path} ${href}`)
      else if (/^\/(track|learn|answers|compare)\//.test(href)) assert.equal((await renderPublicPage(href, { api: answers({ ...Object.fromEntries(['politician', 'insider', 'institution'].map((k) => [`/api/public/latest?kind=${k}`, { status: 200, data: data['/api/public/latest?kind=politician'] }])) }) })).status, 200, `${path} ${href}`)
    }
  }
})

test('people whose filings stopped arriving say so, and are not sold as alerts', async () => {
  const page = (id, name) => {
    const data = { ...investorPage, investor: { id, name, kind: 'politician' } }
    return renderPublicPage(`/investor/${id}`, { api: answers({ [`/api/public/investor?id=${id}`]: { status: 200, data } }) })
  }
  const trump = (await page('donald-trump', 'Donald Trump')).html
  assert.match(trump, /have not received White House filings since August 13, 2026/)
  assert.ok(!trump.includes('data-signup') && !trump.includes('data-cta="public_page"'))
  assert.match((await page('tommy-tuberville', 'Tommy Tuberville')).html, /have not received Senate filings/)
  const pelosi = (await page('nancy-pelosi', 'Nancy Pelosi')).html
  assert.ok(!pelosi.includes('Newer filings are missing') && pelosi.includes('data-signup') && pelosi.includes('data-cta="public_page"'))
})

test('the price page states the live price, offers both plans and survives an outage', async () => {
  const pricing = { ok: true, monthly_usd: 10, yearly_usd: 96, trial_days: 7 }
  const { html } = await renderPublicPage('/pricing', { api: answers({ '/api/billing/pricing': { status: 200, data: pricing } }) })
  assert.match(html, /Mercerline costs \$10 a month or \$96 a year/)
  assert.match(html, /Free for 7 days, then your plan renews at the price shown/)
  assert.equal(html.match(/<button[^>]* data-plan=/g).length, 2)
  const offers = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((d) => d['@type'] === 'Product').offers
  assert.deepEqual(offers.map((o) => o.price), ['10', '96'])
  assert.equal((await renderPublicPage('/pricing', { api: down })).status, 200)
})

test('the shared stocks page names the top stock, and is honest about who is not listed', async () => {
  const ids = ['nancy-pelosi', 'tim-cook', 'berkshire-hathaway', 'donald-trump']
  const tickers = ['NVDA', 'AAPL', 'KO', 'MSFT']
  const overlap = {
    ok: true, asOf: '2027-01-01', totals: { investors: 33, companies: 43 },
    investors: ids.map((id) => ({ id, name: id === 'tim-cook' ? EVIL : id, kind: 'politician', count: 4 })),
    companies: tickers.map((ticker, i) => ({ ticker, company: ticker, holders: 6 - i })),
    positions: ids.flatMap((investor) => tickers.map((ticker) => ({ investor, ticker, value: null, basis: 'PTR', change: null }))),
  }
  const { status, html } = await renderPublicPage('/overlap', { api: answers({ '/api/public/overlap': { status: 200, data: overlap } }) })
  assert.equal(status, 200)
  assert.match(html, /NVDA is the most shared stock: 6 of the 33 investors/)
  assert.match(html, / and 2 more<\/td>/)
  assert.ok(!html.includes('<img src=x') && !/undefined|NaN/.test(html))
  assert.equal((await renderPublicPage('/overlap', { api: down })).status, 503)
})

test('the sitemap lists every page we write, and the missing-filings label is gone', async () => {
  const map = await renderSitemap(down)
  const paths = ['/about', '/pricing', '/overlap', ...[...COMPARISONS, ...ALTERNATIVES].map((c) => `/compare/${c.slug}`), ...ANSWERS.map((a) => `/answers/${a.slug}`)]
  for (const path of paths) assert.ok(map.includes(`<loc>https://mercerline.com${path}</loc>`), path)
  for (const path of ['/', '/about', '/pricing', '/methodology', ...ANSWERS.map((a) => `/answers/${a.slug}`)]) {
    const { html } = await renderPublicPage(path, { api: down })
    assert.ok(!/Not arriving right now|undefined|NaN/.test(html), path)
  }
})
