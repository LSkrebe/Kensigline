import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { isRetiredProductPath } from './src/retiredProductPaths.js'
import { addLatestToHome, renderPublicPage, renderSitemap } from './src/public-pages/render.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const repoRoot = path.resolve(__dirname, '..')
  const env = loadEnv(mode, repoRoot, '')
  // Cloudflare Pages / CI inject process.env — local dev uses root `.env` via loadEnv.
  const pick = (key) => process.env[key] || env[key] || ''

  const apiBase =
    pick('API_BASE_URL') || pick('VITE_BACKEND_URL') || pick('VITE_API_BASE_URL') || 'http://localhost:3001'

  return {
    envDir: repoRoot,
    plugins: [
      react(),
      {
        // The same pages the Cloudflare worker serves, for local development.
        name: 'public-pages',
        configureServer(server) {
          const api = async (path) => {
            const res = await fetch(new URL(path, apiBase))
            return { status: res.status, data: await res.json().catch(() => null) }
          }
          server.middlewares.use(async (req, res, next) => {
            if (req.method !== 'GET') return next()
            const { pathname, search } = new URL(req.url ?? '/', 'http://localhost')
            try {
              if (pathname === '/sitemap.xml') {
                res.setHeader('content-type', 'application/xml; charset=utf-8')
                return res.end(await renderSitemap(api))
              }
              const page = await renderPublicPage(pathname, { api, clientSrc: '/src/public-pages/client.js' })
              if (!page) return next()
              res.statusCode = page.status
              if (page.location) {
                res.setHeader('Location', page.location + search)
                return res.end()
              }
              res.setHeader('content-type', 'text/html; charset=utf-8')
              return res.end(page.html)
            } catch (err) {
              return next(err)
            }
          })
        },
        async transformIndexHtml(html, ctx) {
          if (!ctx.server) return html
          return addLatestToHome(html, async (path) => {
            const res = await fetch(new URL(path, apiBase))
            return { status: res.status, data: await res.json().catch(() => null) }
          })
        },
      },
      {
        name: 'retired-product-paths',
        configureServer(server) {
          const referralAliases = {
            '/yt': '/?r=yt',
            '/youtube': '/?r=yt',
            '/twt': '/?r=twt',
            '/twitter': '/?r=twt',
            '/x': '/?r=twt',
            '/ig': '/?r=ig',
            '/instagram': '/?r=ig',
          }
          server.middlewares.use((req, res, next) => {
            const pathname = String(req.url ?? '').split('?')[0].replace(/\/$/, '') || '/'
            if ((req.method === 'GET' || req.method === 'HEAD') && isRetiredProductPath(pathname)) {
              res.statusCode = 404
              res.setHeader('content-type', 'text/plain; charset=utf-8')
              res.setHeader('cache-control', 'no-store')
              res.end('Not found')
              return
            }
            const alias = referralAliases[pathname]
            if ((req.method === 'GET' || req.method === 'HEAD') && alias) {
              res.statusCode = 302
              res.setHeader('Location', alias)
              res.end()
              return
            }
            next()
          })
        },
      },
    ],
    server: {
      host: '0.0.0.0',
      port: 5173,
      watch: process.env.VITE_POLL_WATCH === '1' ? { usePolling: true, interval: 500 } : undefined,
      // Cloudflare / other dev tunnels use a random *.trycloudflare.com host each run.
      allowedHosts: true,
      proxy: {
        '/api': { target: apiBase, changeOrigin: true },
        '/health': { target: apiBase, changeOrigin: true },
      },
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          pages: path.resolve(__dirname, 'src/public-pages/client.js'),
        },
        // Public pages are HTML strings, so their script needs a name that does not change between builds.
        output: { entryFileNames: (chunk) => (chunk.name === 'pages' ? 'pages.js' : 'assets/[name]-[hash].js') },
      },
    },
    define: {
      'import.meta.env.API_BASE_URL': JSON.stringify(apiBase),
      'import.meta.env.VITE_BILLING_GATE': JSON.stringify(pick('VITE_BILLING_GATE')),
      'import.meta.env.VITE_WAITLIST_MODE': JSON.stringify(pick('VITE_WAITLIST_MODE')),
      'import.meta.env.VITE_WHOP_COMPANY_ID': JSON.stringify(pick('VITE_WHOP_COMPANY_ID')),
      'import.meta.env.VITE_WHOP_ENV': JSON.stringify(
        pick('WHOP_SANDBOX') === '1' || pick('VITE_WHOP_ENV') === 'sandbox' ? 'sandbox' : 'production',
      ),
    },
  }
})
