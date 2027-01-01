/** Marketing copy - landing / auth / checkout (not in-app chrome). */

import { GAP_NOTE } from './dataStatus.js'
import { DEFAULT_PRICING, formatUsd, SEO_PRICING } from './billingPlans.js'

export const PRODUCT_NAME = 'Mercerline'

export function subscribePageMeta(pricing = SEO_PRICING) {
  return {
    title: 'Subscribe - Mercerline',
    description: `Subscribe to Mercerline from ${formatUsd(pricing.monthlyUsd)}/mo. See stock trades by politicians, insiders and funds the day they are filed.`,
  path: '/subscribe',
  ogImage: '/og-image.png?v=20260908',
}
}

/** @deprecated Prefer subscribePageMeta(pricing) */
export const SUBSCRIBE_PAGE_META = subscribePageMeta()

/** @deprecated Use signInPageMeta() from marketingSeo.js */

export const WAITLIST_PAGE_META = {
  title: 'Join the waitlist - Mercerline',
  description: 'Join the Mercerline waitlist. We’ll email you when access opens.',
  path: '/waitlist',
    ogImage: '/og-image.png?v=20260908',
  }

export const WAITLIST = {
  eyebrow: 'Early access',
  headline: 'Join the waitlist',
  lead: 'We’re finishing historical coverage. Leave your email and we’ll notify you when Mercerline opens.',
  submit: 'Notify me',
  success: 'You’re on the list. We’ll email you when access opens.',
  placeholder: 'you@email.com',
}

export const SIGN_IN = {
  eyebrow: 'Welcome back',
  headline: 'Sign in',
  lead: 'Use the email you paid with.',
}

export const SIGN_IN_GATE_MESSAGES = {
  checkout_sign_in: {title: 'Sign in after checkout', body: 'Sign in with the same email you used at checkout.'},
  no_subscription: {
    title: 'No active subscription',
    body: 'Sign in with the email you used at checkout, or see plans below.',
    signedInTitle: 'No active membership',
    signedInBody: (email) => `You are signed in as ${email || 'this account'}, which has no active membership.`,
  },
  members_only: {
    title: 'Members only',
    body: 'Sign in to open this page. Recent filings are free on the investor pages.',
  },
}

export const INTRO_FOOTER = {
  line: '© Mercerline, Not investment advice, All rights reserved',
  legal:
    'Mercerline is a research and information product only, not investment, legal, or tax advice; no broker, adviser, or fiduciary relationship is created, and you are solely responsible for your decisions. We process account, billing, and usage data to operate the service; payments are handled by Whop. Site content and software are owned by Mercerline or its licensors; unauthorized scraping, redistribution, or resale is prohibited. Contact research@mercerline.com for privacy or DMCA requests.',
}

/** Lead with optional struck list price for founders mode. */
export function heroLeadParts(pricing = DEFAULT_PRICING) {
  if (pricing.waitlist) {
    return {
      prefix: 'Curated politicians, insiders, and funds.',
      listPrice: null,
      price: null,
    }
  }
  const prefix = 'Curated politicians, insiders, and funds from '
  if (pricing.founders && pricing.monthlyListUsd) {
    return {
      prefix,
      listPrice: `${formatUsd(pricing.monthlyListUsd)}/mo`,
      price: `${formatUsd(pricing.monthlyUsd)}/mo.`,
    }
  }
  return {
    prefix: 'Every filing, with the day they traded and the day they told the public. Get the week’s biggest ones by email.',
    listPrice: null,
    price: null,
  }
}

const HERO_HEADLINE = 'See what politicians, CEOs and funds are buying'

export function heroCopy(pricing = DEFAULT_PRICING) {
  if (pricing.waitlist) {
    return {
      eyebrow: null,
      brand: 'Mercerline',
      headline: HERO_HEADLINE,
      lead: null,
      ctaPrimary: 'Join waitlist',
      ctaSecondary: 'See product',
      note: "We'll notify you when access opens",
    }
  }
  if (pricing.founders) {
    return {
      eyebrow: null,
      brand: 'Mercerline',
      headline: HERO_HEADLINE,
      lead: null,
      ctaPrimary: 'Start now - 50% off',
      ctaSecondary: "See who's ahead",
      note: 'Founders pricing, cancel anytime',
    }
  }
  return {
    eyebrow: null,
    brand: 'Mercerline',
    headline: HERO_HEADLINE,
    lead: null,
    ctaPrimary: 'See plans',
    ctaSecondary: 'See the latest filings',
    note: null,
  }
}

