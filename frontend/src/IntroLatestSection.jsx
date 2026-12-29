import { useEffect, useState } from 'react'
import { fetchJsonSafe } from './api.js'
import { IntroReveal } from './IntroReveal.jsx'
import './IntroLatest.css'

const DOWN = new Set(['sell', 'reduced'])
const VERBS = { buy: 'Bought', sell: 'Sold', new_position: 'New position in', increased: 'Added to', reduced: 'Reduced' }

/** The server puts the newest filings into the page, so they show without waiting for a request. */
function readEmbedded() {
  try {
    return JSON.parse(document.getElementById('ml-latest')?.textContent || 'null')
  } catch {
    return null
  }
}

function shortDate(day) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function IntroLatestSection() {
  const [data, setData] = useState(readEmbedded)

  useEffect(() => {
    if (data) return undefined
    let live = true
    void fetchJsonSafe('/api/public/latest').then((res) => {
      if (live && res.ok) setData(res.data)
    })
    return () => {
      live = false
    }
  }, [data])

  if (!data?.items?.length) return null
  return (
    <section id="latest" className="lpSection lpLatest" aria-labelledby="lp-latest-title">
      <IntroReveal revealKey="latest-head" className="lpSectionHead lpSectionHead--center">
        <h2 id="lp-latest-title" className="lpSectionTitle">
          Latest filings
        </h2>
        <p className="lpSectionLead">
          {data.tradesLast30Days > 0
            ? `${data.investorsLast30Days} of the investors we track disclosed ${data.tradesLast30Days} trades in the last 30 days.`
            : 'The newest disclosures from the investors we track.'}{' '}
          Free, one day behind members.
        </p>
      </IntroReveal>
      <ul className="lpLatestList">
        {data.items.slice(0, 8).map((f) => (
          <li key={f.id}>
            <a href={`/investor/${f.investor.id}`}>
              <img src={`/investors/thumbs/${f.investor.id}.webp`} alt="" width={44} height={44} loading="lazy" />
              <span className="lpLatestWho">
                <strong>{f.investor.name}</strong>
                <span>
                  <em className={DOWN.has(f.action) ? 'isDown' : 'isUp'}>{VERBS[f.action]}</em>
                  {f.option ? ' options on ' : ' '}
                  {f.company}
                </span>
              </span>
              <span className="lpLatestMeta">
                <strong>{f.amountText ?? f.ticker}</strong>
                <span>
                  {f.tradedTo ? `${f.form === '13F' ? 'Held' : 'Traded'} ${shortDate(f.tradedTo)}, filed ` : 'Filed '}
                  {shortDate(f.filedOn)}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="lpLatestMore">
        <a className="lpBtn lpBtn--ghost" href="/investors">
          See everyone we track
        </a>
        <a className="lpBtn lpBtn--ghost" href="/portfolio-check">
          Check my stocks
        </a>
      </p>
      <p className="lpLatestBoard">
        <a href="/scoreboard">Do they beat the S&P 500? See everyone’s year.</a>
      </p>
    </section>
  )
}
