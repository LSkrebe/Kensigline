/** Page shell and small building blocks. Everything returns a string; every value goes through esc(). */

import { longDate } from './filingText.js'
import { WEEKLY_NOTE } from '../dataStatus.js'
import { PRICE_LINE } from './content.js'

export const SITE = 'https://mercerline.com'
export const EMAIL = 'research@mercerline.com'

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** JSON inside a script tag must not be able to close the tag. */
export function scriptJson(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

export { longDate }
export const link = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`

const NAV = [
  ['/investors', 'Investors'],
  ['/overlap', 'Overlap'],
  ['/research', 'Daily filings'],
  ['/scoreboard', 'Scoreboard'],
  ['/portfolio-check', 'Check my stocks'],
  ['/pricing', 'Pricing'],
]

const FOOTER = [
  ['/about', 'About'],
  ['/pricing', 'Pricing'],
  ['/investors', 'Investors'],
  ['/overlap', 'Overlap'],
  ['/stocks', 'Stocks'],
  ['/research', 'Daily filings'],
  ['/scoreboard', 'Scoreboard'],
  ['/filing-delays', 'Filing delays'],
  ['/portfolio-check', 'Check my stocks'],
  ['/track/politicians', 'Track politicians'],
  ['/track/insiders', 'Track insiders'],
  ['/track/funds', 'Track funds'],
  ['/learn', 'Learn'],
  ['/answers', 'Answers'],
  ['/compare', 'Compare'],
  ['/methodology', 'Methodology'],
]

export function breadcrumbs(trail) {
  if (!trail?.length) return ''
  return `<nav class="trail" aria-label="Breadcrumb">${trail
    .map(([href, label]) => (href ? link(href, label) : `<span aria-current="page">${esc(label)}</span>`))
    .join('<span aria-hidden="true">/</span>')}</nav>`
}

function breadcrumbSchema(trail, path) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([href, name], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: `${SITE}${href ?? path}`,
    })),
  }
}

/** Free weekly email. Works on every page; the script reads the data attributes. */
export function emailForm({ source, investors = [], title, body }) {
  return `<section class="signup" aria-labelledby="signup-title">
  <h2 id="signup-title">${esc(title)}</h2>
  <p>${esc(body)}</p>
  <form data-signup data-source="${esc(source)}" data-investors="${esc(investors.join(','))}">
    <label class="sr" for="signup-email">Email</label>
    <input id="signup-email" type="email" name="email" autocomplete="email" placeholder="you@email.com" required>
    <input class="trap" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button type="submit">Get the free email</button>
  </form>
  <p class="fine" data-signup-status role="status">${esc(WEEKLY_NOTE)}</p>
</section>`
}

/** Members open the app from the homepage. Links such as /#pricing still work for everyone. */
const MEMBER_REDIRECT = `<script>try{if(!location.hash&&localStorage['ml.member']&&localStorage['mercerline:session'])location.replace('/explore')}catch{}</script>`

export function memberCta(body) {
  return `<aside class="cta">
  <h2>See it the day it is filed</h2>
  <p>${esc(body)}</p>
  <p class="price">${esc(PRICE_LINE)}</p>
  <a class="btn" href="/pricing" data-cta="public_page">See plans</a>
</aside>`
}

export function faqBlock(items) {
  return `<section class="card faq"><h2>Questions</h2>${items
    .map((item) => `<h3>${esc(item.q)}</h3><p>${esc(item.a)}</p>`)
    .join('')}</section>`
}

export function faqSchema(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
}

/**
 * @param {{ path: string, title: string, description: string, body: string, trail?: [string|null, string][],
 *   image?: string, schema?: object[], noindex?: boolean, home?: boolean, wide?: boolean, clientSrc?: string }} page
 */
export function renderShell({ path, title, description, body, trail = [], image, schema = [], noindex = false, home = false, wide = false, clientSrc = '/pages.js' }) {
  const url = `${SITE}${path}`
  const img = image?.startsWith('/') ? `${SITE}${image}` : (image ?? `${SITE}/og-image.png?v=20260908`)
  const data = [...(trail.length ? [breadcrumbSchema(trail, path)] : []), ...schema]
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large'}">
${noindex ? '' : `<link rel="canonical" href="${esc(url)}">\n`}<meta name="theme-color" content="#ffffff">
<meta name="msvalidate.01" content="54372ED3D206425C26E90F2A1757AA27">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Mercerline">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(img)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..115,400..750&display=swap">
<link rel="stylesheet" href="/pages.css">
${data.map((item) => `<script type="application/ld+json">${scriptJson(item)}</script>`).join('\n')}
${home ? `${MEMBER_REDIRECT}\n` : ''}</head>
<body${home ? ' class="home"' : wide ? ' class="wide"' : ''}>
<header class="top"><div class="topIn">
  <a class="brand" href="/" aria-label="Mercerline home"><img src="/mercerline_mark.png" alt="" width="44" height="32"><span>MERCERLINE</span></a>
  <nav aria-label="Main">${NAV.map(([href, label]) => link(href, label)).join('')}</nav>
  <div class="topEnd"><a href="/sign-in" data-login>Sign in</a><a class="btn small" href="/#pricing" data-cta="nav">Join</a></div>
</div></header>
<main>
${breadcrumbs(trail)}
${body}
</main>
<footer class="foot">
  <nav aria-label="Footer">${FOOTER.map(([href, label]) => link(href, label)).join('')}</nav>
  <p>Mercerline is a research product, not investment advice. Records come from public filings and can contain errors or arrive late. Contact ${link(`mailto:${EMAIL}`, EMAIL)}.</p>
</footer>
<script type="module" src="${esc(clientSrc)}"></script>
</body>
</html>`
}
