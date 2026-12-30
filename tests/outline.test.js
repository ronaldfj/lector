import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barAt, createOutline, positionAt } from '../js/outline.js';

const SHORT = 'Una palabra larguísima. ***\nFin.';
const MEDIUM = 'Una frase corta. Otra frase bastante más larga que la primera. ***\n'.repeat(12);

test('una barra por frase, más alta cuanto más larga', () => {
  const bars = createOutline(MEDIUM, 60);
  assert.equal(bars.length, 24);
  assert.equal(bars[1].height, 1);
  assert.ok(bars[0].height < bars[1].height);
});

test('en un texto corto, una barra por palabra', () => {
  const bars = createOutline(SHORT, 60);
  assert.deepEqual(bars.map(({ start }) => start), [0, 4, 12, 28]);
});

test('un libro se resume en el máximo de barras', () => {
  const book = 'Una frase. Otra algo más larga, con comas y todo. '.repeat(5000);
  const bars = createOutline(book, 60);
  assert.equal(bars.length, 60);
  assert.ok(bars.every(({ height }) => height >= 0 && height <= 1));
  assert.equal(barAt(bars, book.length / 2), 30);
});

test('soporta textos vacíos y una sola frase enorme', () => {
  assert.deepEqual(createOutline('', 60), []);
  assert.equal(positionAt([], 0.5, 0), 0);
  assert.equal(createOutline('palabra '.repeat(9000), 60).length, 60);
});

test('tocar una barra lleva a su sitio', () => {
  const bars = createOutline(SHORT, 60);
  bars.forEach((_, bar) => {
    const position = positionAt(bars, (bar + 0.5) / bars.length, SHORT.length);
    assert.equal(barAt(bars, position), bar);
  });
  assert.equal(positionAt(bars, 0, SHORT.length), 0);
  assert.equal(positionAt(bars, 1, SHORT.length), SHORT.length - 1);
});
