import { useCallback, useEffect, useState } from 'react'
import { fetchJsonSafe } from '../api.js'

const FRESH_MS = 2 * 60_000
const cache = new Map()

/** Same address, same answer for two minutes. After that the old answer shows while a new one loads. */
function load(path) {
  const hit = cache.get(path)
  if (hit?.pending) return hit.pending
  const pending = fetchJsonSafe(path, { timeoutMs: 30_000 }).then((res) => {
    if (res.ok) cache.set(path, { at: Date.now(), data: res.data })
    else if (hit?.data) cache.set(path, { ...hit, pending: null })
    else cache.delete(path)
    if (cache.size > 80) cache.delete(cache.keys().next().value)
    return res
  })
  cache.set(path, { ...hit, pending })
  return pending
}

/** `keep` leaves the last answer on screen while a changed filter loads. */
export function useApi(path, { keep = false } = {}) {
  const [state, setState] = useState(() => ({ path, data: cache.get(path)?.data ?? null, status: 200 }))
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (!path) return undefined
    const hit = cache.get(path)
    if (hit?.data) setState({ path, data: hit.data, status: 200 })
    if (hit?.data && Date.now() - hit.at < FRESH_MS) return undefined
    let live = true
    void load(path).then((res) => {
      if (!live) return
      if (res.ok) setState({ path, data: res.data, status: 200 })
      else if (!hit?.data) setState({ path, data: null, status: res.status || -1 })
    })
    return () => {
      live = false
    }
  }, [path, round])

  const current = state.path === path
  return {
    data: current || keep ? state.data : (cache.get(path)?.data ?? null),
    failed: current && !state.data && state.status !== 200,
    missing: current && state.status === 404,
    loading: !current || (!state.data && state.status === 200),
    retry: useCallback(() => setRound((n) => n + 1), []),
  }
}

/** Lists that grow with "Show more". */
export function usePages(path) {
  const [state, setState] = useState({ path: null, items: [], next: null, total: null, status: 200 })
  const [busy, setBusy] = useState(false)
  const at = (offset) => `${path}${path.includes('?') ? '&' : '?'}offset=${offset}`

  useEffect(() => {
    let live = true
    void load(at(0)).then((res) => {
      if (live) setState({ path, items: res.data?.items ?? [], next: res.ok ? res.data.nextOffset : null, total: res.data?.total ?? null, status: res.status })
    })
    return () => {
      live = false
    }
    // `at` only depends on the path.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path])

  const more = async () => {
    setBusy(true)
    const res = await load(at(state.next))
    setBusy(false)
    if (!res.ok) return
    setState((s) => (s.path === path ? { ...s, items: [...s.items, ...res.data.items], next: res.data.nextOffset } : s))
  }
  const loading = state.path !== path
  return { ...state, loading, failed: !loading && state.status !== 200, more, busy }
}

/* Who and what the member follows, shared by every follow button. */
let follows = null
const watchers = new Set()
const tell = (next) => {
  follows = next
  for (const w of watchers) w(next)
}

export function useFollows() {
  const [value, setValue] = useState(follows)
  useEffect(() => {
    watchers.add(setValue)
    if (!follows) void fetchJsonSafe('/api/follows', { timeoutMs: 15_000 }).then((res) => res.ok && tell(res.data))
    return () => watchers.delete(setValue)
  }, [])

  const toggle = async (key, id) => {
    const before = follows
    if (!before) return false
    const list = before[key].includes(id) ? before[key].filter((x) => x !== id) : [...before[key], id]
    tell({ ...before, [key]: list })
    const res = await fetchJsonSafe('/api/follows', { method: 'PUT', body: { investors: before.investors, tickers: before.tickers, [key]: list }, timeoutMs: 20_000 })
    tell(res.ok ? res.data : before)
    if (res.ok) cache.delete('/api/filings/feed')
    return res.ok
  }
  return { follows: value, toggle }
}
export const setFollows = tell
