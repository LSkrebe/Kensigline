/**
 * Marketing SEO - single source for crawlers, AI indexes, and JSON-LD.
 * Positioning: own the narrow category (US equity disclosure intelligence), not generic finance.
 */

import { GAP_NOTE } from './dataStatus.js'
import { formatUsd, SEO_PRICING } from './billingPlans.js'
import { introConversionFaq } from './marketingContent.js'
import { LEARN_LESSONS } from './learn/learnContent.js'
import { ANSWERS, COMPARISONS, COVERAGE_LINE, TRACKS } from './public-pages/content.js'
import { EXPLORE_WATCHLIST_CATALOG } from './exploreWatchlistCatalog.js'

export const SITE_URL = 'https://mercerline.com'
export const SITE_NAME = 'Mercerline'
export const SITE_EMAIL = 'research@mercerline.com'

/** One description of the product, used word for word everywhere, so search and AI tools learn one answer. */
export const NICHE_TAGLINE = 'Track stock trades by politicians, CEOs and funds'

export const SITE_DESCRIPTION = `Mercerline shows the stock trades disclosed by ${COVERAGE_LINE}. Every filing has its trade date, filing date and source. Recent filings are free.`

export const SITE_CATEGORY = 'Tracker for stock trades disclosed by politicians, company insiders and funds'

export function introPageMeta() {
  return {
    title: `${SITE_NAME} - ${NICHE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    path: '/',
    ogImage: '/og-image.png?v=20260908',
  }
}

export function signInPageMeta() {
  return {
    title: `Sign in - ${SITE_NAME}`,
    description:
      'Sign in to Mercerline.',
    path: '/sign-in',
    ogImage: '/og-image.png?v=20260908',
  }
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function faqJsonLdItems(faqItems) {
  return faqItems.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  }))
}

/** JSON-LD @graph for intro - Organization, WebSite, SoftwareApplication, FAQPage. */
export function buildMarketingJsonLd(pricing = SEO_PRICING) {
  const faq = introConversionFaq(pricing)
  const origin = SITE_URL.replace(/\/$/, '')

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${origin}/#organization`,
        name: SITE_NAME,
        url: origin,
        email: SITE_EMAIL,
        logo: `${origin}/mercerline_mark.png`,
        description: SITE_CATEGORY,
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        name: SITE_NAME,
        url: origin,
        description: SITE_DESCRIPTION,
        publisher: { '@id': `${origin}/#organization` },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${origin}/#product`,
        name: SITE_NAME,
        applicationCategory: 'FinanceApplication',
        applicationSubCategory: 'Securities disclosure research',
        operatingSystem: 'Web',
        url: origin,
        description: SITE_DESCRIPTION,
        offers: pricing.waitlist
          ? undefined
          : {
              '@type': 'Offer',
              price: String(pricing.monthlyUsd),
              priceCurrency: 'USD',
              description: `From ${formatUsd(pricing.monthlyUsd)}/month`,
            },
        featureList: [
          'Form 4, politician transaction report and 13F filings in one format',
          'Trade date and filing date on every record',
          'Email soon after an investor you follow files',
          'Free pages for every tracked investor',
        ].join(', '),
      },
      {
        '@type': 'FAQPage',
        '@id': `${origin}/#faq`,
        mainEntity: faqJsonLdItems(faq),
      },
    ],
  }
}

/** HTML inside #root before the app starts. Search and AI crawlers read this; the app replaces it. */
export function renderSeoBootHtml(pricing = SEO_PRICING) {
  const list = (items) => `<ul>${items.map(([href, label]) => `<li><a href="${href}">${escapeHtml(label)}</a></li>`).join('')}</ul>`
  return `<main class="seoBoot">
        <header>
          <p>Mercerline</p>
          <h1>See what politicians, CEOs and funds are buying</h1>
          <p>${escapeHtml(SITE_DESCRIPTION)}</p>
        </header>
        <nav aria-label="Site"><a href="/investors">Investors</a> | <a href="/stocks">Stocks</a> | <a href="/research">Daily filings</a> | <a href="/scoreboard">Scoreboard</a> | <a href="/portfolio-check">Check my stocks</a> | <a href="/learn">Learn</a> | <a href="/methodology">Methodology</a> | <a href="/sign-in">Sign in</a></nav>
        <!-- LATEST_FILINGS -->
        <section>
          <h2>Investors we track</h2>
          ${list(EXPLORE_WATCHLIST_CATALOG.map((p) => [`/investor/${p.slug}`, p.name]))}
        </section>
        <section>
          <h2>Pricing</h2>
          <p>Recent filings are free. ${GAP_NOTE} Membership is ${formatUsd(pricing.monthlyUsd)} a month or ${formatUsd(pricing.yearlyUsd)} a year in the US. Members see filings the day they arrive, get emails for the people and stocks they follow, and have full history and returns.</p>
        </section>
        <section>
          <h2>Common questions</h2>
          ${list(ANSWERS.map((a) => [`/answers/${a.slug}`, a.question]))}
        </section>
        <section>
          <h2>What people track</h2>
          ${list(TRACKS.map((t) => [`/track/${t.id}`, t.heading]))}
        </section>
        <section>
          <h2>Compare</h2>
          ${list([['/compare', 'All four trackers side by side']])}
          ${list(COMPARISONS.map((c) => [`/compare/${c.slug}`, `Mercerline or ${c.rival.name}`]))}
        </section>
        <section>
          <h2>Before you subscribe</h2>
          <dl>${introConversionFaq(pricing).map((item) => `<dt>${escapeHtml(item.q)}</dt><dd>${escapeHtml(item.a)}</dd>`).join('')}</dl>
        </section>
        <footer><p>Not investment advice. Contact <a href="mailto:${SITE_EMAIL}">${SITE_EMAIL}</a>.</p></footer>
      </main>`
}

/** Plain-text summary for AI tools (llms.txt). */
export function renderLlmsTxt(pricing = SEO_PRICING) {
  const links = (items) => items.map(([path, label]) => `- [${label}](${SITE_URL}${path})`).join('\n')
  return `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

- Free: recent filings for every tracked investor, one day behind members.
- ${GAP_NOTE}
- Membership: ${formatUsd(pricing.monthlyUsd)} a month or ${formatUsd(pricing.yearlyUsd)} a year in the US. Lower in some countries.
- It does not cover all of Congress, options flow or live prices, and it is not investment advice.

## Main pages
${links([
  ['/investors', 'Everyone we track'],
  ['/stocks', 'Stocks with the most filings'],
  ['/research', 'Filings by day'],
  ['/scoreboard', 'Do famous investors beat the S&P 500? One-year figures for everyone we track'],
  ['/filing-delays', 'How many days politicians, insiders and funds take to report a trade'],
  ['/portfolio-check', 'Free check: which tracked investors trade the stocks you own'],
  ...TRACKS.map((t) => [`/track/${t.id}`, t.heading]),
  ['/methodology', 'How filings are collected and measured'],
])}

## Investors
${links(EXPLORE_WATCHLIST_CATALOG.map((p) => [`/investor/${p.slug}`, p.name]))}

## Answers
${links(ANSWERS.map((a) => [`/answers/${a.slug}`, a.question]))}

## Comparisons
${links([['/compare', 'All four trackers side by side'], ...COMPARISONS.map((c) => [`/compare/${c.slug}`, `Mercerline or ${c.rival.name}`])])}

## Guides
${links(LEARN_LESSONS.map((l) => [`/learn/${l.slug}`, l.title]))}

Contact: ${SITE_EMAIL}
`
}
