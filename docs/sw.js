// Keeps the app itself available offline. Project data always comes from the server.
const CACHE = 'hangar-v1', BASE = '/hangar/'
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE), r = await fetch(BASE, { cache: 'reload' })
  const html = await r.clone().text()
  await c.put(BASE, r)
  await c.addAll([...html.matchAll(/(?:src|href)="(\/hangar\/assets\/[^"]+)"/g)].map(m => m[1]))
  self.skipWaiting()
})()))
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('hangar-') && k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE)
      try { const r = await fetch(BASE, { cache: 'no-cache' }); if (r.ok) await c.put(BASE, r.clone()); return r }
      catch { return (await c.match(BASE)) || Response.error() }
    })())
  } else if (u.pathname.startsWith(BASE + 'assets/') || u.pathname.startsWith(BASE + 'ocr/') && !u.pathname.endsWith('.gz')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), hit = await c.match(e.request)
      if (hit) return hit
      const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r
    })())
  }
})
