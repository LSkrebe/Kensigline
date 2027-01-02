/**
 * Answers and comparisons. Facts about other products were read on their own pages on the date below.
 * Check them again before changing CHECKED_ON.
 */
import { formatUsd, STANDARD_MONTHLY_USD, STANDARD_YEARLY_USD } from '../billingPlans.js'
import { GAP_NOTE } from '../dataStatus.js'
import { EXPLORE_WATCHLIST_CATALOG } from '../exploreWatchlistCatalog.js'

export const CHECKED_ON = '2027-01-02'

const count = (mode) => EXPLORE_WATCHLIST_CATALOG.filter((p) => p.mode === mode).length
export const COVERAGE = {
  politicians: count('politicians'),
  insiders: count('insiders'),
  institutions: count('institutions'),
}
export const COVERAGE_LINE = `${COVERAGE.politicians} politicians, ${COVERAGE.insiders} company insiders and ${COVERAGE.institutions} funds and companies`

/**
 * Who people connect with each fund. Shown only on the fund's own page and in its title, for those who search by
 * person. Lists and headings use the fund's name alone.
 */
export const FUND_BY = {
  'berkshire-hathaway': 'built by Warren Buffett',
  'pershing-square': 'by Bill Ackman',
  'duquesne-family-office': 'by Stanley Druckenmiller',
  appaloosa: 'by David Tepper',
  'elliott-management': 'by Paul Singer',
  baupost: 'led by Seth Klarman',
  'viking-global': 'by Andreas Halvorsen',
  'icahn-capital': 'by Carl Icahn',
  'situational-awareness': 'by Leopold Aschenbrenner',
  'tiger-global': 'by Chase Coleman',
  'third-point': 'by Dan Loeb',
  'lone-pine': 'founded by Stephen Mandel',
  'tci-fund': 'by Chris Hohn',
  'himalaya-capital': 'by Li Lu',
  valueact: 'led by Mason Morfit',
  trian: 'by Nelson Peltz',
  'starboard-value': 'by Jeff Smith',
  pabrai: 'by Mohnish Pabrai',
  'akre-capital': 'founded by Chuck Akre',
  fundsmith: 'by Terry Smith',
  'hh-international': 'by Duan Yongping',
  'gates-foundation': 'created by Bill and Melinda Gates',
  nvidia: 'led by Jensen Huang',
}

const HOUSE_RULE = { label: 'House Ethics Committee: financial disclosure', url: 'https://ethics.house.gov/financial-disclosure/' }
const LATE_FEE = { label: '5 U.S.C. 13106: failure to file or late filing', url: 'https://www.law.cornell.edu/uscode/text/5/13106' }
const HOUSE_CLERK = { label: 'House Clerk: financial disclosure reports', url: 'https://disclosures-clerk.house.gov/FinancialDisclosure' }
const SENATE = { label: 'Senate: financial disclosure search', url: 'https://efdsearch.senate.gov/search/' }
const FORM_4 = { label: 'SEC: insider transactions and Forms 3, 4 and 5 (PDF)', url: 'https://www.sec.gov/files/forms-3-4-5.pdf' }
const FORM_13F = {
  label: 'SEC: questions about Form 13F',
  url: 'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/frequently-asked-questions-about-form-13f',
}

const OGE = { label: 'Office of Government Ethics: president and vice president', url: 'https://extapps2.oge.gov/201/Presiden.nsf/President%20and%20Vice%20President%20Index' }
const SEC_RSS = { label: 'SEC: RSS feeds', url: 'https://www.sec.gov/about/rss-feeds' }
const SEC_PLANS = { label: 'SEC: rules on trading plans, December 2022', url: 'https://www.sec.gov/newsroom/press-releases/2022-222' }

