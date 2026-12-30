// Capítulos de un texto: { title, level, start }, donde `start` es la posición
// en el texto y `level` la profundidad en el índice (0 = capítulo principal).
// Lógica pura, sin DOM.

// Al importar, cada capítulo se señala dentro del texto con una marca hecha con
// caracteres de uso privado. Así su posición sobrevive a la limpieza de espacios.
const OPEN = '\uE000';
const CLOSE = '\uE001';
const MARKER = /\uE000(\d+)\|([^\uE000\uE001]*)\uE001/g;

export const chapterMarker = (level, title) => `${OPEN}${level}|${title}${CLOSE}`;

export const removeMarkerCharacters = (text) => text.replace(/[\uE000\uE001]/g, '');

/** Quita las marcas del texto y devuelve los capítulos con su posición. */
export function extractChapters(markedText) {
  const chapters = [];
  let text = '';
  let copied = 0;
  for (const match of markedText.matchAll(MARKER)) {
    text += markedText.slice(copied, match.index);
    copied = match.index + match[0].length;
    chapters.push({ title: match[2].trim(), level: Number(match[1]), start: text.length });
  }
  return { text: text + markedText.slice(copied), chapters };
}

/** Recoloca los capítulos después de editar el texto. */
export function shiftChapters(chapters, oldText, newText) {
  const shortest = Math.min(oldText.length, newText.length);
  let same = 0; // caracteres iguales al principio
  while (same < shortest && oldText[same] === newText[same]) same++;
  let sameEnd = 0; // caracteres iguales al final
  while (sameEnd < shortest - same && oldText.at(-1 - sameEnd) === newText.at(-1 - sameEnd)) sameEnd++;

  const changeEnd = oldText.length - sameEnd;
  const difference = newText.length - oldText.length;
  return chapters.map((chapter) => {
    if (chapter.start >= changeEnd) return { ...chapter, start: chapter.start + difference };
    return { ...chapter, start: Math.min(chapter.start, same) };
  });
}

/** Número del capítulo que contiene esa posición; -1 si está antes del primero. */
export function chapterAt(chapters, position) {
  return chapters.findLastIndex((chapter) => chapter.start <= position);
}
