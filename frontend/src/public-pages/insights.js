/** Pages built on our own figures, the portfolio check, and one page for each thing people come to track. */
import { ANSWERS, CHECKED_ON, COMPARE_ROWS, COMPARISONS, TRACKS } from './content.js'
import { emailForm, esc, link, longDate, memberCta } from './html.js'
import { GAP_NAMES, GAP_NOTE } from '../dataStatus.js'
import { delayNote, filingTable, hero, linkCards, plural, portrait, section, sourceList } from './pages.js'

const signed = (fraction) => {
  const n = Math.round(fraction * 1000) / 10
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`
}
const tone = (n) => `<span class="act ${n < 0 ? 'down' : 'up'}">${signed(n)}</span>`
const cell = (label, html) => `<td data-label="${label}"><span>${html}</span></td>`

export function scoreboardPage(data) {
  const { traded, follower, people } = data
  const [best] = people
  const worst = people.at(-1)
  const beat = `${traded.beat} of ${traded.people}`
  const lead = `${beat} beat the S&P 500 over the year to ${longDate(data.end)}. The stocks they disclosed averaged ${signed(traded.average)}. The index averaged ${signed(traded.index)} on the same days.`
  return {
    path: '/scoreboard',
    title: `Do politicians, CEOs and funds beat the S&P 500? ${beat} did | Mercerline`,
    description: `Politicians, CEOs and funds: ${lead}`,
    image: `https://api.mercerline.com/api/public/card.png?board=1&v=${data.end}`,
    trail: [['/', 'Home'], [null, 'Scoreboard']],
    body: `<article>${hero('Scoreboard', 'Do famous investors beat the S&P 500?', lead)}
${
  follower
    ? section({
        heading: 'What if you had copied them?',
        paragraphs: [
          `You would have averaged ${signed(follower.average)}, and ${follower.beat} of ${follower.people} would have beaten the S&P 500 for you. On their own dates the same ${follower.people} averaged ${signed(follower.tradedAverage)}.`,
          'You can only act once a filing is public. This assumes you bought at the first close after the filing day, and sold after the filing that showed they had sold everything.',
        ],
      })
    : ''
}
<section><h2>Everyone, one year</h2><div class="tableWrap"><table class="board"><thead><tr><th>Investor</th><th>Stocks</th><th>Their stocks</th><th>S&amp;P 500, same days</th><th>If you copied</th></tr></thead><tbody>${people
      .map(
        (p) =>
          `<tr id="${esc(p.investor.id)}"><td>${link(`/investor/${p.investor.id}`, p.investor.name)}</td><td>${p.stocks}</td><td>${tone(p.traded)}</td><td>${signed(p.index)}</td><td>${p.filed == null ? 'Not enough data' : tone(p.filed)}</td></tr>`,
      )
      .join('')}</tbody></table></div>
<p class="fine">Sorted by how far they beat the index. ${esc(longDate(data.start))} to ${esc(longDate(data.end))}, updated after each market close. The S&amp;P 500 returned ${signed(data.spy)} over the full year.</p></section>
${section({
  heading: 'How to read this',
  bullets: [
    'A stock counts only while filings show the person owned it, and the index is measured on those same days. A stock they only sold in full does not count.',
    `Best and worst can rest on very few stocks. ${best.investor.name} is first with ${plural(best.stocks, 'stock')}, ${worst.investor.name} is last with ${plural(worst.stocks, 'stock')}.`,
    'Every stock counts the same, because reports give ranges or leave sizes out. A real portfolio does not work like that.',
    'Prices leave out dividends, taxes and trading costs, for them and for the index. Options are not included.',
    ...(GAP_NOTE ? [`${GAP_NOTE} This affects ${GAP_NAMES.join(', ')}.`] : []),
    'This is a list we chose, not a sample of all politicians or funds. Past results say nothing certain about the future.',
  ],
})}</article>
${linkCards([
  ['/methodology', 'How we measure this'],
  ['/filing-delays', 'How late the filings are'],
  ['/answers/does-copying-congress-trades-work', 'Does copying politicians’ stock trades work?'],
])}
<p class="fine">Writing about this? You can quote these figures with a link to this page. Ask for the data: ${link('mailto:research@mercerline.com', 'research@mercerline.com')}.</p>
${emailForm({ source: 'scoreboard', title: 'See what they file next', body: 'A free weekly email with the largest disclosed trades.' })}`,
  }
}

