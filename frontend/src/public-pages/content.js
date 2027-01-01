/**
 * Answers and comparisons. Facts about other products were read on their own pages on the date below.
 * Check them again before changing CHECKED_ON.
 */
import { formatUsd, STANDARD_MONTHLY_USD, STANDARD_YEARLY_USD } from '../billingPlans.js'
import { GAP_NOTE } from '../dataStatus.js'
import { EXPLORE_WATCHLIST_CATALOG } from '../exploreWatchlistCatalog.js'

export const CHECKED_ON = '2027-01-01'

const count = (mode) => EXPLORE_WATCHLIST_CATALOG.filter((p) => p.mode === mode).length
export const COVERAGE = {
  politicians: count('politicians'),
  insiders: count('insiders'),
  institutions: count('institutions'),
}
export const COVERAGE_LINE = `${COVERAGE.politicians} politicians, ${COVERAGE.insiders} company insiders and ${COVERAGE.institutions} funds`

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

/** The investor people know each fund by. They search for the person as often as the fund. */
export const FUND_PEOPLE = {
  'berkshire-hathaway': 'Warren Buffett',
  'pershing-square': 'Bill Ackman',
  'duquesne-family-office': 'Stanley Druckenmiller',
  appaloosa: 'David Tepper',
  'elliott-management': 'Paul Singer',
  baupost: 'Seth Klarman',
  'viking-global': 'Andreas Halvorsen',
  'icahn-capital': 'Carl Icahn',
}

