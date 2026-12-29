import { useEffect, useState } from 'react'
import { AuthPageShell } from './AuthPageShell.jsx'
import { WAITLIST, WAITLIST_PAGE_META } from './marketingContent.js'
import { applyPageMeta } from './pageMeta.js'

/** Where waitlist pings land (FormSubmit from the browser — avoids Hetzner/Brevo). */
const WAITLIST_NOTIFY_TO = 'lm.skrebe@gmail.com'

export function WaitlistPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    applyPageMeta(WAITLIST_PAGE_META)
  }, [])

  const onSubmit = async (e) => {
    e.preventDefault()
    if (busy || done) return
    setError(null)
    const trimmed = String(email ?? '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Enter a valid email address.')
      return
    }
    setBusy(true)
    try {
      // Browser → FormSubmit (datacenter IPs get CF-challenged; browsers usually work).
      const r = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(WAITLIST_NOTIFY_TO)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          email: trimmed,
          _subject: `Mercerline waitlist: ${trimmed}`,
          _template: 'table',
          message: `New waitlist signup: ${trimmed}`,
          source: 'mercerline.com/waitlist',
        }),
      })
      const data = await r.json().catch(() => null)
      const msg = String(data?.message ?? '').toLowerCase()
      const activatedPending = msg.includes('activate') || data?.success === 'false' || data?.success === false
      if (r.ok || activatedPending) {
        setDone(true)
        return
      }
      setError('Could not join right now. Try again in a moment.')
    } catch {
      setError('Could not join right now. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageShell title={WAITLIST.headline} lead={WAITLIST.lead}>
      {done ? (
        <p className="authSignInMsg" role="status">
          {WAITLIST.success}
        </p>
      ) : (
        <form className="authSignInForm" onSubmit={onSubmit}>
          <label className="authSignInLabel">
            <span className="authSignInLabelText">Email</span>
            <input
              className="authSignInInput"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              required
              placeholder={WAITLIST.placeholder}
              value={email}
              onChange={(ev) => setEmail(ev.target.value)}
              disabled={busy}
            />
          </label>
          {error ? (
            <p className="authSignInMsg" role="alert">
              {error}
            </p>
          ) : null}
          <button className="authSignInBtn authSignInBtn--primary" type="submit" disabled={busy}>
            {busy ? 'Joining…' : WAITLIST.submit}
          </button>
        </form>
      )}
    </AuthPageShell>
  )
}
