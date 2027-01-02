/** How records are worded. Nothing here fills a gap with a guess: what was not disclosed says so. */
import { INSTITUTIONS_LABEL, kindLabel } from '../investorKinds.js'
import { lookupWatchlistPerson } from '../exploreWatchlistCatalog.js'
import { longDate, plural } from '../public-pages/filingText.js'

export { longDate, plural }
export const nameOf = (id) => lookupWatchlistPerson(id)?.name ?? id

export function usd(n) {
  if (n == null) return null
  for (const [size, unit] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) {
    if (n >= size * 0.9995) return `$${(n / size).toFixed(n / size >= 99.95 ? 0 : 1).replace(/\.0$/, '')}${unit}`
  }
  return `$${Math.round(n)}`
}

export function count(n) {
  if (n == null) return null
  for (const [size, unit] of [[1e9, 'B'], [1e6, 'M'], [1e4, 'K']]) {
    if (n >= size) return `${(n / (unit === 'K' ? 1e3 : size)).toFixed(n / size >= 100 || unit === 'K' ? 0 : 1).replace(/\.0$/, '')}${unit}`
  }
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

export const percent = (x) => (x == null ? null : x >= 0.0995 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : 'under 0.1%')

/** Broken price history can produce absurd figures, so anything above 500% is left out. */
export function yearReturn(x) {
  if (x == null || !Number.isFinite(x) || Math.abs(x) > 5) return null
  const pct = x * 100
  return { text: `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct).toFixed(1)}%`, tone: pct > 0 ? 'up' : pct < 0 ? 'down' : '' }
}

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
/** The year only when it is not this one. */
export const day = (iso) => (!iso ? null : iso.slice(0, 4) === String(new Date().getUTCFullYear()) ? shortDate.format(new Date(`${iso}T12:00:00Z`)) : longDate(iso))

export const quarter = (iso) => `Q${Math.ceil(Number(iso.slice(5, 7)) / 3)} ${iso.slice(0, 4)}`

/** Some old insider forms reached us long after they were filed. The number in the address gives the real year. */
export function filedText(iso, sourceUrl) {
  if (!iso) return null
  const year = sourceUrl?.match(/\/\d{10}-?(\d{2})-?\d{6}/)?.[1]
  return year && Number(`20${year}`) < Number(iso.slice(0, 4)) ? `20${year}` : day(iso)
}

const DISCLOSURE = (n) => usd(n - (n % 1000 === 1 ? 1 : 0))

/** What a stake is worth, as far as the filings say. */
export function sizeText(p) {
  if (!p) return null
  if (p.basis === '13F') return usd(p.value) ?? 'Value not given'
  if (p.basis === 'Form 4') return p.shares ? `${count(p.shares)} shares` : 'Not disclosed'
  if (!p.value) return 'Not disclosed'
  return p.valueHigh ? `${DISCLOSURE(p.value)} to ${DISCLOSURE(p.valueHigh)}` : `over ${DISCLOSURE(p.value)}`
}

/** Where that figure comes from. */
export const sizeNote = (p) =>
  p.basis === '13F' ? `Held on ${longDate(p.asOf)}` : p.basis === 'Form 4' ? 'Shares left after the last reported trade' : 'Reported purchases. Politicians do not disclose what they still hold.'

export { kindLabel }
export const KINDS_PLURAL = { politician: 'Politicians', insider: 'Insiders', institution: INSTITUTIONS_LABEL }

/** Funds show what changed between two reports. People report the trades themselves. */
export function changeWord(p) {
  if (!p.change) return null
  if (p.basis === '13F') return { new: 'New', added: 'Added', reduced: 'Reduced', exited: 'Exited' }[p.change]
  return { new: 'Bought', added: 'Bought more', reduced: 'Sold some', exited: 'Sold' }[p.change]
}
export const isUp = (change) => change === 'new' || change === 'added'

const ACTIONS = {
  buy: ['Bought', 'up'], sell: ['Sold', 'down'], new_position: ['New position', 'up'], increased: ['Added', 'up'], reduced: ['Reduced', 'down'], exited: ['Exited', 'down'],
  award: ['Granted', ''], exercise: ['Exercised options', ''], tax: ['Withheld for tax', ''], gift: ['Gift', ''], other: ['Other change', ''],
}
export const actionWord = (trade) => ACTIONS[trade.action] ?? [trade.action, '']

export const TYPE_OPTIONS = [
  ['buy', 'Bought (people)'], ['sell', 'Sold (people)'], ['new', 'New position (funds)'], ['added', 'Added (funds)'],
  ['reduced', 'Reduced (funds)'], ['exited', 'Exited (funds)'], ['other', 'Awards, gifts and tax'],
]

/** Five sizes of square. Fixed steps, so the same square always means the same amount. */
const STEPS = [50_000, 1_000_000, 100_000_000, 1_000_000_000]
export const SIZE_LABELS = ['under $50K', '$50K to $1M', '$1M to $100M', '$100M to $1B', 'over $1B']
export const sizeStep = (value) => (value ? STEPS.filter((s) => value >= s).length : null)
const WEIGHTS = [0.005, 0.02, 0.05, 0.1]
export const WEIGHT_LABELS = ['under 0.5%', '0.5% to 2%', '2% to 5%', '5% to 10%', 'over 10%']
export const weightStep = (weight) => (weight ? WEIGHTS.filter((s) => weight >= s).length : null)

/** A stake in one line, for tooltips and screen readers. */
export function describe(p) {
  const word = changeWord(p)
  if (!p.held) return p.basis === '13F' ? 'Exited since the last report' : 'Sold, nothing reported as left'
  const size = sizeText(p)
  return [size === 'Not disclosed' ? 'Size not disclosed' : size, p.weight ? `${percent(p.weight)} of portfolio` : null, word].filter(Boolean).join(', ')
}
