import { useState } from 'react'
import { useApi } from './data.js'
import { day, filedText, kindLabel, KINDS_PLURAL, percent, plural, quarter, usd, yearReturn, nameOf } from './format.js'
import { companyPath, openStake, useQuery } from './route.js'
import { ActivityTable, Change, CompanyLink, Empty, Facts, FollowButton, GapNote, InvestorLink, Link, PageHead, PositionSize, Quarters, Section, Segmented, Square, Face, Waiting } from './ui.jsx'

const KIND_OPTIONS = [['', 'All'], ...Object.entries(KINDS_PLURAL)]

const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  stocks: (a, b) => b.stocks - a.stocks,
  value: (a, b) => (b.value ?? -1) - (a.value ?? -1),
  buys: (a, b) => b.buys - a.buys,
  sells: (a, b) => b.sells - a.sells,
  yearReturn: (a, b) => (b.yearReturn ?? -Infinity) - (a.yearReturn ?? -Infinity),
  filedOn: (a, b) => (b.filedOn ?? '').localeCompare(a.filedOn ?? ''),
}

function SortHead({ id, sort, setSort, num = true, title, children }) {
  return (
    <th className={num ? 'num' : undefined} aria-sort={sort === id ? (id === 'name' ? 'ascending' : 'descending') : undefined} title={title}>
      <button type="button" onClick={() => setSort(id)}>
        {children}
      </button>
    </th>
  )
}

