// Copia de seguridad: todos los textos, su progreso y el contador de Google en
// un archivo. La clave de Google nunca se incluye.

import { listDocs, prefs, putDoc, requestPersistence, savePrefs } from './storage.js';
import { restoreUsage } from './google-voices.js';

const APP = 'lector';
const FORMAT = 1;

/** Archivo con todos los textos, o null si no hay ninguno. */
export async function createBackup() {
  const docs = await listDocs();
  if (!docs.length) return null;
  const now = new Date();
  const content = {
    app: APP,
    format: FORMAT,
    createdAt: now.toISOString(),
    googleUsage: prefs.googleUsage,
    docs: docs.map((doc) => ({ ...doc, position: prefs.positions[doc.id] ?? 0 })),
  };
  // Fecha local en formato AAAA-MM-DD.
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
  return new File([JSON.stringify(content)], `lector-copia-${date}.json`, { type: 'application/json' });
}

/**
 * Añade los textos de la copia que falten y recupera el contador de Google.
 * Los textos que ya están no se tocan.
 * @returns {{ added: number, skipped: number }}
 */
export async function restoreBackup(file) {
  const { docs, googleUsage } = parseBackup(await file.text());
  const existing = new Set((await listDocs()).map((doc) => doc.id));
  const missing = docs.filter(({ id }) => !existing.has(id));
  for (const { position, ...doc } of missing) {
    await putDoc(doc);
    prefs.positions[doc.id] = position;
  }
  savePrefs();
  restoreUsage(googleUsage);
  requestPersistence();
  return { added: missing.length, skipped: docs.length - missing.length };
}

/** Lee la copia y se queda solo con datos válidos. Falla si no es una copia. */
export function parseBackup(json) {
  const content = JSON.parse(json);
  if (content?.app !== APP || content.format !== FORMAT || !Array.isArray(content.docs)) {
    throw new Error('No es una copia de Lector');
  }
  return { docs: content.docs.filter(isValidDoc).map(toDoc), googleUsage: toUsage(content.googleUsage) };
}

function toDoc(doc) {
  return {
    id: doc.id,
    title: String(doc.title ?? ''),
    text: doc.text,
    chapters: Array.isArray(doc.chapters) ? doc.chapters.filter(isValidChapter) : [],
    updatedAt: Number(doc.updatedAt) || 0,
    position: Number(doc.position) || 0,
  };
}

/** Las copias anteriores a la versión 2.1 no llevan contador. */
function toUsage(usage) {
  return { month: String(usage?.month ?? ''), characters: Math.max(0, Math.floor(Number(usage?.characters)) || 0) };
}

const isValidDoc = (doc) =>
  typeof doc?.id === 'string' &&
  /^[a-z0-9]+$/.test(doc.id) &&
  typeof doc.text === 'string' &&
  doc.text.trim() !== '';

const isValidChapter = (chapter) =>
  typeof chapter?.title === 'string' && Number.isInteger(chapter.start) && Number.isInteger(chapter.level);
