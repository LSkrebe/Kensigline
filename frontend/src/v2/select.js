/** What the matrix and the network share: which investors, companies and stakes the current choice is about. */

export const cellKey = (investor, ticker) => `${investor}|${ticker}`

export function readGrid(grid) {
  const cells = new Map()
  const byInvestor = new Map()
  const byTicker = new Map()
  for (const p of grid.positions) {
    cells.set(cellKey(p.investor, p.ticker), p)
    if (!p.held) continue
    byInvestor.set(p.investor, (byInvestor.get(p.investor) ?? new Set()).add(p.ticker))
    byTicker.set(p.ticker, (byTicker.get(p.ticker) ?? new Set()).add(p.investor))
  }
  return { cells, byInvestor, byTicker }
}

const both = (a, b) => new Set([...(a ?? [])].filter((x) => b?.has(x)))

/** `investors` and `tickers` are in focus. Null means nothing is chosen and everything counts equally. */
export function focusOf({ a, b, c, group }, { byInvestor, byTicker }) {
  if (a && b) return { investors: new Set([a, b]), tickers: both(byInvestor.get(a), byInvestor.get(b)) }
  if (a) return { investors: new Set([a]), tickers: new Set(byInvestor.get(a)) }
  if (c) return { investors: new Set(byTicker.get(c)), tickers: new Set([c]) }
  if (group) return { investors: new Set(group.investors), tickers: new Set(group.tickers) }
  return null
}

/** Everyone who overlaps with one investor, most alike first. */
export const partnersOf = (pairs, id) =>
  pairs.filter((p) => p.a === id || p.b === id).map((p) => ({ id: p.a === id ? p.b : p.a, shared: p.shared, score: p.score }))

const ROW_SORTS = {
  alike: ({ order }) => {
    const at = new Map(order.map((id, i) => [id, i]))
    return (x, y) => (at.get(x.id) ?? order.length) - (at.get(y.id) ?? order.length)
  },
  most: (_grid, { byInvestor }) => (x, y) => (byInvestor.get(y.id)?.size ?? 0) - (byInvestor.get(x.id)?.size ?? 0),
  name: () => (x, y) => x.name.localeCompare(y.name),
}

/** Rows with at least one square. The chosen investors come first, and then the ones most like them. */
export function rowsOf(grid, index, { rows = 'most', a, b }) {
  const shown = new Set(grid.positions.map((p) => p.investor))
  const sort = (ROW_SORTS[rows] ?? ROW_SORTS.most)(grid, index)
  const near = a && !b ? new Map(partnersOf(grid.pairs, a).map((p) => [p.id, p.score])) : null
  const lead = (i) => (i.id === a ? 2 : i.id === b ? 1 : 0)
  return grid.investors
    .filter((i) => shown.has(i.id) || i.id === a || i.id === b)
    .sort((x, y) => lead(y) - lead(x) || (near ? (near.get(y.id) ?? 0) - (near.get(x.id) ?? 0) : 0) || sort(x, y) || x.name.localeCompare(y.name))
}

/** Columns in the order the server sent them, with the ones in focus moved to the front. */
export const columnsOf = (grid, focus) =>
  focus ? [...grid.companies.filter((c) => focus.tickers.has(c.ticker)), ...grid.companies.filter((c) => !focus.tickers.has(c.ticker))] : grid.companies
