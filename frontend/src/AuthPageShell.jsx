import { navigateMarketing } from './marketingRoute.js'
import { pageBackgroundStyle } from './pageBackgrounds.js'
import './IntroPage.css'
import './IntroPage.marketing.css'
import './SignInPage.css'

/** Shared frame for sign-in, set password and the welcome page. */
export function AuthPageShell({ title, lead = null, wide = false, notice = null, children }) {
  const goHome = (e) => {
    e.preventDefault()
    navigateMarketing('/')
  }
  return (
    <div className="lp authPage lp--founders" style={pageBackgroundStyle('signIn')}>
      <header className="lpNav">
        <div className="lpNavInner">
          <a className="lpBrand" href="/" aria-label="Mercerline home" onClick={goHome}>
            <span className="lpBrandLogoClip">
              <img className="lpBrandLogo" src="/mercerline_mark.png" alt="" width={44} height={32} decoding="async" />
            </span>
            <span className="lpBrandName">MERCERLINE</span>
          </a>
        </div>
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
