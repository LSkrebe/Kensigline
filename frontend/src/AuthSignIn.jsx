import { useState } from 'react'
import { fetchJsonSafe } from './api.js'
import { useAuth } from './AuthContext.jsx'
import './IntroPage.css'

/** Email and password, with an emailed link for anyone who forgot or never set a password. */
export function AuthSignIn({ variant = 'settings', onSuccess }) {
  const { signInWithPassword, signUpWithPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const intro = variant === 'intro'
  const full = intro ? ' authSignInBtn--full' : ''
  const inputClass = intro ? 'authSignInInput' : 'authSignInInput mono'

  const run = async (action) => {
    setBusy(true)
    setMsg('')
    const { data, error } = await action(email, password)
    setBusy(false)
    if (error) setMsg(error.message || String(error))
    else if (data?.checkEmail) setMsg(data.message)
    else onSuccess?.()
  }

  const sendLink = async () => {
    if (!email.trim()) {
      setMsg('Enter your email first.')
      return
    }
    setBusy(true)
    setMsg('')
    const res = await fetchJsonSafe('/api/auth/link', { method: 'POST', body: { email: email.trim() }, timeoutMs: 20000 })
    setBusy(false)
    setMsg(res.data?.message || 'Could not send the link. Try again in a minute.')
  }

  return (
    <div className={`authSignIn authSignIn--${intro ? 'intro' : 'settings'}`}>
      <form
        className="authSignInForm"
        onSubmit={(e) => {
          e.preventDefault()
          void run(signInWithPassword)
        }}
      >
        <label className="authSignInLabel">
          <span className="authSignInLabelText">Email</span>
          <input
            className={inputClass}
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="authSignInLabel">
          <span className="authSignInLabelText">Password</span>
          <input
            className={inputClass}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <div className="authSignInActions">
          <button type="submit" className={`authSignInBtn authSignInBtn--primary${full}`} disabled={busy}>
            Sign in
          </button>
          <button type="button" className={`authSignInBtn${full}`} disabled={busy} onClick={() => void run(signUpWithPassword)}>
            Create account
          </button>
        </div>
        <button type="button" className="authSignInLink" disabled={busy} onClick={() => void sendLink()}>
          Forgot your password, or never set one? Email me a link
        </button>
      </form>
      {msg ? (
        <p className="authSignInMsg" role="alert">
          {msg}
        </p>
      ) : null}
    </div>
  )
}
