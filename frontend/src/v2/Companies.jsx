import { useEffect, useState } from 'react'
import { useApi, usePages } from './data.js'
import { day, KINDS_PLURAL, percent, plural, usd, nameOf } from './format.js'
import { openStake, useQuery } from './route.js'
import { Moves } from './Investors.jsx'
import { ActivityTable, Change, CompanyLink, Empty, Faces, Facts, FollowButton, InvestorLink, Link, PageHead, PositionSize, Quarters, Section, Segmented, Select, Square, Waiting } from './ui.jsx'

const SORTS = [['holders', 'Most investors'], ['value', 'Most fund money'], ['buyers', 'Most buyers'], ['sellers', 'Most sellers'], ['company', 'Name']]

export function Companies() {
  const [params, setParams] = useQuery()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = params.get('q') ?? ''
  const kind = params.get('kind') ?? ''
  const sort = params.get('sort') ?? 'holders'
  const set = (patch) => setParams(patch, { replace: true })
  const list = usePages(`/api/overlap/companies?q=${encodeURIComponent(q)}&kind=${kind}&sort=${sort}`)

  useEffect(() => {
    if (text.trim() === q) return undefined
    const t = setTimeout(() => setParams({ q: text.trim() }, { replace: true }), 220)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, q])

  return (
    <>
      <PageHead title="Companies" lead={list.total == null ? ' ' : `${list.total.toLocaleString('en-US')} ${list.total === 1 ? 'company' : 'companies'} with at least one tracked investor.`} />
      <div className="filters">
        <input type="search" className="input" placeholder="Company or symbol" aria-label="Company or symbol" value={text} onChange={(e) => setText(e.target.value)} />
        <Segmented label="Held by" value={kind} options={[['', 'All'], ...Object.entries(KINDS_PLURAL)]} onChange={(k) => set({ kind: k })} />
        <Select label="Sort" value={sort} options={SORTS} onChange={(s) => set({ sort: s })} />
      </div>
      {list.loading || list.failed ? (
        <Waiting state={list} rows={14} />
      ) : list.items.length ? (
        <>
          <div className="tableWrap">
            <table className="table directory">
              <thead>
                <tr>
                  <th>Company</th>
                  <th className="num">Investors</th>
                  <th>Who</th>
                  <th className="num" title="Only funds disclose what their stakes are worth">Held by funds</th>
                  <th className="num" title="People: last 90 days. Funds: last report.">Buyers</th>
                  <th className="num" title="People: last 90 days. Funds: last report.">Sellers</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((c) => (
                  <tr key={c.ticker}>
                    <td className="cStock">
                      <CompanyLink ticker={c.ticker} company={c.company} />
                    </td>
                    <td className="num" data-label="Investors">
                      <b>{c.holders}</b>
                    </td>
                    <td className="cFaces">
                      <Faces ids={c.investors} max={5} />
                    </td>
                    <td className="num" data-label="Held by funds">{c.value ? usd(c.value) : <span className="quiet">—</span>}</td>
                    <td className="num" data-label="Buyers">{c.buyers ? <span className="up">{c.buyers}</span> : <span className="quiet">0</span>}</td>
                    <td className="num" data-label="Sellers">{c.sellers ? <span className="down">{c.sellers}</span> : <span className="quiet">0</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.next != null ? (
            <button type="button" className="btn wide" disabled={list.busy} onClick={() => void list.more()}>
              {list.busy ? 'Loading' : 'Show more'}
            </button>
          ) : null}
        </>
      ) : (
        <Empty>{q ? `No tracked investor holds “${q}”.` : 'Nothing to show.'}</Empty>
      )}
    </>
  )
}

/** Closing prices from the same history the one-year figures use. Left out when we have none. */
function PriceLine({ ticker }) {
  const { data } = useApi(`/api/disclosure-prices?ticker=${encodeURIComponent(ticker)}`)
  const [at, setAt] = useState(null)
  const bars = (data?.bars ?? []).filter((b) => Number.isFinite(b.close)).slice(-252)
  if (bars.length < 20) return null
  const W = 600
  const H = 150
  const lows = Math.min(...bars.map((b) => b.close))
  const highs = Math.max(...bars.map((b) => b.close))
  const x = (i) => (i / (bars.length - 1)) * W
  const y = (c) => H - 6 - ((c - lows) / (highs - lows || 1)) * (H - 12)
  const shown = bars[at ?? bars.length - 1]
  return (
    <Section title="Price, one year" note={`$${shown.close.toFixed(2)} at the close on ${day(shown.day)}`}>
      <svg
        className="price"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${ticker} closing price over a year, from $${bars[0].close.toFixed(2)} to $${bars.at(-1).close.toFixed(2)}`}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          setAt(Math.max(0, Math.min(bars.length - 1, Math.round(((e.clientX - box.left) / box.width) * (bars.length - 1)))))
        }}
        onPointerLeave={() => setAt(null)}
      >
        <path d={bars.map((b, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(b.close).toFixed(1)}`).join('')} />
        {at == null ? null : <line x1={x(at)} x2={x(at)} y1="0" y2={H} />}
      </svg>
    </Section>
  )
}

