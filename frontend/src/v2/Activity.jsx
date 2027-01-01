import { useEffect, useState } from 'react'
import { EXPLORE_WATCHLIST_CATALOG } from '../exploreWatchlistCatalog.js'
import { GAP_NOTE } from '../dataStatus.js'
import { usePages } from './data.js'
import { KINDS_PLURAL, TYPE_OPTIONS } from './format.js'
import { useQuery } from './route.js'
import { ActivityTable, Empty, PageHead, Segmented, Select, Waiting } from './ui.jsx'

const PEOPLE = [['', 'Any investor'], ...EXPLORE_WATCHLIST_CATALOG.map((p) => [p.slug, p.name]).sort((a, b) => a[1].localeCompare(b[1]))]
const KEYS = ['investor', 'kind', 'type', 'ticker', 'from', 'to']
const SYMBOL = /^[A-Za-z][A-Za-z0-9.-]{0,9}$/

export function Activity() {
  const [params, setParams] = useQuery()
  const at = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? '']))
  const [ticker, setTicker] = useState(at.ticker)
  const set = (patch) => setParams(patch, { replace: true })
  const list = usePages(`/api/overlap/activity?${new URLSearchParams(Object.entries(at).filter(([, v]) => v))}`)
  const filtered = KEYS.some((k) => at[k])

  useEffect(() => {
    const next = ticker.trim().replace(/^\$/, '').toUpperCase()
    if (next === at.ticker || (next && !SYMBOL.test(next))) return undefined
    const t = setTimeout(() => setParams({ ticker: next }, { replace: true }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker, at.ticker])

  return (
    <>
      <PageHead title="Activity" lead="Every recorded trade, award and change in a fund’s holdings, newest filing first, with the document behind it." />
      <div className="filters filtersWide">
        <Segmented label="Type of investor" value={at.kind} options={[['', 'All'], ...Object.entries(KINDS_PLURAL)]} onChange={(kind) => set({ kind, investor: null })} />
        <Select hideLabel label="Investor" value={at.investor} options={PEOPLE} onChange={(investor) => set({ investor, kind: null })} />
        <Select hideLabel label="Action" value={at.type} options={[['', 'Any action'], ...TYPE_OPTIONS]} onChange={(type) => set({ type })} />
        <label className="field">
          <span className="srOnly">Symbol</span>
          <input className="input short" type="text" placeholder="Symbol" autoCapitalize="characters" spellCheck="false" value={ticker} onChange={(e) => setTicker(e.target.value)} />
        </label>
        <label className="field">
          <span>Filed from</span>
          <input className="input" type="date" value={at.from} max={at.to || undefined} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label className="field">
          <span>to</span>
          <input className="input" type="date" value={at.to} min={at.from || undefined} onChange={(e) => set({ to: e.target.value })} />
        </label>
        {filtered ? (
          <button
            type="button"
            className="linkBtn"
            onClick={() => {
              setTicker('')
              set(Object.fromEntries(KEYS.map((k) => [k, null])))
            }}
          >
            Clear
          </button>
        ) : null}
      </div>
      {GAP_NOTE ? <p className="note">{GAP_NOTE}</p> : null}
      {list.loading || list.failed ? (
        <Waiting state={list} rows={16} />
      ) : list.items.length ? (
        <>
          <ActivityTable items={list.items} />
          {list.next != null ? (
            <button type="button" className="btn wide" disabled={list.busy} onClick={() => void list.more()}>
              {list.busy ? 'Loading' : 'Show more'}
            </button>
          ) : null}
        </>
      ) : (
        <Empty>No record matches these filters.</Empty>
      )}
    </>
  )
}
