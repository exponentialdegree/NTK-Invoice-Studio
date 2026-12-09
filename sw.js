const CACHE = 'ntk-invoice-studio-v2.2.1-personal-r2';
// Public dependency graph only. Private responses never enter Cache Storage.
const CORE = ['/', '/index.html', '/styles.css', '/app.js', '/manifest.webmanifest', '/icons/icon.svg',
  '/firebase-config.js', '/js/cloud.js', '/js/local-db.js', '/js/repositories.js', '/js/data-service.js',
  '/js/sync.js', '/js/sync-local.js', '/js/merge-policy.js', '/js/pull.js', '/js/backup.js', '/js/quota.js', '/js/money.js',
  '/js/ledger.js', '/js/insights.js', '/js/templates.js', '/js/exports.js', '/js/ubl.js', '/js/studio-ui.js',
  '/vendor/exports/pdf.js', '/vendor/exports/office.js', '/vendor/exports/sheet.js', '/vendor/exports/zip.js', '/vendor/exports/image.js', '/vendor/exports/qr.js',
  '/vendor/firebase/12.19.0/firebase-app.js', '/vendor/firebase/12.19.0/firebase-auth.js',
  '/vendor/firebase/12.19.0/firebase-firestore.js'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE)
  .then(cache => cache.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(key => key.startsWith('ntk-invoice-studio-') && key !== CACHE).map(key => caches.delete(key))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/index.html')));
  } else if (CORE.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then(hit => hit || fetch(event.request)));
  }
  // Missing scripts/resources fail as resources. HTML is navigation-only.
});
