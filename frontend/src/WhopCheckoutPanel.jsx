import { useCallback, useEffect, useRef, useState } from 'react'
import { WhopCheckoutEmbed } from '@whop/checkout/react'
import { fetchJsonSafe, getBackendBase } from './api.js'
import { finishCheckout } from './checkoutActivate.js'
import { saveCheckoutClaim, saveCheckoutReceiptId } from './checkoutReceipt.js'
import { peekReferralRef, peekVisitorId } from './referralRef.js'
import { SkeletonStatus } from './AppSkeleton.jsx'

const WHOP_ENV = import.meta.env.VITE_WHOP_ENV === 'sandbox' ? 'sandbox' : 'production'

export function WhopCheckoutPanel({
  selectedPlan,
  userEmail = null,
  onError = null,
  onBusyChange = null,
  startLabel = 'Continue to payment',
  autoStart = false,
}) {
  const [sessionId, setSessionId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [paid, setPaid] = useState(false)
  const autoStartedRef = useRef(false)

  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])

  useEffect(() => {
    autoStartedRef.current = false
    setSessionId(null)
    setErr('')
  }, [selectedPlan])

  const startCheckout = useCallback(async () => {
    if (!selectedPlan || busy || sessionId) return
    setBusy(true)
    setErr('')
    const ref = peekReferralRef()
    const visitorId = peekVisitorId()
    let sessionAnalyticsId = null
    try {
      sessionAnalyticsId = sessionStorage.getItem('ml.analytics.sid')
    } catch {
      /* ignore */
    }
    const res = await fetchJsonSafe('/api/billing/checkout', {
      method: 'POST',
      body: {
        plan: selectedPlan,
        ...(ref ? { r: ref } : {}),
        ...(visitorId ? { visitor_id: visitorId } : {}),
        ...(sessionAnalyticsId ? { session_id: sessionAnalyticsId } : {}),
      },
      timeoutMs: 20000,
    })
    setBusy(false)
    if (res.ok && res.data?.sessionId) {
      saveCheckoutClaim(res.data.claimToken)
      setSessionId(res.data.sessionId)
      return
    }
    const code = res.data?.error
    let msg = `Could not start checkout (HTTP ${res.status}${code ? `: ${code}` : ''}).`
    if (res.status === 0 || code === 'network_error') {
      msg = `Cannot reach the API (${getBackendBase() || 'same origin'}/api).`
    } else if (code === 'whop_not_configured' || code === 'whop_company_not_configured') {
      msg = 'Billing is not configured yet.'
    } else if (code === 'waitlist_mode') {
      msg = 'Access is waitlist-only right now.'
    } else if (code === 'auth_not_configured' || code === 'supabase_admin_not_configured') {
      msg = 'Checkout is not fully configured yet.'
    } else if (res.status === 401) {
      msg = 'Could not start checkout — try again.'
    } else if (code === 'checkout_failed' && res.data?.message) {
      msg = `Checkout failed: ${res.data.message}`
    }
    setErr(msg)
    onError?.(msg)
  }, [selectedPlan, busy, sessionId, onError])

  useEffect(() => {
    if (!autoStart || !selectedPlan || autoStartedRef.current) return
    autoStartedRef.current = true
    void startCheckout()
  }, [autoStart, selectedPlan, startCheckout])

  const handleComplete = useCallback((_planId, receiptId) => {
    setPaid(true)
    if (!receiptId) {
      setErr('Payment received. We emailed a link to open your account.')
      return
    }
    saveCheckoutReceiptId(receiptId)
    void finishCheckout(receiptId).then((problem) => {
      if (problem) setErr(problem)
    })
  }, [])

  if (!sessionId) {
    if (autoStart) {
      return err ? (
        <p className="subError" role="alert">
          {err}
        </p>
      ) : null
    }

    return (
      <div className="whopCheckoutStart">
        <button
          type="button"
          className="lpBtn lpBtn--primary"
          disabled={!selectedPlan || busy}
          onClick={() => void startCheckout()}
        >
          {busy ? 'Preparing checkout…' : startLabel}
        </button>
        {err ? (
          <p className="subError" role="alert">
            {err}
          </p>
        ) : null}
      </div>
    )
  }

  if (paid) {
    return (
      <p className="lpSectionLead" role="status">
        {err || 'Payment received. Opening your account…'}
      </p>
    )
  }

  return (
    <div className="whopCheckoutEmbed">
      <WhopCheckoutEmbed
        sessionId={sessionId}
        environment={WHOP_ENV}
        theme="dark"
        returnUrl={`${window.location.origin}/?checkout=success`}
        skipRedirect
        prefill={userEmail ? { email: userEmail } : undefined}
        onComplete={handleComplete}
        fallback={
          <SkeletonStatus label="Loading checkout" className="appSkelEvent">
            <span className="appSkel appSkel--title" />
            <span className="appSkel appSkel--chart" />
          </SkeletonStatus>
        }
      />
    </div>
  )
}
