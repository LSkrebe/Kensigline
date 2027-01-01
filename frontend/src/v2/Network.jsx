import { useEffect, useMemo, useRef, useState } from 'react'
import { describe, sizeStep } from './format.js'
import { buildGraph, DECAY, frame, settle, step } from './layout.js'
import { openStake } from './route.js'

const INK = '#0b0b0c'
const UP = '#0a7d4f'
const DOWN = '#c4372b'
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const FONT = "Archivo, 'Helvetica Neue', Arial, sans-serif"

const portraits = new Map()
/** A round grey portrait, drawn once and reused on every frame. */
function portrait(id, onReady) {
  const hit = portraits.get(id)
  if (hit) return hit.canvas
  const entry = { canvas: null }
  portraits.set(id, entry)
  const img = new Image()
  img.onload = () => {
    const size = 96
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
    ctx.clip()
    const cut = Math.min(img.naturalWidth, img.naturalHeight)
    ctx.drawImage(img, (img.naturalWidth - cut) / 2, 0, cut, cut, 0, 0, size, size)
    const pixels = ctx.getImageData(0, 0, size, size)
    const d = pixels.data
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    ctx.putImageData(pixels, 0, 0)
    entry.canvas = canvas
    onReady()
  }
  img.src = `/investors/thumbs/${id}.webp`
  return null
}

const colorOf = (p) => (p.change === 'new' || p.change === 'added' ? UP : p.change ? DOWN : INK)

