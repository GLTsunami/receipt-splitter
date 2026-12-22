// Saves the whole app on the device so it works with no internet.
// Bump VERSION whenever any file changes, so devices pick up the new copy.
const VERSION = 'receipt-splitter-v43';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'icons/split.png', 'icons/add.png', 'icons/list.png',
  'css/app.css',
  'js/engines/atqr.js', 'js/engines/calendar.js', 'js/engines/hub.js', 'js/engines/gcal.js', 'js/engines/prices.js', 'js/engines/aisles.js', 'js/engines/search.js', 'js/engines/shopping.js', 'js/engines/export.js', 'js/engines/files.js', 'js/engines/i18n.js', 'js/engines/image.js', 'js/engines/ink.js', 'js/lang.js', 'js/lang/pt.js', 'js/ui/translate.js', 'js/engines/ledger.js', 'js/engines/notes.js', 'js/engines/pics.js', 'js/engines/receipt.js',
  'js/engines/split.js', 'js/engines/splitwise.js', 'js/main.js', 'js/state.js',
  'js/theme.js', 'js/ui/account.js', 'js/ui/backup.js', 'js/ui/drag.js', 'js/ui/draw.js', 'js/ui/labels.js', 'js/ui/notemedia.js', 'js/ui/editor.js',
  'js/ui/expenses.js', 'js/ui/feedback.js', 'js/ui/home.js', 'js/ui/later.js', 'js/ui/notes.js', 'js/ui/pictures.js',
  'js/ui/router.js', 'js/ui/split.js', 'js/ui/splitwise.js', 'js/ui/theme-picker.js',
  'js/ui/welcome.js', 'js/util.js',
  'js/ui/hub.js', 'js/ui/event.js', 'js/ui/gcal.js', 'js/ui/prices.js', 'js/ui/aisles.js', 'js/ui/find.js', 'js/ui/itempic.js', 'js/ui/calendar.js', 'js/ui/chores.js', 'js/ui/meals.js', 'js/ui/docs.js', 'js/ui/shopping.js', 'js/ui/more.js', 'js/ui/reminders.js',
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
    const old = (await caches.keys()).filter(k => k !== VERSION && k !== SHARED && k !== REMIND);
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

// Reminders (js/ui/reminders.js). The app keeps the next week's reminders in a cache of their own. While it
// is open it shows them itself; when it is closed, a phone that lets an installed app check now and then
// (periodic background sync, about once or twice a day) shows the ones that came due. A tap opens the app.
const REMIND = 'receipt-splitter-reminders';
async function remindNow() {
  const c = await caches.open(REMIND), s = await c.match('schedule'), h = await c.match('shown');
  const list = s ? await s.json() : [], shown = new Set(h ? await h.json() : []), now = Date.now();
  for (const x of list) if (x.at <= now && x.at > now - 36 * 36e5 && !shown.has(x.key)) {
    await self.registration.showNotification(x.title, { body: x.body, tag: x.key, data: { url: x.url }, icon: 'icon-192.png' });
    shown.add(x.key);
  }
  await c.put('shown', new Response(JSON.stringify([...shown].slice(-300))));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'reminders') e.waitUntil(remindNow()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      if ('focus' in c) { await c.focus(); if ('navigate' in c) await c.navigate(url).catch(() => {}); return; }
    await self.clients.openWindow(url);
  })());
});
