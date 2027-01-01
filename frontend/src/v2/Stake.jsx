import { useEffect, useRef } from 'react'
import { useApi } from './data.js'
import { count, filedText, longDate, percent, plural, sizeNote, usd, nameOf } from './format.js'
import { companyPath, investorPath, readStake, useQuery } from './route.js'
import { ActivityTable, Change, Face, Faces, GapNote, Link, PositionSize, Quarters, Source, Waiting } from './ui.jsx'

/** One investor and one company: the stake, how it changed, and every record behind it. */
export function Stake() {
  const [params, setParams] = useQuery()
  const stake = readStake(params)
  const box = useRef(null)
  const back = useRef(null)
  const key = stake ? `${stake.investor}.${stake.ticker}` : null
  const state = useApi(stake ? `/api/overlap/position?investor=${stake.investor}&ticker=${encodeURIComponent(stake.ticker)}` : null)
  const close = () => setParams({ stake: null })

  useEffect(() => {
    if (!key) {
      back.current?.focus?.()
      back.current = null
      return undefined
    }
    back.current ??= document.activeElement
    box.current?.focus()
    const onKey = (e) => e.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // `close` reads the current address each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!stake) return null
  const { data } = state
  const p = data?.position
  return (
    <>
      <div className="veil" onClick={close} />
      <aside className="stake" role="dialog" aria-modal="true" aria-labelledby="stake-title" tabIndex={-1} ref={box}>
        <header>
          <Face id={stake.investor} size={44} />
          <h2 id="stake-title">
            <Link to={investorPath(stake.investor)}>{nameOf(stake.investor)}</Link>
            <span>
              {' '}
              in <Link to={companyPath(stake.ticker)}>{data?.company ?? stake.ticker}</Link>
            </span>
          </h2>
          <button type="button" className="btn" onClick={close}>
            Close
          </button>
        </header>
        {!data ? (
          <Waiting state={state} missing="There is no record of this stake." />
        ) : (
          <>
            <GapNote id={stake.investor} />
            {p ? (
              <div className="stakeNow">
                <p className="stakeSize">{p.held ? <PositionSize position={p} /> : p.basis === '13F' ? 'No longer held' : 'Sold'}</p>
                <p className="note">{p.held ? sizeNote(p) : p.basis === '13F' ? `Not in the 13F for ${longDate(p.asOf)}. ${p.value ? `It was ${usd(p.value)} a quarter earlier.` : ''}` : 'The last report was a sale that did not say anything was left.'}</p>
                <dl className="facts">
                  {p.weight ? (
                    <div>
                      <dt>Share of the portfolio</dt>
                      <dd>{percent(p.weight)}</dd>
                    </div>
                  ) : null}
                  {p.shares && p.basis === '13F' ? (
                    <div>
                      <dt>{p.held ? 'Shares' : 'Shares before'}</dt>
                      <dd>{count(p.shares)}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>{p.basis === '13F' ? 'Since the last report' : 'Last 90 days'}</dt>
                    <dd>
                      <Change position={p} />
                    </dd>
                  </div>
                  <div>
                    <dt>Filed</dt>
                    <dd>
                      {filedText(p.filedOn, p.sourceUrl)}, <Source url={p.sourceUrl} form={p.basis} />
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="notice">No open stake on record. Earlier trades are below.</p>
            )}
            {data.history.length > 1 ? (
              <section>
                <h3>Shares held each quarter</h3>
                <Quarters rows={data.history.slice(-8)} label="Shares held each quarter" value={(r) => r.shares} text={(r) => (r.shares ? count(r.shares) : '0')} sub={(r) => (r.value ? usd(r.value) : ' ')} />
              </section>
            ) : null}
            <section>
              <h3>On record</h3>
              {data.trades.items.length ? <ActivityTable items={data.trades.items} show={[]} /> : <p className="empty">No separate trades. The position has been the same in every 13F we hold.</p>}
            </section>
            {data.others.length ? (
              <section>
                <h3>{plural(data.others.length, 'other tracked investor')} in this stock</h3>
                <Faces ids={data.others} max={12} size={36} />
              </section>
            ) : null}
          </>
        )}
      </aside>
    </>
  )
}
