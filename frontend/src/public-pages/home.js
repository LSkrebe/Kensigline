/** The homepage. The server sends it finished, with real filings in it, so nothing waits for a script. */
import { DEFAULT_PRICING, formatUsd, pricingFromApi } from '../billingPlans.js'
import { GAP_NOTE } from '../dataStatus.js'
import { EXPLORE_WATCHLIST_CATALOG } from '../exploreWatchlistCatalog.js'
import { introConversionFaq } from '../marketingContent.js'
import { buildMarketingJsonLd, introPageMeta } from '../marketingSeo.js'
import { COVERAGE_LINE } from './content.js'
import { emailForm, esc, link } from './html.js'
import { hasOverlap, matrixFigure, networkFigure } from './overlap.js'
import { ACTIONS, isDown, waitDays, waitText } from './filingText.js'
import { checkForm, portrait, signed } from './pages.js'

const DAY = 86_400_000
const ROWS = 6
const time = (day) => Date.parse(`${day}T00:00:00Z`)
const shortDay = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** One dated trade for each person, newest first, so a single busy filer cannot fill the board. */
function boardRows(items) {
  const seen = new Set()
  return (items ?? [])
    .filter((f) => f.form !== '13F' && f.tradedTo && !seen.has(f.investor.id) && seen.add(f.investor.id))
    .slice(0, ROWS)
}

/** Each line runs from the day someone traded to the day the public could know. All rows share one time scale. */
function waitBoard(latest, waits) {
  const rows = boardRows(latest?.items)
  if (rows.length < 2) return ''
  const start = Math.min(...rows.map((f) => time(f.tradedFrom ?? f.tradedTo))) - 2 * DAY
  const end = Math.max(...rows.map((f) => time(f.filedOn))) + 2 * DAY
  const at = (ms) => `${(((ms - start) / (end - start)) * 100).toFixed(2)}%`
  const usual = waits?.groups?.find((g) => g.kind === 'politician')?.median
  const ticks = [0.02, 0.5, 0.98].map((p) => start + (end - start) * p)
  return `<figure class="board block" id="latest">
<figcaption><div><h2>How long they waited to tell you</h2><p class="lead">The newest trades, from the day they were made to the day the public could know.</p></div>
<p class="key"><span class="keyTraded">Traded</span><span class="keyFiled">Made public</span></p></figcaption>
<ol>${rows
    .map((f, i) => {
      const from = time(f.tradedFrom ?? f.tradedTo)
      return `<li style="--i:${i}"><a href="/investor/${esc(f.investor.id)}">${portrait(f.investor.id, 44)}<span class="who2"><strong>${esc(f.investor.name)}</strong><span><b class="${isDown(f) ? 'down' : 'up'}">${ACTIONS[f.action]}</b> ${esc(f.company)}${f.option ? ' options' : ''}${f.amountText ? `, ${esc(f.amountText)}` : ''}</span></span><span class="wait">${esc(waitText(waitDays(f)))}</span><span class="track" aria-hidden="true"><i style="left:${at(from)};right:calc(100% - ${at(time(f.filedOn))})"></i></span></a></li>`
    })
    .join('')}</ol>
<p class="axis" aria-hidden="true">${ticks.map((t) => `<span>${shortDay(t)}</span>`).join('')}</p>
<p class="boardNote">${usual > 1 ? `Politicians usually take ${usual} days. ` : ''}${
    latest.tradesLast30Days > 0 ? `${latest.investorsLast30Days} of the names we track reported ${latest.tradesLast30Days} trades in the last 30 days. ` : ''
  }${link('/research', 'See every filing')}</p>
</figure>`
}

function market(board) {
  if (!board?.people?.length) return ''
  const { traded, follower, people } = board
  const row = (p) =>
    `<li><a href="/investor/${esc(p.investor.id)}">${portrait(p.investor.id, 40)}<strong>${esc(p.investor.name)}</strong><span class="num"><b class="${p.traded < p.index ? 'down' : 'up'}">${signed(p.traded)}</b><small>index ${signed(p.index)}</small></span></a></li>`
  return `<section id="leaders" class="block">
<h2>${traded.beat} of ${traded.people} beat the market this year</h2>
<p class="lead">We measure the stocks each person reported against the S&amp;P 500 over the same days, and we show the ones who lost.</p>
<div class="two"><div><h3>Furthest ahead</h3><ul class="rank">${people.slice(0, 4).map(row).join('')}</ul></div>
<div><h3>Furthest behind</h3><ul class="rank">${people.slice(-4).reverse().map(row).join('')}</ul></div></div>
<p class="fine">${
    follower?.people ? `Buying after each filing came out averaged ${signed(follower.average)}, against ${signed(follower.index)} for the index. ` : ''
  }Some results rest on one or two stocks. ${link('/scoreboard', 'See everyone’s year')} or ${link('/methodology', 'how we measure it')}.</p>
</section>`
}

const KINDS = [
  ['politicians', 'Politicians'],
  ['insiders', 'Company insiders'],
  ['institutions', 'Funds'],
]

const faces = () => `<section id="coverage" class="block">
<h2>Everyone we follow</h2>
<p class="lead">${esc(COVERAGE_LINE)}. Pick a face to see their latest trades.</p>
${KINDS.map(
  ([mode, label]) =>
    `<h3>${label}</h3><ul class="faces">${EXPLORE_WATCHLIST_CATALOG.filter((p) => p.mode === mode)
      .map((p) => `<li><a href="/investor/${esc(p.slug)}">${portrait(p.slug, 72)}<span>${esc(p.name)}</span></a></li>`)
      .join('')}</ul>`,
).join('')}
</section>`

