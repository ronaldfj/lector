// Voces naturales Piper: gratuitas, se descargan una vez y funcionan sin conexión.
// El audio se genera en el propio dispositivo, en un hilo aparte (natural-worker.js).

import { prefs, savePrefs } from './storage.js';
import { encodeWav } from './wav.js';

const CACHE = 'voces-naturales-1'; // sw.js solo borra las cachés que empiezan por "lector-"

// Versión fija del repositorio de voces, para que no cambien sin avisar.
const MODELS =
  'https://huggingface.co/rhasspy/piper-voices/resolve/b35e8d70c72a6e090b48d2886a80bce91d8a9593';

const ENGINE_FILES = ['ort-wasm-simd.wasm', 'piper_phonemize.wasm', 'piper_phonemize.data'].map(
  (name) => new URL(`../vendor/piper/${name}`, import.meta.url).href,
);
const ENGINE_BYTES = 29_307_502;

const createVoice = (id, name, lang, path, bytes) => ({
  engine: 'natural',
  id,
  name,
  lang,
  bytes,
  localService: true, // como en las voces del sistema: no envía el texto a nadie
  voiceURI: `natural:${id}`,
  modelUrl: `${MODELS}/${path}/${id}.onnx`,
});

export const NATURAL_VOICES = [
  createVoice('es_ES-davefx-medium', 'Natural de España', 'es-ES', 'es/es_ES/davefx/medium', 63_221_984),
  createVoice('es_MX-claude-high', 'Natural de México', 'es-MX', 'es/es_MX/claude/high', 63_122_309),
];

// --- Descarga ---

export const isDownloaded = (voice) => prefs.naturalVoices.includes(voice.id);

/** Megas que faltan por descargar: el motor solo se baja con la primera voz. */
export function downloadSize(voice) {
  const bytes = voice.bytes + (prefs.naturalVoices.length ? 0 : ENGINE_BYTES);
  return Math.round(bytes / 1e6);
}

/** @param onProgress (porcentaje) */
export async function downloadVoice(voice, onProgress) {
  const cache = await caches.open(CACHE);
  const total = voice.bytes + ENGINE_BYTES;
  let received = 0;
  for (const url of [...ENGINE_FILES, configUrl(voice), voice.modelUrl]) {
    const saved = await cache.match(url);
    if (saved) {
      received += (await saved.blob()).size;
      continue;
    }
    const blob = await fetchWithProgress(url, (bytes) => {
      received += bytes;
      onProgress(Math.min(99, Math.floor((100 * received) / total)));
    });
    await cache.put(url, new Response(blob));
  }
  prefs.naturalVoices.push(voice.id);
  savePrefs();
}

export async function deleteVoice(voice) {
  forgetVoice(voice);
  stopWorker();
  const cache = await caches.open(CACHE);
  await cache.delete(voice.modelUrl);
  await cache.delete(configUrl(voice));
  if (!prefs.naturalVoices.length) await caches.delete(CACHE); // también el motor
}

function forgetVoice(voice) {
  prefs.naturalVoices = prefs.naturalVoices.filter((id) => id !== voice.id);
  savePrefs();
}

const configUrl = (voice) => `${voice.modelUrl}.json`;

async function fetchWithProgress(url, onBytes) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const reader = response.body.getReader();
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.length);
  }
  return new Blob(chunks, { type: response.headers.get('content-type') ?? '' });
}

// --- Generación de audio, una frase cada vez ---

let worker = null;
let queue = [];
let running = null;

/** Audio de una frase. `nextTexts` permite preparar la pronunciación por lotes. */
export function synthesize(voice, text, nextTexts = []) {
  return new Promise((resolve, reject) => {
    queue.push({ voice, text, nextTexts, resolve, reject });
    runNext();
  });
}

/** Vacía la cola y devuelve lo que ya no se generará. */
export function cancelPending() {
  const cancelled = queue;
  queue = [];
  cancelled.forEach((task) => task.reject(new Error('Cancelado')));
  return cancelled;
}

function runNext() {
  if (running || !queue.length) return;
  running = queue.shift();
  const { voice, text, nextTexts } = running;
  worker ??= startWorker();
  worker.postMessage({
    text,
    nextTexts,
    cacheName: CACHE,
    engineFiles: ENGINE_FILES,
    modelUrl: voice.modelUrl,
    configUrl: configUrl(voice),
  });
}

function startWorker() {
  // No es un módulo: las librerías de vendor/ se cargan con importScripts.
  const newWorker = new Worker(new URL('natural-worker.js', import.meta.url));
  newWorker.onmessage = ({ data }) => {
    const task = running;
    running = null;
    if (data.error) {
      if (data.missing) forgetVoice(task.voice); // el sistema borró los archivos
      task.reject(Object.assign(new Error(data.error), { missing: data.missing }));
    } else {
      task.resolve(encodeWav(data.samples, data.sampleRate));
    }
    runNext();
  };
  newWorker.onerror = (event) => {
    stopWorker(event.message);
    runNext();
  };
  return newWorker;
}

function stopWorker(reason = 'Voz detenida') {
  worker?.terminate();
  worker = null;
  running?.reject(new Error(reason));
  running = null;
}