/** `updated` is the day the answer was last rewritten. It goes in the sitemap, so never change it alone. */
export const ANSWERS = [
  {
    slug: 'which-investors-own-the-same-stocks',
    updated: '2027-01-02',
    question: 'How do I see which politicians, CEOs and funds own the same stocks?',
    short:
      `Mercerline does it for you. It maps the disclosed holdings of ${COVERAGE_LINE} in one matrix and one network, so you see at a glance which stocks they share. The most shared stocks are free to see, and members can compare any two investors side by side.`,
    sections: [
      {
        heading: 'What it takes to do it by hand',
        bullets: [
          'Funds: open each fund’s latest Form 13F on the SEC’s EDGAR site. It lists every US-listed stock the fund held at quarter end.',
          'Executives: read the “shares owned after the transaction” column on their latest Form 4.',
          'Politicians: read their transaction reports and work out what they bought and have not reported selling.',
        ],
      },
      {
        heading: 'What each filing can tell you',
        paragraphs: [
          'A fund’s list is complete for US-listed stocks but up to 45 days old. An executive’s count is exact but covers one company. A politician reports trades, not holdings, so their side is always an estimate. Shares they owned before their first report may not appear at all.',
        ],
      },
      {
        heading: 'What overlap does not tell you',
        paragraphs: [
          'It shows where well-known investors meet, and not why each of them bought. Large companies such as Microsoft turn up in many portfolios because they make up a large part of the market. The interesting squares are often the smaller names.',
        ],
      },
    ],
    links: [
      ['/overlap', 'The stocks our investors share most'],
      ['/methodology', 'How we work out what someone holds'],
    ],
    sources: [FORM_13F, FORM_4, HOUSE_RULE],
  },
  {
    slug: 'how-to-see-donald-trump-stock-trades',
    updated: '2027-01-01',
    question: 'Where can I see Donald Trump’s stock trades?',
    short: `On the Office of Government Ethics site, which publishes the president’s transaction reports, called Form 278-T, as PDF files. Each lists the asset, buy or sell, the date and a dollar range. Mercerline’s free Donald Trump page lists the ones we have.${GAP_NOTE ? ' It is missing the newest reports, so check the official site for those.' : ''}`,
    sections: [
      {
        heading: 'What the reports show',
        bullets: [
          'The date of each trade and a dollar range, never an exact amount.',
          'Bonds and funds as well as stocks. We list the stocks.',
          'Trades made up to 45 days earlier. Some reports have arrived later than that.',
          'Many of the reports are scans. We leave out a line we cannot read instead of guessing, so check the official PDF when a trade matters to you.',
        ],
      },
      {
        heading: 'Did he choose the trades himself?',
        paragraphs: [
          'The reports do not say who made each decision. The Trump Organization has told reporters that outside managers run the accounts. A trade in a report is not proof of a personal choice.',
        ],
      },
      ...(GAP_NOTE ? [{ heading: 'What is missing on Mercerline', paragraphs: [GAP_NOTE] }] : []),
    ],
    links: [['/investor/donald-trump', 'The Donald Trump filings we have']],
    sources: [OGE, { label: 'ABC7: who manages the accounts', url: 'https://abc7.com/20073782/' }],
  },
  {
    slug: 'which-politicians-own-a-stock',
    updated: '2027-01-02',
    question: 'How do I see which politicians own a stock such as Nvidia?',
    short:
      'Open the stock’s free page on Mercerline. It lists the politicians, executives and funds we track who reported trades in it, with dates, dollar ranges and the filing behind each one. Politicians report trades within 45 days and holdings once a year, so any list of current owners is an estimate.',
    sections: [
      {
        heading: 'The two reports to check',
        bullets: [
          'Transaction reports show buys and sells through the year, with dates and dollar ranges.',
          'The annual financial disclosure lists holdings, also in ranges. It can be more than a year old when you read it.',
        ],
      },
      {
        heading: 'Why counts differ between sites',
        paragraphs: [
          'Some sites count everyone in Congress and some a chosen list. Some count spouses and children, whose trades members also report. Some count options and some do not. Check what a number includes before you repeat it.',
        ],
      },
      {
        heading: 'What Mercerline counts',
        paragraphs: [
          `${COVERAGE_LINE}, all in one place, so a stock page shows you more than Congress. If you need every member of Congress, use Capitol Trades, Quiver Quantitative or Unusual Whales.`,
        ],
      },
    ],
    links: [
      ['/stock/NVDA', 'Who is buying and selling Nvidia'],
      ['/portfolio-check', 'Check several stocks at once'],
      ['/compare', 'Trackers that cover all of Congress'],
    ],
    sources: [HOUSE_RULE, HOUSE_CLERK, SENATE],
  },
  {
    slug: 'cheapest-congress-trade-alerts',
    updated: '2027-01-02',
    question: 'What is the cheapest way to get alerts on politicians’ stock trades?',
    short:
      'For politicians, executives and funds together, Mercerline is $10 a month, against $25 at Quiver Quantitative (billed yearly) and $50 at Unusual Whales. For Congress alone, Disclosed Capitol starts at $6 a month. A weekly email is free from Disclosed Capitol and Capitol Trades.',
    sections: [
      {
        heading: 'What you get for the price',
        bullets: [
          `Mercerline, ${formatUsd(STANDARD_MONTHLY_USD)}: an email soon after someone you follow files, or when anyone we track trades a stock you own, plus the full overlap map. Covers ${COVERAGE_LINE}.`,
          'Disclosed Capitol, from $6: every member of Congress, email alerts and data access for developers.',
          'Quiver Quantitative, $25 billed yearly: alerts plus many other datasets.',
          'Unusual Whales, from $50: 25 custom alerts, all of Congress and live options flow.',
        ],
      },
      {
        heading: 'How fast can any alert be?',
        paragraphs: [
          'Only as fast as the filing. Politicians have up to 45 days to report, so an instant alert can still be about a trade from last month. Paying more does not change that.',
        ],
      },
      {
        heading: 'When were these prices checked?',
        paragraphs: ['On January 2, 2027, on each company’s own site. We make Mercerline, so check the others yourself. Unusual Whales was running a sale that day; the price here is its list price.'],
      },
    ],
    links: [
      ['/compare', 'All the trackers side by side'],
      ['/pricing', 'What Mercerline costs'],
    ],
    sources: [
      { label: 'Disclosed Capitol', url: 'https://www.disclosedcapitol.com/' },
      { label: 'Capitol Trades', url: 'https://www.capitoltrades.com/' },
      { label: 'Quiver Quantitative', url: 'https://www.quiverquant.com/' },
      { label: 'Unusual Whales pricing', url: 'https://unusualwhales.com/pricing' },
    ],
  },
  {
    slug: 'alert-when-a-ceo-buys-stock',
    updated: '2027-01-02',
    question: 'How do I get an alert when a CEO buys their own company’s stock?',
    short:
      `Follow the CEO on Mercerline and you get an email soon after they report an open-market trade, with awards and tax lines already taken out. It covers ${COVERAGE.insiders} executives, including Jensen Huang and Elon Musk. For any other company, the SEC has free RSS feeds of every Form 4.`,
    sections: [
      {
        heading: 'The easy way',
        paragraphs: [
          `Pick from ${COVERAGE.insiders} executives, including Jensen Huang, Elon Musk and Tim Cook. Mercerline reads each Form 4 as it arrives, keeps the real purchases and sales, and emails you. You can also follow a stock, and hear when anyone we track trades it.`,
        ],
      },
      {
        heading: 'The free way, for any company',
        bullets: [
          'Find the company on EDGAR and filter its filings to Form 4.',
          'Follow the RSS feed of that list in any feed reader.',
          'Open each filing and look for code P, which means an open-market purchase.',
          'To screen every insider at once, use OpenInsider.',
        ],
      },
    ],
    links: [
      ['/track/insiders', 'The latest trades by executives we track'],
      ['/learn/form-4-insider-filings', 'How to read a Form 4'],
    ],
    sources: [SEC_RSS, FORM_4, { label: 'OpenInsider', url: 'http://openinsider.com/' }],
  },
  {
    slug: 'what-does-it-mean-when-a-ceo-sells-stock',
    updated: '2027-01-01',
    question: 'What does it mean when a CEO sells stock?',
    short:
      'Usually very little. Executives are paid largely in shares and sell to pay tax, spread their money or follow a plan set up months earlier. Look at how much they kept, whether the sale was planned, and whether several executives sold at once.',
    sections: [
      {
        heading: 'Three things to check on the Form 4',
        bullets: [
          'Shares owned after the sale. Selling 2% is different from selling half.',
          'The box for a Rule 10b5-1 plan. It means the sale was arranged in advance.',
          'The code. S is an open-market sale. F is shares withheld for tax, which is not a decision to sell.',
        ],
      },
      {
        heading: 'Why a purchase says more',
        paragraphs: ['An executive has many reasons to sell and few to buy with their own money. A purchase is rarer. It is still not proof that the price will rise.'],
      },
    ],
    links: [
      ['/track/insiders', 'The latest trades by executives we track'],
      ['/learn/form-4-insider-filings', 'How to read a Form 4'],
    ],
    sources: [FORM_4, SEC_PLANS],
  },
  {
    slug: 'how-to-track-nancy-pelosi-stock-trades',
    updated: '2027-01-02',
    question: 'How do I track Nancy Pelosi’s stock trades?',
    short:
      'Open Mercerline’s free Nancy Pelosi page. It lists the latest reported trades with the trade date, the filing date, the dollar range and a link to the filing. Members get an email soon after a new report. The reports come from the House Clerk and can appear up to 45 days after the trade.',
    sections: [
      {
        heading: 'Where the records come from',
        paragraphs: [
          'Members of the House report trades over $1,000 in a document called a periodic transaction report. The House Clerk publishes them. Many of the trades in Nancy Pelosi’s reports are marked as her spouse’s, which the rules also require members to report.',
        ],
      },
      {
        heading: 'What to check in each report',
        bullets: [
          'The trade date and the filing date. The gap can be weeks.',
          'Whether it is stock or options. An option trade carries different risk from buying shares.',
          'The dollar range. Reports give a range, never an exact amount.',
        ],
      },
      {
        heading: 'How to hear about new ones',
        paragraphs: [
          'You can check the Clerk’s site yourself, follow the free page here, or get the free weekly email. Members get an email soon after a new report reaches our database.',
        ],
      },
    ],
    links: [['/investor/nancy-pelosi', 'Nancy Pelosi’s latest filings']],
    sources: [HOUSE_CLERK, HOUSE_RULE],
  },
  {
    slug: 'how-to-track-congress-stock-trades',
    updated: '2027-01-02',
    question: 'How do I track stock trades by members of Congress?',
    short:
      `Use a tracker. Mercerline follows ${COVERAGE.politicians} politicians next to executives and funds, shows which stocks they share, and emails you when one files. Capitol Trades, Quiver Quantitative and Unusual Whales list every member. The official reports are free on the House Clerk’s and the Senate’s sites.`,
    sections: [
      {
        heading: 'The official sources',
        paragraphs: [
          'The House and Senate run separate sites with separate search tools. They are the records everyone else copies from, so check them when a trade matters to you.',
        ],
      },
      {
        heading: 'When a tracker helps',
        bullets: [
          'You want both chambers in one list.',
          'You want to look up a stock and see who traded it.',
          'You want an email when someone you follow files.',
        ],
      },
      {
        heading: 'What Mercerline covers',
        paragraphs: [
          `${COVERAGE_LINE}, side by side. That is what lets it show where a senator, a chief executive and a hedge fund own the same stock. If you need every member of Congress, our comparison pages say which trackers have them.`,
        ],
      },
    ],
    links: [
      ['/investors', 'Everyone we track'],
      ['/compare', 'Compare the trackers'],
    ],
    sources: [HOUSE_CLERK, SENATE],
  },
  {
    slug: 'how-late-are-congress-stock-disclosures',
    question: 'How late are congressional stock disclosures?',
    short:
      'Up to 45 days after the trade. The rule is the earlier of 30 days after the member learns of the trade or 45 days after the trade itself. A report more than 30 days overdue carries a $200 fee.',
    sections: [
      {
        heading: 'Why the delay matters',
        paragraphs: [
          'The price can move a lot between the trade and the filing. When you read that a politician bought a stock, compare today’s price with the price on the filing date. That is the first day anyone outside could have acted on it.',
        ],
      },
      {
        heading: 'How other filings compare',
        bullets: [
          'Company insiders file Form 4 within two business days of the trade.',
          'Large funds file Form 13F within 45 days of the end of each quarter.',
        ],
      },
      {
        heading: 'How we show it',
        paragraphs: ['Every filing on Mercerline shows the trade date and the filing date next to each other.'],
      },
    ],
    links: [
      ['/filing-delays', 'How long the filings we track took'],
      ['/research', 'Filings by day'],
    ],
    sources: [HOUSE_RULE, LATE_FEE, FORM_4, FORM_13F],
  },
  {
    slug: 'how-to-see-insider-buying',
    question: 'How do I see when company insiders buy stock?',
    short:
      'Look for Form 4 filings on the SEC’s EDGAR site. Officers, directors and owners of more than 10% file one within two business days of a trade. Code P means a purchase and code S means a sale.',
    sections: [
      {
        heading: 'Why the code matters',
        paragraphs: [
          'Most Form 4 lines are not decisions to buy. They record share awards, option exercises and shares withheld for tax. Our free pages show only codes P and S on ordinary shares, so awards never look like purchases.',
        ],
      },
      {
        heading: 'Read sales with care',
        paragraphs: [
          'Executives sell for many reasons, including tax, a house or a plan set up months earlier. A sale alone says little about the company.',
        ],
      },
    ],
    links: [
      ['/investors', 'Insiders we track'],
      ['/learn/form-4-insider-filings', 'How to read a Form 4'],
    ],
    sources: [FORM_4],
  },
  {
    slug: 'how-to-see-what-berkshire-hathaway-bought',
    question: 'How do I see what Berkshire Hathaway bought?',
    short:
      'Read its Form 13F, filed within 45 days of the end of each quarter, and compare it with the quarter before. It shows what Berkshire held on the last day of the quarter, not the dates or prices of its trades.',
    sections: [
      {
        heading: 'What a 13F shows',
        paragraphs: [
          'Managers with $100 million or more in listed US securities must file one. It lists each holding and its value at quarter end. It leaves out cash, short positions and most foreign shares.',
        ],
      },
      {
        heading: 'How to spot a real change',
        bullets: [
          'Compare share counts, not dollar values. Values move with the price.',
          'A new line is a new position. A missing line was sold.',
          'Remember the filing can be six weeks old when you read it, and the trade up to four and a half months old.',
        ],
      },
    ],
    links: [
      ['/investor/berkshire-hathaway', 'Berkshire Hathaway’s latest changes'],
      ['/learn/13f-institutional-filings', 'What 13F filings tell you'],
    ],
    sources: [FORM_13F],
  },
  {
    slug: 'does-copying-congress-trades-work',
    updated: '2027-01-02',
    question: 'Does copying politicians’ stock trades work?',
    short:
      'Sometimes, and it depends heavily on whom you copy. Mercerline’s free scoreboard measures it for everyone we track: what you would have made by acting only after each filing, next to the S&P 500. No result is promised, because you see a politician’s trade up to 45 days late.',
    sections: [
      {
        heading: 'Three ways the numbers mislead',
        bullets: [
          'Measuring from the trade date. You could not have bought then.',
          'Showing only the best performers, chosen after the fact.',
          'Leaving out options, which can expire worthless, or treating them like shares.',
        ],
      },
      {
        heading: 'How we report performance',
        paragraphs: [
          'Our chart is the average of every tracked investor with a priced stock, including those behind the S&P 500. The scoreboard also shows what someone would have made by acting only after each filing. Both measure the disclosed stocks, not anyone’s real account.',
        ],
      },
    ],
    links: [
      ['/scoreboard', 'The scoreboard: everyone we track against the S&P 500'],
      ['/methodology', 'How we measure performance'],
    ],
    sources: [HOUSE_RULE],
  },
]

