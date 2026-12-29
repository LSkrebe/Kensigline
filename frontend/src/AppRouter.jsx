import { Suspense, useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { AuthPageShell } from './AuthPageShell.jsx'
import { AuthSignIn } from './AuthSignIn.jsx'
import { isCaptureMode } from './captureMode.js'
import { lazyWithRetry } from './lazyWithRetry.js'
import MarketingRoutes from './MarketingRoutes.jsx'
import { SetPasswordPage } from './SetPasswordPage.jsx'
import { SignInPage } from './SignInPage.jsx'
import { WelcomePage } from './WelcomePage.jsx'
import { readMarketingPath, navigateMarketing } from './marketingRoute.js'
import { finishCheckout } from './checkoutActivate.js'
import { peekCheckoutClaim, peekCheckoutReceiptId } from './checkoutReceipt.js'
import { captureReferralRef } from './referralRef.js'
import { useSubscription } from './useSubscription.js'
import { useBillingPricing } from './useBillingPricing.js'

const TerminalApp = lazyWithRetry(() => import('./App.jsx'))

/** Set VITE_BILLING_GATE=0 in root `.env` to bypass locally. */
const BILLING_GATE_ENABLED = import.meta.env.VITE_BILLING_GATE !== '0'
/** Build-time waitlist lock; API `waitlist` flag is the live source of truth. */
const LOCAL_PREVIEW = import.meta.env.DEV && import.meta.env.VITE_LOCAL_PREVIEW === '1'
const WAITLIST_BUILD = import.meta.env.VITE_WAITLIST_MODE === '1'

/** Whop sends buyers back to /?checkout=success or /?checkout=cancel. */
const checkoutResult = () => new URLSearchParams(window.location.search).get('checkout')

export default function AppRouter() {
  const { configured, loading, user } = useAuth()
  const signedIn = Boolean(configured && user)
  const userId = user?.id ?? null
  const captureMode = isCaptureMode()
  const pricing = useBillingPricing()
  const waitlistMode = WAITLIST_BUILD || pricing.waitlist === true
  const [path, setPath] = useState(readMarketingPath)
  const [checkoutNotice, setCheckoutNotice] = useState(null)
  const [openingAccount, setOpeningAccount] = useState(() => checkoutResult() === 'success')
  const finishingRef = useRef(false)
  const showMarketing = !LOCAL_PREVIEW && !captureMode && (waitlistMode || !configured || !user)
  const { loading: subLoading, active, gateReady } = useSubscription(
    signedIn && BILLING_GATE_ENABLED && !waitlistMode,
    userId,
  )

  useEffect(() => {
    captureReferralRef()
  }, [])

  useEffect(() => {
    const onPop = () => setPath(readMarketingPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Old links. The plans are on the homepage, which the server sends.
  useEffect(() => {
    if (path === '/subscribe' || path === '/join') navigateMarketing('/#pricing')
  }, [path])

  // The homepage takes members straight to the app when it finds this mark and a session.
  useEffect(() => {
    if (!gateReady || subLoading) return
    try {
      if (signedIn && active) localStorage.setItem('ml.member', '1')
      else localStorage.removeItem('ml.member')
    } catch {
      /* storage can be blocked */
    }
  }, [signedIn, active, gateReady, subLoading])

  useEffect(() => {
    if (waitlistMode || captureMode) return
    const p = path.replace(/\/$/, '') || '/'
    if (p.startsWith('/settings')) document.title = 'Settings - Mercerline'
    else if (p.startsWith('/explore/watchlist')) document.title = 'Explore - Mercerline'
    else if (p.startsWith('/explore')) document.title = 'Explore - Mercerline'
  }, [waitlistMode, captureMode, path, signedIn, active])

  useEffect(() => {
    // Someone who paid gets in even while new sign-ups are closed.
    if (loading) return
    const checkout = checkoutResult()
    if (checkout !== 'success' && checkout !== 'cancel') return
    const paid = checkout === 'success' && !['failed', 'canceled'].includes(new URLSearchParams(window.location.search).get('status'))

    const receiptId = peekCheckoutReceiptId()
    if (paid && (user || receiptId || peekCheckoutClaim())) {
      if (finishingRef.current) return
      finishingRef.current = true
      // The address stays as it is, so reloading the page tries again.
      void finishCheckout(receiptId).then((problem) => {
        if (!problem) return
        setOpeningAccount(false)
        setCheckoutNotice(problem)
      })
      return
    }
    window.location.replace(paid ? '/sign-in' : '/#pricing')
  }, [loading, user])

  useEffect(() => {
    if (!signedIn || waitlistMode || captureMode) return
    let alive = true
    void import('./exploreApi.js').then(({ fetchExplorePerformanceMembers }) => alive && fetchExplorePerformanceMembers(true))
    return () => {
      alive = false
    }
  }, [signedIn, waitlistMode, captureMode])

  useEffect(() => {
    if (user) void import('./App.jsx')
  }, [user])

  useEffect(() => {
    if (LOCAL_PREVIEW || !signedIn || waitlistMode || captureMode || !BILLING_GATE_ENABLED) return
    if (!gateReady || subLoading || active) return
    const p = readMarketingPath()
    if (!['/', '/sign-in', '/welcome', '/set-password'].includes(p)) {
      if (window.history?.replaceState) {
        window.history.replaceState(null, '', '/sign-in?reason=no_subscription')
        window.dispatchEvent(new PopStateEvent('popstate'))
      } else {
        navigateMarketing('/sign-in?reason=no_subscription')
      }
      setPath('/sign-in')
    }
  }, [signedIn, waitlistMode, captureMode, gateReady, subLoading, active])

  if (checkoutResult() === 'cancel') return null
  if (openingAccount) {
    return (
      <AuthPageShell title="Payment received" lead="Opening your account. This can take up to a minute.">
        <div className="authWait" aria-hidden="true" />
      </AuthPageShell>
    )
  }
  if (checkoutNotice) {
    return (
      <AuthPageShell title="Payment received" lead={checkoutNotice.replace(/^Payment received[.,] */, '')}>
        <AuthSignIn variant="intro" onSuccess={() => window.location.assign('/welcome')} />
      </AuthPageShell>
    )
  }
  if (path === '/set-password') return <SetPasswordPage />
  if (path === '/welcome' && signedIn) return <WelcomePage />

  // Marketing screenshots need the live terminal shell even when waitlist/billing is on.
  if ((showMarketing || (!LOCAL_PREVIEW && waitlistMode)) && !captureMode) return <MarketingRoutes />

  if (!LOCAL_PREVIEW && (loading || (BILLING_GATE_ENABLED && !captureMode && (!gateReady || subLoading)))) {
    return (
      <div className="terminalShell terminalShell--boot" aria-busy="true" aria-label="Loading">
        <div className="terminalBootBar" />
      </div>
    )
  }

  if (!LOCAL_PREVIEW && BILLING_GATE_ENABLED && !active && !captureMode) {
    return <SignInPage gateReason="no_subscription" />
  }

  return (
    <Suspense
      fallback={
        <div className="terminalShell terminalShell--boot" aria-busy="true" aria-label="Loading" />
      }
    >
      <TerminalApp />
    </Suspense>
  )
}
