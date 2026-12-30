// Pinta el texto, resalta lo que suena y desplaza la página para seguirlo.

import { $, el } from './ui.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export class TextView {
  #elements = []; // elemento de cada frase
  #current = null;
  #following = true; // false cuando el usuario se desplaza por su cuenta

  /** @param onTapSentence (número de frase) */
  constructor(onTapSentence) {
    $('text').addEventListener('click', (event) => {
      const sentence = event.target.closest('.sentence');
      const isSelecting = String(getSelection()) !== '';
      if (sentence && !isSelecting) onTapSentence(Number(sentence.dataset.index));
    });

    const scroller = $('readerContent');
    const stopFollowing = () => (this.#following = false);
    scroller.addEventListener('touchmove', stopFollowing, { passive: true });
    scroller.addEventListener('wheel', stopFollowing, { passive: true });
    scroller.addEventListener('scroll', () => this.#updateFollowButton(), { passive: true });
    $('followAgain').addEventListener('click', () => this.follow());
  }

  render(paragraphs, lang) {
    this.#elements = [];
    this.#current = null;
    $('text').lang = lang;
    $('text').replaceChildren(
      ...paragraphs.map((pieces) => el('p', {}, ...pieces.map((piece) => this.#renderPiece(piece)))),
    );
  }

  #renderPiece({ text, index }) {
    if (index === null) return text;
    const element = el('span', { className: 'sentence' }, text);
    element.dataset.index = index;
    this.#elements[index] = element;
    return element;
  }

  highlight(index) {
    this.#current?.classList.remove('current');
    this.clearWord();
    this.#current = this.#elements[index] ?? null;
    this.#current?.classList.add('current');
    if (this.#following && !this.#isComfortablyVisible()) this.#scrollToCurrent('smooth');
    this.#updateFollowButton();
  }

  highlightWord(start, length) {
    const node = this.#current?.firstChild;
    if (!node || !CSS.highlights) return;
    const range = new Range();
    range.setStart(node, Math.min(start, node.length));
    range.setEnd(node, Math.min(start + length, node.length));
    CSS.highlights.set('word', new Highlight(range));
  }

  clearWord() {
    CSS.highlights?.delete('word');
  }

  /** Vuelve a la frase actual y la sigue mientras avanza. */
  follow(behavior = 'smooth') {
    this.#following = true;
    if (!this.#isComfortablyVisible()) this.#scrollToCurrent(behavior);
    this.#updateFollowButton();
  }

  #scrollToCurrent(behavior) {
    this.#current?.scrollIntoView({
      block: 'center',
      behavior: reducedMotion.matches ? 'instant' : behavior,
    });
  }

  /** Posición de la frase respecto a la zona visible. */
  #bounds() {
    const area = $('readerContent').getBoundingClientRect();
    const sentence = this.#current.getBoundingClientRect();
    return { area, sentence };
  }

  #isComfortablyVisible() {
    if (!this.#current) return true;
    const { area, sentence } = this.#bounds();
    return sentence.top > area.top + 20 && sentence.bottom < area.bottom - area.height * 0.2;
  }

  #isOnScreen() {
    if (!this.#current) return true;
    const { area, sentence } = this.#bounds();
    return sentence.bottom > area.top && sentence.top < area.bottom;
  }

  #updateFollowButton() {
    $('followAgain').hidden = this.#following || this.#isOnScreen();
  }
}
