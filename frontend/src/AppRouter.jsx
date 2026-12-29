import { Suspense, useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { AuthPageShell } from './AuthPageShell.jsx'
import { AuthSignIn } from './AuthSignIn.jsx'
import { isCaptureMode } from './captureMode.js'
import { lazyWithRetry } from './lazyWithRetry.js'
import MarketingRoutes from './MarketingRoutes.jsx'
import { IntroPage } from './IntroPage.jsx'
import { SetPasswordPage } from './SetPasswordPage.jsx'
import { SignInPage } from './SignInPage.jsx'
import { WelcomePage } from './WelcomePage.jsx'
import { readMarketingPath, navigateMarketing } from './marketingRoute.js'
import { finishCheckout } from './checkoutActivate.js'
import { peekCheckoutClaim, peekCheckoutReceiptId } from './checkoutReceipt.js'
import { captureReferralRef } from './referralRef.js'
import { markAppReady } from './marketingShell.js'
import { useSubscription } from './useSubscription.js'
import { useBillingPricing } from './useBillingPricing.js'

const TerminalApp = lazyWithRetry(() => import('./App.jsx'))

/** Set VITE_BILLING_GATE=0 in root `.env` to bypass locally. */
const BILLING_GATE_ENABLED = import.meta.env.VITE_BILLING_GATE !== '0'
/** Build-time waitlist lock; API `waitlist` flag is the live source of truth. */
const LOCAL_PREVIEW = import.meta.env.DEV && import.meta.env.VITE_LOCAL_PREVIEW === '1'
const WAITLIST_BUILD = import.meta.env.VITE_WAITLIST_MODE === '1'

export default function AppRouter() {
  const { configured, loading, user } = useAuth()
  const signedIn = Boolean(configured && user)
  const userId = user?.id ?? null
  const captureMode = isCaptureMode()
  const pricing = useBillingPricing()
  const waitlistMode = WAITLIST_BUILD || pricing.waitlist === true
  const [path, setPath] = useState(readMarketingPath)
  const [checkoutNotice, setCheckoutNotice] = useState(null)
  const [openingAccount, setOpeningAccount] = useState(false)
  const finishingRef = useRef(false)
  const showMarketing = !LOCAL_PREVIEW && !captureMode && (waitlistMode || !configured || !user)
  const { loading: subLoading, active, gateReady } = useSubscription(
    signedIn && BILLING_GATE_ENABLED && !waitlistMode,
    userId,
  )

  useEffect(() => {
    markAppReady()
    captureReferralRef()
  }, [])

  useEffect(() => {
    const onPop = () => setPath(readMarketingPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.location.pathname.replace(/\/$/, '') === '/subscribe') {
      window.history.replaceState(null, '', waitlistMode ? '/waitlist' : '/#pricing')
      setPath(waitlistMode ? '/waitlist' : '/')
    }
  }, [waitlistMode])

  useEffect(() => {
    if (waitlistMode || captureMode) return
    const p = path.replace(/\/$/, '') || '/'
    if (p === '/subscribe' || p === '/join') {
      navigateMarketing(p === '/join' ? '/#pricing' : '/')
      setPath('/')
    }
  }, [waitlistMode, captureMode, path])

  useEffect(() => {
    if (waitlistMode || captureMode) return
    const p = path.replace(/\/$/, '') || '/'
    if (p.startsWith('/settings')) document.title = 'Settings - Mercerline'
    else if (p.startsWith('/explore/watchlist')) document.title = 'Explore - Mercerline'
    else if (p.startsWith('/explore')) document.title = 'Explore - Mercerline'
  }, [waitlistMode, captureMode, path, signedIn, active])

  useEffect(() => {
    if (waitlistMode || loading) return
    const params = new URLSearchParams(window.location.search)
    const checkout = params.get('checkout')
    if (checkout !== 'success' && checkout !== 'cancel') return
    const paid = checkout === 'success' && !['failed', 'canceled'].includes(params.get('status'))

    const cleanUrl = () => {
      if (window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname || '/')
      }
      setPath(readMarketingPath())
    }

    const receiptId = peekCheckoutReceiptId()
    if (paid && (user || receiptId || peekCheckoutClaim())) {
      if (finishingRef.current) return
      finishingRef.current = true
      // The address stays as it is, so reloading the page tries again.
      setOpeningAccount(true)
      void finishCheckout(receiptId).then((problem) => {
        if (!problem) return
        setOpeningAccount(false)
        setCheckoutNotice(problem)
      })
      return
    }
    cleanUrl()
    if (!paid) navigateMarketing('/#pricing')
  }, [waitlistMode, loading, user])

  useEffect(() => {
    if (!signedIn || waitlistMode || captureMode) return
    let alive = true
    void import('./exploreApi.js').then(({ hydrateExploreHomeFromSession, prefetchExploreHome }) => {
      hydrateExploreHomeFromSession(null)
      if (!alive) return
      void prefetchExploreHome(true)
    })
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
    // The homepage has the plans, so someone without a membership must be able to stay on it.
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

  if (openingAccount) {
    return (
      <AuthPageShell title="Payment received" lead="Opening your account. This can take up to a minute.">
        <div className="terminalBootBar" aria-hidden="true" />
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
    return path === '/' ? <IntroPage /> : <SignInPage gateReason="no_subscription" />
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