/** Bottom-of-page CTA on intro - same intent as hero, distinct wording. */
export function introClosingCopy(pricing = DEFAULT_PRICING) {
  if (pricing.waitlist) {
    return {
      title: 'Be first when access opens',
      sub: null,
      ctaPrimary: 'Save my spot',
    }
  }
  if (pricing.founders) {
    return {
      title: 'Stop missing the filings that move first',
      sub: 'Full Explore access starts the second you subscribe',
      ctaPrimary: 'Get full access now',
    }
  }
  return {
    title: 'Not ready to pay? Start with the free email',
    sub: 'The week’s largest disclosed trades, every week.',
    ctaPrimary: 'See plans',
  }
}

export const HERO = heroCopy()

/** Intro validation strip - recognizable issuers in the coverage universe. */
export const INTRO_TRACKED_COMPANIES = {
  rowA: [
    { ticker: 'NVDA', name: 'NVIDIA' },
    { ticker: 'AAPL', name: 'Apple' },
    { ticker: 'MSFT', name: 'Microsoft' },
    { ticker: 'GOOGL', name: 'Alphabet' },
    { ticker: 'AMZN', name: 'Amazon' },
    { ticker: 'META', name: 'Meta' },
    { ticker: 'TSLA', name: 'Tesla' },
    { ticker: 'V', name: 'Visa' },
    { ticker: 'MA', name: 'Mastercard' },
    { ticker: 'WMT', name: 'Walmart' },
    { ticker: 'COST', name: 'Costco' },
    { ticker: 'PEP', name: 'PepsiCo' },
    { ticker: 'KO', name: 'Coca-Cola' },
    { ticker: 'MCD', name: "McDonald's" },
    { ticker: 'ADBE', name: 'Adobe' },
    { ticker: 'PYPL', name: 'PayPal' },
    { ticker: 'UBER', name: 'Uber' },
    { ticker: 'ABNB', name: 'Airbnb' },
    { ticker: 'SPOT', name: 'Spotify' },
    { ticker: 'NFLX', name: 'Netflix' },
    { ticker: 'TGT', name: 'Target' },
    { ticker: 'HD', name: 'Home Depot' },
    { ticker: 'DASH', name: 'DoorDash' },
    { ticker: 'HOOD', name: 'Robinhood' },
    { ticker: 'NET', name: 'Cloudflare' },
    { ticker: 'SNAP', name: 'Snap' },
  ],
  rowB: [
    { ticker: 'AMD', name: 'AMD' },
    { ticker: 'ASML', name: 'ASML' },
    { ticker: 'TSM', name: 'TSMC' },
    { ticker: 'AVGO', name: 'Broadcom' },
    { ticker: 'CRM', name: 'Salesforce' },
    { ticker: 'QCOM', name: 'Qualcomm' },
    { ticker: 'MU', name: 'Micron' },
    { ticker: 'DIS', name: 'Disney' },
    { ticker: 'SMCI', name: 'Super Micro' },
    { ticker: 'LRCX', name: 'Lam Research' },
    { ticker: 'AMAT', name: 'Applied Materials' },
    { ticker: 'KLAC', name: 'KLA' },
    { ticker: 'MRVL', name: 'Marvell' },
    { ticker: 'SHOP', name: 'Shopify' },
    { ticker: 'COIN', name: 'Coinbase' },
    { ticker: 'RBLX', name: 'Roblox' },
    { ticker: 'SBUX', name: 'Starbucks' },
    { ticker: 'NKE', name: 'Nike' },
    { ticker: 'CMG', name: 'Chipotle' },
    { ticker: 'SNPS', name: 'Synopsys' },
    { ticker: 'ARM', name: 'Arm Holdings' },
    { ticker: 'TXN', name: 'Texas Instruments' },
    { ticker: 'ADI', name: 'Analog Devices' },
    { ticker: 'CDNS', name: 'Cadence' },
    { ticker: 'FTNT', name: 'Fortinet' },
    { ticker: 'ZS', name: 'Zscaler' },
  ],
}

