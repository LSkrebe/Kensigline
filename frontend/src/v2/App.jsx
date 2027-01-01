import { useEffect, useRef } from 'react'
import { lookupWatchlistPerson } from '../exploreWatchlistCatalog.js'
import './app.css'
import { Activity } from './Activity.jsx'
import { Companies, CompanyPage } from './Companies.jsx'
import { Discover } from './Discover.jsx'
import { Investors, InvestorPage } from './Investors.jsx'
import { Overlap } from './Overlap.jsx'
import { parseRoute, TABS, useAddress } from './route.js'
import { Search } from './Search.jsx'
import { Settings } from './Settings.jsx'
import { Stake } from './Stake.jsx'
import { Link } from './ui.jsx'

const ICONS = {
  discover: 'M4 5h16M4 10h16M4 15h10M4 20h7',
  overlap: 'M9 5a6 6 0 1 0 0 12A6 6 0 0 0 9 5Zm6 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
  investors: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 20c.6-3.6 3.4-5.500 7-5.500s6.400 1.900 7 5.500',
  companies: 'M5 20V5h9v15M14 10h5v10M3 20h18M8 9h3M8 13h3',
  activity: 'M3 12h4l3-7 4 14 3-7h4',
}

const titleOf = (route) =>
  route.page === 'investor' ? lookupWatchlistPerson(route.id).name : route.page === 'company' ? route.ticker : route.page === 'settings' ? 'Settings' : TABS.find((t) => t.id === route.page).label

function Screen({ route }) {
  switch (route.page) {
    case 'overlap':
      return <Overlap />
    case 'investors':
      return <Investors />
    case 'investor':
      return <InvestorPage key={route.id} id={route.id} />
    case 'companies':
      return <Companies />
    case 'company':
      return <CompanyPage key={route.ticker} ticker={route.ticker} />
    case 'activity':
      return <Activity />
    case 'settings':
      return <Settings />
    default:
      return <Discover />
  }
}

/** The member app: five tabs, search, settings, and one panel that explains any stake. */
export default function App() {
  const { pathname } = useAddress()
  const route = parseRoute(pathname)
  const first = useRef(true)

  useEffect(() => {
    document.title = `${titleOf(route)} - Mercerline`
    if (first.current) first.current = false
    else window.scrollTo(0, 0)
    // A new page is a new address. Filters change the query, not this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return (
    <div className={`app page-${route.page}`}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="bar">
        <Link to="/explore" className="brand" aria-label="Mercerline, Discover">
          <img src="/mercerline_mark.png" alt="" width={38} height={28} />
          <span>MERCERLINE</span>
        </Link>
        <nav className="tabs" aria-label="Main">
          {TABS.map((t) => (
            <Link key={t.id} to={t.path} aria-current={route.tab === t.id ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={ICONS[t.id]} />
              </svg>
              {t.label}
            </Link>
          ))}
        </nav>
        <Search />
        <Link to="/settings" className="barLink" aria-current={route.page === 'settings' ? 'page' : undefined}>
          Settings
        </Link>
      </header>
      <main id="main" className="main">
        <Screen route={route} />
      </main>
      <Stake />
    </div>
  )
}
