// Bump the version to drop every cache from the previous worker on activate
const CACHE_NAME = 'massimino-v3';
const OFFLINE_URL = '/offline';
// The only pages kept on the device. The workout log is an empty shell: the person's own data
// is not in it. Any other page may hold personal data and must not stay on a shared phone.
const KEPT_PAGES = ['/workout-log'];

// Files of earlier deployments pile up: above this number the oldest ones go
const MAX_BUILD_FILES = 300;

// Install: the offline page, ready before it is needed
self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      keepPage(OFFLINE_URL),
      caches.open(CACHE_NAME).then((cache) => cache.add('/icons/icon-192x192.png')),
    ])
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// The app moves between pages without loading them, so the worker may never see the workout log.
// The page asks for it.
self.addEventListener('message', (event) => {
  if (event.data === 'keep-workout-log') event.waitUntil(keepPage('/workout-log').then(dropOldFiles).catch(() => {}));
});

// A notification from Massimino, also when no page is open
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {}
  event.waitUntil(
    self.registration.showNotification(message.title || 'Massimino', {
      body: message.body || '',
      icon: '/icons/icon-192x192.png',
      tag: message.id,
      data: { id: message.id, page: message.page },
    })
  );
});

// A tap opens the page it is about, in the open Massimino when there is one
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { id, page } = event.notification.data || {};
  const target = new URL(page || '/notifications', self.location.origin);
  if (target.origin !== self.location.origin) return;
  const read = id && fetch('/api/notifications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'mark_read', notificationId: id }),
  }).catch(() => {});
  event.waitUntil(
    Promise.all([
      read,
      self.clients.matchAll({ type: 'window' }).then(async (windows) => {
        // `url` is where a window started, not where it is now: the page itself knows better
        const open = windows.find((client) => client.focused) || windows[0];
        if (!open) return self.clients.openWindow(target.href);
        open.postMessage({ open: target.pathname + target.search });
        return open.focus();
      }),
    ])
  );
});

const isBuildFile = (url) => new URL(url).pathname.startsWith('/_next/static/');

/** Keeps a page and the build files it names: without its files a page opens as an error. */
async function keepPage(path) {
  const response = await fetch(path);
  if (!response.ok || response.redirected) return;
  const cache = await caches.open(CACHE_NAME);
  const html = await response.clone().text();
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || []);
  await Promise.all([...files].map(async (file) => (await cache.match(file)) || cache.add(file)));
  // Last, so a kept page always has its files
  await cache.put(path, response);
}

async function dropOldFiles() {
  const cache = await caches.open(CACHE_NAME);
  // Oldest first
  const files = (await cache.keys()).filter((request) => isBuildFile(request.url));
  if (files.length <= MAX_BUILD_FILES) return;
  const needed = new Set();
  for (const path of [OFFLINE_URL, ...KEPT_PAGES]) {
    const html = await (await cache.match(path))?.text();
    for (const file of html?.match(/\/_next\/static\/[^"'\\\s)]+/g) || []) needed.add(new URL(file, self.location.origin).href);
  }
  const old = files.slice(0, files.length - MAX_BUILD_FILES).filter((request) => !needed.has(request.url));
  await Promise.all(old.map((request) => cache.delete(request)));
}

// Fetch: network-first for pages, cache-first for hashed build files, stale-while-revalidate for other assets
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Skip non-GET and cross-origin requests
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) {
    return;
  }

  // API calls: network only
  if (request.url.includes('/api/')) {
    return;
  }

  // Build output under /_next/static/ has a content hash in its name, so a URL never
  // changes content: cache-first is safe there.
  if (isBuildFile(request.url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        return cached || fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // Other static assets (images in /public, uploads, fonts, css, js) keep the same URL
  // when their content changes, so serve the cached copy at once and refresh it in the
  // background. A replaced logo or avatar shows on the next visit instead of never.
  if (request.destination === 'image' || request.destination === 'font' ||
      request.destination === 'style' || request.destination === 'script') {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.match(request).then((cached) => {
          const refresh = fetch(request)
            .then((response) => {
              if (response.ok) cache.put(request, response.clone());
              return response;
            })
            .catch(() => cached);
          return cached || refresh;
        });
      })
    );
    return;
  }

  // Pages: from the network. Without a connection, the kept copy or the offline page
  if (request.mode !== 'navigate') return;
  const { pathname } = new URL(request.url);
  event.respondWith(
    fetch(request)
      .then((response) => {
        // A redirect to the sign-in page or an error is not the page
        if (KEPT_PAGES.includes(pathname) && response.ok && !response.redirected) {
          const clone = response.clone();
          // One copy, whichever tab was open
          caches.open(CACHE_NAME).then((cache) => cache.put(pathname, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(pathname).then((cached) => cached || caches.match(OFFLINE_URL))
      )
  );
});
