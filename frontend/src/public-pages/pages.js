/** Builds each public page from data. No DOM and no network, so it runs in the worker, Vite and tests. */
import { CONFIRMED_NOTE, investorGap } from '../dataStatus.js'
import { EXPLORE_WATCHLIST_CATALOG, watchlistPersonSlugs } from '../exploreWatchlistCatalog.js'
import { LEARN_LESSONS } from '../learn/learnContent.js'
import { INSTITUTIONS_LABEL, kindLabel } from '../investorKinds.js'
import { ALTERNATIVES, ANSWERS, CHECKED_ON, COMPARE_ROWS, COMPARISONS, COVERAGE_LINE, FUND_BY, METHODOLOGY, TRACKS } from './content.js'
import { ACTIONS, isDown, plural, waitDays, waitText } from './filingText.js'
import { SITE, emailForm, esc, faqBlock, faqSchema, link, longDate, memberCta } from './html.js'

const KINDS = [
  ['politicians', 'Politicians'],
  ['insiders', 'Company insiders'],
  ['institutions', INSTITUTIONS_LABEL],
]
export { plural }
const possessive = (name) => (name.endsWith('s') ? `${name}’` : `${name}’s`)

export const hero = (eyebrow, title, lead) =>
  `<header class="hero"><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1><p class="lead">${esc(lead)}</p></header>`

const anchor = (heading) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const section = (s) =>
  `<section class="card" id="${anchor(s.heading)}"><h2>${esc(s.heading)}</h2>${(s.paragraphs ?? []).map((p) => `<p>${esc(p)}</p>`).join('')}${
    s.bullets?.length ? `<ul>${s.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''
  }</section>`

/** Links to each part of a long page. Short pages do not need one. */
const contents = (sections) =>
  sections.length < 3
    ? ''
    : `<nav class="contents" aria-label="On this page"><h2>On this page</h2><ul>${sections
        .map((s) => `<li><a href="#${anchor(s.heading)}">${esc(s.heading)}</a></li>`)
        .join('')}</ul></nav>`

export const sourceList = (sources) =>
  `<section class="card"><h2>Sources</h2><ul>${sources
    .map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.label)}</a></li>`)
    .join('')}</ul></section>`

export const linkCards = (items) =>
  `<ul class="list">${items
    .map(
      ([href, title, detail]) =>
        `<li><a href="${esc(href)}"><strong>${esc(title)}</strong>${detail ? `<span>${esc(detail)}</span>` : ''}</a></li>`,
    )
    .join('')}</ul>`

export const portrait = (id, size = 48) =>
  `<img src="/investors/thumbs/${esc(id)}.webp" alt="" width="${size}" height="${size}" loading="lazy">`

