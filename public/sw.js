const CACHE_NAME = 'weave-v9';
const URLS_TO_CACHE = [
  '/icon.svg?v=4',
  '/weave-logo.svg?v=4',
  '/weave-app-icons/presence-20261222-180.png',
  '/weave-app-icons/presence-20261222-192.png',
  '/weave-app-icons/presence-20261222-512.png',
  '/weave-app-icons/presence-20261222-maskable-192.png',
  '/weave-app-icons/presence-20261222-maskable-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(URLS_TO_CACHE))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => /^weave-v[0-9]+$/.test(name) && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// Installable Weave runs at the main origin even when the laptop is asleep.
const ORIGIN_UNAVAILABLE = new Set([502, 503, 504, 521, 522, 523, 524, 530]);
const PUBLIC_INFO = 'https://public.weavingsystem.online/';
const MAINTENANCE_HTML = '<!doctype html><html lang="en"><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta name="robots" content="noindex"><title>System in maintenance | Weave</title>' +
  '<main><p>Weave of Presence Ltd</p><h1>System in maintenance</h1>' +
  '<p>Please try again later.</p><p><a href="' + PUBLIC_INFO +
  '" target="_blank" rel="noopener noreferrer">Browse public Weave information</a></p></main></html>';

function canShowMaintenance(request, url) {
  return request.method === 'GET' && request.mode === 'navigate' &&
    url.origin === self.location.origin &&
    !url.searchParams.has('_rsc') && !request.headers.has('authorization') &&
    !request.headers.has('rsc') && !request.headers.has('next-router-prefetch') &&
    !/(?:^|\/)(?:api|callback|callbacks|webhook|webhooks)(?:\/|$)/i.test(url.pathname) &&
    !/\.[a-z0-9]{1,10}$/i.test(url.pathname);
}

function appMaintenance() {
  return new Response(MAINTENANCE_HTML, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '300',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Weave-Continuity': 'installed-app-maintenance',
      'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}

async function refreshWeaveDocument(request) {
  try {
    const response = await fetch(request);
    if (!ORIGIN_UNAVAILABLE.has(response.status) || response.headers.has('X-Weave-Continuity')) {
      return response;
    }
  } catch {
    // A failed network request is not a reason to replay a form or load stale private HTML.
  }
  return appMaintenance();
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Each official app owns its specific offline scope.
  if (url.pathname.startsWith('/weave-apps/')) return;

  // Installed launcher metadata is mutable: never return an old manifest
  // from a previous worker or the HTTP cache. Use the stable manifest URL
  // so browsers can detect identity updates without creating a second app.
  if (event.request.method === 'GET' && url.origin === self.location.origin &&
      (url.pathname === '/manifest.webmanifest' || url.pathname === '/manifest.json')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  if (canShowMaintenance(event.request, url)) {
    event.respondWith(refreshWeaveDocument(event.request));
    return;
  }

  // Authenticated WEAVE worlds, route navigations, API state and Next.js
  // runtime assets must always come from the active release. Never fall
  // back to an old cached HTML shell after a deployment.
  if (
    event.request.mode === 'navigate' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/')
  ) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Only stable install assets use cache-first behavior.
  event.respondWith(
    caches.match(event.request).then((response) => response || fetch(event.request))
  );
});

// Push wakes this worker independently of the page's visible polling loop.
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let payload = {}
    try { payload = event.data ? event.data.json() : {} } catch { /* Show a safe fallback. */ }
    const id = typeof payload.id === 'string' ? payload.id : ''
    const tag=id||'weave-notification'
    // A repeated event replaces the same system card without requesting another ring.
    // Always satisfy user-visible Web Push, rather than silently handling a push.
    await self.registration.showNotification(payload.title || 'WEAVE', {
      body: payload.body || 'You have a new WEAVE notification.',
      icon: '/weave-app-icons/presence-20261222-192.png',
      badge: '/weave-app-icons/presence-20261222-192.png',
      tag,
      silent: false, // OS/app notification permission, settings, mute and DND still decide sound.
      renotify: false,
      data: { url: '/notifications' + (id ? '?open=' + encodeURIComponent(id) : '') },
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const target = new URL(event.notification.data?.url || '/notifications', self.location.origin)
    if (target.origin !== self.location.origin) return
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin === target.origin && 'focus' in client) {
        await client.navigate(target.href)
        return client.focus()
      }
    }
    return self.clients.openWindow(target.href)
  })())
})
