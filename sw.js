// Service worker: guarda la app en el dispositivo para usarla sin conexión.
// "npm run build:sw" actualiza las dos constantes siguientes; no editarlas a mano.
const VERSION = '6f64ca2ff63e';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/base.css',
  'css/library.css',
  'css/reader.css',
  'css/sheets.css',
  'css/themes.css',
  'js/app.js',
  'js/backup-view.js',
  'js/backup.js',
  'js/chapters-view.js',
  'js/chapters.js',
  'js/epub.js',
  'js/flow-wave.js',
  'js/google-voices.js',
  'js/html-text.js',
  'js/importers.js',
  'js/library-view.js',
  'js/natural-voices.js',
  'js/natural-worker.js',
  'js/outline.js',
  'js/player.js',
  'js/reader-view.js',
  'js/settings-view.js',
  'js/silent-track.js',
  'js/sleep-timer.js',
  'js/sleep-view.js',
  'js/speech-audio.js',
  'js/speech-system.js',
  'js/storage.js',
  'js/text-view.js',
  'js/text.js',
  'js/themes.js',
  'js/ui.js',
  'js/updates.js',
  'js/version.js',
  'js/voices.js',
  'js/wake-lock.js',
  'js/wav.js',
  'js/wave.js',
  'fonts/literata.woff2',
  'fonts/schibsted-grotesk.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'vendor/jszip.min.js',
  'vendor/mammoth.browser.min.js',
  'vendor/ort.wasm.min.js',
  'vendor/pdf.min.js',
  'vendor/pdf.worker.min.js',
  'vendor/piper_phonemize.js',
];

const CACHE = `lector-${VERSION}`;

self.addEventListener('install', (event) => {
  const requests = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
  self.skipWaiting(); // la versión nueva se usa en cuanto se recarga o se reabre la app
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
