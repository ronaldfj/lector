// Pantalla "Mis textos": lista de textos con su progreso.

import { $, el, showToast } from './ui.js';
import { deleteDoc, listDocs, prefs, putDoc, savePrefs } from './storage.js';
import { percentRead, timeLeft } from './text.js';
import { createWave } from './wave.js';

const MAX_BARS = 56;
const PLAY_ICON = '<svg viewBox="0 0 24 24"><path d="M7 4v16l14-8z"/></svg>';
const TRASH_ICON =
  '<svg viewBox="0 0 24 24"><path class="stroke" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';

/**
 * @param actions.onOpen (id) => abrir ese texto
 * @param actions.onPlay (texto) => abrirlo y reproducirlo
 */
export async function renderLibrary(actions) {
  let docs = [];
  try {
    docs = await listDocs();
  } catch (error) {
    console.error(error);
    showToast('No se pudieron leer los textos guardados.');
  }
  const refresh = () => renderLibrary(actions);
  // El último que se abrió va primero y destacado.
  const featured = docs.find((doc) => doc.id === prefs.recentDocId) ?? docs[0];
  const others = docs.filter((doc) => doc !== featured);
  const rows = others.map((doc) => createRow(doc, actions, refresh));
  if (featured) rows.unshift(createFeatured(featured, actions, refresh));
  $('docList').replaceChildren(...rows);
  $('emptyLibrary').hidden = docs.length > 0;
}

function createFeatured(doc, actions, refresh) {
  const row = createRow(doc, actions, refresh);
  row.className = 'featured';
  const play = el('button', { className: 'doc-play', innerHTML: PLAY_ICON, onclick: () => actions.onPlay(doc) });
  play.append(playLabel(doc));
  row.append(play);
  return row;
}

function playLabel(doc) {
  const position = prefs.positions[doc.id] ?? 0;
  if (position >= doc.text.length) return 'Escuchar otra vez';
  return position ? 'Seguir escuchando' : 'Escuchar';
}

function createRow(doc, { onOpen }, refresh) {
  const wave = createWave(doc.text, MAX_BARS);
  const position = prefs.positions[doc.id] ?? 0;
  if (position >= doc.text.length) wave.showAll('done');
  else if (position) wave.showPosition(position);
  const open = el(
    'button',
    { className: 'doc-open', onclick: () => onOpen(doc.id) },
    el('span', { className: 'doc-title' }, doc.title || 'Sin título'),
    wave.element,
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
