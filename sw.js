/* PHSS app — service worker.
   It only steps in when a page cannot load because there is no internet: then it shows offline.html.
   Everything else always comes fresh from the network, so updates appear straight away. */
var OFFLINE = 'phss-offline-v2';
var OFFLINE_URL = new URL('app/offline.html', self.registration.scope).href;

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(OFFLINE).then(function (c) { return c.add(OFFLINE_URL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== OFFLINE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  if (event.request.mode !== 'navigate') return;
  // Ask the server for the newest copy of every page (GitHub Pages lets browsers reuse pages for 10 minutes,
  // which would hide a fresh update). If that fails, fall back to a normal load, then to the offline page.
  event.respondWith(fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
    return res.redirected ? fetch(event.request) : res;
  }).catch(function () {
    return fetch(event.request);
  }).catch(function () {
    return caches.match(OFFLINE_URL);
  }));
});
