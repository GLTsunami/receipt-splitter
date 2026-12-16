// Saves the whole app on the device so it works with no internet.
// Bump VERSION whenever any file changes, so devices pick up the new copy.
const VERSION = 'receipt-splitter-v12';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'sync.js', 'firebase-config.js',
  'vendor/firebase/firebase-app.js', 'vendor/firebase/firebase-auth.js', 'vendor/firebase/firebase-firestore.js',
  'vendor/pdf.min.js', 'vendor/pdf.worker.min.js',
  'vendor/tesseract.min.js', 'vendor/worker.min.js',
  'vendor/tesseract-core-simd-lstm.wasm.js', 'vendor/por.traineddata.gz'
];

// cache: 'reload' skips the browser's own HTTP cache, so a new version never saves stale copies
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k !== VERSION);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (old.length) for (const c of await self.clients.matchAll()) c.postMessage('updated');
  })());
});

// Only the app's own files come from the cache. Sync and sign-in traffic to Google goes straight
// to the network, untouched.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request))
  );
});