const start = (p) => (p.trialDays ? `Start ${p.trialDays} days free` : 'Get membership')
const planButton = (p, plan, className = '') =>
  `<button class="btn ${className}" type="button" data-plan="${plan}">${esc(start(p))}</button>`

const PLAN_ROWS = [
  ['Overlap matrix and network', 'The part on this page', 'Every investor and stock, with filters'],
  ['Compare any two investors', 'No', 'Yes'],
  ['New filings', 'One day later', 'The day they reach us'],
  ['Email when someone you follow files', 'No', 'Yes'],
  ['Email when anyone trades a stock you own', 'No', 'Yes'],
  ['Holdings and trades for each person', 'The latest 10 trades', 'All we have on record'],
]

function pricingBlock(p) {
  const then = (usd, every) => (p.trialDays ? `Then ${formatUsd(usd)} a ${every}` : `Billed every ${every}`)
  return `<section id="pricing" class="block">
<h2>${formatUsd(p.monthlyUsd)} a month. One plan, everything in it.</h2>
<p class="lead">The same price in every country. Pay for a year and save ${p.yearlySavePercent}%.</p>
<div class="plans">
<table class="offer"><thead><tr><th scope="col"><span class="sr">What you get</span></th><th scope="col">Free</th><th scope="col">Member</th></tr></thead><tbody>${PLAN_ROWS.map(
    ([what, free, member]) => `<tr><th scope="row">${esc(what)}</th><td>${esc(free)}</td><td>${esc(member)}</td></tr>`,
  ).join('')}</tbody></table>
<div class="buy">
<div class="plan"><h3>Monthly</h3><p class="amount">${formatUsd(p.monthlyUsd)}<small> a month</small></p><p>${then(p.monthlyUsd, 'month')}.</p>${planButton(p, 'monthly')}</div>
<div class="plan"><h3>Yearly <em>save ${p.yearlySavePercent}%</em></h3><p class="amount">${formatUsd(p.yearlyUsd)}<small> a year</small></p><p>${then(p.yearlyUsd, 'year')}. Works out at ${formatUsd(p.yearlyUsd / 12)} a month.</p>${planButton(p, 'yearly', 'quiet')}</div>
<p class="fine" data-plan-status role="status">${p.trialDays ? `Card needed. Cancel within ${p.trialDays} days and you pay nothing. ` : 'Cancel anytime. '}VAT or sales tax is added where it applies. You pay on Whop, our payment provider.</p>
</div></div>
</section>`
}

/** The matrix, with what the squares mean and what is left out of this small version. */
const matrixBlock = (o) => `<section id="overlap" class="block">
<h2>Who owns what, side by side</h2>
<p class="lead">Investors down, stocks across. A bigger square is a bigger disclosed stake. Green means bought lately, red means sold some.</p>
${matrixFigure(o)}
<div class="matrixFoot"><p class="key2"><span><i class="sq sq1"></i>under $1M</span><span><i class="sq sq2"></i>under $100M</span><span><i class="sq sq4"></i>over $1B</span><span><i class="sq sqOpen"></i>value not disclosed</span></p>
<p class="fine">A part of the real thing: members see all ${o.totals.investors} investors with holdings on record, compare any two, and open any square for its history and the filing behind it. Politicians report trades and not holdings, so theirs are stocks they reported buying and have not reported selling.</p></div>
</section>`

/** @param {{ latest?: object, board?: object, waits?: object, pricing?: object, overlap?: object }} data Any part may be missing. */
export function homePage({ latest, board, waits, pricing, overlap }) {
  const p = pricing ? pricingFromApi(pricing) : DEFAULT_PRICING
  const meta = introPageMeta()
  const shared = hasOverlap(overlap)
  return {
    path: '/',
    title: meta.title,
    description: meta.description,
    image: meta.ogImage,
    home: true,
    schema: [buildMarketingJsonLd()],
    body: `<section class="opening${shared ? '' : ' plain'}"><div class="pitch">
<h1>See which stocks politicians, CEOs and funds share</h1>
<p class="lead">Mercerline reads the filings of ${EXPLORE_WATCHLIST_CATALOG.length} well-known investors and maps what they own, what they just bought or sold, and where their portfolios meet.</p>
<div class="actions" data-hero-cta>${planButton(p, 'monthly')}${link('/research', 'Read the latest filings free')}</div>
<p class="fine" data-plan-status role="status">${
      p.trialDays ? `Then ${formatUsd(p.monthlyUsd)} a month. Cancel within ${p.trialDays} days and you pay nothing.` : `${formatUsd(p.monthlyUsd)} a month. Cancel anytime.`
    }</p>
</div>${shared ? networkFigure(overlap) : ''}</section>
${shared ? matrixBlock(overlap) : ''}
${waitBoard(latest, waits)}
<section id="check" class="block"><div class="split"><div><h2>Do they trade your stocks?</h2><p class="lead">Type the symbols you own. We show who reported trades in them in the last year.</p></div>${checkForm()}</div></section>
${market(board)}
${faces()}
${pricingBlock(p)}
<section id="faq" class="block"><h2>Before you join</h2><div class="faqs">${introConversionFaq(p)
      .map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`)
      .join('')}</div></section>
<div id="cta" class="block">${emailForm({ source: 'home-closing', title: 'Not ready to join?', body: 'Get the week’s largest disclosed trades by email, free.' })}</div>
${GAP_NOTE ? `<p class="fine">${esc(GAP_NOTE)}</p>` : ''}
<div class="dock" data-dock hidden>${planButton(p, 'monthly')}<span>${p.trialDays ? `Then ${formatUsd(p.monthlyUsd)} a month` : `${formatUsd(p.monthlyUsd)} a month`}</span></div>`,
  }
}

