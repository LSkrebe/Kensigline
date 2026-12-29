import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchJsonSafe, getBackendBase } from './api.js'
import { saveCheckoutClaim } from './checkoutReceipt.js'
import { peekReferralRef, peekVisitorId } from './referralRef.js'

/**
 * Sends the buyer to Whop's own payment page, in this tab. They come back to /?checkout=success.
 * Whop stopped serving the embedded form this used to show, for every plan.
 */
export function WhopCheckoutPanel({
  selectedPlan,
  onError = null,
  onBusyChange = null,
  startLabel = 'Continue to payment',
  autoStart = false,
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const startedRef = useRef(false)

  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])

  useEffect(() => {
    // Coming back with the browser's back button restores this page as it was left: still busy.
    const onPageShow = (event) => {
      if (!event.persisted) return
      startedRef.current = false
      setBusy(false)
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  const startCheckout = useCallback(async () => {
    if (!selectedPlan || startedRef.current) return
    startedRef.current = true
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
    if (res.ok && res.data?.url) {
      saveCheckoutClaim(res.data.claimToken)
      window.location.assign(res.data.url)
      return
    }
    startedRef.current = false
    setBusy(false)
    const code = res.data?.error
    let msg = 'Could not open the payment page. Please try again.'
    if (res.status === 0 || code === 'network_error') {
      msg = import.meta.env.DEV
        ? `Cannot reach the API (${getBackendBase() || 'same origin'}/api).`
        : 'Could not connect. Check your internet and try again.'
    } else if (code === 'waitlist_mode') {
      msg = 'Access is waitlist-only right now.'
    }
    if (onError) onError(msg)
    else setErr(msg)
  }, [selectedPlan, onError])

  useEffect(() => {
    if (autoStart) void startCheckout()
  }, [autoStart, startCheckout])

  if (autoStart) {
    return busy ? (
      <p className="lpFinePrint" role="status">
        Opening secure checkout with Whop…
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
        {busy ? 'Opening checkout…' : startLabel}
      </button>
      {err ? (
        <p className="subError" role="alert">
          {err}
        </p>
      ) : null}
    </div>
  )
}
