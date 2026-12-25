/* global files, extras, version */

/**
 * Keeps the app in the browser, so it opens without internet after the first visit.
 * The build puts three names in front of this file: `files` belong to this version of the
 * app and are stored at once, `extras` are large and stored when they are first used, and
 * `version` changes whenever a file does.
 *
 * A new version waits until every tab of the old one is closed. That way a page never
 * gets half of its files from another version.
 */

const current = `lini-${version}`
const large = 'lini-extras'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(current).then((cache) => cache.addAll(files)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('lini-') && name !== current && name !== large) {
          await caches.delete(name)
        }
      }
      const cache = await caches.open(large)
      for (const request of await cache.keys()) {
        if (!extras.includes(new URL(request.url).pathname)) await cache.delete(request)
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname } = new URL(request.url)
  if (request.method !== 'GET' || origin !== self.location.origin) return
  // Every address of the app is the same page.
  if (request.mode === 'navigate') event.respondWith(answer('/', request))
  else if (files.includes(pathname)) event.respondWith(answer(pathname, request))
  else if (extras.includes(pathname)) event.respondWith(answerLarge(pathname, request))
})

/** The browser may have cleared the storage, so the network is still the way back. */
async function answer(path, request) {
  const cache = await caches.open(current)
  return (await cache.match(path)) ?? fetch(request)
}

async function answerLarge(path, request) {
  const cache = await caches.open(large)
  const known = await cache.match(path)
  if (known) return known
  const fresh = await fetch(request)
  // Without room it is loaded again next time.
  if (fresh.ok) await cache.put(path, fresh.clone()).catch(() => undefined)
  return fresh
}