const GROUPS = {
  politician: ['Politicians', 'After the trade'],
  insider: ['Company insiders', 'After the trade'],
  institution: ['Funds', 'After the quarter ends'],
}

export function filingDelaysPage({ groups, overLimit, politicians }) {
  const days = (n) => plural(Math.round(n * 10) / 10, 'day')
  const first = groups.find((g) => g.kind === 'politician') ?? groups[0]
  const share = overLimit ? Math.round((overLimit.trades / overLimit.of) * 1000) / 10 : null
  const lead = `Half of the trades by the ${GROUPS[first.kind][0].toLowerCase()} we track took more than ${days(first.median)} to become public in the last year.`
  return {
    path: '/filing-delays',
    title: `How late are politicians’, CEOs’ and funds’ trade filings? | Mercerline`,
    description: `${lead} Compare politicians, company insiders and funds.`,
    trail: [['/', 'Home'], [null, 'Filing delays']],
    body: `<article>${hero('Filing delays', 'How long before you hear about a trade?', lead)}
<section><div class="tableWrap"><table class="filings"><thead><tr><th>Who</th><th>Usual wait</th><th>Longest</th><th>Counted from</th><th>Records</th></tr></thead><tbody>${groups
      .map((g) => `<tr>${cell('Who', GROUPS[g.kind][0])}${cell('Usual wait', days(g.median))}${cell('Longest', days(g.longest))}${cell('Counted from', GROUPS[g.kind][1])}${cell('Records', g.trades.toLocaleString('en-US'))}</tr>`)
      .join('')}</tbody></table></div><p class="fine">The usual wait is the median: half were faster, half were slower. Last 12 months.</p></section>
${
  overLimit
    ? section({
        heading: `How many took longer than ${overLimit.days} days?`,
        paragraphs: [
          `${overLimit.trades.toLocaleString('en-US')} of ${overLimit.of.toLocaleString('en-US')} trades by the politicians we track (${share}%) were filed more than ${overLimit.days} days after the trade.`,
          'That does not prove a broken rule. Corrected reports repeat old trades with a new filing date, and dates on the forms can be wrong.',
        ],
      })
    : ''
}
${
  politicians.length
    ? `<section><h2>Usual wait by politician</h2><div class="tableWrap"><table class="filings"><thead><tr><th>Politician</th><th>Usual wait</th><th>Trades</th></tr></thead><tbody>${politicians
        .map((p) => `<tr>${cell('Politician', link(`/investor/${p.investor.id}`, p.investor.name))}${cell('Usual wait', days(p.median))}${cell('Trades', p.trades)}</tr>`)
        .join('')}</tbody></table></div><p class="fine">Only people with at least five trades. We leave out records with no filing date, and waits over a year.</p></section>`
    : ''
}</article>
${linkCards([
  ['/answers/how-late-are-congress-stock-disclosures', 'The rules and the fee for filing late'],
  ['/scoreboard', 'What the wait costs someone who copies them'],
])}
${emailForm({ source: 'filing-delays', title: 'Hear about it when it becomes public', body: 'A free weekly email with the largest disclosed trades.' })}
${memberCta('Members get an email soon after someone they follow files.')}`,
  }
}

export function portfolioCheckPage() {
  return {
    path: '/portfolio-check',
    title: 'Which politicians, CEOs and funds trade your stocks? Free check | Mercerline',
    description: 'Type your stock symbols and see which tracked politicians, executives and funds disclosed trades in them. Free, no account.',
    trail: [['/', 'Home'], [null, 'Check my stocks']],
    body: `${hero('Free check', 'Who else is trading your stocks?', 'Type the symbols you own. We show which politicians, executives and funds filed trades in them in the last year.')}
<form class="check" data-check>
  <label for="check-input">Stock symbols</label>
  <textarea id="check-input" name="tickers" rows="2" placeholder="NVDA, AAPL, MSFT" autocapitalize="characters" autocomplete="off" spellcheck="false" required></textarea>
  <button class="btn" type="submit">Check my stocks</button>
  <p class="fine" role="status" data-check-status>Up to 50 symbols. No account needed, and we do not store what you check.</p>
</form>
<section data-check-results hidden><h2 tabindex="-1">Results</h2><ul class="list" data-check-list></ul><p class="fine" data-check-none></p></section>
<div data-check-email hidden>${emailForm({ source: 'portfolio-check', title: 'Tell me when this changes', body: 'A free weekly email. Trades in your stocks come first. If you sign up, we save the symbols with your email, never amounts.' })}
${memberCta('Members get an email soon after anyone we track files a trade in their stocks.')}</div>
${linkCards([
  ['/investors', 'Everyone we track'],
  ['/stocks', 'Stocks with the most filings'],
])}`,
  }
}