/** `updated` is the day the answer was last rewritten. It goes in the sitemap, so never change it alone. */
export const ANSWERS = [
  {
    slug: 'which-investors-own-the-same-stocks',
    updated: '2027-01-01',
    question: 'How do I see which politicians, CEOs and funds own the same stocks?',
    short:
      'Put their disclosed holdings side by side and count who appears under each stock. Mercerline does this for a chosen list of politicians, executives and funds, as a matrix and a network. Its free overlap page lists the most shared stocks, and members can compare any two investors.',
    sections: [
      {
        heading: 'How to do it by hand',
        bullets: [
          'Funds: open each fund’s latest Form 13F on the SEC’s EDGAR site. It lists every US-listed stock the fund held at quarter end.',
          'Executives: read the “shares owned after the transaction” column on their latest Form 4.',
          'Politicians: read their transaction reports and work out what they bought and have not reported selling.',
        ],
      },
      {
        heading: 'Why the three groups are not equal',
        paragraphs: [
          'A fund’s list is complete for US-listed stocks but up to 45 days old. An executive’s count is exact but covers one company. A politician reports trades, not holdings, so their side is always an estimate. Shares they owned before their first report may not appear at all.',
        ],
      },
      {
        heading: 'What overlap does not tell you',
        paragraphs: [
          'Two people can own a stock for different reasons. Large companies such as Microsoft turn up in many portfolios because they make up a large part of the market. Overlap is a place to start reading, not a reason to buy.',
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
    updated: '2027-01-01',
    question: 'How do I see which politicians own a stock such as Nvidia?',
    short:
      'Look the stock up on a tracker that groups reports by company, then check the reports behind it. Politicians report trades within 45 days and holdings once a year, so any list of owners is an estimate. Mercerline’s free stock pages show which of the politicians we track reported trades in it.',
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
          `We follow ${COVERAGE.politicians} politicians, not all of Congress. For every member of Congress, use Capitol Trades, Quiver Quantitative or Unusual Whales.`,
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
    updated: '2027-01-01',
    question: 'What is the cheapest way to get alerts on politicians’ stock trades?',
    short:
      'Free, if a weekly email is enough: Disclosed Capitol sends weekly trade alerts and Capitol Trades has a weekly newsletter. For more, Disclosed Capitol starts at $6 a month, Mercerline is $10 and also covers executives and funds, Quiver Quantitative is $25 when billed yearly, and Unusual Whales starts at $50.',
    sections: [
      {
        heading: 'What you get for the price',
        bullets: [
          'Disclosed Capitol, from $6: every member of Congress, email alerts and data access for developers.',
          `Mercerline, ${formatUsd(STANDARD_MONTHLY_USD)}: an email soon after someone you follow files, or when anyone we track trades a stock you own. ${COVERAGE_LINE}, not all of Congress.`,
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
        paragraphs: ['On January 1, 2027, on each company’s own site. We make Mercerline, so check the others yourself. Unusual Whales was running a sale that day; the price here is its list price.'],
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
    updated: '2027-01-01',
    question: 'How do I get an alert when a CEO buys their own company’s stock?',
    short:
      'The SEC offers free RSS feeds of company filings, and a Form 4 appears there within two business days of the trade. The feed also carries awards and tax lines, so you have to sort them. Mercerline emails members when one of the executives we track reports an open-market trade.',
    sections: [
      {
        heading: 'The free way',
        bullets: [
          'Find the company on EDGAR and filter its filings to Form 4.',
          'Follow the RSS feed of that list in any feed reader.',
          'Open each filing and look for code P, which means an open-market purchase.',
        ],
      },
      {
        heading: 'The easier way',
        paragraphs: [
          `Mercerline follows ${COVERAGE.insiders} executives, including Jensen Huang, Elon Musk and Tim Cook, and leaves out awards and tax lines. If your company is not on that list, use the SEC feed or a screener that covers every insider, such as OpenInsider.`,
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
    question: 'How do I track Nancy Pelosi’s stock trades?',
    short:
      'Read the periodic transaction reports filed with the House Clerk. Each one lists the asset, buy or sell, the date and a dollar range. They can appear up to 45 days after the trade. Mercerline’s free Nancy Pelosi page lists the latest ones with both dates.',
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
    question: 'How do I track stock trades by members of Congress?',
    short:
      'House reports are on the House Clerk’s site and Senate reports are on the Senate’s disclosure search. Both are free. Trackers such as Capitol Trades, Quiver Quantitative, Unusual Whales and Mercerline collect them in one place, and differ in price, alerts and what else they cover.',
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
          `Mercerline follows a chosen list: ${COVERAGE_LINE}. If you need every member of Congress, use a tracker that covers all of them. Our comparison pages say which do.`,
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
    question: 'Does copying politicians’ stock trades work?',
    short:
      'Nobody can promise that it does. You see the trade up to 45 days late, the amount is only a range, and a few well-known winners get most of the attention. Judge any claim by returns measured from the filing date, across everyone tracked, including the ones who lost to the market.',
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
  Congress: `${COVERAGE.politicians} chosen politicians, not all of Congress.`,
  'Company insiders (Form 4)': `${COVERAGE.insiders} chosen executives.`,
  'Fund holdings (13F)': `${COVERAGE.institutions} chosen funds.`,
  'Filing alerts': 'Email for investors and stocks you follow, for members.',
  'Options flow': 'No.',
}

export const COMPARE_ROWS = Object.keys(US).filter((key) => key !== 'name')

export const COMPARISONS = [
  {
    slug: 'quiver-quantitative',
    rival: {
      name: 'Quiver Quantitative',
      Price: 'Premium is $25 a month, billed $300 a year.',
      'Free access': 'A free plan that lists Congress, insider and institutional trading.',
      Congress: 'House and Senate.',
      'Company insiders (Form 4)': 'Yes.',
      'Fund holdings (13F)': 'Yes, listed as institutional trading.',
      'Filing alerts': 'Yes, in Premium.',
      'Options flow': 'Not stated on the pages we read.',
    },
    short:
      'Quiver covers all of Congress and many other datasets. Mercerline costs less, follows a short list of well-known investors, and shows which stocks they have in common.',
    chooseRival: ['You want every member of Congress.', 'You want many other datasets, such as government contracts.'],
    chooseUs: ['You care about a few dozen well-known names.', 'You want to see which of them own the same stocks.', 'You want the lower price.'],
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
      'Options flow': 'Yes, live on paid plans.',
    },
    short:
      'Unusual Whales is built for active options traders and also covers Congress, insiders and 13F. Mercerline does one job: show what a chosen list of investors disclosed.',
    chooseRival: ['You trade options and want live flow.', 'You want custom alerts across the whole market or an API.', 'You want every member of Congress.'],
    chooseUs: ['You do not trade options flow and would not use most of the tools.', 'You want a short list of people rather than a market screen.', 'You want to see which of them own the same stocks.', 'You want the lower price.'],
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
      'Options flow': 'Not on the pages we read.',
    },
    short:
      'If you only want Congress trades, start with Capitol Trades: it is free and covers both chambers. Mercerline adds executives and funds, and emails members when someone they follow files.',
    chooseRival: ['You only care about Congress.', 'You want every member, at no cost.'],
    chooseUs: ['You also want executives such as Jensen Huang and funds such as Berkshire Hathaway.', 'You want an email when a person you follow files.', 'You want to see which of them own the same stocks.'],
    sources: [
      { label: 'Capitol Trades: about', url: 'https://www.capitoltrades.com/about-us' },
      { label: 'Capitol Trades', url: 'https://www.capitoltrades.com/' },
    ],
  },
].map((c) => ({ ...c, us: US }))

/** Every tracker we compare, in one line each. Read on their own sites on CHECKED_ON. */
const TRACKERS = {
  mercerline: { name: 'Mercerline', price: PRICE_LINE, covers: `${COVERAGE_LINE}. Not all of Congress.`, best: 'Following well-known names and seeing which stocks they share', page: '/about' },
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
      'For Congress alone, use Capitol Trades: it is free. For a few well-known politicians, executives and funds, Mercerline is $10 a month. For live options flow, look at Unusual Whales. For data access, Disclosed Capitol starts at $6 a month.',
    order: ['capitol-trades', 'mercerline', 'disclosed-capitol', 'unusual-whales', 'openinsider', 'dataroma'],
    pick: [
      'You only read Congress trades: Capitol Trades.',
      'You want to see which investors own the same stocks, and get an email when one files: Mercerline.',
      'You are building something with the data: Disclosed Capitol.',
      'You trade options every week: Unusual Whales.',
    ],
  },
  {
    slug: 'unusual-whales-alternatives',
    rival: 'unusual-whales',
    short:
      'If you came for Congress, insider and fund filings rather than options flow, you can pay much less. Capitol Trades is free for Congress, Mercerline is $10 a month for a chosen list of politicians, executives and funds, and Quiver Quantitative is $25 a month billed yearly.',
    order: ['capitol-trades', 'mercerline', 'quiver-quantitative', 'disclosed-capitol', 'openinsider', 'dataroma'],
    pick: [
      'You only read Congress trades: Capitol Trades.',
      'You follow well-known people and do not trade options flow: Mercerline.',
      'You want many datasets and backtests without the options tools: Quiver Quantitative.',
      'You screen insiders across the whole market: OpenInsider.',
    ],
  },
  {
    slug: 'capitol-trades-alternatives',
    rival: 'capitol-trades',
    short:
      'Capitol Trades is free, so look elsewhere only for what it does not do. For emails about one person or stock, or executives and funds too, Mercerline is $10 a month. Disclosed Capitol adds alerts and data access for Congress from $6. Quiver Quantitative adds other datasets.',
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
  ['What it is', 'A website that tracks the stock trades and holdings that politicians, company insiders and funds have to disclose.'],
  ['Who it covers', `A chosen list of ${EXPLORE_WATCHLIST_CATALOG.length}: ${COVERAGE_LINE}.`],
  ['What is different', 'It shows which of these investors own the same stocks, as a matrix and a network.'],
  ['Price', `${PRICE_LINE} The same in every country.`],
  ['Free', 'Recent filings for every investor, one day behind members. No account needed.'],
  ['Alerts', 'Members get an email soon after someone they follow files, or when anyone on the list trades a stock they own.'],
  ['Sources', 'Form 4 and Form 13F from the SEC, and transaction reports from the House, the Senate and the Office of Government Ethics.'],
  ['What it leaves out', 'Most of Congress, options flow, live prices and an API.'],
  ['Advice', 'None. It shows public filings and measures them.'],
  ['Contact', 'research@mercerline.com'],
]
export const ABOUT = [
  {
    heading: 'Who is Mercerline for?',
    bullets: [
      'People who follow a few dozen well-known names and want to know when they trade.',
      'People who own a stock and want to know who else on the list bought or sold it.',
      'People who want the trade date and the filing date next to each other.',
    ],
  },
  {
    heading: 'Who should use something else?',
    bullets: [
      'You want every member of Congress. Capitol Trades does that for free.',
      'You trade options and want live flow. Unusual Whales is built for that.',
      'You want to copy trades the same day. Nobody can: filings arrive days or weeks after the trade.',
    ],
  },
  {
    heading: 'Is Mercerline worth paying for?',
    paragraphs: [
      'Try the free pages first. They show the same filings a day later. Paying makes sense if you want the email when someone files, the full history, or the full overlap matrix. If you only look once a month, the free pages are enough.',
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
    lead: `The newest stock trades disclosed by ${COVERAGE.politicians} politicians, including Nancy Pelosi and Donald Trump, with the trade date, the filing date and the dollar range.`,
    emailTitle: 'Politicians’ trades, once a week',
    emailBody: 'A free email with the largest trades disclosed that week.',
    member: 'Members get an email soon after a politician they follow files, plus the full history and returns.',
    sections: [
      { heading: 'Who is this for?', bullets: ['You want to know when a few well-known politicians trade.', 'You want to see how old a trade is before you react to it.', 'You check a stock and want to know which of them touched it.'] },
      { heading: 'When should you use something else?', bullets: ['You need every member of Congress. Capitol Trades covers both chambers for free.', ...(GAP_NOTE ? [`You need the newest White House or Senate trades. ${GAP_NOTE}`] : []), 'You want to trade the same day they do. Nobody outside can: reports arrive up to 45 days later.'] },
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
    lead: `The newest open-market trades by ${COVERAGE.insiders} executives, including Jensen Huang, Elon Musk and Tim Cook. Awards and tax withholding are left out.`,
    emailTitle: 'Insider trades, once a week',
    emailBody: 'A free email with the largest trades disclosed that week.',
    member: 'Members get an email soon after an executive they follow files, plus the full history and returns.',
    sections: [
      { heading: 'Who is this for?', bullets: ['You own a company run by one of these executives.', 'You want real purchases and sales, without the awards and tax lines that fill most Form 4 lists.'] },
      { heading: 'When should you use something else?', bullets: ['You want to screen every insider at every company. The SEC’s EDGAR site has all of them, and larger trackers let you filter them.'] },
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
    lead: `The newest holdings changes at ${COVERAGE.institutions} funds, including Berkshire Hathaway and Pershing Square, from their quarterly 13F filings.`,
    emailTitle: 'Know when the next 13Fs land',
    emailBody: 'Funds file four times a year. The free weekly email also covers politicians and executives in between.',
    member: 'Members get an email soon after a fund they follow files, plus the full history and returns.',
    sections: [
      { heading: 'Who is this for?', bullets: ['You follow a few well-known investors and want what changed, not the whole list.', 'You want new positions separated from small adjustments.'] },
      { heading: 'When should you use something else?', bullets: ['You want every fund that files a 13F.', 'You need the date or price of a trade. A 13F shows only what a fund held on the last day of the quarter.'] },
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
      'Senators: periodic transaction reports, from the Senate’s disclosure site.',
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
    heading: 'Mistakes',
    paragraphs: [
      'Reports are often handwritten, amended or late, and our software can misread them. Every record links to its source where we have one. If something looks wrong, write to research@mercerline.com.',
    ],
  },
]
