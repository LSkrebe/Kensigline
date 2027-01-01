/**
 * Answers and comparisons. Facts about other products were read on their own pages on the date below.
 * Check them again before changing CHECKED_ON.
 */
import { formatUsd, STANDARD_MONTHLY_USD, STANDARD_YEARLY_USD } from '../billingPlans.js'
import { EXPLORE_WATCHLIST_CATALOG } from '../exploreWatchlistCatalog.js'

export const CHECKED_ON = '2026-12-29'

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

export const ANSWERS = [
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
      Price: 'Premium is $25 a month or $300 a year.',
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
      Price: 'Free, according to its owner 2iQ in 2021 and 2022.',
      'Free access': 'The whole site, according to the same announcements.',
      Congress: 'House and Senate.',
      'Company insiders (Form 4)': 'We could not confirm.',
      'Fund holdings (13F)': 'We could not confirm.',
      'Filing alerts': 'We could not confirm.',
      'Options flow': 'We could not confirm.',
    },
    short:
      'If you only want Congress trades, start with Capitol Trades: it is free and covers both chambers. Mercerline adds executives and funds, and emails members when someone they follow files.',
    chooseRival: ['You only care about Congress.', 'You want every member, at no cost.'],
    chooseUs: ['You also want executives such as Jensen Huang and funds such as Berkshire Hathaway.', 'You want an email when a person you follow files.', 'You want to see which of them own the same stocks.'],
    note: 'We could not read Capitol Trades’ own site when we checked, so its column relies on two announcements by its owner. Check the site for current features.',
    sources: [
      {
        label: '2iQ announcement, August 2021',
        url: 'https://www.prnewswire.com/news-releases/2iq-launches-capitol-trades-a-platform-that-tracks-us-politicians-trades-301345996.html',
      },
      {
        label: '2iQ announcement, February 2022',
        url: 'https://www.prnewswire.com/news-releases/new-updates-to-2iqs-capitoltradescom-brings-even-greater-accountability-to-us-politician-trades-301484075.html',
      },
      { label: 'Capitol Trades', url: 'https://www.capitoltrades.com/' },
    ],
  },
].map((c) => ({ ...c, us: US }))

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
      { heading: 'When should you use something else?', bullets: ['You need every member of Congress. Capitol Trades covers both chambers for free.', 'You want to trade the same day they do. Nobody outside can: reports arrive up to 45 days later.'] },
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