export function introCompanyLogoSrc(ticker) {
  return `/intro/company-logos/${String(ticker ?? '').trim().toUpperCase()}.png`
}

const SHOT_SIZES =
  '(max-width: 900px) calc(100vw - 48px), min(1120px, calc(100vw - 2 * clamp(24px, 5vw, 56px)))'

function shotMeta(name, alt) {
  return {
    src: `/intro/${name}.png`,
    srcSet: {
      webp: `/intro/${name}-768.webp 768w, /intro/${name}-1200.webp 1200w, /intro/${name}-2400.webp 2400w`,
    },
    sizes: SHOT_SIZES,
    width: 2880,
    height: 1800,
    alt,
  }
}

/** Screenshot section labels for the intro page. */
export const EXPLORE_SHOT = {
  kicker: 'Explore',
  title: 'Who is winning - then what just filed',
  lead: 'Ranked performers with live returns, featured portraits, and today’s disclosures in one Explore feed.',
}

export const INVESTOR_SHOT = {
  kicker: 'Investor dossier',
  title: 'Open the person behind the %',
  lead: 'Trade history, stock vs option labels, amounts, and the track record on one scroll.',
}

export const MARKETING_SHOTS = {
  hero: shotMeta(
    'hero',
    'Mercerline Explore home with daily recap and investors directory above companies',
  ),
  deepEvent: shotMeta(
    'deep-event',
    'Mercerline recap event brief for an NVDA House PTR purchase with price chart and filing context',
  ),
  deepInvestor: shotMeta(
    'deep-investor',
    'Mercerline investor dossier with PTR trades, track-record chart, and disclosure history',
  ),
  deepCompany: shotMeta(
    'deep-company',
    'Mercerline company dossier with price chart and disclosure history',
  ),
  investorsDirectory: shotMeta(
    'investors-directory',
    'Mercerline investors directory with insider, politician, and institution disclosures',
  ),
}

/** @deprecated Prefer MARKETING_SHOTS.hero - kept for older imports. */
export const INTRO_SCREENSHOTS = {
  hero: MARKETING_SHOTS.hero.src,
  heroSrcSet: MARKETING_SHOTS.hero.srcSet,
  heroSizes: MARKETING_SHOTS.hero.sizes,
  width: MARKETING_SHOTS.hero.width,
  height: MARKETING_SHOTS.hero.height,
  alt: MARKETING_SHOTS.hero.alt,
}

/** Product previews - shots on the page; body kept for SEO boot text. */
export const HOW_IT_WORKS = {
  kicker: 'Product',
  title: 'Everyone in one place',
  lead: 'See who is ahead, then open their full history.',
  steps: [
    { id: 'recap', title: 'Who is ahead', body: 'Returns and the newest filings.', shot: 'watchlist' },
    { id: 'filer', title: 'One investor', body: 'Every trade, with stock and options labelled.', shot: 'deepInvestor' },
  ],
}

/** @deprecated Removed from intro pricing - coverage lives in INTRO_DEPTH */
export const COVERAGE_NOTE = null

export const COVERAGE_STRIP = {
  label: 'Curated politicians, insiders, and active funds, not the whole market noise',
}

/** Together - Explore featured cards, one world each. */
export const INTRO_TOGETHER = {
  kicker: 'Together',
  title: 'Politicians, insiders and funds together',
  lead: 'The one-year leader from each group we track.',
}

/** Coverage - visual universe of tracked names (faces filled from live/mock yearly returns). */
export const INTRO_COVERAGE = {
  kicker: 'Coverage',
  title: 'Who we track',
  lead: 'Pick anyone to see their latest filings.',
}

/** Leaders - Explore tape rows with yearly disclosed-stock returns. */
export const INTRO_LEADERS = {
  kicker: 'Leaders',
  title: 'Who is ahead this year',
  lead: 'One-year returns of the stocks they disclosed, best first. These are the leaders, not the average.',
  range: '1Y',
}

export const INTRO_REVIEWS = { title: '', lead: '', items: [] }

