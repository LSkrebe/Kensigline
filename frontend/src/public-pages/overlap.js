/** The overlap on the homepage: a real corner of the members' network and matrix, drawn as plain SVG and HTML. */
import { buildGraph, frame, settle } from '../v2/layout.js'
import { sizeStep } from '../v2/format.js'
import { esc } from './html.js'
import { portrait } from './pages.js'

const WIDTH = 760
const HEIGHT = 620
const NETWORK_COMPANIES = 12
const n1 = (n) => n.toFixed(1)
const toneOf = (change) => (change === 'new' || change === 'added' ? 'up' : change ? 'down' : '')
const SHORT = { 'Duquesne Family Office': 'Duquesne' }
const nameOf = (i) => SHORT[i.name] ?? i.name

/** False when the server sent nothing usable, so the page can leave the pictures out. */
export const hasOverlap = (data) => data?.investors?.length > 3 && data?.companies?.length > 3 && data?.positions?.length > 3

export function networkFigure(data) {
  const companies = data.companies.slice(0, NETWORK_COMPANIES)
  const graph = buildGraph({ investors: data.investors, companies, positions: data.positions, order: data.investors.map((i) => i.id) })
  // Each takes more room than it is drawn with, which keeps the names clear of the squares.
  for (const n of graph.nodes) n.r *= 1.62
  settle(graph, 260, WIDTH / HEIGHT)
  for (const n of graph.nodes) n.r *= 0.72
  const { k, x, y } = frame(graph.nodes, WIDTH, HEIGHT, { margin: 26, max: 2 })
  const at = (n) => ({ x: n.x * k + x, y: n.y * k + y, r: n.r * k })
  const lines = graph.links.map(({ from, to, position }) => {
    const a = at(from)
    const b = at(to)
    return `<line class="${toneOf(position.change)}" data-from="${esc(from.id)}" data-to="${esc(to.id)}" x1="${n1(a.x)}" y1="${n1(a.y)}" x2="${n1(b.x)}" y2="${n1(b.y)}"/>`
  })
  const nodes = graph.nodes.map((n) => {
    const p = at(n)
    if (n.type === 'company') {
      const side = p.r * 1.8
      const size = Math.min(side * 0.36, (side * 1.14) / n.id.length)
      return `<a href="/stock/${esc(n.id)}" data-node="${esc(n.id)}" aria-label="${esc(n.name)}, held by ${n.holders}"><rect x="${n1(p.x - side / 2)}" y="${n1(p.y - side / 2)}" width="${n1(side)}" height="${n1(side)}"/><text class="sym" x="${n1(p.x)}" y="${n1(p.y + size * 0.36)}" font-size="${n1(size)}">${esc(n.id)}</text></a>`
    }
    return `<a href="/investor/${esc(n.id)}" data-node="${esc(n.id)}" aria-label="${esc(n.name)}"><circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="${n1(p.r)}"/><image href="/investors/thumbs/${esc(n.id)}.webp" x="${n1(p.x - p.r)}" y="${n1(p.y - p.r)}" width="${n1(p.r * 2)}" height="${n1(p.r * 2)}" preserveAspectRatio="xMidYMin slice"/><circle class="ring" cx="${n1(p.x)}" cy="${n1(p.y)}" r="${n1(p.r)}"/></a>`
  })
  // Names go last, so no square covers one.
  const names = graph.nodes
    .filter((n) => n.type === 'investor')
    .map((n) => `<text data-node="${esc(n.id)}" x="${n1(at(n).x)}" y="${n1(at(n).y + at(n).r + 14)}">${esc(nameOf(n))}</text>`)
  return `<figure class="net" data-net><svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="group" aria-label="Network of ${data.investors.length} investors and ${companies.length} stocks they share"><g class="links">${lines.join('')}</g>${nodes.join('')}${names.join('')}</svg>
<figcaption><span class="kUp">bought or added</span><span class="kDown">sold some</span><span class="kSame">no recent change</span></figcaption></figure>`
}

const WORDS = { new: 'bought recently', added: 'added recently', reduced: 'reduced recently' }

export function matrixFigure(data) {
  const cells = new Map(data.positions.map((p) => [`${p.investor}|${p.ticker}`, p]))
  const square = (i, c) => {
    const p = cells.get(`${i.id}|${c.ticker}`)
    if (!p) return '<td></td>'
    const step = sizeStep(p.value)
    return `<td><i class="sq ${step == null ? 'sqOpen' : `sq${step}`} ${toneOf(p.change)}"></i><span class="sr">Holds${p.change ? `, ${WORDS[p.change] ?? ''}` : ''}</span></td>`
  }
  return `<div class="matrixWrap" tabindex="0" role="region" aria-label="Investors and the stocks they share"><table class="matrix"><thead><tr><th scope="col"><span class="sr">Investor</span></th>${data.companies
    .map((c) => `<th scope="col"><a href="/stock/${esc(c.ticker)}" title="${esc(c.company)}"><i style="height:${Math.min(24, 3 + c.holders * 2.5)}px"></i><b>${esc(c.ticker)}</b><span>${c.holders}</span></a></th>`)
    .join('')}</tr></thead><tbody>${data.investors
    .map((i) => `<tr><th scope="row"><a href="/investor/${esc(i.id)}">${portrait(i.id, 26)}<span>${esc(nameOf(i))}</span></a></th>${data.companies.map((c) => square(i, c)).join('')}</tr>`)
    .join('')}</tbody></table></div>`
}
