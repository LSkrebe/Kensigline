const RECEIPT_KEY = 'ml.checkout.receipt'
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

/** Some payment methods leave the page and come back with the receipt in the address. */
export function peekCheckoutReceiptId() {
  return new URLSearchParams(window.location.search).get('receipt_id') || read(RECEIPT_KEY)
}
export const saveCheckoutReceiptId = (id) => write(RECEIPT_KEY, id)

/** Proves that this browser opened the checkout. The server only keeps its hash. */
export const peekCheckoutClaim = () => read(CLAIM_KEY)
export const saveCheckoutClaim = (token) => write(CLAIM_KEY, token)

export function clearCheckout() {
  write(RECEIPT_KEY, null)
  write(CLAIM_KEY, null)
}
