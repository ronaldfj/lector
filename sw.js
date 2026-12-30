// Service worker: guarda la app en el dispositivo para usarla sin conexión.
// "npm run build:sw" actualiza las dos constantes siguientes; no editarlas a mano.
const VERSION = '44584c4a5c8a';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/base.css',
  'css/library.css',
  'css/reader.css',
  'css/settings.css',
  'js/app.js',
  'js/google-api.js',
  'js/importers.js',
  'js/library-view.js',
  'js/player.js',
  'js/reader-view.js',
  'js/settings-view.js',
  'js/silent-mode.js',
  'js/speech-google.js',
  'js/speech-system.js',
  'js/storage.js',
  'js/text-view.js',
  'js/text.js',
  'js/ui.js',
  'js/voices.js',
  'js/wake-lock.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'vendor/jszip.min.js',
  'vendor/mammoth.browser.min.js',
  'vendor/pdf.min.js',
  'vendor/pdf.worker.min.js',
];

const CACHE = `lector-${VERSION}`;

self.addEventListener('install', (event) => {
  const requests = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(removeOldCaches());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(respond(event.request));
});

async function removeOldCaches() {
  const names = await caches.keys();
  const old = names.filter((name) => name.startsWith('lector-') && name !== CACHE);
  await Promise.all(old.map((name) => caches.delete(name)));
}

async function respond(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
}
