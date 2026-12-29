import { ImageOrInitials, normalizeInvestorName } from './ExplorePersonRow.jsx'
import {
  explorePerformerReturn,
  formatExploreTapeReturn,
} from './ExploreWatchlistSection.jsx'
import { SkeletonList, SkeletonStatus } from './AppSkeleton.jsx'
import portraits from './explorePortraits.json'
import { IntroReveal } from './IntroReveal.jsx'
import { selectIntroLeaders, useIntroExplorePeople } from './introExplorePeople.js'
import { navigateMarketing } from './marketingRoute.js'
import { INTRO_LEADERS } from './marketingContent.js'
import './ExplorePage.css'

/** The best one-year returns, linking to each investor's free page. */
export function IntroLeadersSection() {
  const { people, loading, range } = useIntroExplorePeople()
  const rows = selectIntroLeaders(people, 6, range)
  if (!loading && !rows.length) return null

  return (
    <section id="leaders" className="lpSection lpLeadersSection lpSection--ruled" aria-labelledby="lp-leaders-title">
      <IntroReveal revealKey="leaders-head" className="lpSectionHead lpSectionHead--center">
        <p className="lpEyebrow">{INTRO_LEADERS.kicker}</p>
        <h2 id="lp-leaders-title" className="lpSectionTitle">
          {INTRO_LEADERS.title}
        </h2>
        {INTRO_LEADERS.lead ? <p className="lpSectionLead">{INTRO_LEADERS.lead}</p> : null}
      </IntroReveal>

      <IntroReveal revealKey="leaders-list" delay={70} className="lpLeadersTape">
        {loading ? (
          <SkeletonStatus label="Loading top performers" className="exploreTapeList">
            <SkeletonList count={6} tag="div" />
          </SkeletonStatus>
        ) : (
          <ul className="exploreTapeList" aria-label="Top yearly performers">
            {rows.map((row, index) => {
              const portrait = portraits[normalizeInvestorName(row.name)]
              const logo = portrait?.kind === 'logo'
              const thumb = portrait?.thumb || portrait?.src
              const perf = formatExploreTapeReturn(explorePerformerReturn(row, range))
              return (
                <li className="exploreTapeRow" key={row.actorSlug || row.id}>
                  <button
                    type="button"
                    className="exploreTapeRowBtn lpLeaderRowBtn"
                    aria-label={`${row.name}, see latest filings`}
                    onClick={() => navigateMarketing(`/investor/${row.actorSlug}`)}
                  >
                    <span className="exploreTapeRank">{index + 1}</span>
                    <span className={`exploreTapeAvatar${logo ? ' isLogo' : ''}`}>
                      <ImageOrInitials
                        src={thumb}
                        name={row.name}
                        className="explorePersonPortrait"
                        logo={logo}
                        discover={false}
                      />
                    </span>
                    <span className="exploreTapeCopy">
                      {perf ? <span className={`exploreTapeReturn ${perf.tone}`}>{perf.text}</span> : null}
                      <span className="exploreTapeName">{row.name}</span>
                      <span className="exploreTapeMeta">{row.modeLabel || 'Investor'}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </IntroReveal>
    </section>
  )
}