/** "+5.3%", with a real minus sign. */
export const signed = (fraction) => {
  const n = Math.round(fraction * 1000) / 10
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`
}

/** The stock check, on its own page and on the homepage. */
export const checkForm = () => `<form class="check" data-check>
  <label for="check-input">Stock symbols</label>
  <div class="checkRow"><input id="check-input" name="tickers" type="text" placeholder="NVDA, AAPL, MSFT" autocapitalize="characters" autocomplete="off" spellcheck="false" required>
  <button class="btn" type="submit">Check my stocks</button></div>
  <p class="fine" role="status" data-check-status>Up to 50 symbols. No account needed, and we do not store what you check.</p>
</form>
<section data-check-results hidden><h2 tabindex="-1">Results</h2><ul class="list" data-check-list></ul><p class="fine" data-check-none></p></section>
<div data-check-email hidden>${emailForm({ source: 'portfolio-check', title: 'Tell me when this changes', body: 'A free weekly email. Trades in your stocks come first. If you sign up, we save the symbols with your email, never amounts.' })}
${memberCta('Members get an email soon after anyone we track files a trade in their stocks.')}</div>`

function tradeDate(f) {
  if (!f.tradedTo) return 'Not stated'
  return f.form === '13F' ? `Held at ${longDate(f.tradedTo)}` : longDate(f.tradedTo)
}

/** Every filing table on the site. Phones show each row as a block. */
export function filingTable(filings, { showInvestor = true, showStock = true } = {}) {
  const cell = (label, html) => `<td class="c${label}"><span>${html}</span></td>`
  const later = (f) => {
    const wait = waitDays(f)
    return wait && wait[1] > 0 ? ` <small>${esc(waitText(wait))} later</small>` : ''
  }
  return `<div class="tableWrap"><table class="filings"><thead><tr>${showInvestor ? '<th>Investor</th>' : ''}${
    showStock ? '<th>Stock</th>' : ''
  }<th>Trade</th><th>Amount</th><th>Traded</th><th>Filed</th><th>Source</th></tr></thead><tbody>${filings
    .map(
      (f) => `<tr>${showInvestor ? cell('Investor', link(`/investor/${f.investor.id}`, f.investor.name)) : ''}${
        showStock ? cell('Stock', `${link(`/stock/${f.ticker}`, f.company)} <small>${esc(f.ticker)}</small>`) : ''
      }${cell('Trade', `<span class="act ${isDown(f) ? 'down' : 'up'}">${ACTIONS[f.action]}</span>${f.option ? ' options' : ''}`)}${cell('Amount', esc(f.amountText ?? 'Not stated'))}${cell('Traded', esc(tradeDate(f)))}${cell('Filed', `${esc(longDate(f.filedOn))}${later(f)}`)}${cell(
        'Source',
        f.sourceUrl ? `<a href="${esc(f.sourceUrl)}" rel="noopener nofollow">${esc(f.form)}</a>` : esc(f.form),
      )}</tr>`,
    )
    .join('')}</tbody></table></div>`
}

export const delayNote = (hours) =>
  hours > 0 ? `Free pages run ${hours % 24 === 0 ? plural(hours / 24, 'day') : plural(hours, 'hour')} behind members.` : 'Updated as filings arrive.'

function latestSentence(f) {
  const when =
    f.form === '13F'
      ? `held at ${f.tradedTo ? longDate(f.tradedTo) : 'quarter end'} and filed ${longDate(f.filedOn)}`
      : `${f.tradedTo ? `traded ${longDate(f.tradedTo)} and ` : ''}filed ${longDate(f.filedOn)}`
  return `${f.headline}${f.amountText ? `, ${f.amountText}` : ''}, ${when}`
}

const DELAYS = {
  politician: 'Members of Congress must report a trade over $1,000 within 45 days, so a filing can describe a trade that is weeks old.',
  insider: 'Company insiders must report a trade within two business days.',
  institution: 'Anyone managing at least $100 million of US-listed stocks must report the holdings within 45 days of the end of each quarter. The filing shows what they held, not when they traded.',
}

export function investorsPage(latest) {
  return {
    path: '/investors',
    title: 'Investors we track: politicians, executives and funds | Mercerline',
    description: `See the latest disclosed stock trades of ${COVERAGE_LINE}. Free, with the trade date and filing date for each.`,
    trail: [['/', 'Home'], [null, 'Investors']],
    body: `${hero('Investors', 'Everyone we track', `The latest disclosed trades of ${COVERAGE_LINE}. Pick a name.`)}
${KINDS.map(
  ([mode, label]) =>
    `<section><h2>${label}</h2><ul class="people">${EXPLORE_WATCHLIST_CATALOG.filter((p) => p.mode === mode)
      .map((p) => `<li><a href="/investor/${esc(p.slug)}">${portrait(p.slug)}<span>${esc(p.name)}</span></a></li>`)
      .join('')}</ul></section>`,
).join('')}
${latest?.items?.length ? `<section><h2>Latest filings</h2>${filingTable(latest.items)}</section>` : ''}
${emailForm({ source: 'investors', title: 'The week’s biggest disclosed trades', body: 'A free email every week with what these investors filed.' })}`,
  }
}

export function investorPage(data) {
  const { investor, recent, lastYear, topStocks } = data
  const name = investor.name
  const gap = investorGap(investor.id)
  const isFund = investor.kind === 'institution'
  const by = FUND_BY[investor.id]
  const fullName = by ? `${name}${by.startsWith('by ') ? '' : ','} ${by}` : name
  const noun = isFund ? 'holding change' : 'trade'
  const first = recent[0]
  const facts = first
    ? `${latestSentence(first)}. ${
        lastYear.trades
          ? `In the last 12 months we recorded ${plural(lastYear.trades, noun)} across ${plural(lastYear.stocks, 'stock')}: ${plural(lastYear.buys, isFund ? 'increase' : 'purchase')} and ${plural(lastYear.sells, isFund ? 'reduction' : 'sale')}.`
          : 'We have recorded nothing newer in the last 12 months.'
      }`
    : `We have no disclosed ${noun}s for ${name} yet.`
  const faq = first
    ? [
        { q: `What was ${possessive(name)} latest disclosed ${noun}?`, a: `${latestSentence(first)}.` },
        { q: `How quickly do ${possessive(name)} filings appear?`, a: gap ? `${gap} ${DELAYS[investor.kind]}` : DELAYS[investor.kind] },
        ...(topStocks.length > 1
          ? [
              {
                q: `Which stocks appear most in ${possessive(name)} recent filings?`,
                a: `${topStocks.slice(0, 5).map((s) => `${s.company} (${s.ticker})`).join(', ')}.`,
              },
            ]
          : []),
      ]
    : []
  return {
    path: `/investor/${investor.id}`,
    title: `${isFund ? `${fullName}: 13F holdings and latest filings` : `${name} stock trades: latest filings`} | Mercerline`,
    description: first ? `${by ? `${fullName}. ` : ''}${latestSentence(first)}. See recent filings with trade dates, filing dates and sources.` : facts,
    image: `https://api.mercerline.com/api/public/card.png?investor=${investor.id}&v=${first?.filedOn ?? 'none'}`,
    noindex: !first,
    trail: [['/', 'Home'], ['/investors', 'Investors'], [null, name]],
    schema: faq.length ? [faqSchema(faq)] : [],
    body: `<div class="who">${portrait(investor.id, 88)}${hero(
      [kindLabel(investor.id, investor.kind), by].filter(Boolean).join(' '),
      `${name} ${isFund ? 'holdings changes' : 'stock trades'}`,
      facts,
    )}</div>
${gap ? `<section class="card"><h2>Newer filings are missing</h2><p>${esc(gap)}</p></section>` : ''}
${first ? `<section><h2>Latest filings</h2>${filingTable(recent, { showInvestor: false })}<p class="fine">${esc(delayNote(data.delayHours))} ${esc(DELAYS[investor.kind])} ${link('/methodology', 'How we collect this')}. ${link(`/scoreboard#${investor.id}`, 'How their stocks did against the S&P 500')}.</p></section>` : ''}
${topStocks.length ? `<section class="columns"><h2>Stocks that come up most</h2>${linkCards(topStocks.map((s) => [`/stock/${s.ticker}`, `${s.company} (${s.ticker})`, plural(s.filings, 'filing')]))}</section>` : ''}
${gap ? '' : emailForm({ source: `investor:${investor.id}`, investors: [investor.id], title: `Hear when ${name} files`, body: `A free weekly email. ${name} comes first, then the week’s largest trades.` })}
${faq.length ? faqBlock(faq) : ''}
${gap ? '' : memberCta(`Members get an email soon after ${name} files, plus the full history and returns.`)}`,
  }
}

