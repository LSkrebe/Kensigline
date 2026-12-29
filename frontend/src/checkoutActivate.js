import { fetchJsonSafe, readStoredSession, writeStoredSession } from './api.js'
import { clearCheckout, peekCheckoutClaim } from './checkoutReceipt.js'
import { clearBillingCache } from './useSubscription.js'

const TRIES = 20
const WAIT_MS = 1500

/**
 * Turn a finished payment into access. Signed-in people activate on their account. Everyone else trades
 * the secret this browser received when it opened the checkout for a session.
 *
 * @returns {Promise<{ ok: boolean, session?: object, next?: 'sign_in' | 'check_email', emailHint?: string, error?: string }>}
 */
async function activateCheckoutSession(receiptId) {
  const id = String(receiptId ?? '').trim()
  if (!id) return { ok: false, error: 'missing_receipt' }
  const session = readStoredSession()
  const claimToken = peekCheckoutClaim()
  if (!session && !claimToken) return { ok: true, next: 'sign_in' }

  for (let attempt = 0; attempt < TRIES; attempt++) {
    const res = session
      ? await fetchJsonSafe('/api/billing/activate', { method: 'POST', body: { receiptId: id }, timeoutMs: 25000 })
      : await fetchJsonSafe('/api/billing/claim', { method: 'POST', body: { claimToken, receiptId: id }, timeoutMs: 25000 })
    if (res.ok && res.data?.active) {
      if (session) {
        clearBillingCache(session.user.id)
        return { ok: true }
      }
      if (res.data.access_token) return { ok: true, session: res.data }
      return { ok: true, next: res.data.next, emailHint: res.data.email_hint }
    }
    if (res.status === 401) return { ok: true, next: 'sign_in' }
    if (res.status === 403) return { ok: false, error: 'wrong_account' }
    if (res.status === 400) return { ok: false, error: 'activate_failed' }
    // Pending, busy or briefly offline: the payment is safe, so keep asking.
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS))
  }
  return { ok: false, error: 'activation_pending' }
}

/** Opens the account and loads the welcome page. Resolves with a message only when that was not possible. */
export async function finishCheckout(receiptId) {
  const result = await activateCheckoutSession(receiptId)
  if (!result.ok || result.next) return checkoutMessage(result)
  if (result.session) writeStoredSession(result.session)
  clearCheckout()
  // A full load, so the membership check starts fresh.
  window.location.assign('/welcome')
  return null
}

/** What to tell the buyer when we could not take them straight in. */
function checkoutMessage(result) {
  if (result.next === 'check_email') {
    return `Payment received. We emailed a link${result.emailHint ? ` to ${result.emailHint}` : ''} to open your account.`
  }
  if (result.next === 'sign_in') {
    return `Payment received. Sign in${result.emailHint ? ` as ${result.emailHint}` : ' with the email you paid with'} to open your account.`
  }
  if (result.error === 'wrong_account') return 'Payment received, but for a different email than this account. Sign in with the email you paid with.'
  return 'Payment received. Setup is taking longer than usual. Check your email for a link, or reload this page.'
}
