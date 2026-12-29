import { useId, useState } from 'react'
import { fetchJsonSafe } from './api.js'
import { WEEKLY_NOTE } from './dataStatus.js'
import { peekReferralRef, peekVisitorId } from './referralRef.js'

/** Free weekly email. Needs a click in the confirmation email before anything else is sent. */
export function EmailSignupForm({ source, note = WEEKLY_NOTE }) {
  const id = useId()
  const [email, setEmail] = useState('')
  const [state, setState] = useState('idle')
  const [msg, setMsg] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setState('busy')
    const res = await fetchJsonSafe('/api/public/subscribe', {
      method: 'POST',
      timeoutMs: 20000,
      body: {
        email,
        source,
        website: e.target.elements.website.value,
        ref: peekReferralRef(),
        visitor_id: peekVisitorId(),
      },
    })
    setState(res.ok ? 'done' : 'idle')
    setMsg(res.ok ? 'Check your inbox and click the link to confirm.' : res.data?.message || 'That did not work. Try again in a minute.')
  }

  return (
    <div className="lpSignup">
      {state === 'done' ? null : (
        <form className="lpSignupForm" onSubmit={submit}>
          <label className="lpSrOnly" htmlFor={id}>
            Email
          </label>
          <input
            id={id}
            type="email"
            autoComplete="email"
            placeholder="you@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input className="lpSignupTrap" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <button type="submit" className="lpBtn lpBtn--primary" disabled={state === 'busy'}>
            {state === 'busy' ? 'Sending…' : 'Get the free email'}
          </button>
        </form>
      )}
      <p className="lpHeroNote" role="status">
        {msg || note}
      </p>
    </div>
  )
}
