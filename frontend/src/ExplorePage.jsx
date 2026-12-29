import { useEffect, useMemo, useState } from 'react'
import { fetchExplorePerformanceMembers } from './exploreApi.js'
import { EXPLORE_WATCHLIST_CATALOG } from './exploreWatchlistCatalog.js'
import { formatReturn, matchesPerson, rankPeople } from './exploreReturns.js'
import { navigateMarketing } from './marketingRoute.js'
import { MemberFeed } from './MemberFeed.jsx'
import { PRICE_RANGE_OPTS } from './MiniPriceChart.jsx'
import './memberHome.css'

const KIND = { politicians: 'Politician', insiders: 'Company insider', institutions: 'Fund' }

function Results({ query, metrics, onInvestorClick }) {
  const [range, setRange] = useState('1Y')
  const rows = useMemo(
    () => rankPeople(EXPLORE_WATCHLIST_CATALOG, metrics ?? {}, range).filter((p) => matchesPerson(p, query)),
    [metrics, range, query],
  )
  return (
    <section className="mhResults" aria-labelledby="results-title">
      <div className="mhHead">
        <h2 id="results-title">Everyone we follow</h2>
        <div className="mhTabs" role="group" aria-label="Period">
          {PRICE_RANGE_OPTS.map((option) => (
            <button key={option} type="button" aria-pressed={option === range} onClick={() => setRange(option)}>
              {option}
            </button>
          ))}
        </div>
      </div>
      <p className="mhNote">How the stocks they reported owning have done, dividends not included.</p>
      <ul className="mhPeople">
        {rows.map((person) => {
          const result = formatReturn(person.value)
          return (
            <li key={person.slug}>
              <button type="button" onClick={() => onInvestorClick?.({ name: person.name, actorSlug: person.slug, mode: person.mode })}>
                <img src={`/investors/thumbs/${person.slug}.webp`} alt="" width={40} height={40} loading="lazy" />
                <span>
                  <strong>{person.name}</strong>
                  <small>{KIND[person.mode]}</small>
                </span>
                <b className={result?.tone ?? 'isNone'}>{result?.text ?? (metrics ? 'No figure' : '')}</b>
              </button>
            </li>
          )
        })}
      </ul>
      {rows.length ? null : <p className="mfEmpty">Nobody we follow matches “{query.trim()}”.</p>}
    </section>
  )
}

/** A member's first screen: what was filed, then how everyone is doing. */
export function ExplorePage({ backendUp = null, onSettingsClick, onBrandClick, onInvestorRowClick, onCompanyRowClick }) {
  const [query, setQuery] = useState('')
  const [metrics, setMetrics] = useState(null)

  useEffect(() => {
    if (backendUp !== true) return undefined
    let live = true
    void fetchExplorePerformanceMembers(backendUp)
      .catch(() => null)
      .then((found) => live && setMetrics(found ?? {}))
    return () => {
      live = false
    }
  }, [backendUp])

  return (
    <div className="mh">
      <header className="mhTop">
        <button type="button" className="mhBrand" onClick={onBrandClick} aria-label="Mercerline, new filings">
          <img src="/mercerline_mark.png" alt="" width={44} height={32} />
          <span>MERCERLINE</span>
        </button>
        <input
          type="search"
          placeholder="Find a person or stock"
          aria-label="Find a person or stock"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="mhSettings" onClick={onSettingsClick}>
          Settings
        </button>
      </header>
      <div className="mhBody">
        <MemberFeed query={query} onInvestorClick={onInvestorRowClick} onCompanyClick={onCompanyRowClick} onChooseClick={() => navigateMarketing('/welcome')} />
        <Results query={query} metrics={metrics} onInvestorClick={onInvestorRowClick} />
      </div>
    </div>
  )
}
