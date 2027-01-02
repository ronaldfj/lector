import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeText, detectLanguage, formatRate, normalizeText, parseText, percentRead, sentenceAt, timeLeft,
  titleFrom,
} from '../js/text.js';

test('detecta el idioma', () => {
  assert.equal(detectLanguage('El perro de la casa es muy grande y come por la noche'), 'es');
  assert.equal(detectLanguage('The dog is in the house and it was on the table'), 'en');
  assert.equal(detectLanguage(''), 'es');
});

test('divide en frases y conserva sus posiciones', () => {
  const text = 'Hola, mundo. ¿Qué tal?\n\n***\nOtro párrafo.';
  const { paragraphs, sentences } = parseText(text, 'es');
  assert.deepEqual(sentences.map((s) => s.text.trim()), ['Hola, mundo.', '¿Qué tal?', 'Otro párrafo.']);
  assert.equal(paragraphs.length, 3);
  for (const s of sentences) assert.equal(text.slice(s.start, s.start + s.text.length), s.text);
});

test('corta las frases muy largas sin perder texto', () => {
  for (const text of ['palabra '.repeat(200), 'x'.repeat(1000)]) {
    const { sentences } = parseText(text, 'es');
    assert.ok(sentences.every((s) => s.text.length <= 260));
    assert.equal(sentences.map((s) => s.text).join(''), text);
  }
});

test('encuentra la frase de una posición', () => {
  const { sentences } = parseText('Uno. Dos. Tres.', 'es');
  assert.equal(sentenceAt(sentences, 0), 0);
  assert.equal(sentenceAt(sentences, sentences[1].start), 1);
  assert.equal(sentenceAt(sentences, 999), 0); // terminado: vuelve a empezar
  assert.equal(sentenceAt([], 0), 0);
});

test('limpia el texto importado', () => {
  assert.equal(normalizeText('  a\u00a0 b \r\n c\n\n\n\nd '), 'a b\nc\n\nd');
});

test('crea títulos cortos', () => {
  assert.equal(titleFrom('\nHola\nresto'), 'Hola');
  assert.equal(titleFrom('a'.repeat(100)).length, 60);
  assert.equal(titleFrom('  '), 'Sin título');
});

test('formatea progreso, tiempo y velocidad', () => {
  assert.equal(percentRead(50, 200), 25);
  assert.equal(percentRead(0, 0), 0);
  assert.equal(timeLeft(100, 1), 'menos de 1 min');
  assert.equal(timeLeft(14.5 * 60 * 10, 2), '~5 min');
  assert.equal(timeLeft(14.5 * 60 * 119.8, 1), '~2 h 0 min');
  assert.equal(formatRate(1.2), '1,2×');
});

test('reconoce la codificación de un archivo de texto', () => {
  const decode = (...bytes) => decodeText(Uint8Array.from(bytes.flatMap((part) => [...Buffer.from(part)])).buffer);
  assert.equal(decode('Año “nuevo”'), 'Año “nuevo”');
  assert.equal(decode([0xef, 0xbb, 0xbf], 'Año'), 'Año');
  assert.equal(decode([0x93], 'A', [0xf1], 'o', [0x94]), '“Año”'); // Windows-1252
  assert.equal(decode([0xff, 0xfe], Buffer.from('Año', 'utf16le')), 'Año');
  assert.equal(decode([0xfe, 0xff], Buffer.from('Año', 'utf16le').swap16()), 'Año');
  assert.equal(decode('áéí', [0xff]), 'áéí\ufffd'); // UTF-8 con un byte dañado
  assert.equal(decode(), '');
});
