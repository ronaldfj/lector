// Pantalla "Mis textos": lista de textos con su progreso.

import { $, el, showToast } from './ui.js';
import { deleteDoc, listDocs, prefs, putDoc, savePrefs } from './storage.js';
import { percentRead, timeLeft } from './text.js';

const TRASH_ICON =
  '<svg viewBox="0 0 24 24"><path class="stroke" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';

/** @param onOpen (id) => abrir ese texto */
export async function renderLibrary(onOpen) {
  let docs = [];
  try {
    docs = await listDocs();
  } catch (error) {
    console.error(error);
    showToast('No se pudieron leer los textos guardados.');
  }
  const refresh = () => renderLibrary(onOpen);
  $('docList').replaceChildren(...docs.map((doc) => createRow(doc, onOpen, refresh)));
  $('emptyLibrary').hidden = docs.length > 0;
}

function createRow(doc, onOpen, refresh) {
  const open = el(
    'button',
    { className: 'doc-open', onclick: () => onOpen(doc.id) },
    el('span', { className: 'doc-title' }, doc.title || 'Sin título'),
    el('span', { className: 'doc-status' }, describeProgress(doc)),
  );
  const remove = el('button', {
    className: 'icon-button doc-delete',
    innerHTML: TRASH_ICON,
    onclick: () => removeDoc(doc, refresh),
  });
  remove.setAttribute('aria-label', `Eliminar ${doc.title}`);
  return el('li', {}, open, remove);
}

function describeProgress(doc) {
  const position = prefs.positions[doc.id] ?? 0;
  const remaining = timeLeft(doc.text.length - position, prefs.rate);
  if (position >= doc.text.length) return 'Terminado';
  if (position === 0) return `Sin empezar · ${remaining}`;
  return `${percentRead(position, doc.text.length)} % · quedan ${remaining}`;
}

/** Borra al momento, pero permite deshacerlo. */
async function removeDoc(doc, refresh) {
  const position = prefs.positions[doc.id];
  try {
    await deleteDoc(doc.id);
  } catch {
    showToast('No se pudo eliminar el texto.');
    return;
  }
  delete prefs.positions[doc.id];
  savePrefs();
  await refresh();

  const undo = async () => {
    try {
      await putDoc(doc);
    } catch {
      showToast('No se pudo recuperar el texto.');
      return;
    }
    if (position !== undefined) prefs.positions[doc.id] = position;
    savePrefs();
    await refresh();
  };
  showToast('Texto eliminado', { action: { label: 'Deshacer', run: undo } });
}
