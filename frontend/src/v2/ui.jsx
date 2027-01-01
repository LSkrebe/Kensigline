import { investorGap } from '../dataStatus.js'
import { useFollows } from './data.js'
import { actionWord, changeWord, day, filedText, isUp, longDate, nameOf, sizeStep, sizeText, weightStep } from './format.js'
import { companyPath, go, investorPath, openStake } from './route.js'

/** A real link, so it can be opened in a new tab, that stays inside the app on a plain click. */
export function Link({ to, onClick, children, ...rest }) {
  return (
    <a
      href={to}
      {...rest}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
        e.preventDefault()
        onClick?.(e)
        go(to)
      }}
    >
      {children}
    </a>
  )
}

export const Face = ({ id, size = 28 }) => <img className="face" src={`/investors/thumbs/${id}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" />

export const InvestorLink = ({ id, size = 28, note = null }) => (
  <Link to={investorPath(id)} className="who">
    <Face id={id} size={size} />
    <span>
      <b>{nameOf(id)}</b>
      {note ? <small>{note}</small> : null}
    </span>
  </Link>
)

export const CompanyLink = ({ ticker, company }) => (
  <Link to={companyPath(ticker)} className="stock">
    <b>{ticker}</b>
    <span>{company}</span>
  </Link>
)

/** The investors behind a count. */
export function Faces({ ids, max = 5, size = 24 }) {
  return (
    <span className="faces">
      {ids.slice(0, max).map((id) => (
        <Link key={id} to={investorPath(id)} title={nameOf(id)} aria-label={nameOf(id)}>
          <Face id={id} size={size} />
        </Link>
      ))}
      {ids.length > max ? <small>+{ids.length - max}</small> : null}
    </span>
  )
}

export function Change({ position }) {
  const word = changeWord(position)
  return word ? <span className={isUp(position.change) ? 'up' : 'down'}>{word}</span> : <span className="quiet">No change</span>
}

/** The same square as in the matrix, so a size reads the same everywhere. */
export function Square({ position, by = 'value' }) {
  const step = by === 'weight' ? weightStep(position.weight) : sizeStep(position.value)
  const tone = position.change === 'exited' ? 'gone' : isUp(position.change) ? 'up' : position.change ? 'down' : ''
  return <i className={`sq ${step == null ? 'sqOpen' : `sq${step}`} ${tone}`} aria-hidden="true" />
}

export function Segmented({ label, value, options, onChange }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export function Select({ label, value, options, onChange, hideLabel = false }) {
  return (
    <label className="field">
      <span className={hideLabel ? 'srOnly' : undefined}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export function PageHead({ title, lead, children }) {
  return (
    <header className="pageHead">
      <div>
        <h1>{title}</h1>
        {lead ? <p>{lead}</p> : null}
      </div>
      {children}
    </header>
  )
}

export function Section({ title, note, aside, children, className = '' }) {
  return (
    <section className={`section ${className}`}>
      <div className="sectionHead">
        <h2>{title}</h2>
        {aside}
      </div>
      {note ? <p className="note">{note}</p> : null}
      {children}
    </section>
  )
}

/** A short line of figures under a page title. */
export function Facts({ items }) {
  return (
    <dl className="facts">
      {items.filter(Boolean).map(([label, value, title]) => (
        <div key={label} title={title}>
          <dt>{label}</dt>
          <dd>{value ?? <span className="none">Not available</span>}</dd>
        </div>
      ))}
    </dl>
  )
}

export const Empty = ({ children }) => <p className="empty">{children}</p>

/** Loading, failed, or nothing to show. Returns null once there is something. */
export function Waiting({ state, rows = 8, missing = 'We have no record of this.' }) {
  if (state.missing) return <Empty>{missing}</Empty>
  if (state.failed) {
    return (
      <p className="empty" role="alert">
        Could not load this. Check your connection.{' '}
        {state.retry ? (
          <button type="button" className="linkBtn" onClick={state.retry}>
            Try again
          </button>
        ) : null}
      </p>
    )
  }
  return (
    <div className="bones" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}

export function GapNote({ id }) {
  const gap = investorGap(id)
  return gap ? <p className="notice">{gap}</p> : null
}

export function FollowButton({ kind, id, name }) {
  const { follows, toggle } = useFollows()
  const on = follows?.[kind].includes(id) ?? false
  return (
    <button type="button" className={`btn${on ? ' btnOn' : ''}`} aria-pressed={on} disabled={!follows} onClick={() => void toggle(kind, id)} title={on ? `Stop emails about ${name}` : `Email me when there is a new filing for ${name}`}>
      {on ? 'Following' : 'Follow'}
    </button>
  )
}

/** Recorded activity. Columns that the page already answers, such as the investor on an investor's page, are left out. */
export function ActivityTable({ items, show = ['investor', 'stock'] }) {
  return (
    <div className="tableWrap">
      <table className="table activityTable">
        <thead>
          <tr>
            {show.includes('investor') ? <th>Investor</th> : null}
            <th>Action</th>
            {show.includes('stock') ? <th>Stock</th> : null}
            <th className="num">Amount</th>
            <th>Traded</th>
            <th>Filed</th>
            <th>Document</th>
          </tr>
        </thead>
        <tbody>
          {items.map((t) => {
            const [word, tone] = actionWord(t)
            return (
              <tr key={t.id}>
                {show.includes('investor') ? (
                  <td className="cWho">
                    <InvestorLink id={t.investor.id} size={24} />
                  </td>
                ) : null}
                <td className="cAct">
                  <button type="button" className={`linkBtn ${tone}`} onClick={() => openStake(t.investor.id, t.ticker)} title="Everything on record about this stake">
                    {word}
                  </button>
                  {t.option ? <small> options</small> : null}
                </td>
                {show.includes('stock') ? (
                  <td className="cStock">
                    <CompanyLink ticker={t.ticker} company={t.company} />
                  </td>
                ) : null}
                <td className="num cAmt">{amount(t)}</td>
                <td className="cTraded">{traded(t)}</td>
                <td className="cFiled">{filedText(t.filedOn, t.sourceUrl)}</td>
                <td className="cDoc">
                  <Source url={t.sourceUrl} form={t.form} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function amount(t) {
  if (t.amountText) return t.amountText
  return t.shares ? `${Math.round(t.shares).toLocaleString('en-US')} shares` : <span className="none">Not given</span>
}

function traded(t) {
  if (t.form === '13F') return t.tradedTo ? `by ${day(t.tradedTo)}` : '—'
  if (!t.tradedTo) return <span className="none">Not given</span>
  return t.tradedFrom && t.tradedFrom !== t.tradedTo ? `${day(t.tradedFrom)} to ${day(t.tradedTo)}` : day(t.tradedTo)
}

const FORM_NAMES = { PTR: 'Trade report', 'Form 4': 'Form 4', '13F': '13F' }
export const Source = ({ url, form }) =>
  url ? (
    <a href={url} target="_blank" rel="noreferrer" className="source">
      {FORM_NAMES[form] ?? 'Filing'}
    </a>
  ) : (
    <span className="none">No link</span>
  )

/** Quarter by quarter as bars, with the exact figure on each. The first figure shown is always a real report. */
export function Quarters({ rows, label, value, text, sub }) {
  const top = Math.max(...rows.map(value), 1)
  return (
    <ol className="quarters" aria-label={label}>
      {rows.map((r) => (
        <li key={r.day} title={longDate(r.day)}>
          <div>
            <b>{text(r)}</b>
            <i style={{ height: `calc((100% - 24px) * ${(value(r) / top).toFixed(3)})` }} />
          </div>
          <span>{`Q${Math.ceil(Number(r.day.slice(5, 7)) / 3)} ’${r.day.slice(2, 4)}`}</span>
          {sub ? <small>{sub(r)}</small> : null}
        </li>
      ))}
    </ol>
  )
}

export function PositionSize({ position }) {
  const text = sizeText(position)
  return text === 'Not disclosed' ? <span className="none">{text}</span> : text
}
