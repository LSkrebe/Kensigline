/** How a filing is worded. Shared by the public pages and the member app, so it must stay small. */

export function longDate(day) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export const ACTIONS = { buy: 'Bought', sell: 'Sold', new_position: 'New position', increased: 'Added', reduced: 'Reduced' }
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const isDown = (f) => ['sell', 'reduced'].includes(f.action)

/** Days from the last and the first trade in a filing to the day it was filed. Fund reports give no trade date. */
export function waitDays(f) {
  if (f.form === '13F' || !f.tradedTo) return null
  const days = (from) => Math.max(0, Math.round((Date.parse(f.filedOn) - Date.parse(from)) / 86_400_000))
  return [days(f.tradedTo), days(f.tradedFrom ?? f.tradedTo)]
}

export function waitText(wait) {
  if (!wait) return ''
  const [least, most] = wait
  if (most === 0) return 'Same day'
  return least === most ? plural(most, 'day') : `${least} to ${most} days`
}
