import { useEffect, useId, useRef, useState } from 'react'
import { EXPLORE_WATCHLIST_CATALOG } from '../exploreWatchlistCatalog.js'
import { useApi } from './data.js'
import { kindLabel, plural } from './format.js'
import { companyPath, go, investorPath } from './route.js'
import { Face } from './ui.jsx'

const KIND_OF = { politicians: 'politician', insiders: 'insider', institutions: 'institution' }

/** Investors match at once from the list we already have. Companies come from the server. */
export function Search() {
  const id = useId()
  const box = useRef(null)
  const input = useRef(null)
  const [text, setText] = useState('')
  const [asked, setAsked] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setAsked(text.trim()), 160)
    return () => clearTimeout(t)
  }, [text])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return
      e.preventDefault()
      input.current?.focus()
    }
    const onDown = (e) => box.current?.contains(e.target) || setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [])

  const q = text.trim().toLowerCase()
  const found = useApi(asked ? `/api/overlap/companies?limit=6&q=${encodeURIComponent(asked)}` : null, { keep: true })
  const people = q ? EXPLORE_WATCHLIST_CATALOG.filter((p) => p.name.toLowerCase().split(' ').some((w) => w.startsWith(q)) || p.name.toLowerCase().includes(q)).slice(0, 5) : []
  const companies = q && asked ? (found.data?.items ?? []) : []
  const results = [
    ...people.map((p) => ({ key: p.slug, to: investorPath(p.slug), face: p.slug, name: p.name, note: kindLabel(p.slug, KIND_OF[p.mode]) })),
    ...companies.map((c) => ({ key: c.ticker, to: companyPath(c.ticker), ticker: c.ticker, name: c.company, note: plural(c.holders, 'investor') })),
  ]
  const shown = open && q !== ''
  const choose = (r) => {
    setOpen(false)
    setText('')
    input.current?.blur()
    go(r.to)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false)
      input.current?.blur()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length) setAt((n) => (n + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length)
    } else if (e.key === 'Enter' && results[at]) {
      e.preventDefault()
      choose(results[at])
    }
  }

  return (
    <div className="search" ref={box} role="search">
      <input
        ref={input}
        type="search"
        placeholder="Search investors and companies"
        aria-label="Search investors and companies"
        role="combobox"
        aria-expanded={shown}
        aria-controls={id}
        aria-activedescendant={shown && results[at] ? `${id}-${at}` : undefined}
        autoComplete="off"
        spellCheck="false"
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value)
          setAt(0)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
      />
      {shown ? (
        <ul id={id} role="listbox" className="results">
          {results.map((r, i) => (
            <li
              key={r.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              onPointerMove={() => setAt(i)}
              onPointerDown={(e) => {
                e.preventDefault()
                choose(r)
              }}
            >
              {r.face ? <Face id={r.face} size={28} /> : <b className="tick">{r.ticker}</b>}
              <span>{r.name}</span>
              <small>{r.note}</small>
            </li>
          ))}
          {results.length ? null : <li className="noResult">{asked === text.trim() && !found.loading ? `Nobody we track holds or is called “${text.trim()}”.` : 'Searching'}</li>}
        </ul>
      ) : null}
    </div>
  )
}
