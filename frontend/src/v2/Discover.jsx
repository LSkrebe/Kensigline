import { useEffect, useState } from 'react'
import { GAP_NOTE } from '../dataStatus.js'
import { entryKey, newSince } from '../exploreReturns.js'
import { useApi } from './data.js'
import { actionWord, day, longDate, percent, plural, usd, yearReturn, nameOf } from './format.js'
import { investorPath, openStake } from './route.js'
import { CompanyLink, Empty, Face, Faces, InvestorLink, Link, Segmented, Source, Waiting } from './ui.jsx'

const SEEN_KEY = 'ml.feed.seen'

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY))
  } catch {
    return null
  }
}

function Entry({ entry, isNew }) {
  const { investor, trades, more } = entry
  const source = trades.find((t) => t.sourceUrl)
  return (
    <li className="entry">
      <div className="entryHead">
        <InvestorLink id={investor.id} size={36} note={`Filed ${day(entry.filedOn)}`} />
        {isNew ? <em>New</em> : null}
        {source ? <Source url={source.sourceUrl} form={source.form} /> : null}
      </div>
      <ul>
        {trades.map((t) => {
          const [word, tone] = actionWord(t)
          return (
            <li key={t.id}>
              <button type="button" className={`linkBtn ${tone}`} onClick={() => openStake(investor.id, t.ticker)} title="Everything on record about this stake">
                {word}
              </button>
              <CompanyLink ticker={t.ticker} company={`${t.company}${t.option ? ' options' : ''}`} />
              <span className="num">{t.amountText ?? <span className="none">Amount not given</span>}</span>
              <time>{t.form === '13F' ? `Held ${day(t.tradedTo)}` : t.tradedTo ? day(t.tradedTo) : ''}</time>
            </li>
          )
        })}
      </ul>
      {more ? (
        <Link className="more" to={investorPath(investor.id)}>
          {more} more in this filing
        </Link>
      ) : null}
    </li>
  )
}

function Feed() {
  const state = useApi('/api/filings/feed')
  const [picked, setPicked] = useState(null)
  const [fresh, setFresh] = useState(() => new Set())
  const [seen] = useState(readSeen)
  const { data } = state

  useEffect(() => {
    if (!data) return
    const all = [...data.mine, ...data.everyone]
    setFresh(newSince(all, seen))
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify({ day: new Date().toISOString().slice(0, 10), keys: all.map(entryKey) }))
    } catch {
      /* storage can be blocked */
    }
  }, [data, seen])

  const following = data ? data.following.investors + data.following.stocks : 0
  const view = picked ?? (following ? 'mine' : 'everyone')
  const entries = data?.[view] ?? []
  return (
    <section className="section">
      <div className="sectionHead">
        <h2>New filings</h2>
        <Segmented label="Whose filings" value={view} onChange={setPicked} options={[['everyone', 'Everyone'], ['mine', 'Your list']]} />
      </div>
      {GAP_NOTE ? <p className="note">{GAP_NOTE}</p> : null}
      {!data ? (
        <Waiting state={state} rows={10} />
      ) : entries.length ? (
        <ul className="feed">
          {entries.map((e) => (
            <Entry key={entryKey(e)} entry={e} isNew={fresh.has(entryKey(e))} />
          ))}
        </ul>
      ) : view === 'mine' && !following ? (
        <Empty>
          You do not follow anyone yet. Press Follow on any investor or company, or <Link to="/settings">choose several at once</Link>. We email you soon after they file.
        </Empty>
      ) : (
        <Empty>Nothing was filed in the last {data.days} days.</Empty>
      )}
    </section>
  )
}

const StakeRow = ({ position, children }) => (
  <li>
    <button type="button" className="rowBtn" onClick={() => openStake(position.investor, position.ticker)}>
      <Face id={position.investor} size={28} />
      <span>
        <b>{position.company}</b>
        <small>{nameOf(position.investor)}</small>
      </span>
      <span className="num">{children}</span>
    </button>
  </li>
)

