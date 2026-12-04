import { useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import './IntroPage.css'

/** Email and password. Create account also claims a Whop email that has no password yet. */
export function AuthSignIn({ variant = 'settings', onSuccess }) {
  const { signInWithPassword, signUpWithPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const isIntro = variant === 'intro'
  const rootClass = ['authSignIn', isIntro ? 'authSignIn--intro' : 'authSignIn--settings']
    .filter(Boolean)
    .join(' ')

  if (isIntro) {
    return (
      <div className={rootClass}>
        <form
          className="authSignInForm"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setMsg('')
            const { error } = await signInWithPassword(email, password)
            setBusy(false)
            if (error) setMsg(error.message || String(error))
            else onSuccess?.()
          }}
        >
          <label className="authSignInLabel">
            <span className="authSignInLabelText">Email</span>
            <input
              className="authSignInInput"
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
              className="authSignInInput"
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <div className="authSignInActions">
            <button type="submit" className="authSignInBtn authSignInBtn--primary authSignInBtn--full" disabled={busy}>
              Sign in with email
            </button>
            <button
              type="button"
              className="authSignInBtn authSignInBtn--full"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                setMsg('')
                const { error } = await signUpWithPassword(email, password)
                setBusy(false)
                if (error) setMsg(error.message || String(error))
                else onSuccess?.()
              }}
            >
              Create account
            </button>
          </div>
        </form>

        {msg ? (
          <p className="authSignInMsg" role="alert">
            {msg}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className={rootClass}>
      <form
        className="authSignInForm"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setMsg('')
          const { error } = await signInWithPassword(email, password)
          setBusy(false)
          if (error) setMsg(error.message || String(error))
          else onSuccess?.()
        }}
      >
        <label className="authSignInLabel">
          <span className="authSignInLabelText">Email</span>
          <input
            className="authSignInInput mono"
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
            className="authSignInInput mono"
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <div className="authSignInActions">
          <button type="submit" className="authSignInBtn authSignInBtn--primary" disabled={busy}>
            Sign in
          </button>
          <button
            type="button"
            className="authSignInBtn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setMsg('')
              const { error } = await signUpWithPassword(email, password)
              setBusy(false)
              if (error) setMsg(error.message || String(error))
              else onSuccess?.()
            }}
          >
            Create account
          </button>
        </div>
      </form>
      {msg ? (
        <p className="authSignInMsg" role="alert">
          {msg}
        </p>
      ) : null}
    </div>
  )
}
