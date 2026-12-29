import { EXPLORE_WATCHLIST_CATALOG } from './exploreWatchlistCatalog.js'
import './InvestorPicker.css'

const GROUPS = [
  ['politicians', 'Politicians'],
  ['insiders', 'Company insiders'],
  ['institutions', 'Funds'],
]

/** Tap to follow. `value` is a list of investor ids. */
export function InvestorPicker({ value, onChange, disabled = false }) {
  const picked = new Set(value)
  const toggle = (id) => onChange(picked.has(id) ? value.filter((v) => v !== id) : [...value, id])
  return (
    <div className="investorPicker">
      {GROUPS.map(([mode, label]) => (
        <fieldset key={mode} disabled={disabled}>
          <legend>{label}</legend>
          <div className="investorPickerGrid">
            {EXPLORE_WATCHLIST_CATALOG.filter((p) => p.mode === mode).map((p) => (
              <button
                key={p.slug}
                type="button"
                className={`investorPick${picked.has(p.slug) ? ' isPicked' : ''}`}
                aria-pressed={picked.has(p.slug)}
                onClick={() => toggle(p.slug)}
              >
                <img src={`/investors/thumbs/${p.slug}.webp`} alt="" width={32} height={32} loading="lazy" />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
