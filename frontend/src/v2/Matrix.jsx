import { useEffect, useMemo, useRef, useState } from 'react'
import { describe, nameOf, plural } from './format.js'
import { companyPath, investorPath, openStake } from './route.js'
import { cellKey, columnsOf, rowsOf } from './select.js'
import { Face, Link, Square } from './ui.jsx'

/** Investors down, companies across. Each square is a stake, and its size is the amount that was disclosed. */
export function Matrix({ grid, index, focus, choice, size, change, toggleInvestor }) {
  const rows = useMemo(() => rowsOf(grid, index, choice), [grid, index, choice])
  const columns = useMemo(() => columnsOf(grid, focus), [grid, focus])
  const scroller = useRef(null)
  const cols = useRef(null)
  const lit = useRef(null)
  const [tip, setTip] = useState(null)

  const light = (col) => {
    if (lit.current === col) return
    const list = cols.current?.children
    if (lit.current != null && list?.[lit.current + 1]) list[lit.current + 1].className = ''
    if (col != null && list?.[col + 1]) list[col + 1].className = 'lit'
    lit.current = col
  }
  const leave = () => {
    light(null)
    setTip(null)
  }
  useEffect(leave, [grid, columns])

  const onOver = (e) => {
    const cell = e.target.closest('[data-col]')
    light(cell ? Number(cell.dataset.col) : null)
    const button = e.target.closest('button[data-key]')
    if (!button) return setTip(null)
    const box = button.getBoundingClientRect()
    setTip({ key: button.dataset.key, x: box.left + box.width / 2, y: box.top, below: box.top < 220 })
  }

  /* One Tab stop for the whole table. Arrow keys move between squares. */
  const onKeyDown = (e) => {
    const move = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key]
    const from = e.target.closest?.('button[data-key]')
    if (!move || !from) return
    e.preventDefault()
    const body = scroller.current.querySelector('tbody')
    let r = from.closest('tr').sectionRowIndex
    let c = Number(from.closest('td').dataset.col)
    for (;;) {
      r += move[0]
      c += move[1]
      const next = body.rows[r]?.cells[c + 1]
      if (!next) return
      const button = next.querySelector('button')
      if (button) {
        button.focus()
        return
      }
    }
  }

  const tipped = tip ? index.cells.get(tip.key) : null
  let first = true
  return (
    <div className={`matrix${focus ? ' hasFocus' : ''}`}>
      <div className="matrixScroll" ref={scroller} onPointerOver={onOver} onPointerLeave={leave} onScroll={() => tip && setTip(null)} onKeyDown={onKeyDown}>
        <table>
          <colgroup ref={cols}>
            <col />
            {columns.map((c) => (
              <col key={c.ticker} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="corner" scope="col">
                <span>{plural(rows.length, 'investor')}</span>
                <small>Tick two to compare</small>
              </th>
              {columns.map((c, i) => (
                <th key={c.ticker} scope="col" data-col={i} className={focus?.tickers.has(c.ticker) ? 'inFocus' : undefined}>
                  <Link to={companyPath(c.ticker)} title={`${c.company}, held by ${c.holders}`}>
                    <b>{c.ticker}</b>
                    <i style={{ height: `${Math.min(22, 2 + c.holders * 2.500)}px` }} />
                    <span>{c.holders}</span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((inv) => {
              const picked = inv.id === choice.a || inv.id === choice.b
              return (
                <tr key={inv.id} className={picked ? 'picked' : undefined}>
                  <th scope="row">
                    <input type="checkbox" checked={picked} onChange={() => toggleInvestor(inv.id)} aria-label={`Compare ${inv.name}`} />
                    <Link to={investorPath(inv.id)}>
                      <Face id={inv.id} size={24} />
                      <span>{inv.name}</span>
                    </Link>
                    <small>{index.byInvestor.get(inv.id)?.size ?? 0}</small>
                  </th>
                  {columns.map((c, i) => {
                    const key = cellKey(inv.id, c.ticker)
                    const p = index.cells.get(key)
                    const off = p && ((change && p.change !== change) || (focus && !(focus.tickers.has(c.ticker) && (choice.a && !choice.b ? true : focus.investors.has(inv.id)))))
                    const stop = p && first
                    if (stop) first = false
                    return (
                      <td key={c.ticker} data-col={i} className={focus?.tickers.has(c.ticker) ? 'inFocus' : undefined}>
                        {p ? (
                          <button
                            type="button"
                            data-key={key}
                            tabIndex={stop ? 0 : -1}
                            className={off ? 'off' : undefined}
                            aria-label={`${inv.name}, ${c.company}: ${describe(p)}`}
                            onClick={() => openStake(inv.id, c.ticker)}
                          >
                            <Square position={p} by={size} />
                          </button>
                        ) : null}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {tipped ? (
        <div className={`tip${tip.below ? ' below' : ''}`} style={{ left: Math.max(130, Math.min(window.innerWidth - 130, tip.x)), top: tip.y }} aria-hidden="true">
          <b>{nameOf(tipped.investor)}</b>
          <span>{grid.companies.find((c) => c.ticker === tipped.ticker)?.company}</span>
          <span>{describe(tipped)}</span>
        </div>
      ) : null}
    </div>
  )
}