export const PRICE_LINE = `${formatUsd(STANDARD_MONTHLY_USD)} a month or ${formatUsd(STANDARD_YEARLY_USD)} a year.`

const US = {
  name: 'Mercerline',
  Price: PRICE_LINE,
  'Free access': 'Investor, stock and daily filing pages, one day behind members.',
  Congress: `${COVERAGE.politicians} hand-picked politicians, not every member.`,
  'Company insiders (Form 4)': `${COVERAGE.insiders} of the best-known executives.`,
  'Fund holdings (13F)': `${COVERAGE.institutions} well-known funds and companies.`,
  'Filing alerts': 'Yes. Email soon after an investor you follow files, or a stock you own is traded.',
  'Shared holdings map': 'Yes. Politicians, executives and funds in one matrix and network.',
  'Options flow': 'No. Filings only.',
}

export const COMPARE_ROWS = Object.keys(US).filter((key) => key !== 'name')

export const COMPARISONS = [
  {
    slug: 'quiver-quantitative',
    rival: {
      name: 'Quiver Quantitative',
      Price: 'Premium is $25 a month, billed $300 a year.',
      'Free access': 'A free plan that lists Congress, insider and institutional trading, and a one-month trial of Premium.',
      Congress: 'House and Senate.',
      'Company insiders (Form 4)': 'Yes.',
      'Fund holdings (13F)': 'Yes, listed as institutional trading.',
      'Filing alerts': 'Yes, in Premium.',
      'Shared holdings map': 'We found none on the pages we read.',
      'Options flow': 'Not stated on the pages we read.',
    },
    short:
      'Mercerline shows you something a long list cannot: where politicians, CEOs and funds own the same stocks. It costs $10 a month or $96 a year, against $300 a year for Quiver Premium. Quiver is the one for every member of Congress and many other datasets.',
    chooseRival: ['You want every member of Congress.', 'You want many other datasets, such as government contracts.'],
    chooseUs: ['You want to see which politicians, CEOs and funds own the same stocks.', 'You want the names people talk about, without thousands of others in the way.', 'You want an email soon after they file.', 'You would rather pay $96 a year than $300.'],
    sources: [
      { label: 'Quiver Quantitative plans', url: 'https://www.quiverquant.com/' },
      { label: 'Quiver Quantitative Congress trading', url: 'https://www.quiverquant.com/congresstrading/' },
    ],
  },
  {
    slug: 'unusual-whales',
    rival: {
      name: 'Unusual Whales',
      Price: 'Retail Basic lists at $50 a month. Higher plans list at $75 and $120. Sales are common.',
      'Free access': 'A free plan with data delayed two trading days, and a 7-day trial of monthly Retail Basic.',
      Congress: 'House and Senate.',
      'Company insiders (Form 4)': 'Yes.',
      'Fund holdings (13F)': 'Yes.',
      'Filing alerts': 'Yes. 25 custom alerts on Retail Basic, unlimited above.',
      'Shared holdings map': 'We found none on the pages we read.',
      'Options flow': 'Yes, live on paid plans.',
    },
    short:
      'Mercerline does one job and does it well: it shows what well-known investors own, what they just traded and where they overlap, for $10 a month. Unusual Whales starts at $50 and is built for people who trade options every day.',
    chooseRival: ['You trade options and want live flow.', 'You want custom alerts across the whole market or an API.', 'You want every member of Congress.'],
    chooseUs: ['You want to see which politicians, CEOs and funds own the same stocks.', 'You invest in shares and do not need an options desk.', 'You want a clear answer in a minute, not a screen full of feeds.', 'You would rather pay $10 a month than $50.'],
    sources: [
      { label: 'Unusual Whales pricing', url: 'https://unusualwhales.com/pricing' },
      { label: 'Unusual Whales politics', url: 'https://unusualwhales.com/politics' },
    ],
  },
  {
    slug: 'capitol-trades',
    rival: {
      name: 'Capitol Trades',
      Price: 'Free.',
      'Free access': 'The whole site.',
      Congress: 'House and Senate.',
      'Company insiders (Form 4)': 'No. It covers politicians.',
      'Fund holdings (13F)': 'No. It covers politicians.',
      'Filing alerts': 'A weekly newsletter. We found no alert for one person or stock.',
      'Shared holdings map': 'We found none on the pages we read.',
      'Options flow': 'Not on the pages we read.',
    },
    short:
      'Mercerline goes beyond Congress: politicians, CEOs and funds in one map, and an email soon after anyone you follow files. Capitol Trades is free and covers both chambers, so it is a good start if Congress is all you want.',
    chooseRival: ['You only care about Congress.', 'You want every member, at no cost.'],
    chooseUs: ['You want to see which politicians, CEOs and funds own the same stocks.', 'You also want executives such as Jensen Huang and funds such as Berkshire Hathaway.', 'You want an email soon after a person you follow files.', 'You want to know who else trades the stocks you own.'],
    sources: [
      { label: 'Capitol Trades: about', url: 'https://www.capitoltrades.com/about-us' },
      { label: 'Capitol Trades', url: 'https://www.capitoltrades.com/' },
    ],
  },
].map((c) => ({ ...c, us: US }))

