/** Returns and holdings shown on the member home. Only figures the API measured, never a stand-in. */

/** Broken price history can produce absurd figures, so anything above 500% is left out. */
export function returnFor(metrics, range) {
  const value = metrics?.returns?.[range]
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 5 ? value : null
}

export function formatReturn(fraction) {
  if (fraction == null) return null
  const pct = fraction * 100
  if (Math.abs(pct) < 0.05) return { text: '0.0%', tone: 'isFlat' }
  return { text: `${pct > 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`, tone: pct > 0 ? 'isUp' : 'isDown' }
}

/** Highest return first. People without a figure go last, in name order. */
export function rankPeople(people, metricsBySlug, range) {
  return people
    .map((person) => ({ ...person, value: returnFor(metricsBySlug[person.slug], range) }))
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.name.localeCompare(b.name))
}

const words = (text) => String(text ?? '').toLowerCase().trim()

export function matchesPerson(person, query) {
  const q = words(query)
  return !q || words(person.name).includes(q)
}

/** Search the feed by person, company or symbol. */
export function matchesEntry(entry, query) {
  const q = words(query)
  return !q || [entry.investor.name, ...entry.trades.flatMap((t) => [t.company, t.ticker])].some((text) => words(text).includes(q))
}

const DAY = 86_400_000

/**
 * Entries that were not in the feed on the last visit. Old filings can enter a list when someone changes
 * who they follow, so only entries filed within a week of that visit count as new.
 */
export function newSince(entries, seen) {
  if (!seen?.keys?.length) return new Set()
  const known = new Set(seen.keys)
  const from = Date.parse(seen.day) - 7 * DAY
  return new Set(entries.filter((e) => !known.has(entryKey(e)) && Date.parse(e.filedOn) >= from).map(entryKey))
}

export const entryKey = (entry) => `${entry.investor.id}:${entry.filedOn}`
