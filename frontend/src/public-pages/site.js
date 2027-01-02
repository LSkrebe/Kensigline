/** Pages about Mercerline itself, the shared stocks, and what to use instead of each rival. */
import { DEFAULT_PRICING, formatUsd, pricingFromApi } from '../billingPlans.js'
import { introConversionFaq } from '../marketingContent.js'
import { offersJsonLd, SITE_CATEGORY, SITE_DESCRIPTION } from '../marketingSeo.js'
import { ABOUT, ABOUT_FACTS, ALTERNATIVES, CHECKED_ON, COVERAGE_LINE } from './content.js'
import { plural } from './filingText.js'
import { pricingBlock } from './home.js'
import { SITE, emailForm, esc, faqBlock, faqSchema, link, longDate, memberCta } from './html.js'
import { hasOverlap, matrixFigure, networkFigure } from './overlap.js'
import { hero, linkCards, section, sourceList } from './pages.js'

const HOME = ['/', 'Home']
const row = (cells) => `<tr><th scope="row">${cells[0]}</th>${cells.slice(1).map((c) => `<td>${c}</td>`).join('')}</tr>`
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** The price in plain text. It has its own address because people ask for it by name. */
export function pricingPage(data) {
  const p = data ? pricingFromApi(data) : DEFAULT_PRICING
  const trial = p.trialDays ? ` The first ${p.trialDays} days are free.` : ''
  const short = `Mercerline costs ${formatUsd(p.monthlyUsd)} a month or ${formatUsd(p.yearlyUsd)} a year, the same in every country.${trial} Recent filings are free without an account, one day behind members.`
  const faq = [
    { q: 'How much does Mercerline cost?', a: short },
    ...introConversionFaq(p).filter((f) => /trial|free\?|fresh|cancel|yearly/i.test(f.q)),
    { q: 'Is there a cheaper tracker?', a: 'Yes. Capitol Trades is free and covers every member of Congress. Disclosed Capitol starts at $6 a month. Mercerline also covers executives and funds, and shows which stocks they share.' },
  ]
  return {
    path: '/pricing',
    title: `Mercerline pricing: ${formatUsd(p.monthlyUsd)} a month or ${formatUsd(p.yearlyUsd)} a year`,
    description: short,
    wide: true,
    trail: [HOME, [null, 'Pricing']],
    schema: [
      { '@context': 'https://schema.org', '@type': 'Product', '@id': `${SITE}/pricing#membership`, name: 'Mercerline membership', description: SITE_DESCRIPTION, image: `${SITE}/og-image.png`, brand: { '@type': 'Brand', name: 'Mercerline' }, offers: offersJsonLd(p) },
      faqSchema(faq),
    ],
    body: `${pricingBlock(p, { title: 'h1' })}
${faqBlock(faq)}
${linkCards([
  ['/compare', 'Compare the trackers', 'Price, coverage and alerts side by side'],
  ['/about', 'What Mercerline is, and who it is not for'],
  ['/overlap', 'See which stocks our investors share', 'Free'],
])}`,
  }
}

export function aboutPage() {
  return {
    path: '/about',
    title: 'What is Mercerline? The investor overlap tracker, explained',
    description: `Mercerline shows what ${COVERAGE_LINE} own, what they just traded and which stocks they share, for $10 a month.`,
    trail: [HOME, [null, 'About']],
    schema: [{ '@context': 'https://schema.org', '@type': 'AboutPage', name: 'What is Mercerline?', description: SITE_CATEGORY, url: `${SITE}/about`, mainEntity: { '@id': `${SITE}/#organization` } }],
    body: `<article>${hero('About', 'What is Mercerline?', `Mercerline shows what ${COVERAGE_LINE} own, what they just traded and which stocks they have in common. It is a quick way to see where Washington, the boardroom and Wall Street meet.`)}
<section><h2>The facts</h2><table class="facts"><tbody>${ABOUT_FACTS.map(([k, v]) => row([esc(k), esc(v)])).join('')}</tbody></table></section>
${ABOUT.map(section).join('')}</article>
${linkCards([
  ['/pricing', 'Pricing'],
  ['/methodology', 'How filings are collected and measured'],
  ['/compare', 'How it compares with other trackers'],
])}`,
  }
}