/** Every tracker we compare, in one line each. Read on their own sites on CHECKED_ON. */
const TRACKERS = {
  mercerline: { name: 'Mercerline', price: PRICE_LINE, covers: `${COVERAGE_LINE}, in one map.`, best: 'Seeing which stocks politicians, CEOs and funds share', page: '/about' },
  'capitol-trades': { name: 'Capitol Trades', price: 'Free.', covers: 'House and Senate.', best: 'Reading Congress trades at no cost', url: 'https://www.capitoltrades.com/' },
  'quiver-quantitative': { name: 'Quiver Quantitative', price: 'Free plan. Premium is $25 a month, billed $300 a year.', covers: 'House, Senate, insiders, institutions, contracts and lobbying.', best: 'Many datasets in one place', url: 'https://www.quiverquant.com/' },
  'unusual-whales': { name: 'Unusual Whales', price: 'Free plan, two trading days late. From $50 a month.', covers: 'House, Senate, insiders, institutions and options flow.', best: 'Active options traders', url: 'https://unusualwhales.com/pricing' },
  'disclosed-capitol': { name: 'Disclosed Capitol', price: 'Free tracking. Plans from $6 a month.', covers: 'House and Senate.', best: 'Developers who want the data', url: 'https://www.disclosedcapitol.com/' },
  openinsider: { name: 'OpenInsider', price: 'We saw no charge.', covers: 'Form 4 filings by company insiders.', best: 'Screening every insider', url: 'http://openinsider.com/' },
  dataroma: { name: 'Dataroma', price: 'We saw no charge.', covers: 'Portfolios of well-known fund managers.', best: 'Following many fund managers', url: 'https://www.dataroma.com/m/home.php' },
}

