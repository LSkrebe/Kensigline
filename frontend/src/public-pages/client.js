/** The only script on public pages: visit counting, buying, the stock check, the email form and the email link pages. */
import { fetchJsonSafe } from '../api.js'
import { openCheckout } from '../openCheckout.js'
import { startLandingAnalytics, trackLandingEvent } from '../landingAnalytics.js'
import { captureReferralRef, peekReferralRef, peekVisitorId } from '../referralRef.js'

captureReferralRef()
startLandingAnalytics()

for (const el of document.querySelectorAll('[data-cta]')) {
  el.addEventListener('click', () => trackLandingEvent('cta_clicked', { location: el.dataset.cta, target: 'pricing' }))
}

const planButtons = [...document.querySelectorAll('[data-plan]')]
const setBuying = (busy) => planButtons.forEach((b) => (b.disabled = busy))
for (const button of planButtons) {
  button.addEventListener('click', async () => {
    trackLandingEvent('buy_clicked', { location: button.closest('[id]')?.id || 'hero', plan: button.dataset.plan })
    setBuying(true)
    const label = button.textContent
    button.textContent = 'Opening payment page…'
    const problem = await openCheckout(button.dataset.plan)
    if (!problem) return
    button.textContent = label
    setBuying(false)
    for (const status of document.querySelectorAll('[data-plan-status]')) status.textContent = problem
  })
}
// The browser's back button brings this page back as it was left: still busy.
window.addEventListener('pageshow', (event) => {
  if (event.persisted && planButtons.some((b) => b.disabled)) window.location.reload()
})
document.querySelector('[data-login]')?.addEventListener('click', () => trackLandingEvent('login_clicked', { location: 'nav' }))

/** Pointing at someone in the network leaves only their own lines. */
const net = document.querySelector('[data-net] svg')
if (net) {
  const focus = (id) => {
    net.classList.toggle('focused', Boolean(id))
    const near = new Set(id ? [id] : [])
    for (const line of net.querySelectorAll('line')) {
      const on = Boolean(id) && (line.dataset.from === id || line.dataset.to === id)
      line.classList.toggle('on', on)
      if (on) near.add(line.dataset.from).add(line.dataset.to)
    }
    for (const node of net.querySelectorAll('[data-node]')) node.classList.toggle('on', near.has(node.dataset.node))
  }
  const nodeOf = (event) => event.target.closest?.('[data-node]')?.dataset.node
  net.addEventListener('pointerover', (event) => focus(nodeOf(event)))
  net.addEventListener('pointerleave', () => focus(null))
  net.addEventListener('focusin', (event) => focus(nodeOf(event)))
  net.addEventListener('focusout', () => focus(null))
}

/** On phones the buy button stays in reach, except where one is already on screen. */
const dock = document.querySelector('[data-dock]')
if (dock && 'IntersectionObserver' in window) {
  const near = new Set()
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) near[e.isIntersecting ? 'add' : 'delete'](e.target)
    dock.hidden = near.size > 0
  })
  for (const el of document.querySelectorAll('[data-hero-cta], #pricing')) watch.observe(el)
}

for (const form of document.querySelectorAll('[data-signup]')) {
  const status = form.parentElement.querySelector('[data-signup-status]')
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = form.querySelector('button')
    button.disabled = true
    status.textContent = 'Sending…'
    const res = await fetchJsonSafe('/api/public/subscribe', {
      method: 'POST',
      timeoutMs: 20000,
      body: {
        email: form.elements.email.value,
        website: form.elements.website.value,
        investors: form.dataset.investors.split(',').filter(Boolean),
        tickers: (form.dataset.tickers ?? '').split(',').filter(Boolean),
        source: form.dataset.source,
        ref: peekReferralRef(),
        visitor_id: peekVisitorId(),
      },
    })
    button.disabled = false
    if (res.ok) {
      form.hidden = true
      status.textContent = 'Check your inbox and click the link to confirm.'
    } else {
      status.textContent = res.data?.message ?? 'That did not work. Try again in a minute.'
    }
  })
}

const make = (tag, text, className) => {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (className) el.className = className
  return el
}

/** Portfolio check. Results are built from text nodes, so nothing in a filing can run as code. */
const check = document.querySelector('[data-check]')
check?.addEventListener('submit', async (event) => {
  event.preventDefault()
  const button = check.querySelector('button')
  const status = check.querySelector('[data-check-status]')
  const results = document.querySelector('[data-check-results]')
  button.disabled = true
  status.textContent = 'Checking…'
  const res = await fetchJsonSafe('/api/public/portfolio-check', {
    method: 'POST',
    timeoutMs: 20000,
    body: { tickers: check.elements.tickers.value },
  })
  button.disabled = false
  if (!res.ok) {
    status.textContent = res.data?.message ?? 'That did not work. Try again in a minute.'
    return
  }
  const { matches, none, checked } = res.data
  status.textContent = `Checked ${checked} ${checked === 1 ? 'symbol' : 'symbols'}. We did not store them.`
  results.querySelector('h2').textContent = matches.length
    ? `${matches.length} of your ${checked === 1 ? 'stocks' : `${checked} stocks`} came up`
    : 'None of them came up'
  results.querySelector('[data-check-list]').replaceChildren(
    ...matches.map((m) => {
      const a = make('a')
      a.href = `/stock/${m.ticker}`
      const who = m.investors.map((i) => i.name).join(', ') + (m.moreInvestors ? ` and ${m.moreInvestors} more` : '')
      a.append(
        make('strong', `${m.company} (${m.ticker})`),
        make('span', `${who}. ${m.buys} bought or added, ${m.sells} sold or reduced.`),
        make('span', `Latest: ${m.latest.headline}${m.latest.amountText ? `, ${m.latest.amountText}` : ''}.`),
      )
      const li = make('li')
      li.append(a)
      return li
    }),
  )
  results.querySelector('[data-check-none]').textContent = none.length ? `Nothing in the last year from the investors we track: ${none.join(', ')}.` : ''
  results.hidden = false
  const email = document.querySelector('[data-check-email]')
  email.hidden = false
  email.querySelector('[data-signup]').dataset.tickers = [...matches.map((m) => m.ticker), ...none].join(',')
  results.querySelector('h2').focus()
})

/** Links carry a token after the #, which browsers never send to a server or in a referrer. */
function linkPage(selector, path, doneTitle, doneText) {
  const root = document.querySelector(selector)
  if (!root) return
  const token = new URLSearchParams(window.location.hash.slice(1)).get('t')
  const button = root.querySelector('[data-action]')
  const status = root.querySelector('[data-status]')
  if (!token) {
    button.hidden = true
    status.textContent = 'Open this page from the link in your email.'
    return
  }
  button.addEventListener('click', async () => {
    button.disabled = true
    const res = await fetchJsonSafe(path, { method: 'POST', body: { token }, timeoutMs: 20000 })
    button.disabled = false
    button.hidden = res.ok
    if (res.ok) {
      root.querySelector('h1').textContent = doneTitle
      root.querySelector('.lead').textContent = doneText
      status.textContent = ''
      root.querySelector('[data-after]')?.removeAttribute('hidden')
    } else {
      status.textContent = res.data?.message ?? 'That did not work. Try again in a minute.'
    }
  })
}

linkPage('[data-confirm-email]', '/api/public/subscribe/confirm', 'You are in', document.querySelector('[data-confirm-email]')?.dataset.done)
linkPage('[data-unsubscribe]', '/api/public/unsubscribe', 'You are unsubscribed', 'You will not get these emails again.')