export function CompanyPage({ ticker }) {
  const state = useApi(`/api/overlap/company?ticker=${encodeURIComponent(ticker)}`)
  const { data } = state
  return (
    <>
      <header className="profile">
        <div>
          <h1>{data?.company ?? ticker}</h1>
          <p>{ticker}</p>
        </div>
        <div className="profileActs">
          <Link className="btn" to={`/explore/overlap?view=network&c=${encodeURIComponent(ticker)}`}>
            See in the network
          </Link>
          <FollowButton kind="tickers" id={ticker} name={ticker} />
        </div>
      </header>
      {!data ? (
        <Waiting state={state} rows={14} missing={`None of the investors we track has reported a trade or a stake in ${ticker}.`} />
      ) : (
        <>
          <Facts
            items={[
              ['Tracked investors', `${data.totals.holders} of ${data.totals.of}`],
              ['Held by funds', data.totals.value ? usd(data.totals.value) : 'None'],
              ['Opened', data.counts.new, 'People: last 90 days. Funds: last report.'],
              ['Added', data.counts.added, 'People: last 90 days. Funds: last report.'],
              ['Reduced', data.counts.reduced, 'People: last 90 days. Funds: last report.'],
              ['Got out', data.counts.exited, 'People: last 90 days. Funds: last report.'],
            ]}
          />
          <div className="columns">
            <div>
              <Section title="Who holds it" note="Largest disclosed stakes first. Politicians and insiders do not disclose a value.">
                {data.holders.length ? (
                  <div className="tableWrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Investor</th>
                          <th className="num">Disclosed size</th>
                          <th className="num">Share of portfolio</th>
                          <th>Latest change</th>
                          <th className="num">As of</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.holders.map((p) => (
                          <tr key={p.investor}>
                            <td className="cWho">
                              <InvestorLink id={p.investor} />
                            </td>
                            <td className="num cSize">
                              <button type="button" className="linkBtn" onClick={() => openStake(p.investor, ticker)} title="History and filings for this stake">
                                <PositionSize position={p} />
                              </button>
                              <Square position={p} />
                            </td>
                            <td className="num">{p.weight ? percent(p.weight) : <span className="quiet">—</span>}</td>
                            <td>
                              <Change position={p} />
                            </td>
                            <td className="num">{day(p.asOf)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty>Nobody we track has an open stake on record. Past trades are below.</Empty>
                )}
              </Section>
              <Section title="Activity" aside={data.trades.nextOffset ? <Link to={`/explore/activity?ticker=${encodeURIComponent(ticker)}`}>All activity</Link> : null}>
                {data.trades.items.length ? <ActivityTable items={data.trades.items} show={['investor']} /> : <Empty>No separate trades on record.</Empty>}
              </Section>
            </div>
            <div className="rail">
              {data.history.some((h) => h.funds) ? (
                <Section title="Funds holding it, by quarter">
                  <Quarters rows={data.history} label="Funds holding it by quarter" value={(r) => r.funds} text={(r) => r.funds} sub={(r) => (r.value ? usd(r.value) : ' ')} />
                </Section>
              ) : null}
              <PriceLine ticker={ticker} />
              {data.alongside.length ? (
                <Section title="Also held by these investors" note={`Other stocks that at least two holders of ${ticker} have in common.`}>
                  <ul className="lines">
                    {data.alongside.slice(0, 8).map((c) => (
                      <li key={c.ticker} className="split">
                        <CompanyLink ticker={c.ticker} company={c.company} />
                        <span className="num">{plural(c.shared, 'holder')} in common</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}
              {data.exited.length ? (
                <Section title="Recently got out">
                  <Moves rows={data.exited} label={(p) => nameOf(p.investor)} />
                </Section>
              ) : null}
            </div>
          </div>
        </>
      )}
    </>
  )
}