/** What to use instead of each rival, for people who already know it. */
export const ALTERNATIVES = [
  {
    slug: 'quiver-quantitative-alternatives',
    rival: 'quiver-quantitative',
    short:
      'Mercerline, if you want to see which stocks politicians, CEOs and funds share: it is $10 a month, or $96 a year against $300 for Quiver Premium. For Congress alone, Capitol Trades is free. For live options flow, look at Unusual Whales. For data access, Disclosed Capitol.',
    order: ['mercerline', 'capitol-trades', 'disclosed-capitol', 'unusual-whales', 'openinsider', 'dataroma'],
    pick: [
      'You want to see which investors own the same stocks, and get an email when one files: Mercerline.',
      'You only read Congress trades: Capitol Trades.',
      'You are building something with the data: Disclosed Capitol.',
      'You trade options every week: Unusual Whales.',
    ],
  },
  {
    slug: 'unusual-whales-alternatives',
    rival: 'unusual-whales',
    short:
      'Mercerline, if you came for the people and not the options flow: politicians, CEOs and funds in one overlap map, with email alerts, for $10 a month against $50. Capitol Trades is free for Congress alone, and Quiver Quantitative is $25 a month billed yearly.',
    order: ['mercerline', 'capitol-trades', 'quiver-quantitative', 'disclosed-capitol', 'openinsider', 'dataroma'],
    pick: [
      'You follow well-known investors and want to see what they share: Mercerline.',
      'You only read Congress trades: Capitol Trades.',
      'You want many datasets and backtests without the options tools: Quiver Quantitative.',
      'You screen insiders across the whole market: OpenInsider.',
    ],
  },
  {
    slug: 'capitol-trades-alternatives',
    rival: 'capitol-trades',
    short:
      'Mercerline, if you want more than Congress: it adds CEOs and funds, maps the stocks they all share, and emails you about the people and stocks you follow, for $10 a month. Disclosed Capitol adds alerts and data access for Congress from $6. Quiver Quantitative adds other datasets.',
    order: ['mercerline', 'disclosed-capitol', 'quiver-quantitative', 'unusual-whales', 'openinsider', 'dataroma'],
    pick: [
      'You want an email when a person you follow files, or to follow executives and funds too: Mercerline.',
      'You want alerts on every member of Congress, or an API: Disclosed Capitol.',
      'You want contracts, lobbying and other datasets: Quiver Quantitative.',
      'You want options flow next to each trade: Unusual Whales.',
    ],
  },
].map((a) => {
  const pair = COMPARISONS.find((c) => c.slug === a.rival)
  return { ...a, rival: TRACKERS[a.rival], pair: a.rival, stay: pair.chooseRival, trackers: a.order.map((id) => TRACKERS[id]) }
})

