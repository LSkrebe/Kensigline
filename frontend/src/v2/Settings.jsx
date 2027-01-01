import { useEffect, useState } from 'react'
import { fetchJsonSafe } from '../api.js'
import { useAuth } from '../AuthContext.jsx'
import { InvestorPicker } from '../InvestorPicker.jsx'
import { stocksToText, textToStocks } from '../stockList.js'
import { StockListField } from '../StockListField.jsx'
import { setFollows, useApi, useFollows } from './data.js'
import { longDate, plural } from './format.js'
import { PageHead } from './ui.jsx'

const SUPPORT_EMAIL = 'research@mercerline.com'
/** FormSubmit passes messages on to the founders' inbox. */
const SUPPORT_NOTIFY_TO = 'lm.skrebe@gmail.com'
const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

function Switch({ label, checked, disabled, onChange }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true" />
      <span>{label}</span>
    </label>
  )
}

const Status = ({ value }) => (value ? <p className={`status${value.bad ? ' down' : ''}`} role="status">{value.text}</p> : null)

function Follows() {
  const { follows } = useFollows()
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)

  const save = async (body, text) => {
    setBusy(true)
    const res = await fetchJsonSafe('/api/follows', { method: 'PUT', body, timeoutMs: 20_000 })
    setBusy(false)
    if (res.ok) setFollows(res.data)
    setStatus(res.ok ? { text } : { bad: true, text: 'Could not save. Try again.' })
    return res.ok
  }
  const summary = follows
    ? [follows.investors.length && plural(follows.investors.length, 'investor'), follows.tickers.length && plural(follows.tickers.length, 'stock')].filter(Boolean).join(' and ') || 'Nothing yet'
    : ' '
  return (
    <section className="setting">
      <h2>Your list</h2>
      <div>
        <p>
          <b>{summary}</b>
        </p>
        <p className="note">We email you soon after they file, or someone files in your stocks.</p>
        <Switch label="Email me about new filings on my list" checked={follows?.alerts ?? true} disabled={!follows || busy} onChange={(alerts) => void save({ alerts }, alerts ? 'Emails on.' : 'Emails off.')} />
        {draft ? (
          <>
            <StockListField value={draft.stocks} onChange={(stocks) => setDraft({ ...draft, stocks })} disabled={busy} />
            <InvestorPicker value={draft.investors} onChange={(investors) => setDraft({ ...draft, investors })} disabled={busy} />
            <div className="row">
              <button type="button" className="btn btnOn" disabled={busy} onClick={() => void save({ investors: draft.investors, tickers: textToStocks(draft.stocks) }, 'Saved.').then((ok) => ok && setDraft(null))}>
                {busy ? 'Saving' : 'Save'}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => setDraft(null)}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="btn" disabled={!follows} onClick={() => setDraft({ investors: follows.investors, stocks: stocksToText(follows.tickers) })}>
            Choose who to follow
          </button>
        )}
        <Status value={status} />
      </div>
    </section>
  )
}

function Brief({ email }) {
  const state = useApi(`/api/alerts/preferences?timezone=${encodeURIComponent(TIMEZONE)}`)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)
  const prefs = saved ?? state.data?.preferences ?? null

  const save = async (enabled) => {
    setBusy(true)
    const res = await fetchJsonSafe('/api/alerts/preferences', { method: 'PUT', timeoutMs: 12_000, body: { timezone: TIMEZONE, ...(email ? { email } : {}), enabled } })
    setBusy(false)
    if (res.ok) setSaved(res.data?.preferences ?? { ...prefs, enabled })
    setStatus(res.ok ? { text: enabled ? 'Filing brief on.' : 'Filing brief off.' } : { bad: true, text: res.status === 401 ? 'Your session ended. Sign in again.' : 'Could not save. Try again.' })
  }
  return (
    <section className="setting">
      <h2>Filing brief</h2>
      <div>
        <p className="note">A summary of new filings by email, on {TIMEZONE.replace(/_/g, ' ')} time.</p>
        <Switch label="Send me the brief" checked={prefs?.enabled === true} disabled={!prefs || busy} onChange={(on) => void save(on)} />
        <Status value={state.failed ? { bad: true, text: 'Could not load this setting. Reload to try again.' } : status} />
      </div>
    </section>
  )
}