export function stocksPage(map) {
  return {
    path: '/stocks',
    title: 'Stocks traded by politicians, insiders and funds | Mercerline',
    description: 'Look up a stock and see which tracked politicians, executives and funds disclosed trades in it.',
    trail: [['/', 'Home'], [null, 'Stocks']],
    body: `${hero('Stocks', 'Who is trading what', 'Stocks with the most filings from the investors we track.')}
<section class="columns">${linkCards(map.stocks.slice(0, 200).map((s) => [`/stock/${s.ticker}`, `${s.company} (${s.ticker})`, `${plural(s.filings, 'filing')}, latest ${longDate(s.lastFiledOn)}`]))}</section>`,
  }
}

export function stockPage(data) {
  const { ticker, company, recent, totals, investors, price } = data
  const label = `${company} (${ticker})`
  const names = investors.map((i) => i.name)
  const listed = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(names.length > 2 ? ', ' : ' and ')
  const facts = `${plural(totals.investors, 'investor')} we track ${totals.investors === 1 ? 'has' : 'have'} disclosed ${plural(totals.trades, 'change')} in ${company}: ${listed}. The latest: ${latestSentence(recent[0])}.`
  const politicians = investors.filter((i) => i.kind === 'politician').map((i) => i.name)
  const faq = [
    { q: `Which politicians, insiders or funds have traded ${company}?`, a: `Among the investors we track: ${names.join(', ')}.` },
    ...(politicians.length
      ? [{ q: `Which politicians own ${company} stock?`, a: `Of the politicians we track, ${politicians.join(', ')} reported trades in it. They report trades and not current holdings, so nobody can list today’s owners exactly.` }]
      : []),
    { q: `What is the latest disclosed trade in ${ticker}?`, a: `${latestSentence(recent[0])}.` },
  ]
  return {
    path: `/stock/${ticker}`,
    title: `Who is buying and selling ${label}: latest filings | Mercerline`,
    description: `${latestSentence(recent[0])}. See which politicians, executives and funds disclosed ${ticker} trades.`,
    image: `https://api.mercerline.com/api/public/card.png?ticker=${ticker}&v=${recent[0].filedOn}`,
    // One filing is too little for a search result, but the page still answers a direct visit.
    noindex: totals.trades < 2,
    trail: [['/', 'Home'], ['/stocks', 'Stocks'], [null, ticker]],
    schema: [faqSchema(faq)],
    body: `${hero(ticker, `Who is buying and selling ${company}`, facts)}
${price ? `<p class="fine">Last close ${esc(new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(price.close))} on ${esc(longDate(price.day))}.</p>` : ''}
<section><h2>Latest filings</h2>${filingTable(recent, { showStock: false })}<p class="fine">${esc(delayNote(data.delayHours))} ${link('/methodology', 'How we collect this')}.</p></section>
<section><h2>Investors with ${esc(ticker)} filings</h2><ul class="people">${investors
      .map((i) => `<li><a href="/investor/${esc(i.id)}">${portrait(i.id)}<span>${esc(i.name)}<small>${plural(i.filings, 'filing')}</small></span></a></li>`)
      .join('')}</ul></section>
${emailForm({ source: `stock:${ticker}`, title: 'The week’s biggest disclosed trades', body: 'A free email every week with what politicians, executives and funds filed.' })}
${faqBlock(faq)}
${memberCta(`Members see new ${ticker} filings the day they arrive, with full history and price charts.`)}`,
  }
}