export const SOURCES = {
  kicker: 'Coverage',
  title: 'What we track',
  lead: 'Form 4, politician PTR and 13F filings, with earnings and press for context.',
  items: [
    'Form 4',
    'House PTR',
    'Senate PTR',
    'Executive PTR',
    '13F',
    'SEC EDGAR',
    'Earnings Transcripts',
    'Press',
    '8-K',
  ],
}

export const PLAN_FEATURES = [
  'New filings the day they reach us',
  'Email soon after someone you follow files',
  'Every trade on record for each investor',
  'One-year returns, best to worst',
  'Stock and option trades labelled',
  'Change or cancel your plan in Settings',
]

/** Compact labels for subscribe - same chip treatment as intro Coverage. */
export const SUBSCRIBE_FEATURES = {
  items: [
    'New filings the same day',
    'Emails for people you follow',
    'Full trade history',
    'One-year returns',
    'Company pages',
    'Cancel in Settings',
  ],
}

/** Purchase-focused FAQ for intro - objections only, not product tour copy. */
export function introConversionFaq(pricing = DEFAULT_PRICING) {
  if (pricing.waitlist) {
    return introFaq(pricing)
  }
  return [
    {
      q: 'What happens after I pay?',
      a: 'You go straight in. The full overlap matrix and network are open from the start. Pick who to follow, and we email you soon after they file.',
    },
    {
      q: 'How do you know what a politician owns?',
      a: 'We do not, exactly. They report trades, not holdings, so we show stocks they reported buying and have not reported selling in full. Funds list their holdings every quarter, and insiders report the shares they have left after a trade.',
    },
    ...(pricing.trialDays
      ? [
          {
            q: 'How does the free trial work?',
            a: `You enter a card and pay nothing for ${pricing.trialDays} days. After that your plan starts at the price shown, plus VAT or sales tax where it applies. Cancel in Settings before then and you are not charged.`,
          },
        ]
      : []),
    {
      q: 'What can I see for free?',
      a: 'Recent filings for every investor we track, one day behind members. You can also join the list for a free weekly email.',
    },
    {
      q: 'How fresh are the filings?',
      a: `We show them as soon as we process them. ${GAP_NOTE} The law gives politicians up to 45 days to report a trade, insiders two business days, and funds 45 days after each quarter.`.replace('  ', ' '),
    },
    {
      q: 'Do you cover all of Congress?',
      a: 'No. We follow a chosen list of politicians, executives and funds. The compare page lists trackers that cover every member.',
    },
    {
      q: 'Can I cancel?',
      a: `Yes. ${formatUsd(pricing.monthlyUsd)}/mo or ${formatUsd(pricing.yearlyUsd)}/yr with Whop. Manage billing anytime in Settings.`,
    },
    {
      q: 'Already a member?',
      a: 'Choose Sign in at the top and use the email you paid with.',
    },
    {
      q: 'Why choose yearly?',
      a: `It costs ${formatUsd(pricing.yearlyUsd)} instead of ${formatUsd(pricing.monthlyUsd * 12)} for twelve months, so you save ${pricing.yearlySavePercent}%.`,
    },
    {
      q: 'Can I switch monthly and yearly later?',
      a: 'Yes. Change plans anytime from billing settings in Mercerline.',
    },
    {
      q: 'Is this investment advice?',
      a: 'No. Mercerline shows public filings and measures them. It does not tell you what to buy.',
    },
  ]
}

export function introFaq(pricing = DEFAULT_PRICING) {
  if (pricing.waitlist) {
    return [
      {
        q: 'What is Mercerline for?',
        a: 'Explore for US equity disclosures - ranked politicians, insiders, and funds with Form 4, PTR, and 13F.',
      },
      {
        q: 'When does access open?',
        a: 'Soon. Join the waitlist and we’ll email you the moment it does.',
      },
      {
        q: 'What will I get on day one?',
        a: 'Full access to Explore rankings, investor and company dossiers, and the filing brief email.',
      },
      {
        q: 'Is this investment advice?',
        a: 'No. Mercerline shows public filings and measures them. It does not tell you what to buy.',
      },
    ]
  }
  return [
    {
      q: 'What is Mercerline for?',
      a: 'Explore for US equity disclosures - ranked politicians, insiders, and funds with Form 4, PTR, and 13F, plus dossiers when you drill in.',
    },
    {
      q: 'What do I get on day one?',
      a: 'Full access to Explore rankings, investor and company dossiers, and the filing brief email.',
    },
    {
      q: 'Can I cancel?',
      a: `Yes. ${formatUsd(pricing.monthlyUsd)}/mo or ${formatUsd(pricing.yearlyUsd)}/yr with Whop. Manage billing anytime in Settings.`,
    },
    {
      q: 'Already a member?',
      a: 'Choose Sign in at the top and use the email you paid with.',
    },
    {
      q: 'Is this investment advice?',
      a: 'No. Mercerline shows public filings and measures them. It does not tell you what to buy.',
    },
  ]
}

