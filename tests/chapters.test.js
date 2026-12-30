import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterAt, chapterMarker, extractChapters, shiftChapters } from '../js/chapters.js';

const chaptersOf = (text, ...titles) =>
  titles.map((title) => ({ title, level: 0, start: text.indexOf(title) }));

test('extrae las marcas y calcula las posiciones', () => {
  const marked = `Prólogo\n${chapterMarker(0, 'Uno')}Uno\nhola\n${chapterMarker(1, 'Dos')}Dos`;
  const { text, chapters } = extractChapters(marked);
  assert.equal(text, 'Prólogo\nUno\nhola\nDos');
  assert.deepEqual(chapters, [
    { title: 'Uno', level: 0, start: 8 },
    { title: 'Dos', level: 1, start: 17 },
  ]);
  assert.deepEqual(extractChapters('sin marcas'), { text: 'sin marcas', chapters: [] });
});

test('recoloca los capítulos al editar', () => {
  const before = 'Uno aaa Dos bbb Tres';
  const chapters = chaptersOf(before, 'Uno', 'Dos', 'Tres');
  for (const after of ['Uno aaaXXXX Dos bbb Tres', 'Uno a Dos bbb Tres', 'Uno aaa Dos bbb Tres fin', before]) {
    assert.deepEqual(shiftChapters(chapters, before, after), chaptersOf(after, 'Uno', 'Dos', 'Tres'));
  }
  assert.ok(shiftChapters(chapters, before, '').every((chapter) => chapter.start === 0));
});

test('encuentra el capítulo actual', () => {
  const chapters = [{ start: 5 }, { start: 10 }];
  assert.equal(chapterAt(chapters, 0), -1);
  assert.equal(chapterAt(chapters, 9), 0);
  assert.equal(chapterAt(chapters, 99), 1);
});