export function researchIndexPage({ days }) {
  return {
    path: '/research',
    title: 'Daily stock disclosures by politicians, insiders and funds | Mercerline',
    description: 'What tracked politicians, executives and funds filed each day. Every record shows the trade date and the filing date.',
    trail: [['/', 'Home'], [null, 'Daily filings']],
    body: `${hero('Daily filings', 'What was filed each day', 'Grouped by the day the filing became public, not the day of the trade.')}
${days.length ? linkCards(days.map((d) => [`/research/${d.day}`, longDate(d.day), `${d.headline}${d.filings > 1 ? ` and ${d.filings - 1} more` : ''}`])) : '<p>No filings in the last 90 days.</p>'}
${emailForm({ source: 'research', title: 'Get the week in one email', body: 'The largest disclosed trades, once a week, free.' })}`,
  }
}

export function researchDayPage(data) {
  const date = longDate(data.day)
  const more = data.total - data.filings.length
  return {
    path: `/research/${data.day}`,
    title: `Stock filings on ${date}: ${data.headline} | Mercerline`,
    description: `${plural(data.total, 'record')} filed on ${date} by investors we track. ${data.headline}.`,
    image: `https://api.mercerline.com/api/public/card.png?day=${data.day}`,
    trail: [['/', 'Home'], ['/research', 'Daily filings'], [null, date]],
    body: `${hero('Daily filings', `Filed on ${date}`, `${data.headline}${data.total > 1 ? `, and ${plural(data.total - 1, 'more record')}` : ''}.`)}
${filingTable(data.filings)}
${more > 0 ? `<p class="fine">Showing ${data.filings.length} of ${data.total}. Members see all of them.</p>` : ''}
<nav class="pager" aria-label="Other days">${data.older ? link(`/research/${data.older}`, `← ${longDate(data.older)}`) : '<span></span>'}${data.newer ? link(`/research/${data.newer}`, `${longDate(data.newer)} →`) : ''}</nav>
${emailForm({ source: 'research-day', title: 'Get the week in one email', body: 'The largest disclosed trades, once a week, free.' })}`,
  }
}

export function learnIndexPage() {
  return {
    path: '/learn',
    title: 'How to read Form 4, PTR and 13F filings | Mercerline',
    description: 'Short guides to insider Form 4 filings, politicians’ transaction reports and fund 13F filings.',
    trail: [['/', 'Home'], [null, 'Learn']],
    body: `${hero('Learn', 'How filings work', 'Short guides to the three filings that show who is buying and selling.')}
${linkCards(LEARN_LESSONS.map((l) => [`/learn/${l.slug}`, l.title, l.description]))}
<section><h2>Common questions</h2>${linkCards(ANSWERS.map((a) => [`/answers/${a.slug}`, a.question]))}</section>`,
  }
}

