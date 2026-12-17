// VIP Freudenau GmbH App – Service Worker
// Strategie: Dateien sofort aus dem Speicher liefern, im Hintergrund aktualisieren.
// Bei jeder neuen Version CACHE hochzählen, dann holt sich das Handy alles einmal neu.
const CACHE = 'vip-app-v1.12.0';
const FILES = ['./', './index.html', './css/app.css', './js/config.js', './js/i18n.js', './js/db.js', './js/api.js', './js/img.js', './js/sig.js', './js/sil.js', './js/app.js', './js/modules.js', './js/dokumente.js', './js/push.js', './manifest.webmanifest', './img/logo.png', './img/logo-viparcel.png', './img/logo-viparking.png', './img/icon-192.png', './img/apple-touch-icon.png', './js/unfall.js'];
const LATER = ['./js/van3d.js', './img/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => c.addAll(LATER).catch(() => {}))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Backend & fremde Hosts: direkt ins Netz
  if (url.searchParams.has('nocache')) return; // ab 1.8.3: Versionsprüfung immer frisch aus dem Netz
  const key = url.pathname.endsWith('/') ? './' : e.request;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await c.match('./index.html') : null);
    const net = fetch(e.request).then(res => { if (res && res.ok) c.put(e.request, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (await c.match('./index.html')) || Response.error();
  }));
});

// ab 1.10.0: Push-Nachricht vom Backend (Firebase Cloud Messaging) anzeigen – auch wenn die App geschlossen ist
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { data: { text: e.data ? e.data.text() : '' } }; }
  const m = d.data || {}, n = d.notification || {};
  const titel = m.titel || n.title || 'VIP Freudenau GmbH App';
  const opt = { body: m.text || n.body || '', icon: 'img/icon-192.png', badge: 'img/icon-192.png', data: { url: m.url || '#home' } };
  if (m.tag) { opt.tag = m.tag; opt.renotify = true; }
  e.waitUntil(self.registration.showNotification(titel, opt));
});

// Tipp auf eine Benachrichtigung (z. B. „Protokoll bestätigen“): App öffnen bzw. nach vorne holen und zum Protokoll springen
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = (e.notification.data && e.notification.data.url) || '#home';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list[0];
    if (c) { c.postMessage({ nav: ziel }); return c.focus(); }
    return self.clients.openWindow(new URL('./' + ziel, self.registration.scope).href);
  }));
});
