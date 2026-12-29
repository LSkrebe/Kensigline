import { useEffect } from 'react'
import { AuthPageShell } from './AuthPageShell.jsx'
import { AuthSignIn } from './AuthSignIn.jsx'
import { useAuth } from './AuthContext.jsx'
import { SIGN_IN, SIGN_IN_GATE_MESSAGES } from './marketingContent.js'
import { signInPageMeta } from './marketingSeo.js'
import { navigateMarketing, returnToIntroAfterSignOut } from './marketingRoute.js'
import { applyPageMeta } from './pageMeta.js'
import { markAppReady } from './marketingShell.js'

function readGateReason() {
  const reason = new URLSearchParams(window.location.search).get('reason')
  return reason && SIGN_IN_GATE_MESSAGES[reason] ? reason : null
}

function goToPlans(e) {
  e.preventDefault()
  navigateMarketing('/#pricing')
}

export function SignInPage({ gateReason: gateReasonProp = null }) {
  const { user, signOut } = useAuth()
  const gateMessage = SIGN_IN_GATE_MESSAGES[gateReasonProp || readGateReason()] ?? null
  const email = String(user?.email ?? '').trim()

  useEffect(() => {
    applyPageMeta(signInPageMeta())
    markAppReady()
  }, [])

  // Signed in without a membership: the login form would be a dead end, so offer the two real choices.
  if (user && gateMessage?.signedInBody) {
    return (
      <AuthPageShell title={gateMessage.signedInTitle} lead={gateMessage.signedInBody(email)}>
        <div className="authNoticeActions">
          <a className="authSignInBtn authSignInBtn--primary" href="/#pricing" onClick={goToPlans}>
            See plans
          </a>
          <button
            type="button"
            className="authSignInBtn"
            onClick={() => void signOut().then(({ error }) => (error ? null : returnToIntroAfterSignOut()))}
          >
            Sign out
          </button>
        </div>
        <p className="authFootnote">
          Paid with a different email? Sign out, then sign in with that one. The <a href="/investors">free investor pages</a> stay open to you.
        </p>
      </AuthPageShell>
    )
  }

  return (
    <AuthPageShell
      title={SIGN_IN.headline}
      lead={SIGN_IN.lead}
      notice={
        gateMessage ? (
          <div className="authNotice" role="status">
            <p className="authNoticeBody">
              <span className="authNoticeLabel">{gateMessage.title}.</span> {gateMessage.body}
            </p>
          </div>
        ) : null
      }
    >
      <AuthSignIn variant="intro" />
      <p className="authFootnote">
        New here?{' '}
        <a href="/#pricing" onClick={goToPlans}>
          See plans and pricing
        </a>
      </p>
    </AuthPageShell>
  )
}
