import { useEffect, useState } from 'react'
import { fetchExplorePerformance } from './exploreApi.js'
import { formatSignedPct, IntroStoryDiagram, IntroStoryLegend } from './IntroStoryChart.jsx'
import { IntroReveal } from './IntroReveal.jsx'

let windowCache = null
let windowPromise = null

function loadWindow() {
  if (windowPromise) return windowPromise
  windowPromise = fetchExplorePerformance(true)
    .then((data) => {
      const points = data?.window?.points
      const investorCount = Number(data?.window?.investorCount)
      // An older snapshot averaged three winners picked afterwards. Never show that as everyone's result.
      windowCache = Array.isArray(points) && points.length >= 2 && investorCount > 3 ? { points, investorCount } : null
      return windowCache
    })
    .catch(() => {
      windowCache = null
      return null
    })
  return windowPromise
}

/** The past month for every tracked investor on average, next to the S&P 500, whichever is ahead. */
export function IntroStorySection() {
  const [data, setData] = useState(windowCache)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (windowCache) {
      setData(windowCache)
      return undefined
    }
    void loadWindow().then((next) => {
      if (cancelled) return
      setData(next)
      setFailed(!next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (failed) return null

  const points = data?.points
  const last = points?.[points.length - 1]
  const move = formatSignedPct(last?.investors)
  const market = formatSignedPct(last?.spy)
  const title = move && market ? `${move} against ${market}` : null

  return (
    <section id="story" className="lpStory" aria-labelledby={title ? 'lp-story-title' : undefined} aria-label={title ? undefined : 'The past month'}>
      <IntroReveal revealKey="story-head" className="lpSectionHead lpSectionHead--center">
        <p className="lpEyebrow">The past month</p>
        <h2 id="lp-story-title" className={last?.investors > 0 ? 'lpSectionTitle lpSectionTitle--up' : 'lpSectionTitle'}>
          {title ?? <span className="lpStoryPlaceholderBar lpStoryPlaceholderBar--title" aria-hidden="true" />}
        </h2>
        {move && market ? (
          <IntroStoryLegend investorGain={move} marketGain={market} />
        ) : (
          <div className="lpStoryLegend" aria-hidden="true">
            <span className="lpStoryPlaceholderBar lpStoryPlaceholderBar--legend" />
            <span className="lpStoryPlaceholderBar lpStoryPlaceholderBar--legend" />
          </div>
        )}
      </IntroReveal>

      <IntroReveal revealKey="story-chart" delay={80}>
        <IntroStoryDiagram points={points} />
        {data ? (
          <p className="lpFinePrint">
            Average of all {data.investorCount} tracked investors with a priced stock, including those who lost to the market. Not
            anyone’s real account. <a href="/methodology">How we measure this</a>
          </p>
        ) : null}
      </IntroReveal>
    </section>
  )
}