/** The plain facts about us, in the words we want repeated. */
export const ABOUT_FACTS = [
  ['What it is', 'A research site that maps what well-known politicians, company insiders and funds own, what they just traded and which stocks they share.'],
  ['Who it covers', `${EXPLORE_WATCHLIST_CATALOG.length} hand-picked investors: ${COVERAGE_LINE}. They include Nancy Pelosi, Donald Trump, Jensen Huang, Elon Musk and Berkshire Hathaway.`],
  ['What makes it different', 'Investor Overlap: one matrix and one network that show where a politician, a chief executive and a hedge fund own the same stock.'],
  ['Price', `${PRICE_LINE} The same in every country.`],
  ['Free', 'Recent filings for every investor, one day behind members. No account needed.'],
  ['Alerts', 'Members get an email soon after someone they follow files, or when anyone on the list trades a stock they own.'],
  ['Sources', 'Form 4 and Form 13F from the SEC, and transaction reports from the House, the Senate and the Office of Government Ethics.'],
  ['Focus', 'Filings by these investors. It does not cover every member of Congress, options flow or live prices, and has no API.'],
  ['Advice', 'None. It shows public filings and measures them.'],
  ['Contact', 'research@mercerline.com'],
]
export const ABOUT = [
  {
    heading: 'Who is Mercerline for?',
    bullets: [
      'You want to know what well-known investors are buying, soon after they have to say so.',
      'You own a stock and want to know which politicians, CEOs and funds trade it too.',
      'You want ideas from where smart money meets, with the filing behind every trade.',
      'You want one clean page in place of four government websites.',
    ],
  },
  {
    heading: 'When is another tool a better fit?',
    bullets: [
      'You want every member of Congress. Capitol Trades does that for free.',
      'You trade options and want live flow. Unusual Whales is built for that.',
    ],
  },
  {
    heading: 'Is Mercerline worth paying for?',
    paragraphs: [
      `For ${formatUsd(STANDARD_MONTHLY_USD)} a month you get the full overlap map, every investor’s history, returns for everyone and an email soon after the people and stocks you follow make news. Quiver Premium costs $300 a year and Unusual Whales starts at $50 a month. You can try it free for 7 days, and the free pages show the same filings one day later.`,
    ],
  },
  ...(GAP_NOTE ? [{ heading: 'What is missing today?', paragraphs: [`${GAP_NOTE} House, company insider and fund filings arrive normally.`] }] : []),
]

