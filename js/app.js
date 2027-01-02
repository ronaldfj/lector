// Punto de entrada: navegación entre pantallas y formas de añadir textos.
//
// La dirección decide la pantalla: "#id" abre ese texto y sin "#" se ve la
// biblioteca. Así el gesto de volver del iPhone funciona solo.

import { $, hideToast, showToast } from './ui.js';
import { createDoc, getDoc, prefs, putDoc, requestPersistence, savePrefs } from './storage.js';
import { normalizeText, titleFrom } from './text.js';
import { ImportError, importFile } from './importers.js';
import { setupBackup } from './backup-view.js';
import { setupChapters } from './chapters-view.js';
import { renderLibrary } from './library-view.js';
import { deleteRetiredVoices } from './natural-voices.js';
import { ReaderView } from './reader-view.js';
import { SettingsView } from './settings-view.js';
import { setupSleepTimer } from './sleep-view.js';
import { applyTheme } from './themes.js';
import { keepScreenOn } from './wake-lock.js';

const SAMPLE_TEXT = `Este es un texto de ejemplo. Toca el botón grande y empezaré a leerlo.

Mientras leo, la frase actual se resalta y la página avanza sola. Si quieres saltar a otra parte, toca cualquier frase y sigo desde ese punto.

Para escuchar algo tuyo, vuelve a Mis textos y pega un texto o abre un PDF, un Word o un EPUB. Siempre recordaré dónde te quedaste.`;

const reader = new ReaderView({ onSentence: () => sleepTimer.check() });
const sleepTimer = setupSleepTimer(reader, stopReading);
const settings = new SettingsView(reader);
setupChapters(reader);
setupBackup(() => showLibrary());
deleteRetiredVoices().catch(console.error);

/** Detiene la lectura y dice si estaba sonando. */
function stopReading() {
  const wasPlaying = reader.player.playing;
  reader.player.pause();
  return wasPlaying;
}

// --- Navegación ---

let newDoc = null; // texto recién creado que aún no se ha guardado
let navigation = 0;

const openDoc = (id) => (location.hash = id);
const openLibrary = () => (location.hash = '');
const showLibrary = () => renderLibrary({ onOpen: openDoc, onPlay: openAndPlay });

async function showScreen() {
  const current = ++navigation;
  leaveScreen();
  const id = location.hash.slice(1);
  const isNew = Boolean(id) && newDoc?.id === id;
  const doc = isNew ? newDoc : id && (await getDoc(id).catch(() => null));
  if (current !== navigation) return; // se cambió de pantalla mientras cargaba
  newDoc = null;

  revealScreen(doc);
  if (doc) reader.open(doc, { editing: isNew });
  else await showLibrary();
}

function leaveScreen() {
  reader.close();
  sleepTimer.cancel();
  document.querySelectorAll('dialog').forEach((dialog) => dialog.close());
}

function revealScreen(doc) {
  prefs.lastDocId = doc ? doc.id : null;
  if (doc) prefs.recentDocId = doc.id;
  savePrefs();
  $('library').hidden = Boolean(doc);
  $('reader').hidden = !doc;
}

/** Abre y reproduce sin esperas: iOS solo deja sonar dentro del propio toque. */
function openAndPlay(doc) {
  navigation++; // cancela cualquier cambio de pantalla a medias
  leaveScreen();
  history.pushState(null, '', `#${doc.id}`);
  revealScreen(doc);
  reader.open(doc);
  reader.togglePlay();
}

// --- Añadir textos ---

async function addDoc(title, text, chapters) {
  const doc = createDoc(title, text, chapters);
  try {
    await putDoc(doc);
  } catch {
    showToast('No se pudo guardar. Puede que falte espacio en el dispositivo.');
    return;
  }
  requestPersistence();
  openDoc(doc.id);
}

function writeText() {
  newDoc = createDoc('', '');
  openDoc(newDoc.id);
}

async function pasteText() {
  let clipboard;
  try {
    clipboard = await navigator.clipboard.readText();
  } catch {
    // Sin permiso para leer el portapapeles: se pega a mano en el editor.
    writeText();
    showToast('Mantén el dedo sobre la pantalla y elige Pegar.');
    return;
  }
  const text = normalizeText(clipboard);
  if (text) await addDoc(titleFrom(text), text);
  else showToast('No hay texto copiado. Copia algo primero y vuelve aquí.');
}

async function openFile(file) {
  if (!file) return;
  showToast(`Abriendo ${file.name}…`, { duration: 0 });
  try {
    const { title, text, chapters } = await importFile(file, (message) => showToast(message, { duration: 0 }));
    hideToast();
    await addDoc(title, text, chapters);
  } catch (error) {
    if (!(error instanceof ImportError)) console.error(error);
    showToast(error instanceof ImportError ? error.message : 'No se pudo abrir el archivo.');
  }
}

// --- Eventos ---

$('back').onclick = openLibrary;
$('pasteText').onclick = pasteText;
$('writeText').onclick = writeText;
$('openSample').onclick = () => addDoc('Texto de ejemplo', SAMPLE_TEXT);
$('openFile').onclick = () => $('filePicker').click();
$('filePicker').onchange = (event) => {
  openFile(event.target.files[0]);
  event.target.value = ''; // permite volver a elegir el mismo archivo
};

addEventListener('hashchange', showScreen);
addEventListener('pagehide', () => reader.flush());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    reader.flush();
  } else if (reader.player.playing) {
    keepScreenOn(true); // iOS libera el bloqueo al salir de la app
    reader.player.recover();
  }
});

// Las voces pueden llegar tarde: se actualiza la lista si está a la vista.
window.speechSynthesis?.addEventListener?.('voiceschanged', () => {
  if ($('settings').open) settings.render();
});

// Controles del sistema: pantalla bloqueada, auriculares y Centro de control.
navigator.mediaSession?.setActionHandler('play', () => reader.player.play());
navigator.mediaSession?.setActionHandler('pause', () => reader.player.pause());

// Uso en ordenador: teclado y arrastrar archivos.
addEventListener('keydown', (event) => {
  const isBusy = $('reader').hidden || $('playerBar').hidden || document.querySelector('dialog[open]');
  if (isBusy || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest('input, textarea, button')) return;
  const actions = {
    ' ': () => reader.togglePlay(),
    ArrowLeft: () => $('previous').click(),
    ArrowRight: () => $('next').click(),
  };
  if (!actions[event.key]) return;
  event.preventDefault();
  actions[event.key]();
});
addEventListener('dragover', (event) => event.preventDefault());
addEventListener('drop', (event) => {
  event.preventDefault();
  openFile(event.dataTransfer.files[0]);
});

// --- Inicio ---

applyTheme();
reader.applySettings();
$('installHint').hidden = navigator.standalone !== false; // solo existe en Safari de iOS
window.speechSynthesis?.getVoices(); // inicia la carga de voces
if (!location.hash && prefs.lastDocId) openDoc(prefs.lastDocId); // retoma la última lectura
else showScreen();

// En local no se registra, para ver siempre los cambios recién hechos.
if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js').catch(console.error);
