/** Where the circles and squares of the network go. Pure arithmetic, so the same book always gives the same picture. */

const spread = (text) => {
  let h = 7
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000 - 0.5
}

export const radiusOf = { investor: (stocks) => 23 + Math.min(15, Math.sqrt(stocks) * 2.6), company: (holders) => 14 + Math.min(12, holders * 1.7) }

/** Nodes that were on screen before keep their place, so a changed filter moves the picture instead of replacing it. */
export function buildGraph({ investors, companies, positions, order }, before = new Map()) {
  const links = []
  const held = new Map()
  const tickers = new Set(companies.map((c) => c.ticker))
  for (const p of positions) {
    if (!tickers.has(p.ticker)) continue
    links.push({ investor: p.investor, ticker: p.ticker, position: p })
    held.set(p.investor, (held.get(p.investor) ?? 0) + 1)
  }
  const rank = new Map(order.map((id, i) => [id, i]))
  const people = investors.filter((i) => held.has(i.id)).sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99))
  const ring = 130 + people.length * 9
  const nodes = new Map()
  people.forEach((i, n) => {
    const key = `i:${i.id}`
    const angle = (n / people.length) * Math.PI * 2
    const old = before.get(key)
    nodes.set(key, { key, type: 'investor', id: i.id, name: i.name, kind: i.kind, r: radiusOf.investor(held.get(i.id)), x: old?.x ?? Math.cos(angle) * ring, y: old?.y ?? Math.sin(angle) * ring, vx: 0, vy: 0, degree: held.get(i.id) })
  })
  const owners = new Map()
  for (const l of links) owners.set(l.ticker, [...(owners.get(l.ticker) ?? []), nodes.get(`i:${l.investor}`)])
  for (const c of companies) {
    const around = owners.get(c.ticker) ?? []
    if (!around.length) continue
    const key = `c:${c.ticker}`
    const old = before.get(key)
    const mean = (axis) => around.reduce((sum, n) => sum + n[axis], 0) / around.length
    nodes.set(key, { key, type: 'company', id: c.ticker, name: c.company, holders: c.holders, r: radiusOf.company(c.holders), x: old?.x ?? mean('x') + spread(c.ticker) * 60, y: old?.y ?? mean('y') + spread(`${c.ticker}y`) * 60, vx: 0, vy: 0, degree: around.length })
  }
  return { nodes: [...nodes.values()], byKey: nodes, links: links.map((l) => ({ ...l, from: nodes.get(`i:${l.investor}`), to: nodes.get(`c:${l.ticker}`) })) }
}

/** One step: everything pushes apart, lines pull together, and the middle holds on gently. `wide` is width over height. */
const FORCE = { investor: 21, company: 11, reach: 700, push: 2.1, line: 64, gravity: 0.1 }

export function step({ nodes, links }, alpha, wide = 1.4) {
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i]
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j]
      let dx = b.x - a.x
      let dy = b.y - a.y
      let d2 = dx * dx + dy * dy
      if (d2 > FORCE.reach * FORCE.reach) continue
      if (d2 < 1) {
        dx = spread(a.key + b.key) || 0.1
        dy = spread(b.key + a.key) || 0.1
        d2 = 1
      }
      const d = Math.sqrt(d2)
      let push = ((FORCE[a.type] * FORCE[b.type]) / d2) * FORCE.push * alpha
      const gap = a.r + b.r + (a.type === 'investor' || b.type === 'investor' ? 15 : 7) - d
      if (gap > 0) push += (gap / d) * 0.35
      a.vx -= dx * push
      a.vy -= dy * push
      b.vx += dx * push
      b.vy += dy * push
    }
  }
  for (const { from, to } of links) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const d = Math.hypot(dx, dy) || 1
    const pull = ((d - FORCE.line) / d) * alpha * (0.6 / Math.min(from.degree, to.degree))
    const share = from.degree / (from.degree + to.degree)
    to.vx -= dx * pull * share
    to.vy -= dy * pull * share
    from.vx += dx * pull * (1 - share)
    from.vy += dy * pull * (1 - share)
  }
  for (const n of nodes) {
    n.vx -= (n.x * FORCE.gravity * alpha) / wide
    n.vy -= n.y * FORCE.gravity * wide * alpha
    n.vx *= 0.6
    n.vy *= 0.6
    if (n.pinned) continue
    n.x += Math.max(-40, Math.min(40, n.vx))
    n.y += Math.max(-40, Math.min(40, n.vy))
  }
}

export const DECAY = 0.0195
export function settle(graph, ticks, wide, alpha = 1) {
  for (let i = 0; i < ticks; i++) {
    step(graph, alpha, wide)
    alpha *= 1 - DECAY
  }
  return alpha
}

/** The camera that shows all of these nodes with a margin. */
export function frame(nodes, width, height, { margin = 34, max = 1.5 } = {}) {
  if (!nodes.length) return { k: 1, x: width / 2, y: height / 2 }
  const left = Math.min(...nodes.map((n) => n.x - n.r))
  const right = Math.max(...nodes.map((n) => n.x + n.r))
  const top = Math.min(...nodes.map((n) => n.y - n.r))
  const bottom = Math.max(...nodes.map((n) => n.y + n.r + 12))
  const k = Math.min(max, (width - margin * 2) / (right - left), (height - margin * 2) / (bottom - top))
  return { k, x: width / 2 - (k * (left + right)) / 2, y: height / 2 - (k * (top + bottom)) / 2 }
}
