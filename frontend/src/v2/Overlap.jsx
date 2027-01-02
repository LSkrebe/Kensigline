import { useEffect, useMemo, useState } from 'react'
import { useApi } from './data.js'
import { kindLabel, KINDS_PLURAL, longDate, plural, quarter, SIZE_LABELS, WEIGHT_LABELS, nameOf } from './format.js'
import { Matrix } from './Matrix.jsx'
import { Network } from './Network.jsx'
import { companyPath, investorPath, openStake, useQuery } from './route.js'
import { focusOf, partnersOf, readGrid } from './select.js'
import { Change, CompanyLink, Empty, Face, Faces, Link, PositionSize, Segmented, Select, Square, Waiting } from './ui.jsx'

const SHOWS = [['', 'All holdings'], ['new', 'New positions'], ['added', 'Bought more'], ['reduced', 'Sold some'], ['exited', 'Exited or sold']]
const MINS = [['1', 'Any company'], ...['2', '3', '4', '5', '6'].map((n) => [n, `Held by ${n} or more`])]
const COLUMN_SORTS = [['holders', 'Columns: most investors'], ['value', 'Columns: most fund money'], ['company', 'Columns: by name']]
const ROW_SORTS = [['most', 'Rows: most stocks'], ['alike', 'Rows: alike together'], ['name', 'Rows: by name']]

