// Panel "Capítulos" de la pantalla de lectura.

import { $, bindSheet, el } from './ui.js';
import { chapterAt } from './chapters.js';
import { prefs } from './storage.js';
import { timeLeft } from './text.js';
import { createWave } from './wave.js';

const MAX_BARS = 36; // las del capítulo más largo

/** @param reader ReaderView donde se salta al capítulo */
export function setupChapters(reader) {
  bindSheet($('chapters'), $('closeChapters'));
  $('openChapters').onclick = () => {
    renderChapters(reader);
    $('chapters').showModal();
    $('chapterList').querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  };
}

function renderChapters(reader) {
  const current = chapterAt(reader.chapters, reader.position);
  const lengths = reader.chapters.map(({ start }, index) => {
    const end = reader.chapters[index + 1]?.start ?? reader.text.length;
    return end - start;
  });
  const longest = Math.max(...lengths);
  $('chapterList').replaceChildren(
    ...reader.chapters.map((chapter, index) => {
      const size = lengths[index] / longest; // el ancho de la onda indica cuánto dura
      const text = reader.text.slice(chapter.start, chapter.start + lengths[index]);
      const wave = createWave(text, Math.max(3, Math.round(size * MAX_BARS)));
      wave.element.style.width = `${Math.max(6, size * 100)}%`;
      if (index === current) wave.showPosition(reader.position - chapter.start);
      const duration = el('small', {}, timeLeft(lengths[index], prefs.rate));
      const button = el(
        'button',
        { className: 'chapter' },
        el('span', { className: 'chapter-title' }, chapter.title),
        el('span', { className: 'chapter-length' }, el('span', { className: 'chapter-wave' }, wave.element), duration),
      );
      button.style.setProperty('--level', Math.min(chapter.level, 3));
      if (index === current) button.setAttribute('aria-current', 'true');
      button.onclick = () => {
        $('chapters').close();
        reader.goToPosition(chapter.start);
      };
      return el('li', {}, button);
    }),
  );
}
