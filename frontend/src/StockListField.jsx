import { useId } from 'react'

/** Stock symbols as plain text, so a list can be pasted in. */
export function StockListField({ value, onChange, disabled = false }) {
  const id = useId()
  return (
    <div className="stockListField">
      <label htmlFor={id}>Stocks you own or watch</label>
      <input
        id={id}
        className="authSignInInput"
        type="text"
        placeholder="NVDA, AAPL, MSFT"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck="false"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={`${id}-note`}
      />
      <p id={`${id}-note`}>We email you when anyone we track files a trade in one of these. Up to 50.</p>
    </div>
  )
}
