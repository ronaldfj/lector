// Dibuja la silueta de un texto (outline.js) como una onda de barras.

import { el } from './ui.js';
import { barAt, createOutline } from './outline.js';

export class Wave {
  bars = [];

  /** @param element contenedor con la clase "wave" */
  constructor(element) {
    this.element = element;
    element.setAttribute('aria-hidden', 'true'); // el progreso ya se dice con texto
  }

  draw(text, maxBars) {
    this.bars = createOutline(text, maxBars);
    this.element.replaceChildren(
      ...this.bars.map(({ height }) => {
        const bar = el('i');
        bar.style.height = `${Math.round(height * 100)}%`;
        return bar;
      }),
    );
  }

  /** Pinta lo ya leído y la barra actual. */
  showPosition(position) {
    const current = barAt(this.bars, position);
    this.#paint((bar) => (bar === current ? 'now' : bar < current ? 'done' : ''));
  }

  showAll(state) {
    this.#paint(() => state);
  }

  /** Pinta el tramo que sonará y la barra donde se detiene. */
  showStretch(from, to) {
    const [first, last] = [barAt(this.bars, from), barAt(this.bars, to)];
    this.#paint((bar) => (bar === last ? 'now' : bar >= first && bar < last ? 'done' : ''));
  }

  #paint(stateOf) {
    [...this.element.children].forEach((bar, index) => {
      const state = stateOf(index);
      if (bar.className !== state) bar.className = state;
    });
  }
}

export function createWave(text, maxBars) {
  const wave = new Wave(el('span', { className: 'wave' }));
  wave.draw(text, maxBars);
  return wave;
}