/** Who owns the same things, as a table or as a map, with the same filters and the same side panel. */
export function Overlap() {
  const [params, setParams] = useQuery()
  const at = (key, fallback = '') => params.get(key) ?? fallback
  const view = at('view') === 'network' ? 'network' : 'matrix'
  const q = at('q')
  const [text, setText] = useState(q)
  const set = (patch, push = false) => setParams(patch, { replace: !push })
  // A phone has room for the thirty most shared companies.
  const limit = at('limit') === '200' ? '200' : view === 'network' && window.innerWidth < 700 ? '30' : '60'
  const one = at('c')

  useEffect(() => {
    if (text.trim() === q) return undefined
    const t = setTimeout(() => setParams({ q: text.trim() }, { replace: true }), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, q])

  const ask = new URLSearchParams({ min: at('min', '2'), sort: at('sort', 'holders'), limit })
  for (const [key, name] of [['kinds', 'kinds'], ['change', 'change'], ['q', 'q'], ['asOf', 'asOf']]) if (at(key)) ask.set(name, at(key))
  const state = useApi(`/api/overlap/grid?${ask}`, { keep: true })
  const grid = state.data
  const index = useMemo(() => (grid ? readGrid(grid) : null), [grid])

  const a = at('a')
  const b = at('b')
  const group = grid && at('g') ? (grid.groups[Number(at('g')) - 1] ?? null) : null
  const change = at('change')
  const choice = useMemo(() => ({ a, b, rows: at('rows', 'most') }), [a, b, params.get('rows')]) // eslint-disable-line react-hooks/exhaustive-deps
  const focus = useMemo(() => (index ? focusOf({ a, b, c: one, group }, index) : null), [index, a, b, one, group])

  const clear = () => (a || b || one || group ? set({ a: null, b: null, c: null, g: null }, true) : undefined)
  const toggleInvestor = (id) => {
    if (id === a) set({ a: b || null, b: null, c: null, g: null }, true)
    else if (id === b) set({ b: null }, true)
    else if (a) set({ b: id, c: null, g: null }, true)
    else set({ a: id, b: null, c: null, g: null }, true)
  }
  const pickCompany = (ticker) => set({ c: ticker === one ? null : ticker, a: null, b: null, g: null }, true)
  const pairUp = (x, y) => set({ a: x, b: y, c: null, g: null }, true)

  const people = (grid?.investors ?? []).filter((i) => i.stocks).sort((x, y) => x.name.localeCompare(y.name))
  const size = at('size') === 'weight' ? 'weight' : 'value'
  const min = Number(at('min', '2'))
  return (
    <div className="overlap">
      <div className="overlapHead">
        <h1>Overlap</h1>
        <Segmented label="View" value={view} options={[['matrix', 'Matrix'], ['network', 'Network']]} onChange={(v) => set({ view: v === 'matrix' ? null : v }, true)} />
        <div className="compare">
          <Select hideLabel label="Compare" value={a} options={[['', 'Compare an investor'], ...people.filter((i) => i.id !== b).map((i) => [i.id, i.name])]} onChange={(id) => (id ? set({ a: id, c: null, g: null }, true) : set({ a: b || null, b: null }, true))} />
          <span>with</span>
          <Select hideLabel label="with" value={b} options={[['', 'another'], ...people.filter((i) => i.id !== a).map((i) => [i.id, i.name])]} onChange={(id) => set(a ? { b: id, c: null, g: null } : { a: id, c: null, g: null }, true)} />
          {a || b || one || group ? (
            <button type="button" className="linkBtn" onClick={clear}>
              Clear
            </button>
          ) : null}
        </div>
      </div>
      <div className="filters overlapFilters">
        <Segmented label="Type of investor" value={at('kinds')} options={[['', 'All'], ...Object.entries(KINDS_PLURAL)]} onChange={(kinds) => set({ kinds })} />
        <Select hideLabel label="Show" value={change} options={SHOWS} onChange={(v) => set({ change: v })} />
        <Select hideLabel label="Held by" value={at('min', '2')} options={MINS} onChange={(v) => set({ min: v === '2' ? null : v })} />
        <label className="field">
          <span className="srOnly">Company</span>
          <input type="search" className="input short" placeholder="Company" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {view === 'matrix' ? (
          <>
            <Select hideLabel label="Columns" value={at('sort', 'holders')} options={COLUMN_SORTS} onChange={(v) => set({ sort: v })} />
            <Select hideLabel label="Rows" value={at('rows', 'most')} options={ROW_SORTS} onChange={(v) => set({ rows: v })} />
            <Select hideLabel label="Square size" value={size} options={[['value', 'Sized by amount'], ['weight', 'Sized by share of portfolio']]} onChange={(v) => set({ size: v === 'value' ? null : v })} />
          </>
        ) : null}
        {grid?.periods.length > 1 ? (
          <Select hideLabel label="As of" value={at('asOf')} options={[['', 'Latest reports'], ...grid.periods.slice(1).map((p) => [p, quarter(p)])]} onChange={(v) => set({ asOf: v })} />
        ) : null}
      </div>
      {!grid ? (
        <Waiting state={state} rows={14} />
      ) : (
        <div className="overlapBody" aria-busy={state.loading}>
          <div className="stage">
            {!grid.companies.length ? (
              <Empty>
                No company matches these filters.{' '}
                {min > 1 ? (
                  <button type="button" className="linkBtn" onClick={() => set({ min: '1' })}>
                    Include companies with one investor
                  </button>
                ) : null}
              </Empty>
            ) : view === 'matrix' ? (
              <Matrix grid={grid} index={index} focus={focus} choice={choice} size={size} change={change} toggleInvestor={toggleInvestor} />
            ) : (
              <Network grid={grid} focus={focus} focusKey={[a, b, one, at('g')].join()} change={change} pickInvestor={toggleInvestor} pickCompany={pickCompany} clear={clear} />
            )}
            <footer className="legend">
              {view === 'matrix' ? (
                <>
                  {(size === 'weight' ? WEIGHT_LABELS : SIZE_LABELS).map((label, i) => (
                    <span key={label}>
                      <i className={`sq sq${i}`} />
                      {label}
                    </span>
                  ))}
                  <span>
                    <i className="sq sqOpen" />
                    {size === 'weight' ? 'not disclosed' : 'amount not disclosed'}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    <i className="dot" />
                    investor
                  </span>
                  <span>
                    <i className="sq sq3" />
                    company, darker with more investors
                  </span>
                </>
              )}
              <span>
                <i className="sq sq3 up" />
                new or added
              </span>
              <span>
                <i className="sq sq3 down" />
                reduced
              </span>
              {change === 'exited' ? (
                <span>
                  <i className="sq gone" />
                  exited or sold
                </span>
              ) : null}
              <span className="legendEnd">
                {grid.total > grid.companies.length ? (
                  <>
                    {grid.companies.length} of {grid.total} companies{' '}
                    {limit !== '200' ? (
                      <button type="button" className="linkBtn" onClick={() => set({ limit: '200' })}>
                        Show {grid.total > 200 ? 200 : 'all'}
                      </button>
                    ) : null}
                  </>
                ) : (
                  plural(grid.total, 'company', 'companies')
                )}
              </span>
            </footer>
          </div>
          <Panel grid={grid} index={index} a={a} b={b} company={one} group={group} asOf={at('asOf')} pairUp={pairUp} toggleInvestor={toggleInvestor} setGroup={(n) => set({ g: n, a: null, b: null, c: null }, true)} />
        </div>
      )}
    </div>
  )
}

function Panel({ grid, index, a, b, company, group, asOf, pairUp, toggleInvestor, setGroup }) {
  return (
    <aside className="panel" aria-label="Details">
      {a && b ? (
        <Compared a={a} b={b} asOf={asOf} />
      ) : a ? (
        <Partners grid={grid} id={a} toggle={toggleInvestor} />
      ) : company ? (
        <Holders grid={grid} index={index} ticker={company} />
      ) : group ? (
        <Group group={group} back={() => setGroup(null)} />
      ) : (
        <Start grid={grid} pairUp={pairUp} setGroup={setGroup} />
      )}
      <p className="note method">
        {asOf ? `As of ${longDate(asOf)}. ` : ''}Funds: shares listed in the latest 13F. Politicians: stocks they reported buying and have not reported selling, sized by reported purchases. Insiders: their own company’s stock. Options are left out.
      </p>
    </aside>
  )
}

function Start({ grid, pairUp, setGroup }) {
  const pairs = grid.pairs.filter((p) => p.shared > 1).slice(0, 8)
  return (
    <>
      {pairs.length ? (
        <section>
          <h2>Most alike</h2>
          <p className="note">Rare shared stocks count for more than common ones.</p>
          <ul className="lines">
            {pairs.map((p) => (
              <li key={p.a + p.b}>
                <button type="button" className="rowBtn" onClick={() => pairUp(p.a, p.b)}>
                  <span className="duo">
                    <Face id={p.a} size={26} />
                    <Face id={p.b} size={26} />
                  </span>
                  <span>
                    <b>{nameOf(p.a)}</b>
                    <small>{nameOf(p.b)}</small>
                  </span>
                  <span className="num">{p.shared}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {grid.groups.length ? (
        <section>
          <h2>Groups</h2>
          <p className="note">Investors whose stocks overlap the most with each other.</p>
          <ul className="lines">
            {grid.groups.map((g, i) => (
              <li key={g.investors.join()}>
                <button type="button" className="rowBtn groupBtn" onClick={() => setGroup(String(i + 1))}>
                  <span className="duo">
                    {g.investors.slice(0, 5).map((id) => (
                      <Face key={id} id={id} size={26} />
                    ))}
                  </span>
                  <span>
                    <small>{g.tickers.slice(0, 5).join(', ')}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}

function Partners({ grid, id, toggle }) {
  const partners = partnersOf(grid.pairs, id)
  const who = grid.investors.find((i) => i.id === id)
  return (
    <section>
      <div className="panelHead">
        <Face id={id} size={44} />
        <h2>
          <Link to={investorPath(id)}>{nameOf(id)}</Link>
          <small>
            {kindLabel(id, who?.kind)}, {plural(who?.stocks ?? 0, 'stock')}
          </small>
        </h2>
      </div>
      {partners.length ? (
        <>
          <h3>Owns the same stocks as</h3>
          <ul className="lines">
            {partners.slice(0, 14).map((p) => (
              <li key={p.id}>
                <button type="button" className="rowBtn" onClick={() => toggle(p.id)}>
                  <Face id={p.id} size={26} />
                  <span>
                    <b>{nameOf(p.id)}</b>
                  </span>
                  <span className="num">{p.shared}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty>No stock in common with any other tracked investor.</Empty>
      )}
    </section>
  )
}

function Compared({ a, b, asOf }) {
  const state = useApi(`/api/overlap/compare?a=${a}&b=${b}${asOf ? `&asOf=${asOf}` : ''}`)
  const { data } = state
  return (
    <section>
      <div className="panelHead">
        <span className="duo">
          <Face id={a} size={44} />
          <Face id={b} size={44} />
        </span>
        <h2>
          <Link to={investorPath(a)}>{nameOf(a)}</Link> and <Link to={investorPath(b)}>{nameOf(b)}</Link>
        </h2>
      </div>
      {!data ? (
        <Waiting state={state} rows={6} />
      ) : (
        <>
          <p className="sharedCount">
            {data.total ? plural(data.total, 'stock') : 'No stocks'} in common
            <small>
              of {data.a.stocks} and {data.b.stocks}
            </small>
          </p>
          <ul className="lines pairList">
            {data.shared.map((s) => (
              <li key={s.ticker}>
                <CompanyLink ticker={s.ticker} company={s.company} />
                {[s.a, s.b].map((p) => (
                  <button key={p.investor} type="button" className="rowBtn" onClick={() => openStake(p.investor, s.ticker)} title="History and filings for this stake">
                    <Face id={p.investor} size={20} />
                    <span>
                      <PositionSize position={p} />
                    </span>
                    <span className="num">{p.change ? <Change position={p} /> : null}</span>
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function Holders({ grid, index, ticker }) {
  const company = grid.companies.find((c) => c.ticker === ticker)
  const stakes = [...index.cells.values()].filter((p) => p.ticker === ticker).sort((x, y) => Number(y.held) - Number(x.held) || (y.value ?? 0) - (x.value ?? 0))
  return (
    <section>
      <div className="panelHead">
        <h2>
          <Link to={companyPath(ticker)}>{company?.company ?? ticker}</Link>
          <small>{company ? `${ticker}, held by ${company.holders} here` : `${ticker} is not among the companies shown. Change the filters or open its page.`}</small>
        </h2>
      </div>
      <ul className="lines">
        {stakes.map((p) => (
          <li key={p.investor}>
            <button type="button" className="rowBtn" onClick={() => openStake(p.investor, ticker)}>
              <Face id={p.investor} size={26} />
              <span>
                <b>{nameOf(p.investor)}</b>
                <small>{p.change ? <Change position={p} /> : null}</small>
              </span>
              <span className="num">
                <PositionSize position={p} />
              </span>
              <Square position={p} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Group({ group, back }) {
  return (
    <section>
      <div className="panelHead">
        <h2>
          {plural(group.investors.length, 'investor')}
          <small>who overlap with each other more than with the rest</small>
        </h2>
      </div>
      <Faces ids={group.investors} max={20} size={36} />
      <h3>What they share</h3>
      <ul className="lines">
        {group.companies.map((c) => (
          <li key={c.ticker}>
            <CompanyLink ticker={c.ticker} company={c.company} />
          </li>
        ))}
      </ul>
      <button type="button" className="linkBtn" onClick={back}>
        Back to all groups
      </button>
    </section>
  )
}
