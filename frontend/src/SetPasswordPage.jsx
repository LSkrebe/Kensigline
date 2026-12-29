import { useEffect, useState } from 'react'
import { fetchJsonSafe } from './api.js'
import { useAuth } from './AuthContext.jsx'
import { AuthPageShell } from './AuthPageShell.jsx'
import { navigateMarketing } from './marketingRoute.js'
import { markAppReady } from './marketingShell.js'

/** The token sits after the #, so it never reaches a server log or a referrer. */
function readToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get('t') || ''
}

export function SetPasswordPage() {
  const { acceptSession } = useAuth()
  const [token] = useState(readToken)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    document.title = 'Set your password - Mercerline'
    markAppReady()
    // Keep the one-time link out of the address bar and history.
    if (window.location.hash) window.history.replaceState(null, '', '/set-password')
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const res = await fetchJsonSafe('/api/auth/password', { method: 'POST', body: { token, password }, timeoutMs: 20000 })
    if (!res.ok || !acceptSession(res.data)) {
      setBusy(false)
      setMsg(res.data?.message || 'That did not work. Ask for a new link and try again.')
      return
    }
    const follows = await fetchJsonSafe('/api/follows')
    navigateMarketing(follows.ok && follows.data.investors.length ? '/explore' : '/welcome')
  }

  return (
    <AuthPageShell title="Set your password" lead="You will use it with your email to sign in on any device.">
      {token ? (
        <form className="authSignInForm" onSubmit={submit}>
          <label className="authSignInLabel">
            <span className="authSignInLabelText">New password</span>
            <input
              className="authSignInInput"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button type="submit" className="authSignInBtn authSignInBtn--primary authSignInBtn--full" disabled={busy}>
            {busy ? 'Saving…' : 'Save and sign in'}
          </button>
        </form>
      ) : (
        <p className="authSignInMsg">Open this page from the link in your email.</p>
      )}
      {msg ? (
        <p className="authSignInMsg" role="alert">
          {msg}
        </p>
      ) : null}
      <p className="authFootnote">
        Need a new link?{' '}
        <a
          href="/sign-in"
          onClick={(e) => {
            e.preventDefault()
            navigateMarketing('/sign-in')
          }}
        >
          Go to sign in
        </a>
      </p>
    </AuthPageShell>
  )
}
