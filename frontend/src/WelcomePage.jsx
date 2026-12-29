import { useEffect, useState } from 'react'
import { GAP_NAMES, GAP_NOTE } from './dataStatus.js'
import { fetchJsonSafe } from './api.js'
import { useAuth } from './AuthContext.jsx'
import { AuthPageShell } from './AuthPageShell.jsx'
import { InvestorPicker } from './InvestorPicker.jsx'
import { navigateMarketing } from './marketingRoute.js'
import { markAppReady } from './marketingShell.js'
import { StockListField } from './StockListField.jsx'
import { stocksToText, textToStocks } from './stockList.js'

/** Names most people know, for anyone who does not want to choose. */
const STARTER = ['nancy-pelosi', 'marjorie-taylor-greene', 'elon-musk', 'jensen-huang', 'berkshire-hathaway']

const HEARD_FROM = [
  ['ai', 'ChatGPT or another AI'],
  ['search', 'Google or another search'],
  ['x', 'X'],
  ['reddit', 'Reddit'],
  ['youtube', 'YouTube'],
  ['social', 'Instagram or TikTok'],
  ['friend', 'A friend'],
  ['other', 'Somewhere else'],
]

/** First stop after paying: pick who and what to follow, and set a password if there is none. */
export function WelcomePage() {
  const { user, acceptSession } = useAuth()
  const [picks, setPicks] = useState([])
  const [stocks, setStocks] = useState('')
  const [heardFrom, setHeardFrom] = useState('')
  const [needsPassword, setNeedsPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    document.title = 'Welcome - Mercerline'
    markAppReady()
    let live = true
    void Promise.all([fetchJsonSafe('/api/follows'), fetchJsonSafe('/api/auth/me')]).then(([follows, me]) => {
      if (!live) return
      const { investors = [], suggested = [], tickers = [], suggested_tickers: savedStocks = [] } = follows.data ?? {}
      setPicks(investors.length ? investors : suggested)
      setStocks(stocksToText(tickers.length ? tickers : savedStocks))
      setNeedsPassword(me.data?.password_set === false)
      setLoading(false)
    })
    return () => {
      live = false
    }
  }, [])

  const finish = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    if (needsPassword && password) {
      const res = await fetchJsonSafe('/api/auth/password', { method: 'POST', body: { password }, timeoutMs: 20000 })
      if (!res.ok) {
        setBusy(false)
        setMsg(res.data?.message || 'Could not save the password. Try again.')
        return
      }
      acceptSession(res.data)
      setNeedsPassword(false)
    }
    const saved = await fetchJsonSafe('/api/follows', {
      method: 'PUT',
      body: { investors: picks, tickers: textToStocks(stocks), heard_from: heardFrom || undefined },
      timeoutMs: 20000,
    })
    setBusy(false)
    if (!saved.ok) {
      setMsg('Could not save your list. Try again.')
      return
    }
    navigateMarketing('/explore')
  }

  const count = picks.length + textToStocks(stocks).length
  return (
    <AuthPageShell
      wide
      title="Who do you want to follow?"
      lead="We email you soon after they file. You can change this any time in Settings."
    >
      <form onSubmit={finish}>
        {picks.length || loading ? null : (
          <p className="welcomeStarter">
            Not sure?{' '}
            <button type="button" className="authSignInLink" onClick={() => setPicks(STARTER)}>
              Start with five well-known names
            </button>
          </p>
        )}
        <InvestorPicker value={picks} onChange={setPicks} disabled={loading || busy} />
        {GAP_NOTE ? <p className="welcomeStarter">{`${GAP_NOTE} We cannot send alerts for ${GAP_NAMES.join(', ')} until they return.`}</p> : null}
        <div className="welcomeStep">
          <h2>Add your stocks</h2>
          <StockListField value={stocks} onChange={setStocks} disabled={loading || busy} />
        </div>
        {needsPassword ? (
          <div className="welcomeStep">
            <h2>Set a password</h2>
            <p>So you can sign in on another device as {user?.email}. You can also use the link we emailed you.</p>
            <label className="authSignInLabel">
              <span className="authSignInLabelText">Password</span>
              <input
                className="authSignInInput"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </div>
        ) : null}
        <div className="welcomeStep">
          <label className="authSignInLabel">
            <span className="authSignInLabelText">How did you hear about us? (optional)</span>
            <select className="authSignInInput" value={heardFrom} disabled={loading || busy} onChange={(e) => setHeardFrom(e.target.value)}>
              <option value="">Choose one</option>
              {HEARD_FROM.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {msg ? (
          <p className="authSignInMsg" role="alert">
            {msg}
          </p>
        ) : null}
        <div className="welcomeActions">
          <button type="submit" className="lpBtn lpBtn--primary" disabled={loading || busy}>
            {busy ? 'Saving…' : count ? `Follow ${count} and open Mercerline` : 'Skip and open Mercerline'}
          </button>
        </div>
      </form>
    </AuthPageShell>
  )
}
