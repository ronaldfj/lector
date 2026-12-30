// Todo lo que se guarda en el dispositivo:
// - preferencias y posiciones de lectura en localStorage
// - textos en IndexedDB (admite libros completos)

const PREFS_KEY = 'lector';

const DEFAULT_PREFS = {
  rate: 1,
  fontSize: 21,
  voiceByLang: {}, // { es: voiceURI, en: voiceURI }
  hiddenVoices: [], // voiceURI de las voces que no se quieren ver
  positions: {}, // { idDelTexto: posición en caracteres }
  googleKey: null, // clave de Google Cloud del usuario
  googleVoices: [], // voces disponibles con esa clave
  googleUsage: { month: '', characters: 0 }, // gastados este mes
  naturalVoices: [], // id de los modelos de voz descargados
  lastDocId: null, // texto que se reabre al iniciar
  recentDocId: null, // último texto abierto: el destacado en la biblioteca
  palette: 'salvia', // colores: ver themes.js
  mode: 'auto', // 'auto', 'light' o 'dark'
};

/** Lee solo las preferencias conocidas: descarta las de versiones anteriores. */
function readPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
    return Object.fromEntries(Object.entries(saved).filter(([key]) => key in DEFAULT_PREFS));
  } catch {
    return {};
  }
}

export const prefs = { ...structuredClone(DEFAULT_PREFS), ...readPrefs() };

export function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Sin espacio o en modo privado: la app sigue funcionando sin recordar.
  }
}

let database;

function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('lector', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('docs', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = undefined; // Permite reintentar en la siguiente operación.
    throw error;
  });
  return database;
}

async function run(mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('docs', mode);
    const request = action(transaction.objectStore('docs'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

export const getDoc = (id) => run('readonly', (store) => store.get(id));
export const putDoc = (doc) => run('readwrite', (store) => store.put(doc));
export const deleteDoc = (id) => run('readwrite', (store) => store.delete(id));

/** Textos guardados, del más reciente al más antiguo. */
export async function listDocs() {
  const docs = await run('readonly', (store) => store.getAll());
  return docs.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function createDoc(title, text, chapters = []) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return { id, title, text, chapters, updatedAt: Date.now() };
}

/** Pide al navegador que no borre los textos para liberar espacio. */
export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => {});
}
