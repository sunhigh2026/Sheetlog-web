const CACHE_NAME = 'logpia-shell-v2'
const SHELL_ASSETS = ['/', '/app', '/index.html', '/manifest.json', '/favicon.svg']

const STATIC_ASSET_EXT_RE =
  /\.(?:js|mjs|css|map|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|otf|json|txt|xml)$/i

function isStaticAssetRequest(request, url) {
  if (url.pathname.startsWith('/assets/')) return true
  if (STATIC_ASSET_EXT_RE.test(url.pathname)) return true
  const dest = request.destination
  return dest === 'script' || dest === 'style' || dest === 'font' || dest === 'image'
}

function isHtmlResponse(response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase()
  return ct.includes('text/html')
}

function isScriptOrStyleRequest(request, url) {
  if (request.destination === 'script' || request.destination === 'style') return true
  return /\.(?:js|mjs|css)$/i.test(url.pathname)
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map(async (asset) => {
            const response = await fetch(asset, { cache: 'no-cache' })
            if (response.ok) {
              await cache.put(asset, response)
            }
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // Strictly NEVER cache OAuth relay, sync API, or third-party APIs (NetworkOnly)
  if (url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    return
  }

  // Never cache the Service Worker script itself
  if (url.pathname === '/sw.js') {
    event.respondWith(fetch(request, { cache: 'no-cache' }))
    return
  }

  // Navigation requests (HTML / / / /app / etc.): strictly Network First
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok && isHtmlResponse(response)) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {})
          }
          return response
        })
        .catch(async () => {
          const cached = (await caches.match('/index.html')) || (await caches.match('/'))
          return cached || Response.error()
        }),
    )
    return
  }

  // Static assets: cache safely, never cache text/html for JS/CSS requests
  if (isStaticAssetRequest(request, url)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request)
        if (cached) {
          // Guard against previously poisoned HTML responses in cache
          if (isScriptOrStyleRequest(request, url) && isHtmlResponse(cached)) {
            const cache = await caches.open(CACHE_NAME)
            await cache.delete(request).catch(() => {})
          } else {
            // For hashed /assets/* files, return cache directly without risking stale overwrite
            if (url.pathname.startsWith('/assets/')) {
              return cached
            }
            // For unhashed static files, refresh in background
            fetch(request)
              .then((response) => {
                if (
                  response.ok &&
                  !(isScriptOrStyleRequest(request, url) && isHtmlResponse(response))
                ) {
                  const copy = response.clone()
                  caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
                }
              })
              .catch(() => {})
            return cached
          }
        }

        try {
          const response = await fetch(request)
          // Never cache or accept HTML as JS/CSS (prevents permanent white screen on chunk mismatch)
          if (isScriptOrStyleRequest(request, url) && isHtmlResponse(response)) {
            return Response.error()
          }
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
          }
          return response
        } catch {
          return Response.error()
        }
      })(),
    )
  }
})
