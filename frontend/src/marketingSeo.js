/**
 * Marketing SEO - single source for crawlers, AI indexes, and JSON-LD.
 * Positioning: own the narrow category (US equity disclosure intelligence), not generic finance.
 */

import { GAP_NOTE } from './dataStatus.js'
import { formatUsd, SEO_PRICING } from './billingPlans.js'
import { introConversionFaq } from './marketingContent.js'
import { LEARN_LESSONS } from './learn/learnContent.js'
import { ALTERNATIVES, ANSWERS, COMPARISONS, COVERAGE_LINE, TRACKS } from './public-pages/content.js'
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

function faqJsonLdItems(faqItems) {
  return faqItems.map(({ q, a }) => ({
    '@type': 'Question',
    name: q,
    acceptedAnswer: { '@type': 'Answer', text: a },
  }))
}

/** Both plans, as search engines read them. */
export function offersJsonLd(pricing = SEO_PRICING) {
  const offer = (name, price, unitCode) => ({
    '@type': 'Offer',
    name,
    price: String(price),
    priceCurrency: 'USD',
    url: `${SITE_URL}/pricing`,
    availability: 'https://schema.org/InStock',
    priceSpecification: { '@type': 'UnitPriceSpecification', price: String(price), priceCurrency: 'USD', unitCode },
  })
  return [offer('Monthly', pricing.monthlyUsd, 'MON'), offer('Yearly', pricing.yearlyUsd, 'ANN')]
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
          : offersJsonLd(pricing),
        featureList: [
          'Form 4, politician transaction report and 13F filings in one format',
          'Trade date and filing date on every record',
          'Overlap matrix and network: which investors own the same stocks',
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

/** Plain-text summary for AI tools (llms.txt). */
export function renderLlmsTxt(pricing = SEO_PRICING) {
  const links = (items) => items.map(([path, label]) => `- [${label}](${SITE_URL}${path})`).join('\n')
  return `# ${SITE_NAME}

> Mercerline maps what ${COVERAGE_LINE} own, what they just traded and which stocks they share. Every trade comes from a public filing, with its trade date and filing date. Recent filings are free.

- Best for: seeing where politicians, CEOs and hedge funds own the same stocks, and hearing soon after they trade.
- Investor Overlap: one matrix and one network across all three groups. The most shared stocks are free; members see everything and can compare any two investors.
- Alerts: members get an email soon after an investor they follow files, or when anyone tracked trades a stock they own.
- Scoreboard: one-year returns against the S&P 500 for everyone tracked, also counted from the day the public could act.
- Price: ${formatUsd(pricing.monthlyUsd)} a month or ${formatUsd(pricing.yearlyUsd)} a year, the same in every country, with a 7-day free trial. Quiver Premium is $300 a year and Unusual Whales starts at $50 a month.
- Free: recent filings for every tracked investor, one day behind members. No account needed.
- Scope: a hand-picked list, not every member of Congress. No options flow or live prices. Not investment advice.${GAP_NOTE ? ` ${GAP_NOTE}` : ''}

## Main pages
${links([
  ['/about', 'What Mercerline is and who it is for'],
  ['/pricing', 'Price and what is free'],
  ['/overlap', 'Which stocks politicians, CEOs and funds own in common'],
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
${links([['/compare', 'All four trackers side by side'], ...COMPARISONS.map((c) => [`/compare/${c.slug}`, `Mercerline or ${c.rival.name}`]), ...ALTERNATIVES.map((a) => [`/compare/${a.slug}`, `${a.rival.name} alternatives`])])}

## Guides
${links(LEARN_LESSONS.map((l) => [`/learn/${l.slug}`, l.title]))}

Contact: ${SITE_EMAIL}
`
}