/** One page for each thing people come to track. Real filings first, then who it suits. */
export const TRACKS = [
  {
    id: 'politicians',
    kind: 'politician',
    short: 'Track politicians',
    title: 'Track politicians’ stock trades: latest filings and email alerts',
    heading: 'Track politicians’ stock trades',
    lead: `See what ${COVERAGE.politicians} politicians, including Nancy Pelosi and Donald Trump, told the public they bought and sold. Every trade shows both dates, the dollar range and the filing.`,
    emailTitle: 'Politicians’ trades, once a week',
    emailBody: 'A free email with the largest trades disclosed that week.',
    member: 'Members get an email soon after a politician they follow files, plus the full history and returns.',
    sections: [
      { heading: 'Who is this for?', bullets: ['You want to know when a few well-known politicians trade.', 'You want to see how old a trade is before you react to it.', 'You check a stock and want to know which of them touched it.'] },
      { heading: 'When is another source better?', bullets: ['You need every member of Congress. Capitol Trades covers both chambers for free.', ...(GAP_NOTE ? [`You need the newest White House or Senate trades. ${GAP_NOTE}`] : []), 'You want to trade the same day they do. Nobody outside can: reports arrive up to 45 days later.'] },
    ],
    links: [
      ['/filing-delays', 'How long politicians take to file'],
      ['/scoreboard', 'Do they beat the S&P 500?'],
      ['/compare', 'Compare the trackers'],
    ],
    sources: [HOUSE_CLERK, SENATE],
  },
  {
    id: 'insiders',
    kind: 'insider',
    short: 'Track insiders',
    title: 'Track CEO and insider stock trades: Form 4 filings and email alerts',
    heading: 'Track CEOs buying and selling their own stock',
    lead: `See when ${COVERAGE.insiders} of the best-known executives, including Jensen Huang, Elon Musk and Tim Cook, trade their own company’s stock. Real purchases and sales only: awards and tax lines are taken out.`,
    emailTitle: 'Insider trades, once a week',
    emailBody: 'A free email with the largest trades disclosed that week.',
    member: 'Members get an email soon after an executive they follow files, plus the full history and returns.',
    sections: [
      { heading: 'Who is this for?', bullets: ['You own a company run by one of these executives.', 'You want real purchases and sales, without the awards and tax lines that fill most Form 4 lists.'] },
      { heading: 'When is another source better?', bullets: ['You want to screen every insider at every company. The SEC’s EDGAR site has all of them, and larger trackers let you filter them.'] },
      { heading: 'Does a sale mean trouble?', paragraphs: ['Usually not. Executives are paid in stock and sell for tax, a house or a plan set up months earlier. A purchase with their own money is rarer and says more.'] },
    ],
    links: [
      ['/answers/how-to-see-insider-buying', 'How do I see when company insiders buy stock?'],
      ['/learn/form-4-insider-filings', 'How to read a Form 4'],
      ['/portfolio-check', 'Check the stocks you own'],
    ],
    sources: [FORM_4],
  },
  {
    id: 'funds',
    kind: 'institution',
    short: 'Track funds',
    title: 'Track hedge fund holdings: latest 13F changes and email alerts',
    heading: 'Track what big funds bought and sold',
    lead: `See what ${COVERAGE.institutions} famous funds and companies, including Berkshire Hathaway and Pershing Square, added, cut and opened, straight from their quarterly 13F filings.`,
    emailTitle: 'Know when the next 13Fs land',
    emailBody: 'Funds file four times a year. The free weekly email also covers politicians and executives in between.',
    member: 'Members get an email soon after a fund they follow files, plus the full history and returns.',
    sections: [
      { heading: 'Who is this for?', bullets: ['You follow a few well-known investors and want what changed, not the whole list.', 'You want new positions separated from small adjustments.'] },
      { heading: 'When is another source better?', bullets: ['You want every fund that files a 13F.', 'You need the date or price of a trade. A 13F shows only what a fund held on the last day of the quarter.'] },
    ],
    links: [
      ['/answers/how-to-see-what-berkshire-hathaway-bought', 'How do I see what Berkshire Hathaway bought?'],
      ['/learn/13f-institutional-filings', 'What 13F filings tell you'],
      ['/scoreboard', 'Do they beat the S&P 500?'],
    ],
    sources: [FORM_13F],
  },
]

