import { useEffect, useMemo, useState } from 'react'
import { fetchJsonSafe } from './api.js'
import { GAP_NOTE } from './dataStatus.js'
import { entryKey, matchesEntry, newSince } from './exploreReturns.js'
import './memberHome.css'
import { ACTIONS, isDown, longDate, waitDays, waitText } from './public-pages/filingText.js'

const SEEN_KEY = 'ml.feed.seen'
const REFRESH_MS = 5 * 60_000

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY))
  } catch {
    return null
  }
}

function writeSeen(entries) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ day: new Date().toISOString().slice(0, 10), keys: entries.map(entryKey) }))
  } catch {
    /* storage can be blocked */
  }
}

function Trade({ trade, onCompanyClick }) {
  const wait = waitText(waitDays(trade)).replace('Same day', 'the same day')
  return (
    <li className="mfTrade">
      <span className={`mfAction ${isDown(trade) ? 'isDown' : 'isUp'}`}>{ACTIONS[trade.action]}</span>
      <button type="button" className="mfStock" onClick={() => onCompanyClick?.({ ticker: trade.ticker })}>
        {trade.company}
        {trade.option ? ' options' : ''} <small>{trade.ticker}</small>
      </button>
      <span className="mfAmount">{trade.amountText ?? 'Amount not given'}</span>
      <span className="mfWhen">
        {trade.form === '13F' ? 'Held at' : 'Traded'} {trade.tradedTo ? longDate(trade.tradedTo) : 'an unknown date'}
        {wait ? `, reported ${wait}${wait.startsWith('the') ? '' : ' later'}` : ''}
      </span>
    </li>
  )
}

function Entry({ entry, isNew, onInvestorClick, onCompanyClick }) {
  const { investor, trades, more } = entry
  const open = () => onInvestorClick?.({ name: investor.name, actorSlug: investor.id, mode: `${investor.kind}s` })
  const source = trades.find((t) => t.sourceUrl)
  return (
    <li className="mfEntry">
      <button type="button" className="mfWho" onClick={open}>
        <img src={`/investors/thumbs/${investor.id}.webp`} alt="" width={48} height={48} loading="lazy" />
        <span>
          <strong>{investor.name}</strong>
          <small>Filed {longDate(entry.filedOn)}</small>
        </span>
        {isNew ? <em>New</em> : null}
      </button>
      <ul className="mfTrades">
        {trades.map((trade) => (
          <Trade key={trade.id} trade={trade} onCompanyClick={onCompanyClick} />
        ))}
      </ul>
      <p className="mfMore">
        {more ? (
          <button type="button" onClick={open}>
            {more} more {more === 1 ? 'trade' : 'trades'} in this filing
          </button>
        ) : null}
        {source ? (
          <a href={source.sourceUrl} target="_blank" rel="noreferrer">
            Read the filing
          </a>
        ) : null}
      </p>
    </li>
  )
}

/** Every trade in one stock by the people and funds we follow, newest filing first. */
export function StockFeed({ ticker, onInvestorClick }) {
  const [state, setState] = useState({ ticker: null, entries: null })

  useEffect(() => {
    if (!ticker) return undefined
    let live = true
    void fetchJsonSafe(`/api/filings/feed?ticker=${encodeURIComponent(ticker)}`, { timeoutMs: 20000 }).then((res) => {
      if (live) setState({ ticker, entries: res.ok ? res.data.everyone : null })
    })
    return () => {
      live = false
    }
  }, [ticker])

  if (state.ticker !== ticker) return <p className="mfEmpty">Loading trades in {ticker}</p>
  if (!state.entries) return <p className="mfEmpty">Could not load the trades. Check your connection, then reload.</p>
  if (!state.entries.length) return <p className="mfEmpty">Nobody we follow has reported a trade in {ticker}.</p>
  return (
    <div className="mhInline">
      <ul className="mfList">
        {state.entries.map((entry) => (
          <Entry key={entryKey(entry)} entry={entry} onInvestorClick={onInvestorClick} />
        ))}
      </ul>
    </div>
  )
}

/** The newest filings with what was traded, by the people and stocks the member follows, or by everyone. */
export function MemberFeed({ query = '', onInvestorClick, onCompanyClick, onChooseClick }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [picked, setPicked] = useState(null)
  const [fresh, setFresh] = useState(() => new Set())

  useEffect(() => {
    let live = true
    let loadedAt = 0
    const seen = readSeen()
    const load = async () => {
      loadedAt = Date.now()
      const res = await fetchJsonSafe('/api/filings/feed', { timeoutMs: 20000 })
      if (!live) return
      setFailed(!res.ok)
      if (!res.ok) return
      const all = [...res.data.mine, ...res.data.everyone]
      setData(res.data)
      setFresh(newSince(all, seen))
      writeSeen(all)
    }
    // A tab left open for hours should not show this morning's list.
    const onShow = () => {
      if (document.visibilityState === 'visible' && Date.now() - loadedAt > REFRESH_MS) void load()
    }
    void load()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])

  const follows = data ? data.following.investors + data.following.stocks : 0
  const view = picked ?? (data && !follows ? 'everyone' : 'mine')
  const entries = useMemo(() => (data?.[view] ?? []).filter((e) => matchesEntry(e, query)), [data, view, query])

  return (
    <section className="mfFeed" aria-labelledby="feed-title">
      <div className="mhHead">
        <h1 id="feed-title">New filings</h1>
        <div className="mhTabs" role="group" aria-label="Whose filings">
          {[
            ['mine', 'Your list'],
            ['everyone', 'Everyone'],
          ].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setPicked(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {data && !follows ? (
        <p className="mfPrompt">
          You are not following anyone yet. Pick people and stocks, and we email you soon after a new filing.{' '}
          <button type="button" onClick={onChooseClick}>
            Choose who to follow
          </button>
        </p>
      ) : null}
      {!data ? (
        <p className="mfEmpty" role="status">
          {failed ? 'Could not load the filings. Check your connection, then reload.' : 'Loading the newest filings'}
        </p>
      ) : entries.length ? (
        <ul className="mfList">
          {entries.map((entry) => (
            <Entry
              key={entryKey(entry)}
              entry={entry}
              isNew={fresh.has(entryKey(entry))}
              onInvestorClick={onInvestorClick}
              onCompanyClick={onCompanyClick}
            />
          ))}
        </ul>
      ) : (
        <p className="mfEmpty">
          {query
            ? `No recent filings match “${query.trim()}”.`
            : view === 'mine' && follows
              ? `Nothing on your list was filed in the last ${data.days} days.`
              : view === 'mine'
                ? 'Your list is empty.'
                : `No filings in the last ${data.days} days.`}
        </p>
      )}
      {GAP_NOTE ? <p className="mhNote">{GAP_NOTE}</p> : null}
    </section>
  )
}