/** The stocks most of our investors share. Nobody else publishes this list, so it opens with the figures. */
export function overlapPage(data) {
  if (!hasOverlap(data)) return null
  const { companies, investors, positions, totals } = data
  const top = companies.filter((c) => c.holders === companies[0].holders)
  const next = companies.slice(top.length, top.length + 3)
  const nameOf = new Map(investors.map((i) => [i.id, i.name]))
  const winners = list(top.map((c) => c.company))
  const lead = `${winners} ${top.length > 1 ? 'are the most shared stocks' : 'is the most shared stock'}: ${top[0].holders} of the ${totals.investors} investors we have holdings for appear to own ${top.length > 1 ? 'each' : 'it'}.${
    next.length ? ` Next ${next.length > 1 ? 'come' : 'comes'} ${list(next.map((c) => `${c.company} (${c.holders})`))}.` : ''
  }`
  const who = (c) => {
    const ids = positions.filter((p) => p.ticker === c.ticker && nameOf.has(p.investor)).map((p) => p.investor)
    const rest = c.holders - ids.length
    return `${ids.map((id) => link(`/investor/${id}`, nameOf.get(id))).join(', ')}${rest > 0 ? `${ids.length ? ' and ' : ''}${rest} more` : ''}`
  }
  const faq = [
    { q: 'Which stock do the most politicians, executives and funds on this list own?', a: `${winners}, with ${plural(top[0].holders, 'investor')}${top.length > 1 ? ' each' : ''} as of ${longDate(data.asOf)}.` },
    { q: 'How do you know what a politician owns?', a: 'We do not, exactly. They report trades, not holdings, so we count stocks they reported buying and have not reported selling in full. Funds list their holdings every quarter, and insiders report the shares they have left after a trade.' },
    { q: 'Is a stock that many of them own a good buy?', a: 'Not because of that. Large companies appear in many portfolios simply because they are large. The filings are also days or weeks old.' },
  ]
  return {
    path: '/overlap',
    title: 'Which stocks do politicians, CEOs and funds own in common? | Mercerline',
    description: lead,
    wide: true,
    trail: [HOME, [null, 'Overlap']],
    schema: [faqSchema(faq)],
    body: `${hero('Overlap', 'Which stocks do politicians, CEOs and funds own in common?', lead)}
<p class="fine">As of ${esc(longDate(data.asOf))}, from disclosed filings. ${link('/methodology', 'How we work out what someone holds')}.</p>
<section><h2>The ${companies.length} most shared stocks</h2><div class="tableWrap"><table class="shared"><thead><tr><th scope="col">Stock</th><th scope="col">Investors</th><th scope="col">Who</th></tr></thead><tbody>${companies
      .map((c) => row([`${link(`/stock/${c.ticker}`, c.company)} <small>${esc(c.ticker)}</small>`, c.holders, who(c)]))
      .join('')}</tbody></table></div></section>
<section><h2>Who owns what</h2><p class="lead">A bigger square is a bigger disclosed stake. Green means bought lately, red means sold some. An outline means the value is not disclosed.</p>${matrixFigure(data)}</section>
<section><h2>The same stocks as a network</h2>${networkFigure(data)}</section>
${memberCta(`Members see all ${totals.investors} investors and every shared stock, compare any two, and open each holding for its history and filing.`)}
${faqBlock(faq)}
<p class="fine">Writing about this? You can quote these figures with a link to this page.</p>
${linkCards([
  ['/answers/which-investors-own-the-same-stocks', 'How to work out who owns the same stocks'],
  ['/portfolio-check', 'Check the stocks you own'],
])}
${emailForm({ source: 'overlap', title: 'See what they file next', body: 'A free weekly email with the largest disclosed trades.' })}`,
  }
}

export function alternativesPage(slug) {
  const a = ALTERNATIVES.find((item) => item.slug === slug)
  if (!a) return null
  const { rival, trackers } = a
  const name = (t) => `${t.page ? link(t.page, t.name) : `<a href="${esc(t.url)}" rel="noopener">${esc(t.name)}</a>`}`
  return {
    path: `/compare/${slug}`,
    title: `${rival.name} alternatives: ${trackers.length} trackers compared by price | Mercerline`,
    description: a.short,
    trail: [HOME, ['/compare', 'Compare'], [null, `${rival.name} alternatives`]],
    body: `<article>${hero('Alternatives', `What are the best ${rival.name} alternatives?`, a.short)}
<p class="fine">We make Mercerline, so check our facts. Prices and features read on each site on ${esc(longDate(CHECKED_ON))}.</p>
<section><h2>Side by side</h2><div class="tableWrap"><table class="compare alts"><thead><tr><th scope="col">Tracker</th><th scope="col">Price</th><th scope="col">Covers</th><th scope="col">Best for</th></tr></thead><tbody>${[rival, ...trackers]
      .map((t) => `<tr><th scope="row">${name(t)}</th><td data-label="Price">${esc(t.price)}</td><td data-label="Covers">${esc(t.covers)}</td><td data-label="Best for">${esc(t.best)}</td></tr>`)
      .join('')}</tbody></table></div></section>
${section({ heading: 'Which one should you pick?', bullets: a.pick })}
${section({ heading: `When should you stay with ${rival.name}?`, bullets: a.stay })}</article>
${sourceList([rival, ...trackers].filter((t) => t.url).map((t) => ({ label: t.name, url: t.url })))}
${linkCards([
  [`/compare/${a.pair}`, `Mercerline or ${rival.name}`, 'The two in detail'],
  ['/compare', 'The main trackers feature by feature'],
  ['/investors', 'See what is free on Mercerline', 'Recent filings for everyone we track'],
])}
${memberCta('Members see filings the day they arrive and get an email for the people and stocks they follow.')}`,
  }
}