export function lessonPage(slug) {
  const lesson = LEARN_LESSONS.find((l) => l.slug === slug)
  if (!lesson) return null
  const related = lesson.related.map((s) => LEARN_LESSONS.find((l) => l.slug === s)).filter(Boolean)
  return {
    path: `/learn/${slug}`,
    title: `${lesson.title} | Mercerline`,
    description: lesson.description,
    trail: [['/', 'Home'], ['/learn', 'Learn'], [null, lesson.title]],
    schema: [
      {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: lesson.title,
        description: lesson.description,
        url: `${SITE}/learn/${slug}`,
        learningResourceType: 'Guide',
        publisher: { '@type': 'Organization', name: 'Mercerline', url: SITE },
      },
    ],
    body: `<article>${hero(lesson.eyebrow, lesson.title, lesson.description)}
${contents([...lesson.sections, lesson.mercerline])}${lesson.sections.map(section).join('')}${section(lesson.mercerline)}</article>
${related.length ? `<section><h2>Read next</h2>${linkCards(related.map((l) => [`/learn/${l.slug}`, l.title, l.description]))}</section>` : ''}
${emailForm({ source: `learn:${slug}`, title: 'See real filings every week', body: 'A free email with the largest disclosed trades of the week.' })}`,
  }
}

export function answersIndexPage() {
  return {
    path: '/answers',
    title: 'Questions about politicians’ and insiders’ stock trades | Mercerline',
    description: 'Straight answers about tracking stock trades by Congress, company insiders and large funds.',
    trail: [['/', 'Home'], [null, 'Answers']],
    body: `${hero('Answers', 'Common questions', 'Short answers first, with the official sources.')}
${linkCards(ANSWERS.map((a) => [`/answers/${a.slug}`, a.question, a.short]))}`,
  }
}

export function answerPage(slug) {
  const answer = ANSWERS.find((a) => a.slug === slug)
  if (!answer) return null
  return {
    path: `/answers/${slug}`,
    title: `${answer.question} | Mercerline`,
    description: answer.short,
    trail: [['/', 'Home'], ['/answers', 'Answers'], [null, answer.question]],
    schema: [faqSchema([{ q: answer.question, a: answer.short }])],
    body: `<article>${hero('Answer', answer.question, answer.short)}
${contents(answer.sections)}${answer.sections.map(section).join('')}</article>
${linkCards(answer.links.map(([href, label]) => [href, label]))}
${sourceList(answer.sources)}
${emailForm({ source: `answer:${slug}`, title: 'See what they file next', body: 'A free weekly email with the largest disclosed trades.' })}`,
  }
}

export function comparisonPage(slug) {
  const c = COMPARISONS.find((item) => item.slug === slug)
  if (!c) return null
  const rival = c.rival.name
  return {
    path: `/compare/${slug}`,
    title: `Mercerline vs ${rival}: price, coverage and alerts | Mercerline`,
    description: c.short,
    trail: [['/', 'Home'], ['/compare', 'Compare'], [null, rival]],
    body: `<article>${hero('Compare', `Mercerline or ${rival}`, c.short)}
<div class="tableWrap"><table class="compare"><thead><tr><th scope="col"><span class="sr">Feature</span></th><th scope="col">Mercerline</th><th scope="col">${esc(rival)}</th></tr></thead><tbody>${COMPARE_ROWS.map(
      (row) => `<tr><th scope="row">${esc(row)}</th><td data-label="Mercerline">${esc(c.us[row])}</td><td data-label="${esc(rival)}">${esc(c.rival[row])}</td></tr>`,
    ).join('')}</tbody></table></div>
<p class="fine">We make Mercerline, so check our facts. Read on each site on ${esc(longDate(CHECKED_ON))}. Prices change.</p>
${section({ heading: 'Choose Mercerline if', bullets: c.chooseUs })}
${section({ heading: `Choose ${rival} if`, bullets: c.chooseRival })}</article>
${sourceList(c.sources)}
${emailForm({ source: `compare:${slug}`, title: 'Try ours for free', body: 'A weekly email with the largest disclosed trades. No card.' })}
${memberCta('Members see filings the day they arrive and get an email for the people and stocks they follow.')}
${linkCards([[`/compare/${slug}-alternatives`, `Other ${rival} alternatives`], ['/investors', 'See what is free on Mercerline', 'Recent filings for everyone we track'], ...COMPARISONS.filter((o) => o !== c).map((o) => [`/compare/${o.slug}`, `Mercerline or ${o.rival.name}`])])}`,
  }
}

