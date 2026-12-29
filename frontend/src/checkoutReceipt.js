const CLAIM_KEY = 'ml.checkout.claim'

function read(key) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
  } catch {
    /* private mode: the emailed link still works */
  }
}

/** Whop may add the payment to the address it returns to. Free trials have none. */
export function peekCheckoutReceiptId() {
  const params = new URLSearchParams(window.location.search)
  return params.get('receipt_id') || params.get('payment_id') || params.get('payment')
}

/** Proves that this browser opened the checkout. The server only keeps its hash. */
export const peekCheckoutClaim = () => read(CLAIM_KEY)
export const saveCheckoutClaim = (token) => write(CLAIM_KEY, token)

export const clearCheckout = () => write(CLAIM_KEY, null)
