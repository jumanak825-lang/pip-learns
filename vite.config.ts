import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Windows: normalize the drive letter so the "@" alias and the Vite root agree.
// Otherwise c:/ and C:/ load the same module twice (two React contexts).
const root = dirname(fileURLToPath(import.meta.url)).replace(/^([a-z]):/, (_, d: string) => `${d.toUpperCase()}:`)

/**
 * Offline mode: after a production build, write sw.js with the exact list of built files, so the
 * whole app shell is cached on the first visit. A new build changes the version and replaces the cache.
 */
function serviceWorker(): Plugin {
  return {
    name: 'pip-service-worker',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'kill-test.html' && !f.includes('killtest'))
      const shell = ['/', '/manifest.webmanifest', '/pip.svg', '/icon-192.png', '/icon-512.png', ...files.map((f) => `/${f}`)]
      const version = Date.now().toString(36)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(version, shell) })
    },
  }
}

function swSource(version: string, shell: string[]): string {
  return `// Generated at build time by vite.config.ts. Pip offline mode.
const CACHE = 'pip-${version}'
const SHELL = ${JSON.stringify(shell)}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pip-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // Same-origin only. Firebase, Google APIs and model calls always go to the network
  // (Firestore has its own offline cache; on-device Nano needs no network).
  if (url.origin !== self.location.origin) {
    // Fonts: cache after first use so the app keeps its look offline.
    if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
      e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => (c.put(req, res.clone()), res)))))
    }
    return
  }
  if (req.mode === 'navigate') {
    // Network first for pages, so a new deploy shows up; the cached shell when offline.
    e.respondWith(fetch(req).catch(() => caches.match('/', { ignoreSearch: true })))
    return
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)))
})
// "Pip forgets" reminders (FCM web push, data-only; sent by relay/jobs/daily.mjs).
self.addEventListener('push', (e) => {
  let p = {}
  try { p = e.data ? e.data.json() : {} } catch {}
  const d = p.data || p.notification || {}
  e.waitUntil(self.registration.showNotification(d.title || 'Pip', {
    body: d.body || 'Pip is forgetting. A quick re-teach brings it back.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'pip-forgets',
    data: { link: d.link || '/' },
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const link = (e.notification.data && e.notification.data.link) || '/'
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).origin === self.location.origin)
    return open ? open.focus() : self.clients.openWindow(link)
  }))
})
`
}

export default defineConfig({
  root,
  plugins: [react(), tailwindcss(), serviceWorker()],
  resolve: { alias: { '@': resolve(root, 'src') } },
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        killtest: resolve(root, 'kill-test.html'),
      },
    },
  },
})