export function methodologyPage() {
  return {
    path: '/methodology',
    title: 'How Mercerline collects and measures filings | Mercerline',
    description: 'Who we track, where records come from, what the dates mean and how performance is calculated.',
    trail: [['/', 'Home'], [null, 'Methodology']],
    body: `<article>${hero('Methodology', 'How we collect and measure', 'What is in the data, what is not, and where it can be wrong.')}
${contents(METHODOLOGY)}${METHODOLOGY.map(section).join('')}</article>`,
  }
}

export function confirmEmailPage() {
  return {
    path: '/confirm-email',
    title: 'Confirm your email | Mercerline',
    description: 'Confirm your free weekly email.',
    noindex: true,
    body: `<div data-confirm-email data-done="${esc(CONFIRMED_NOTE)}">${hero('Weekly email', 'Confirm your email', 'Press the button to start your free weekly email.')}
<button class="btn" type="button" data-action>Confirm my email</button><p class="fine" role="status" data-status></p>
<div data-after hidden>${memberCta('Members get an email soon after the people they follow file, plus the full history and returns.')}
<p class="fine">Or keep reading for free: <a href="/investors">everyone we track</a>, <a href="/research">filings by day</a>.</p></div></div>`,
  }
}

export function unsubscribePage() {
  return {
    path: '/unsubscribe',
    title: 'Unsubscribe | Mercerline',
    description: 'Stop Mercerline marketing email.',
    noindex: true,
    body: `<div data-unsubscribe>${hero('Email', 'Unsubscribe', 'This stops the weekly email and any offers. Members still get account and billing messages.')}
<button class="btn" type="button" data-action>Unsubscribe</button><p class="fine" role="status" data-status></p></div>`,
  }
}

export function notFoundPage(path) {
  return {
    path,
    title: 'Page not found | Mercerline',
    description: 'This page does not exist.',
    noindex: true,
    body: `${hero('404', 'Page not found', 'There is nothing at this address, or nobody we track has filed for it.')}
${linkCards([
  ['/investors', 'Investors', 'Everyone we track'],
  ['/portfolio-check', 'Check my stocks', 'Who else trades what you own'],
  ['/stocks', 'Stocks', 'Who is trading what'],
  ['/research', 'Daily filings', 'What was filed each day'],
])}`,
  }
}

export function unavailablePage(path) {
  return {
    path,
    title: 'Try again shortly | Mercerline',
    description: 'This page is temporarily unavailable.',
    noindex: true,
    body: hero('503', 'Try again shortly', 'We could not load the filings. Reload in a minute.'),
  }
}

/** Any spelling of a tracked name in a URL leads to its one page. */
export function canonicalInvestorId(slug) {
  return EXPLORE_WATCHLIST_CATALOG.find((p) => p.slug === slug || watchlistPersonSlugs(p).includes(slug))?.slug ?? null
}

export function sitemapXml(map, days) {
  // Dates are only given where we know them. A guessed date teaches search engines to ignore them all.
  const url = (path, lastmod) => `<url><loc>${esc(SITE + path)}</loc>${lastmod ? `<lastmod>${esc(lastmod)}</lastmod>` : ''}</url>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[
  ...['/', '/investors', '/stocks', '/research', '/scoreboard', '/filing-delays', '/portfolio-check', '/learn', '/answers', '/methodology', '/about', '/pricing', '/overlap'].map((p) => url(p)),
  url('/compare', CHECKED_ON),
  ...TRACKS.map((t) => url(`/track/${t.id}`)),
  ...EXPLORE_WATCHLIST_CATALOG.map((p) => url(`/investor/${p.slug}`)),
  ...LEARN_LESSONS.map((l) => url(`/learn/${l.slug}`)),
  ...ANSWERS.map((a) => url(`/answers/${a.slug}`, a.updated)),
  ...[...COMPARISONS, ...ALTERNATIVES].map((c) => url(`/compare/${c.slug}`, CHECKED_ON)),
  ...(map?.stocks ?? []).map((s) => url(`/stock/${s.ticker}`, s.lastFiledOn)),
  ...(days ?? []).map((d) => url(`/research/${d.day}`, d.day)),
].join('\n')}
</urlset>
`
}