export function trackPage(id, data) {
  const t = TRACKS.find((item) => item.id === id)
  const { items } = data
  const names = [...new Map(items.map((f) => [f.investor.id, f.investor])).values()].slice(0, 6)
  return {
    path: `/track/${t.id}`,
    title: `${t.title} | Mercerline`,
    description: t.lead,
    trail: [['/', 'Home'], [null, t.short]],
    body: `<article>${hero(t.short, t.heading, t.lead)}
${items.length ? `<section><h2>Latest filings</h2>${filingTable(items)}<p class="fine">${esc(delayNote(data.delayHours))} ${link('/methodology', 'How we collect this')}.</p></section>` : ''}
${names.length ? `<section><h2>Filed most recently</h2><ul class="people">${names.map((i) => `<li><a href="/investor/${esc(i.id)}">${portrait(i.id)}<span>${esc(i.name)}</span></a></li>`).join('')}</ul></section>` : ''}
${emailForm({ source: `track:${t.id}`, title: t.emailTitle, body: t.emailBody })}
${t.sections.map(section).join('')}</article>
${memberCta(t.member)}
${linkCards(t.links)}
${sourceList(t.sources)}`,
  }
}

/** One table for everyone who is still choosing. The pages behind it go deeper. */
export function compareIndexPage() {
  const all = [{ name: 'Mercerline', values: COMPARISONS[0].us }, ...COMPARISONS.map((c) => ({ name: c.rival.name, values: c.rival, slug: c.slug }))]
  return {
    path: '/compare',
    title: 'Best congressional and insider trade trackers compared: price, coverage, alerts | Mercerline',
    description: 'Mercerline, Quiver Quantitative, Unusual Whales and Capitol Trades side by side: price, free access, coverage and alerts, and who each one suits.',
    trail: [['/', 'Home'], [null, 'Compare']],
    body: `<article>${hero('Compare', 'Which trade tracker should you use?', 'We make one of these, so check our facts. Capitol Trades is the free choice for Congress alone. Quiver costs less and has many other datasets. Unusual Whales suits options traders. Mercerline suits people who follow a few well-known politicians, executives and funds.')}
<section><h2>Side by side</h2><div class="tableWrap"><table class="compare wide"><thead><tr><th scope="col"><span class="sr">Feature</span></th>${all
      .map((p) => `<th scope="col">${p.slug ? link(`/compare/${p.slug}`, p.name) : esc(p.name)}</th>`)
      .join('')}</tr></thead><tbody>${COMPARE_ROWS.map(
      (row) => `<tr><th scope="row">${esc(row)}</th>${all.map((p) => `<td data-label="${esc(p.name)}">${esc(p.values[row])}</td>`).join('')}</tr>`,
    ).join('')}</tbody></table></div>
<p class="fine">Checked ${esc(longDate(CHECKED_ON))}. Prices change, so confirm on each site. We could not read Capitol Trades’ own site, so its column relies on two announcements by its owner.</p></section>
${COMPARISONS.map((c) => section({ heading: `When is ${c.rival.name} the better choice?`, bullets: c.chooseRival })).join('')}
${section({ heading: 'When is Mercerline the better choice?', bullets: ['You follow a few dozen well-known names, not all of Congress.', 'You want politicians, executives and funds in one format, with the trade date next to the filing date.', 'You want an email when a person you follow, or anyone we track in a stock you own, files.'] })}</article>
<section><h2>One to one</h2>${linkCards(COMPARISONS.map((c) => [`/compare/${c.slug}`, `Mercerline or ${c.rival.name}`, c.short]))}</section>
<section><h2>Before you choose</h2>${linkCards([
      ['/scoreboard', 'Do famous investors beat the S&P 500?', 'Our figures for everyone we track'],
      ...ANSWERS.filter((a) => a.slug.startsWith('how-to-track-congress')).map((a) => [`/answers/${a.slug}`, a.question]),
    ])}</section>
${emailForm({ source: 'compare', title: 'Try ours for free', body: 'A weekly email with the largest disclosed trades. No card.' })}`,
  }
}