/** @deprecated Prefer introFaq(pricing) */
export const INTRO_FAQ = introFaq()

export function pricingCopy(pricing = DEFAULT_PRICING) {
  return {
    title: 'Pricing',
    sub: pricing.founders
      ? 'Founders pricing at the early access rate, 50% off locked in. Full access from day one.'
      : `One plan, everything included. Pay yearly and save ${formatUsd(pricing.yearlySaveUsd)}.`,
    monthlyNote: 'Billed monthly, cancel anytime',
    yearlyNote: 'Billed annually',
  }
}

/** @deprecated Prefer pricingCopy(pricing) */
export const PRICING = pricingCopy()

export const SUBSCRIBE_FOOTER = {
  line: INTRO_FOOTER.line,
  legal: INTRO_FOOTER.legal,
}

export function subscribeCopy(pricing = DEFAULT_PRICING) {
  if (pricing.founders) {
    return {
      eyebrow: null,
      headline: 'Early access offer',
      lead: 'Founders pricing at the early access rate, 50% off locked in. Full access from day one.',
      reassurance: null,
      planCta: {
        monthly: 'Lock in 50% off',
        yearly: 'Lock in 50% off',
      },
      closing: {
        title: 'Stop missing the filings that move first',
        sub: 'Full Explore access starts the second you subscribe',
        cta: 'Get full access now',
      },
    }
  }
  return {
    eyebrow: 'Subscribe',
    headline: 'Choose your plan',
    lead: pricing.trialDays
      ? `Free for ${pricing.trialDays} days, then the price below. Cancel before then and you pay nothing.`
      : 'New filings the day they reach us, emails for the people you follow, full history and returns.',
    reassurance: 'Secure Whop checkout. Cancel anytime.',
    planCta: pricing.trialDays
      ? { monthly: `Start ${pricing.trialDays} days free`, yearly: `Start ${pricing.trialDays} days free` }
      : { monthly: 'Continue with monthly', yearly: 'Continue with yearly' },
    closing: {
      title: 'Know when they file',
      sub: 'Your account opens as soon as you pay.',
      cta: 'Choose a plan',
    },
  }
}

/** @deprecated Prefer subscribeCopy(pricing) */
export const SUBSCRIBE = subscribeCopy()

/** Product plane under plans - frames the investors directory screenshot. */
export const SUBSCRIBE_PREVIEW = {
  kicker: 'Membership',
  title: 'What members get',
  lead: 'Both plans include everything.',
  pillars: [
    {
      id: 'directory',
      title: 'Rankings',
      body: 'Politicians, insiders and funds sorted by one-year return.',
    },
    {
      id: 'dossiers',
      title: 'Full history',
      body: 'Every trade they disclosed, with dates, amounts and what the stock did next.',
    },
    {
      id: 'explore',
      title: 'Emails',
      body: 'A message soon after someone you follow files.',
    },
  ],
}

export function subscribeFaq(pricing = DEFAULT_PRICING) {
  return [
    {
      q: 'Can I switch monthly and yearly later?',
      a: 'Yes. Change plans anytime from billing settings in Mercerline.',
  },
  {
    q: 'What happens after I pay?',
      a: 'You go straight in. Pick who to follow, and we email you soon after they file.',
    },
    {
      q: 'Why choose yearly?',
      a: `It costs ${formatUsd(pricing.yearlyUsd)} instead of ${formatUsd(pricing.monthlyUsd * 12)} for twelve months, so you save ${pricing.yearlySavePercent}%.`,
    },
  ]
}

/** @deprecated Prefer subscribeFaq(pricing) */
export const SUBSCRIBE_FAQ = subscribeFaq()
