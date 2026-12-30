// Panel "Capítulos" de la pantalla de lectura.

import { $, bindSheet, el } from './ui.js';
import { chapterAt } from './chapters.js';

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
  $('chapterList').replaceChildren(
    ...reader.chapters.map((chapter, index) => {
      const button = el('button', { className: 'sheet-option' }, chapter.title);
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
