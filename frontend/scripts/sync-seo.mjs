#!/usr/bin/env node
/** Writes public/llms.txt, the summary AI crawlers read. The pages themselves are written by the worker. */
import fs from 'node:fs'
import { renderLlmsTxt } from '../src/marketingSeo.js'
import { SEO_PRICING } from '../src/billingPlans.js'

fs.writeFileSync(new URL('../public/llms.txt', import.meta.url), renderLlmsTxt(SEO_PRICING), 'utf8')
console.log('[sync-seo] Updated public/llms.txt')
