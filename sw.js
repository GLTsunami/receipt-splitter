// Saves the whole app on the device so it works with no internet.
// Bump VERSION whenever any file changes, so devices pick up the new copy.
const VERSION = 'receipt-splitter-v33';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'icons/split.png', 'icons/add.png', 'icons/list.png',
  'css/app.css',
  'js/engines/atqr.js', 'js/engines/export.js', 'js/engines/files.js', 'js/engines/i18n.js', 'js/engines/image.js', 'js/engines/ink.js', 'js/lang.js', 'js/lang/pt.js', 'js/ui/translate.js', 'js/engines/ledger.js', 'js/engines/notes.js', 'js/engines/pics.js', 'js/engines/receipt.js',
  'js/engines/split.js', 'js/engines/splitwise.js', 'js/main.js', 'js/state.js',
  'js/theme.js', 'js/ui/account.js', 'js/ui/backup.js', 'js/ui/drag.js', 'js/ui/draw.js', 'js/ui/labels.js', 'js/ui/notemedia.js', 'js/ui/editor.js',
  'js/ui/expenses.js', 'js/ui/feedback.js', 'js/ui/home.js', 'js/ui/later.js', 'js/ui/notes.js', 'js/ui/pictures.js',
  'js/ui/router.js', 'js/ui/split.js', 'js/ui/splitwise.js', 'js/ui/theme-picker.js',
  'js/ui/welcome.js', 'js/util.js',
  'sync.js', 'firebase-config.js',
  'vendor/firebase/firebase-app.js', 'vendor/firebase/firebase-auth.js', 'vendor/firebase/firebase-firestore.js',
  'vendor/pdf.min.js', 'vendor/pdf.worker.min.js',
  'vendor/jsQR.min.js', 'vendor/tesseract.min.js', 'vendor/worker.min.js',
  'vendor/tesseract-core-simd-lstm.wasm.js', 'vendor/por.traineddata.gz'
];

// cache: 'reload' skips the browser's own HTTP cache, so a new version never saves stale copies
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k !== VERSION && k !== SHARED);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (old.length) for (const c of await self.clients.matchAll()) c.postMessage('updated');
  })());
});

// A PDF or photo shared to the app from another app (Android's share menu) arrives here. It is kept
// for a moment in a cache of its own, and the app opens on the Split page and reads it from there.
const SHARED = 'receipt-splitter-shared';
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'POST' || u.origin !== self.location.origin || !u.pathname.endsWith('/share-target')) return;
  e.respondWith((async () => {
    try {
      const form = await e.request.formData(), files = form.getAll('receipt').filter(f => f && typeof f !== 'string');
      const c = await caches.open(SHARED);
      for (const k of await c.keys()) await c.delete(k);
      await Promise.all(files.slice(0, 8).map((f, i) => c.put(new Request(`./shared/${i}`), new Response(f, { headers: {
        'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || `receipt-${i}`) } }))));
    } catch (err) {}
    return Response.redirect('./#split-shared', 303);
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
