import './auth.css'

/** Shared frame for sign-in, set password, welcome and the waitlist. */
export function AuthPageShell({ title, lead = null, wide = false, notice = null, children }) {
  return (
    <div className="authPage">
      <header className="authTop">
        <a href="/" aria-label="Mercerline home">
          <img src="/mercerline_mark.png" alt="" width={44} height={32} decoding="async" />
          <span>MERCERLINE</span>
        </a>
      </header>
      <main className="authMain">
        <section className={`authCard${wide ? ' authCard--wide' : ''}`} aria-labelledby="auth-title">
          {notice}
          <h1 id="auth-title" className="authTitle">
            {title}
          </h1>
          {lead ? <p className="authLead">{lead}</p> : null}
          {children}
        </section>
      </main>
    </div>
  )
}