const PLAN_STATUS = { active: 'Active', trialing: 'Free trial', past_due: 'Payment failed', canceled: 'Canceled', cancelled: 'Canceled', expired: 'Ended' }

function Billing() {
  const [billing, setBilling] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)

  useEffect(() => {
    let live = true
    void fetchJsonSafe('/api/billing/status', { timeoutMs: 15_000 }).then((res) => {
      if (!live) return
      setBilling(res.ok ? res.data : null)
      setLoaded(true)
    })
    return () => {
      live = false
    }
  }, [])

  const manage = async () => {
    setBusy(true)
    setStatus(null)
    const res = await fetchJsonSafe('/api/billing/portal', { method: 'POST', timeoutMs: 20_000 })
    setBusy(false)
    if (res.ok && res.data?.url) window.location.href = res.data.url
    else setStatus({ bad: true, text: `Could not open billing. Try again, or write to ${SUPPORT_EMAIL}.` })
  }
  const state = billing?.status && billing.status !== 'none' ? (PLAN_STATUS[billing.status] ?? billing.status.replace(/_/g, ' ')) : 'Not subscribed'
  const plan = { monthly: 'Monthly plan', yearly: 'Yearly plan' }[billing?.plan]
  return (
    <section className="setting">
      <h2>Subscription</h2>
      <div>
        <p>
          <b>{loaded ? [plan, billing?.active && state === 'Not subscribed' ? 'Active' : state].filter(Boolean).join(', ') : ' '}</b>
        </p>
        {billing?.current_period_end ? <p className="note">Current period ends {longDate(billing.current_period_end.slice(0, 10))}.</p> : null}
        <p className="note">Change or cancel your plan, update your card and download invoices at Whop, who handle the payments.</p>
        <button type="button" className="btn" disabled={busy} onClick={() => void manage()}>
          {busy ? 'Opening' : 'Manage billing'}
        </button>
        <Status value={status} />
      </div>
    </section>
  )
}

function Support({ email }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)

  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    setStatus(null)
    const sent = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(SUPPORT_NOTIFY_TO)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: email || 'unknown', _replyto: email || undefined, _subject: `Mercerline support${email ? `: ${email}` : ''}`, _template: 'table', message: message.trim(), source: 'mercerline.com/settings' }),
    })
      .then(async (r) => r.ok && String((await r.json())?.success) !== 'false')
      .catch(() => false)
    setBusy(false)
    if (sent) setMessage('')
    setStatus(sent ? { text: 'Sent. We reply by email.' } : { bad: true, text: `Could not send. Write to ${SUPPORT_EMAIL} instead.` })
  }
  return (
    <section className="setting">
      <h2>Write to us</h2>
      <form onSubmit={(e) => void send(e)}>
        <label className="field">
          <span>A problem, a question or an idea</span>
          <textarea className="input" rows={4} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} required />
        </label>
        <div className="row">
          <button type="submit" className="btn" disabled={busy || !message.trim()}>
            {busy ? 'Sending' : 'Send'}
          </button>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </div>
        <Status value={status} />
      </form>
    </section>
  )
}

export function Settings() {
  const { user, signOut } = useAuth()
  const email = user?.email ?? ''
  return (
    <div className="settings">
      <PageHead title="Settings" />
      <section className="setting">
        <h2>Account</h2>
        <div>
          <p>
            <b>{email}</b>
          </p>
          <button type="button" className="btn" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </section>
      <Billing />
      <Follows />
      <Brief email={email} />
      <Support email={email} />
    </div>
  )
}
