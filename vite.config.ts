/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

/**
 * Writes `sw.js` with the list of files this build produced, so the app shell and every screen
 * are available offline after the first visit. No runtime dependency — the worker is ~40 lines.
 */
function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f) || /inter-latin-wght/.test(f))
      const version = files.join('|').split('').reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
      const tag = (version >>> 0).toString(36)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'northline-${tag}'
const ASSETS = ${JSON.stringify(['./', 'favicon.svg', 'manifest.webmanifest', ...files])}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  // live data is never served from the cache
  if (new URL(req.url).pathname.includes('/api/')) return
  // pages: fresh when online, the cached shell when not
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./', { cacheName: CACHE, ignoreVary: true })))
    return
  }
  // Build files are content-hashed, so a cached copy never goes stale. Match on the URL alone:
  // many servers send "Vary: Origin", which would otherwise make every cached file a miss.
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
`,
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  // Set BASE_PATH (environment or .env.local) when the app is served from a sub-folder, e.g. /pos/
  base: `${(process.env.BASE_PATH || loadEnv(mode, process.cwd(), '').BASE_PATH || '/').replace(/\/+$/, '')}/`,
  plugins: [react(), tailwindcss(), offlineShell()],
  // development: the Django backend runs beside the dev server; /api is forwarded to it
  server: { proxy: { '/api': { target: process.env.API_PROXY || 'http://127.0.0.1:8000', changeOrigin: false } } },
  preview: { proxy: { '/api': { target: process.env.API_PROXY || 'http://127.0.0.1:8000', changeOrigin: false } } },
  build: {
    rollupOptions: {
      output: {
        // keep the charting library and the framework in their own long-lived cache entries
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return
          if (/recharts|d3-|victory-vendor/.test(id)) return 'charts'
          if (/node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react'
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    // one browser-like environment per worker instead of one per file
    pool: 'vmThreads',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    restoreMocks: true,
  },
}))
