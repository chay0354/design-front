/*
 * Petite Dreams Studio service worker.
 * Receives links and photos shared from other apps (Web Share Target): keeps
 * them for a moment and opens the studio's "share" screen, which saves them.
 */
const SHARE_CACHE = 'pd-studio-share'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method === 'POST' && url.pathname === '/studio/share') {
    event.respondWith(
      (async () => {
        const form = await event.request.formData()
        const cache = await caches.open(SHARE_CACHE)
        await Promise.all((await cache.keys()).map((key) => cache.delete(key)))
        const meta = { title: form.get('title') || '', text: form.get('text') || '', url: form.get('url') || '', files: [] }
        let index = 0
        for (const file of form.getAll('images')) {
          if (!(file instanceof File)) continue
          const key = `/studio/shared-file/${index++}`
          await cache.put(key, new Response(file, { headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) } }))
          meta.files.push(key)
        }
        await cache.put('/studio/shared-meta', new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }))
        return Response.redirect('/studio?shared=1', 303)
      })(),
    )
  }
})
