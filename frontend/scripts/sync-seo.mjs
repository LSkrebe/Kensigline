#!/usr/bin/env node
/** Sync crawler-facing assets from marketingSeo.js before/after production build. */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { introPageMeta, renderLlmsTxt, renderSeoBootHtml, SITE_DESCRIPTION, SITE_URL } from '../src/marketingSeo.js'
import { SEO_PRICING } from '../src/billingPlans.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const frontendRoot = path.resolve(__dirname, '..')
const publicDir = path.join(frontendRoot, 'public')
const distDir = path.join(frontendRoot, 'dist')

const pricing = SEO_PRICING
const distOnly = process.argv.includes('--dist')

if (!distOnly) {
  syncPublicAssets()
}

if (distOnly || process.argv.includes('--all')) {
  patchDistIndex()
}

function syncPublicAssets() {
  fs.writeFileSync(path.join(publicDir, 'llms.txt'), renderLlmsTxt(pricing), 'utf8')
  patchIndexBoot(path.join(frontendRoot, 'index.html'))
  console.log('[sync-seo] Updated public/llms.txt and the crawler markup in index.html')
}

function patchIndexBoot(indexPath) {
  if (!fs.existsSync(indexPath)) {
    console.warn(`[sync-seo] Skipping missing ${indexPath}`)
    return
  }

  let index = fs.readFileSync(indexPath, 'utf8')
  const bootHtml = renderSeoBootHtml(pricing)

  const bootStart = '      <!-- SEO_BOOT_START -->'
  const bootEnd = '      <!-- SEO_BOOT_END -->'
  const startIdx = index.indexOf(bootStart)
  const endIdx = index.indexOf(bootEnd)

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    console.warn(`[sync-seo] Missing SEO_BOOT markers in ${indexPath}`)
    return
  }

  index =
    index.slice(0, startIdx + bootStart.length) +
    '\n' +
    bootHtml +
    '\n      ' +
    index.slice(endIdx)

  index = index.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${escapeAttr(SITE_DESCRIPTION)}" />`,
  )
  index = index.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${escapeAttr(SITE_DESCRIPTION)}" />`,
  )
  index = index.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${escapeAttr(SITE_DESCRIPTION)}" />`,
  )
  const title = escapeAttr(introPageMeta().title)
  index = index.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
  for (const key of ['property="og:title"', 'name="twitter:title"', 'property="og:image:alt"', 'name="twitter:image:alt"']) {
    index = index.replace(new RegExp(`<meta ${key} content="[^"]*" />`), `<meta ${key} content="${title}" />`)
  }

  if (!index.includes('rel="alternate" type="text/plain" href="/llms.txt"')) {
    index = index.replace(
      /<link rel="canonical" href="[^"]+" \/>/,
      `<link rel="canonical" href="${SITE_URL}/" />\n    <link rel="alternate" type="text/plain" href="/llms.txt" title="LLM site summary" />`,
    )
  }

  fs.writeFileSync(indexPath, index, 'utf8')
}

function patchDistIndex() {
  const indexPath = path.join(distDir, 'index.html')
  if (!fs.existsSync(indexPath)) {
    console.error('[sync-seo] dist/index.html not found — run vite build first')
    process.exit(1)
  }

  patchIndexBoot(indexPath)
  console.log('[sync-seo] Patched dist/index.html crawler markup')
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}