export function Investors() {
  const state = useApi('/api/overlap/investors')
  const [params, setParams] = useQuery()
  const q = (params.get('q') ?? '').toLowerCase()
  const kind = params.get('kind') ?? ''
  const sort = Object.hasOwn(SORTS, params.get('sort') ?? '') ? params.get('sort') : 'filedOn'
  const setSort = (id) => setParams({ sort: id }, { replace: true })
  const rows = (state.data?.items ?? []).filter((i) => (!kind || i.kind === kind) && i.name.toLowerCase().includes(q)).sort((a, b) => SORTS[sort](a, b) || SORTS.name(a, b))
  return (
    <>
      <PageHead title="Investors" lead={state.data ? `${state.data.items.length} politicians, company insiders, funds and companies whose filings we read.` : ' '} />
      <div className="filters">
        <input type="search" className="input" placeholder="Find an investor" aria-label="Find an investor" value={params.get('q') ?? ''} onChange={(e) => setParams({ q: e.target.value }, { replace: true })} />
        <Segmented label="Type of investor" value={kind} options={KIND_OPTIONS} onChange={(k) => setParams({ kind: k }, { replace: true })} />
      </div>
      {!state.data ? (
        <Waiting state={state} rows={14} />
      ) : rows.length ? (
        <div className="tableWrap">
          <table className="table directory">
            <thead>
              <tr>
                <SortHead id="name" sort={sort} setSort={setSort} num={false}>Investor</SortHead>
                <SortHead id="stocks" sort={sort} setSort={setSort} title="Stocks with an open stake on record">Stocks</SortHead>
                <SortHead id="value" sort={sort} setSort={setSort} title="Only funds disclose what they hold">Portfolio</SortHead>
                <SortHead id="buys" sort={sort} setSort={setSort} title="Stocks bought or added to. People: last 90 days. Funds: last report.">Bought</SortHead>
                <SortHead id="sells" sort={sort} setSort={setSort} title="Stocks sold or reduced. People: last 90 days. Funds: last report.">Sold</SortHead>
                <SortHead id="yearReturn" sort={sort} setSort={setSort} title="How the stocks each one reported have moved in a year. Not their own results.">Stocks, 1 year</SortHead>
                <SortHead id="filedOn" sort={sort} setSort={setSort}>Last filed</SortHead>
                <th>Largest on record</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const year = yearReturn(i.yearReturn)
                return (
                  <tr key={i.id}>
                    <td className="cWho">
                      <InvestorLink id={i.id} size={36} note={kindLabel(i.id, i.kind)} />
                    </td>
                    <td className="num" data-label="Stocks">{i.stocks}</td>
                    <td className="num" data-label="Portfolio">{i.value ? usd(i.value) : <span className="none">Not disclosed</span>}</td>
                    <td className="num" data-label="Bought">{i.buys ? <span className="up">{i.buys}</span> : <span className="quiet">0</span>}</td>
                    <td className="num" data-label="Sold">{i.sells ? <span className="down">{i.sells}</span> : <span className="quiet">0</span>}</td>
                    <td className="num" data-label="1 year">{year ? <span className={year.tone}>{year.text}</span> : <span className="quiet">—</span>}</td>
                    <td className="num" data-label="Last filed">{day(i.filedOn) ?? <span className="none">No filing yet</span>}</td>
                    <td className="cTop">
                      {i.top.map((t) => (
                        <Link key={t} to={companyPath(t)}>
                          {t}
                        </Link>
                      ))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No tracked investor matches that.</Empty>
      )}
    </>
  )
}

const HOLDING_SORTS = {
  size: (a, b) => (b.value ?? 0) - (a.value ?? 0) || (b.shares ?? 0) - (a.shares ?? 0),
  company: (a, b) => a.company.localeCompare(b.company),
  holders: (a, b) => b.holders - a.holders,
  recent: (a, b) => (b.changedOn ?? '').localeCompare(a.changedOn ?? '') || (b.asOf ?? '').localeCompare(a.asOf ?? ''),
}
const SHOW = 25

function Holdings({ data }) {
  const fund = data.investor.kind === 'institution'
  const [sort, setSort] = useState('size')
  const [all, setAll] = useState(false)
  const rows = [...data.holdings].sort((a, b) => HOLDING_SORTS[sort](a, b) || a.ticker.localeCompare(b.ticker))
  const top = Math.max(...rows.map((p) => p.weight ?? 0), 0)
  if (!rows.length) return <Empty>No open stake on record. {fund ? '' : 'Every reported position has since been sold, or the last reports are more than three years old.'}</Empty>
  return (
    <>
      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <SortHead id="company" sort={sort} setSort={setSort} num={false}>Stock</SortHead>
              <SortHead id="size" sort={sort} setSort={setSort}>{fund ? 'Value' : data.investor.kind === 'insider' ? 'Shares' : 'Reported purchases'}</SortHead>
              {fund ? <th className="cWeight">Share of portfolio</th> : null}
              <SortHead id="recent" sort={sort} setSort={setSort} num={false}>{fund ? 'Since last report' : 'Last 90 days'}</SortHead>
              <SortHead id="holders" sort={sort} setSort={setSort} title="Tracked investors with a stake, this one included">Held by</SortHead>
            </tr>
          </thead>
          <tbody>
            {(all ? rows : rows.slice(0, SHOW)).map((p) => (
              <tr key={p.ticker}>
                <td className="cStock">
                  <CompanyLink ticker={p.ticker} company={p.company} />
                </td>
                <td className="num">
                  <button type="button" className="linkBtn" onClick={() => openStake(p.investor, p.ticker)} title="History and filings for this stake">
                    <PositionSize position={p} />
                  </button>
                </td>
                {fund ? (
                  <td className="cWeight">
                    <span className="bar2">
                      <i style={{ width: `${top ? (100 * (p.weight ?? 0)) / top : 0}%` }} />
                    </span>
                    {percent(p.weight)}
                  </td>
                ) : null}
                <td>
                  <Change position={p} />
                </td>
                <td className="num">{p.holders}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOW && !all ? (
        <button type="button" className="btn wide" onClick={() => setAll(true)}>
          Show all {rows.length}
        </button>
      ) : null}
    </>
  )
}

export function Moves({ rows, label }) {
  const [all, setAll] = useState(false)
  return (
    <>
      <ul className="lines">
        {(all ? rows : rows.slice(0, 8)).map((p) => (
          <li key={p.investor + p.ticker}>
            <button type="button" className="rowBtn" onClick={() => openStake(p.investor, p.ticker)}>
              <Square position={p} />
              <span>
                <b>{label ? label(p) : p.company}</b>
                <small>{label ? '' : p.ticker}</small>
              </span>
              <span className="num">{p.held || p.basis === '13F' ? <PositionSize position={p} /> : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > 8 && !all ? (
        <button type="button" className="linkBtn" onClick={() => setAll(true)}>
          Show {rows.length - 8} more
        </button>
      ) : null}
    </>
  )
}

const NOTES = {
  politician: 'Members of Congress and the President report trades in dollar ranges, not what they hold. A stock counts as held when the last report was a purchase, or a sale marked as partial.',
  insider: 'Executives report trades in their own company’s stock, and how many shares are left.',
  institution: 'Funds and large companies list their US-listed stocks once a quarter, up to 45 days late. Cash, bonds, shorts and most foreign stocks are not in the report. Stocks we could not match to a symbol are left out.',
}

export function InvestorPage({ id }) {
  const state = useApi(`/api/overlap/investor?id=${id}`)
  const { data } = state
  const fund = data?.investor.kind === 'institution'
  const year = yearReturn(data?.yearReturn)
  return (
    <>
      <header className="profile">
        <Face id={id} size={72} />
        <div>
          <h1>{nameOf(id)}</h1>
          <p>{data ? kindLabel(id, data.investor.kind) : ' '}</p>
        </div>
        <div className="profileActs">
          <Link className="btn" to={`/explore/overlap?view=network&a=${id}`}>
            See in the network
          </Link>
          <FollowButton kind="investors" id={id} name={nameOf(id)} />
        </div>
      </header>
      <GapNote id={id} />
      {!data ? (
        <Waiting state={state} rows={16} />
      ) : (
        <>
          <Facts
            items={[
              fund ? ['Portfolio', usd(data.totals.value)] : ['Portfolio', <span key="n" className="none">Not disclosed</span>],
              ['Stocks on record', data.totals.stocks],
              [fund ? 'New this quarter' : 'Bought, 90 days', fund ? data.counts.new : data.counts.new + data.counts.added],
              [fund ? 'Exited this quarter' : 'Sold, 90 days', fund ? data.counts.exited : data.counts.reduced + data.counts.exited],
              ['Reported stocks, 1 year', year ? <span key="y" className={year.tone}>{year.text}</span> : null, 'How the reported stocks have moved. Not their own results.'],
              ['Last filed', data.totals.filedOn ? filedText(data.totals.filedOn) : null],
            ]}
          />
          <div className="columns">
            <div>
              <Section title={fund ? 'Holdings' : 'Stocks on record'} note={fund && data.totals.reportedFor ? `As of ${day(data.totals.reportedFor)}, filed ${day(data.totals.filedOn)}.` : null}>
                <Holdings data={data} />
              </Section>
              <Section
                title="Activity"
                aside={data.trades.nextOffset ? <Link to={`/explore/activity?investor=${id}`}>All activity</Link> : null}
              >
                {data.trades.items.length ? <ActivityTable items={data.trades.items} show={['stock']} /> : <Empty>Nothing on record yet.</Empty>}
              </Section>
            </div>
            <div className="rail">
              {data.connections.length ? (
                <Section title="Owns the same stocks as" note="Most alike first. Rare shared stocks count for more.">
                  <ul className="lines">
                    {data.connections.slice(0, 8).map((c) => (
                      <li key={c.investor.id}>
                        <Link className="rowBtn" to={`/explore/overlap?view=network&a=${id}&b=${c.investor.id}`}>
                          <Face id={c.investor.id} size={28} />
                          <span>
                            <b>{c.investor.name}</b>
                            <small>{c.tickers.join(', ')}</small>
                          </span>
                          <span className="num">{plural(c.shared, 'stock')}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}
              {data.history.length > 1 ? (
                <Section title="Portfolio by quarter">
                  <Quarters rows={data.history.slice(-8)} label="Portfolio value by quarter" value={(r) => r.value} text={(r) => usd(r.value)} sub={(r) => plural(r.stocks, 'stock')} />
                </Section>
              ) : null}
              {data.opened.length ? (
                <Section title={fund ? 'New positions' : 'Newly bought'} note={fund ? `In the report for ${quarter(data.totals.reportedFor)}.` : 'In the last 90 days.'}>
                  <Moves rows={data.opened} />
                </Section>
              ) : null}
              {data.exited.length ? (
                <Section title={fund ? 'Exited' : 'Sold'} note={fund ? 'With the value a quarter earlier.' : 'In the last 90 days, with nothing reported as left.'}>
                  <Moves rows={data.exited} />
                </Section>
              ) : null}
              <p className="note method">{NOTES[data.investor.kind]}</p>
            </div>
          </div>
        </>
      )}
    </>
  )
}