export function Discover() {
  const state = useApi('/api/overlap/discover')
  const people = useApi('/api/overlap/investors')
  const { data } = state
  const returns = (people.data?.items ?? [])
    .map((i) => ({ ...i, year: yearReturn(i.yearReturn) }))
    .filter((i) => i.year)
    .sort((a, b) => b.yearReturn - a.yearReturn)
    .slice(0, 6)
  return (
    <div className="discover">
      <div className="lede">
        <h1>Discover</h1>
        {data ? (
          <p>
            {plural(data.counts.trades, 'trade')} reported by {plural(data.counts.investors, 'politician or insider', 'politicians and insiders')} in the last {data.days} days.{' '}
            {data.fundsAsOf ? `Funds last reported what they held on ${longDate(data.fundsAsOf)}.` : ''}
          </p>
        ) : (
          <p> </p>
        )}
      </div>

      <section className="section shared">
        <div className="sectionHead">
          <h2>Held by the most investors</h2>
          <Link to="/explore/overlap">Open the overlap</Link>
        </div>
        {data ? (
          <ul>
            {data.widelyHeld.map((c) => (
              <li key={c.ticker}>
                <CompanyLink ticker={c.ticker} company={c.company} />
                <Faces ids={c.investors} max={6} size={26} />
              </li>
            ))}
          </ul>
        ) : (
          <Waiting state={state} rows={2} />
        )}
      </section>

      <div className="columns">
        <Feed />
        <div className="rail">
          {!data ? (
            <Waiting state={state} rows={12} />
          ) : (
            <>
              {data.attention.length ? (
                <section className="section">
                  <div className="sectionHead">
                    <h2>Traded by several people</h2>
                    <Link to="/explore/companies?sort=buyers">All companies</Link>
                  </div>
                  <p className="note">Politicians and insiders, last {data.days} days.</p>
                  <ul className="lines">
                    {data.attention.map((c) => (
                      <li key={c.ticker}>
                        <CompanyLink ticker={c.ticker} company={c.company} />
                        <span className="sides">
                          {c.buyers.length ? (
                            <span>
                              <small className="up">Bought</small>
                              <Faces ids={c.buyers} max={3} />
                            </span>
                          ) : null}
                          {c.sellers.length ? (
                            <span>
                              <small className="down">Sold</small>
                              <Faces ids={c.sellers} max={3} />
                            </span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {data.opened.length ? (
                <section className="section">
                  <div className="sectionHead">
                    <h2>New fund positions</h2>
                    <Link to="/explore/activity?type=new">All new positions</Link>
                  </div>
                  <p className="note">Largest share of each fund’s portfolio first.</p>
                  <ul className="lines">
                    {data.opened.map((p) => (
                      <StakeRow key={p.investor + p.ticker} position={p}>
                        <b>{percent(p.weight)}</b>
                        <small>{usd(p.value)}</small>
                      </StakeRow>
                    ))}
                  </ul>
                </section>
              ) : null}
              {data.exited.length ? (
                <section className="section">
                  <div className="sectionHead">
                    <h2>Funds that got out</h2>
                    <Link to="/explore/activity?type=exited">All exits</Link>
                  </div>
                  <p className="note">What the stake was worth a quarter earlier.</p>
                  <ul className="lines">
                    {data.exited.map((p) => (
                      <StakeRow key={p.investor + p.ticker} position={p}>
                        <b>{usd(p.value) ?? 'Not given'}</b>
                      </StakeRow>
                    ))}
                  </ul>
                </section>
              ) : null}
              {data.pairs.length ? (
                <section className="section">
                  <div className="sectionHead">
                    <h2>Most alike portfolios</h2>
                  </div>
                  <p className="note">Rare shared stocks count for more than common ones.</p>
                  <ul className="lines">
                    {data.pairs.map((p) => (
                      <li key={p.a + p.b}>
                        <Link className="rowBtn" to={`/explore/overlap?view=network&a=${p.a}&b=${p.b}`}>
                          <span className="duo">
                            <Face id={p.a} size={28} />
                            <Face id={p.b} size={28} />
                          </span>
                          <span>
                            <b>{nameOf(p.a)}</b>
                            <small>and {nameOf(p.b)}</small>
                          </span>
                          <span className="num">{plural(p.shared, 'stock')}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </>
          )}
          {returns.length ? (
            <section className="section">
              <div className="sectionHead">
                <h2>Reported stocks, one year</h2>
                <Link to="/explore/investors?sort=yearReturn">All investors</Link>
              </div>
              <p className="note">How the stocks each one reported have moved. Not their own results.</p>
              <ul className="lines">
                {returns.map((i) => (
                  <li key={i.id} className="split">
                    <InvestorLink id={i.id} />
                    <b className={`num ${i.year.tone}`}>{i.year.text}</b>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  )
}
