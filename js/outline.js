// La silueta de un texto: una barra por frase, más alta cuanto más larga es.
// Los textos cortos usan palabras en vez de frases, para que haya onda que ver.
// Si no caben todas, cada barra resume un tramo igual de largo.
// Lógica pura, sin DOM.

const SENTENCE = /[^.!?…\n]+[.!?…\n]*/g; // corte aproximado, pero rápido con libros enteros
const WORD = /\S+/g;
const FEW_SENTENCES = 20;
const LOWEST = 0.18;

/** @returns {{ start: number, height: number }[]} `start` es la posición en el texto y `height` va de 0 a 1 */
export function createOutline(text, maxBars) {
  let pieces = split(text, SENTENCE);
  if (pieces.length < FEW_SENTENCES) pieces = split(text, WORD);
  return scaleHeights(pieces.length > maxBars ? summarize(pieces, text.length, maxBars) : pieces);
}

function split(text, pattern) {
  return [...text.matchAll(pattern)]
    .filter(([piece]) => /[\p{L}\p{N}]/u.test(piece))
    .map(({ 0: piece, index }) => ({ start: index, size: piece.trim().length }));
}

function summarize(pieces, length, count) {
  const stretch = length / count;
  let next = 0;
  let last = pieces[0].size;
  return Array.from({ length: count }, (_, bar) => {
    const first = next;
    let total = 0;
    while (next < pieces.length && pieces[next].start < (bar + 1) * stretch) total += pieces[next++].size;
    if (next > first) last = total / (next - first); // un tramo sin nada nuevo repite la altura
    return { start: Math.round(bar * stretch), size: last };
  });
}

function scaleHeights(bars) {
  const sizes = bars.map(({ size }) => size);
  const smallest = Math.min(...sizes);
  const range = Math.max(...sizes) - smallest;
  return bars.map(({ start, size }) => ({
    start,
    height: range ? LOWEST + (1 - LOWEST) * ((size - smallest) / range) : 0.6,
  }));
}

/** Barra que contiene esa posición del texto. */
export function barAt(bars, position) {
  return Math.max(0, bars.findLastIndex(({ start }) => start <= position));
}

/** De un punto de la onda (0 = principio, 1 = final) a una posición del texto. */
export function positionAt(bars, point, length) {
  if (!bars.length) return 0;
  const place = Math.min(Math.max(point, 0), 1) * bars.length;
  const bar = Math.min(Math.floor(place), bars.length - 1);
  const end = bars[bar + 1]?.start ?? length;
  return Math.min(length - 1, Math.floor(bars[bar].start + (place - bar) * (end - bars[bar].start)));
}