function draw(ctx, size, view, graph, { focus, hover, change, ready }) {
  const { k } = view
  const ratio = window.devicePixelRatio || 1
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, size.width, size.height)
  ctx.translate(view.x, view.y)
  ctx.scale(k, k)

  const near = hover?.node ? new Set([hover.node.key, ...graph.links.filter((l) => l.from === hover.node || l.to === hover.node).flatMap((l) => [l.from.key, l.to.key])]) : null
  const lit = (n) => (focus ? (n.type === 'investor' ? focus.investors : focus.tickers).has(n.id) : near ? near.has(n.key) : true)
  // With one investor chosen, the others who hold the same stocks stay readable.
  const soft = focus ? new Set(graph.links.filter((l) => focus.tickers.has(l.ticker)).map((l) => l.from.key)) : null
  const strength = (n) => (lit(n) ? 1 : soft?.has(n.key) ? 0.55 : 0.13)

  const lines = graph.links.map((l) => {
    const match = !change || l.position.change === change
    const on = hover?.link === l || (focus ? lit(l.from) && lit(l.to) : near ? l.from === hover.node || l.to === hover.node : false)
    const quiet = focus ? !on && !focus.tickers.has(l.ticker) : near ? !on : false
    return { l, on, alpha: quiet ? 0.05 : on ? 0.95 : match ? (l.position.change ? 0.5 : 0.2) : 0.07 }
  })
  lines.sort((a, b) => a.alpha - b.alpha)
  for (const { l, on, alpha } of lines) {
    const width = 0.8 + (sizeStep(l.position.value) ?? 0.5) * 0.55
    ctx.globalAlpha = alpha
    ctx.strokeStyle = colorOf(l.position)
    ctx.lineWidth = (on ? width + 0.6 : width) / Math.max(0.7, Math.min(k, 1.6))
    ctx.setLineDash(l.position.held ? [] : [4, 4])
    ctx.beginPath()
    ctx.moveTo(l.from.x, l.from.y)
    ctx.lineTo(l.to.x, l.to.y)
    ctx.stroke()
  }
  ctx.setLineDash([])

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const n of graph.nodes) {
    if (n.type !== 'company') continue
    const s = n.r
    const dark = n.holders >= 4
    ctx.globalAlpha = 1
    ctx.fillStyle = '#fff'
    ctx.fillRect(n.x - s, n.y - s, s * 2, s * 2)
    ctx.globalAlpha = strength(n)
    ctx.fillStyle = dark ? INK : n.holders === 3 ? '#d9d9dd' : '#fff'
    ctx.fillRect(n.x - s, n.y - s, s * 2, s * 2)
    ctx.strokeStyle = INK
    ctx.lineWidth = hover?.node === n ? 2.5 : 1.1
    ctx.strokeRect(n.x - s, n.y - s, s * 2, s * 2)
    if (s * k > 9.5) {
      const text = n.id.length > 5 ? n.id.slice(0, 5) : n.id
      ctx.font = `650 ${Math.min(s * 0.74, (s * 2.55) / text.length)}px ${FONT}`
      ctx.fillStyle = dark ? '#fff' : INK
      ctx.fillText(text, n.x, n.y + 0.5)
    }
  }
  for (const n of graph.nodes) {
    if (n.type !== 'investor') continue
    const face = portrait(n.id, ready)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(n.x, n.y, n.r + 2.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = strength(n)
    if (face) ctx.drawImage(face, n.x - n.r, n.y - n.r, n.r * 2, n.r * 2)
    ctx.strokeStyle = INK
    ctx.lineWidth = (focus?.investors.has(n.id) && focus.investors.size < 3) || hover?.node === n ? 3 : 1.2
    ctx.beginPath()
    ctx.arc(n.x, n.y, n.r + 0.5, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Names keep their size on screen and give way to each other, the clearest ones first.
  const taken = []
  const px = 11.5 / k
  ctx.font = `600 ${px}px ${FONT}`
  const named = graph.nodes
    .filter((n) => n.type === 'investor' || (lit(n) && (focus || near)))
    .sort((a, b) => Number(hover?.node === b) - Number(hover?.node === a) || strength(b) - strength(a) || Number(b.type === 'investor') - Number(a.type === 'investor') || b.degree - a.degree)
  for (const n of named) {
    const power = strength(n)
    if (power < 0.5 || (!focus && !near && n.r * k < 12)) continue
    if (n.type === 'company' && k * n.r < 14 && focus && focus.tickers.size > 24) continue
    const text = n.type === 'company' ? (n.name.length > 22 ? `${n.name.slice(0, 21)}…` : n.name) : n.name
    const w = ctx.measureText(text).width
    const y = n.y + n.r + px * 0.95
    const box = [n.x - w / 2, y - px * 0.6, n.x + w / 2, y + px * 0.6]
    if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue
    taken.push(box)
    ctx.globalAlpha = Math.max(0.75, power)
    ctx.lineWidth = px * 0.32
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#fff'
    ctx.strokeText(text, n.x, y)
    ctx.fillStyle = INK
    ctx.fillText(text, n.x, y)
  }
  ctx.globalAlpha = 1
}

const toLine = (p, a, b) => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

/** Investors are circles, companies are squares, lines are stakes. Drag, zoom, and press anything to follow it. */
export function Network({ grid, focus, focusKey, change, pickInvestor, pickCompany, clear }) {
  const canvas = useRef(null)
  const world = useRef(null)
  const [tip, setTip] = useState(null)
  const built = useMemo(() => ({ grid }), [grid])

  /* Everything that moves lives outside React. This object is made once. */
  useEffect(() => {
    const el = canvas.current
    const ctx = el.getContext('2d')
    const w = { graph: { nodes: [], links: [], byKey: new Map() }, alpha: 0, view: null, aim: null, moved: false, hover: null, focus: null, change: null, size: { width: 0, height: 0 }, queued: 0 }
    world.current = w

    w.wide = () => Math.max(0.6, Math.min(2.4, w.size.width / Math.max(1, w.size.height)))
    w.target = () => {
      const chosen = w.focus ? w.graph.nodes.filter((n) => (n.type === 'investor' ? w.focus.investors : w.focus.tickers).has(n.id)) : []
      return frame(chosen.length > 1 ? chosen : w.graph.nodes, w.size.width, w.size.height, chosen.length > 1 ? { margin: 70, max: 1.25 } : undefined)
    }
    const tick = () => {
      w.queued = 0
      if (w.alpha > 0.02) {
        step(w.graph, w.alpha, w.wide())
        w.alpha *= 1 - DECAY
      }
      if (!w.moved && w.size.width) {
        const to = w.target()
        const from = w.view ?? to
        const ease = still() || !w.view ? 1 : 0.14
        w.view = { k: from.k + (to.k - from.k) * ease, x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease }
        w.gliding = Math.abs(to.k - w.view.k) > 0.002 || Math.hypot(to.x - w.view.x, to.y - w.view.y) > 0.6
      } else w.gliding = false
      if (w.view) draw(ctx, w.size, w.view, w.graph, { focus: w.focus, hover: w.hover, change: w.change, ready: w.redraw })
      if (w.alpha > 0.02 || w.gliding) w.redraw()
    }
    w.redraw = () => {
      if (!w.queued) w.queued = requestAnimationFrame(tick)
    }

    const resize = new ResizeObserver(() => {
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height) return
      const ratio = window.devicePixelRatio || 1
      w.size = { width: box.width, height: box.height }
      el.width = Math.round(box.width * ratio)
      el.height = Math.round(box.height * ratio)
      w.redraw()
    })
    resize.observe(el)
    void document.fonts?.ready.then(() => w.redraw())
    // React listens to wheel passively, and then the page would scroll along.
    const onWheel = (e) => {
      e.preventDefault()
      const box = el.getBoundingClientRect()
      w.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - box.left, e.clientY - box.top)
    }
    w.zoom = (by, x = w.size.width / 2, y = w.size.height / 2) => {
      if (!w.view) return
      const k = Math.max(0.15, Math.min(5, w.view.k * by))
      const r = k / w.view.k
      w.moved = true
      w.view = { k, x: x - (x - w.view.x) * r, y: y - (y - w.view.y) * r }
      w.redraw()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      resize.disconnect()
      el.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(w.queued)
      w.queued = -1
    }
  }, [])

  useEffect(() => {
    const w = world.current
    const isNew = !w.graph.nodes.length
    const old = w.graph.byKey
    w.graph = buildGraph(built.grid, old)
    for (const n of w.graph.nodes) if (n.type === 'investor') portrait(n.id, w.redraw)
    w.hover = null
    w.moved = false
    w.alpha = still() ? settle(w.graph, 320, w.wide()) && 0 : settle(w.graph, isNew ? 90 : 0, w.wide(), isNew ? 1 : 0.5)
    w.redraw()
  }, [built])

  useEffect(() => {
    const w = world.current
    w.focus = focus
    w.change = change
    w.redraw()
  }, [focus, change])

  useEffect(() => {
    world.current.moved = false
    world.current.redraw()
  }, [focusKey])

  const hit = (x, y) => {
    const w = world.current
    if (!w.view) return {}
    const p = { x: (x - w.view.x) / w.view.k, y: (y - w.view.y) / w.view.k }
    const slack = 4 / w.view.k
    let best = null
    for (const n of w.graph.nodes) {
      const d = n.type === 'investor' ? Math.hypot(n.x - p.x, n.y - p.y) : Math.max(Math.abs(n.x - p.x), Math.abs(n.y - p.y))
      if (d <= n.r + slack && (!best || d < best.d)) best = { n, d }
    }
    if (best) return { node: best.n }
    let line = null
    for (const l of w.graph.links) {
      if (w.focus && !w.focus.tickers.has(l.ticker)) continue
      const d = toLine(p, l.from, l.to) * w.view.k
      if (d < 5 && (!line || d < line.d)) line = { l, d }
    }
    return line ? { link: line.l } : {}
  }

  const press = useRef(new Map())
  const drag = useRef(null)
  const at = (e) => {
    const box = canvas.current.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  const onDown = (e) => {
    canvas.current.setPointerCapture(e.pointerId)
    const p = at(e)
    press.current.set(e.pointerId, p)
    if (press.current.size === 1) drag.current = { start: p, last: p, ...hit(p.x, p.y), far: false }
    else drag.current = { ...drag.current, far: true, node: null }
    setTip(null)
  }
  const onMove = (e) => {
    const w = world.current
    const p = at(e)
    if (press.current.has(e.pointerId)) {
      const before = press.current.get(e.pointerId)
      if (press.current.size === 2) {
        const other = [...press.current].find(([id]) => id !== e.pointerId)[1]
        const was = Math.hypot(before.x - other.x, before.y - other.y)
        const is = Math.hypot(p.x - other.x, p.y - other.y)
        if (was > 0) w.zoom(is / was, (p.x + other.x) / 2, (p.y + other.y) / 2)
        press.current.set(e.pointerId, p)
        return
      }
      press.current.set(e.pointerId, p)
      const d = drag.current
      if (!d || !w.view) return
      if (!d.far && Math.hypot(p.x - d.start.x, p.y - d.start.y) < 5) return
      d.far = true
      w.moved = true
      if (d.node) {
        d.node.pinned = true
        d.node.x = (p.x - w.view.x) / w.view.k
        d.node.y = (p.y - w.view.y) / w.view.k
        if (!still()) w.alpha = Math.max(w.alpha, 0.22)
      } else {
        w.view = { ...w.view, x: w.view.x + p.x - before.x, y: w.view.y + p.y - before.y }
      }
      w.redraw()
      return
    }
    if (e.pointerType === 'touch') return
    const now = hit(p.x, p.y)
    if (now.node !== w.hover?.node || now.link !== w.hover?.link) {
      w.hover = now.node || now.link ? now : null
      canvas.current.style.cursor = w.hover ? 'pointer' : 'grab'
      w.redraw()
    }
    setTip(now.node || now.link ? { ...now, x: p.x, y: p.y } : null)
  }
  const onUp = (e) => {
    const d = drag.current
    press.current.delete(e.pointerId)
    if (d?.node) d.node.pinned = false
    if (press.current.size) return
    drag.current = null
    if (!d || d.far || e.type === 'pointercancel') return
    if (d.node) (d.node.type === 'investor' ? pickInvestor : pickCompany)(d.node.id)
    else if (d.link) openStake(d.link.investor, d.link.ticker)
    else clear()
  }
  const onLeave = () => {
    world.current.hover = null
    world.current.redraw()
    setTip(null)
  }

  return (
    <div className="network">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Network of ${grid.companies.length} companies and the investors who hold them. The same stakes are listed in the matrix view.`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onLeave}
      />
      <div className="zoom" role="group" aria-label="Zoom">
        <button type="button" onClick={() => world.current.zoom(1.35)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => world.current.zoom(1 / 1.35)} aria-label="Zoom out">
          −
        </button>
        <button
          type="button"
          onClick={() => {
            world.current.moved = false
            world.current.redraw()
          }}
        >
          Fit
        </button>
      </div>
      {tip ? (
        <div className="tip inside" style={{ left: tip.x, top: tip.y }} aria-hidden="true">
          {tip.node ? (
            <>
              <b>{tip.node.name}</b>
              <span>{tip.node.type === 'investor' ? `${tip.node.degree} ${tip.node.degree === 1 ? 'stock' : 'stocks'} shown here` : `${tip.node.id}, held by ${tip.node.holders}`}</span>
            </>
          ) : (
            <>
              <b>{tip.link.from.name}</b>
              <span>{tip.link.to.name}</span>
              <span>{describe(tip.link.position)}</span>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