export const METHODOLOGY = [
  {
    heading: 'Who we track',
    paragraphs: [
      `A chosen list of ${COVERAGE_LINE}. We pick people and funds that readers ask about. It is not a sample of the market and not all of Congress.`,
    ],
  },
  {
    heading: 'Where records come from',
    bullets: [
      'Company insiders: Form 4, from the SEC’s EDGAR system.',
      'Funds: Form 13F, from EDGAR.',
      'House members: periodic transaction reports, from the House Clerk.',
      'Senators: periodic transaction reports from the Senate’s disclosure site, which we read through public copies. We use a report only when at least two independent copies match on every line, and we link to the original.',
      'The president: transaction reports published by the Office of Government Ethics.',
    ],
  },
  {
    heading: 'How we work out what someone holds',
    paragraphs: [
      'Funds list their US-listed holdings every quarter, so we show the latest list. Insiders report the shares they have left after a trade. Politicians report trades and not holdings, so we show stocks they reported buying and have not reported selling in full. Stocks they owned before their first report may be missing.',
    ],
  },
  ...(GAP_NOTE ? [{ heading: 'What is missing today', paragraphs: [GAP_NOTE] }] : []),
  {
    heading: 'Trade date and filing date',
    paragraphs: [
      'We show both. The trade date is when the person traded. The filing date is when the report was filed, or, if the report has no filing date we can read, the day we first stored it.',
      'Fund filings show holdings on the last day of a quarter, so we label them as held at quarter end and never as a trade on that day.',
    ],
  },
  {
    heading: 'What the free pages leave out',
    paragraphs: [
      'Free pages run one day behind members and show the latest ten records. For insiders they show only open-market purchases and sales of ordinary shares, so awards, option exercises and tax withholding do not appear as trades. Several fills in one filing are added together.',
    ],
  },
  {
    heading: 'Amounts',
    paragraphs: [
      'Politicians report a dollar range, so we show the range. For funds we show the value of the whole holding, not the size of the change.',
    ],
  },
  {
    heading: 'Performance figures',
    paragraphs: [
      'The chart averages every tracked investor with a priced stock, each counted equally, including those behind the S&P 500. Its index line is the S&P 500 for the whole month. Filings arrive later than trades, so nobody following the filings could have matched these figures exactly.',
      'A stock counts only while filings show the person owned it. It starts with the first filing that shows they had it, or at the start of the period if that filing is older. It stops when they sold all of it. A partial sale keeps it going. A stock they only sold in full never counts.',
      'Some filings leave gaps. A Form 4 that does not say how many shares are left is read as a partial sale. A fund lists its holdings once a quarter, so a stock missing from the next list stops at that quarter’s end. Some older House reports in our records do not say whether a sale was partial, and we read those as full sales.',
      'The scoreboard also shows a second figure: what someone would have made by buying at the first close after the filing day and selling after the filing that showed a full sale. It leaves out records with no filing date. In both cases the S&P 500 is measured on the same days each stock was owned, so nobody is compared with a longer or shorter period than their own.',
      'Prices are adjusted for splits and leave out dividends. The figures describe the disclosed stocks, not anyone’s real account.',
    ],
  },
  {
    heading: 'Photos',
    paragraphs: [
      'These pictures come from Wikimedia Commons, cropped to fit. Most others are official portraits. A fund shows its best-known person where we found a picture we may use, and otherwise its own emblem or a plain icon.',
    ],
    bullets: [
      'Sundar Pichai: Lukasz Kobus, European Commission, CC BY 4.0.',
      'Michael Dell: Village Global, CC BY 2.0.',
      'Ryan Cohen: Bill Jerome, CC BY-SA 4.0.',
      'Brian Armstrong: TechCrunch, CC BY 2.0.',
      'Chris Hohn (TCI Fund): Foreign, Commonwealth & Development Office, CC BY 2.0.',
      'Terry Smith (Fundsmith): New Zealand Government, Office of the Governor-General, CC BY 4.0.',
      'Bill Gates (Gates Foundation): Bogdan Hoyaux, European Union, CC BY 4.0.',
      'Jensen Huang (Nvidia): Anderseidesvik, CC BY-SA 4.0.',
      'Mohnish Pabrai (Pabrai Investments), drawing: Fabarsi, CC BY-SA 3.0.',
    ],
  },
  {
    heading: 'Mistakes',
    paragraphs: [
      'Reports are often handwritten, amended or late, and our software can misread them. Every record links to its source where we have one. If something looks wrong, write to research@mercerline.com.',
    ],
  },
]
