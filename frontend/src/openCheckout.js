import { fetchJsonSafe } from './api.js'
import { saveCheckoutClaim } from './checkoutReceipt.js'
import { peekReferralRef, peekVisitorId } from './referralRef.js'

/**
 * Sends the buyer to Whop's own payment page, in this tab. They come back to /?checkout=success.
 * Whop stopped serving the embedded form this used to show, for every plan.
 *
 * @returns {Promise<string | null>} null when the browser is leaving, or a message for the buyer
 */
export async function openCheckout(plan) {
  const ref = peekReferralRef()
  const visitorId = peekVisitorId()
  let sessionId = null
  try {
    sessionId = sessionStorage.getItem('ml.analytics.sid')
  } catch {
    /* storage can be blocked */
  }
  const res = await fetchJsonSafe('/api/billing/checkout', {
    method: 'POST',
    body: { plan, ...(ref ? { r: ref } : {}), ...(visitorId ? { visitor_id: visitorId } : {}), ...(sessionId ? { session_id: sessionId } : {}) },
    timeoutMs: 20000,
  })
  if (res.ok && res.data?.url) {
    saveCheckoutClaim(res.data.claimToken)
    window.location.assign(res.data.url)
    return null
  }
  if (res.status === 0 || res.data?.error === 'network_error') return 'Could not connect. Check your internet and try again.'
  if (res.data?.error === 'waitlist_mode') return 'We are not taking new members right now.'
  return 'Could not open the payment page. Please try again.'
}
