// Pantalla de lectura: une el texto en pantalla, el reproductor y el editor.

import { $, showToast } from './ui.js';
import { prefs, putDoc, savePrefs } from './storage.js';
import {
  detectLanguage, formatRate, parseText, percentRead, sentenceAt, timeLeft, titleFrom,
} from './text.js';
import { shiftChapters } from './chapters.js';
import { currentVoice } from './voices.js';
import { keepScreenOn } from './wake-lock.js';
import { Player } from './player.js';
import { TextView } from './text-view.js';
import { FlowWave } from './flow-wave.js';

const SAVE_DELAY = 500;

export class ReaderView {
  lang = 'es';
  #doc = null;
  #sentences = [];
  #editing = false;
  #saveTimer = null;

  /** @param onSentence () => se pasó a otra frase */
  constructor({ onSentence }) {
    this.onSentence = onSentence;
    this.wave = new FlowWave($('seekWave'));
    this.textView = new TextView((index) => this.#playFrom(index));
    this.player = new Player({
      getVoice: (excludedEngines) => currentVoice(this.lang, excludedEngines),
      getLang: () => this.lang,
      getRate: () => prefs.rate,
      onSentence: () => this.#showSentence(),
      onWord: (start, length) => this.textView.highlightWord(start, length),
      onState: () => this.#showPlaying(),
      onFinish: () => this.#finish(),
      onMessage: (message) => showToast(message),
    });
    this.#bindControls();
  }

  open(doc, { editing = false } = {}) {
    this.#doc = doc;
    $('docTitle').value = doc.title;
    this.#renderText(prefs.positions[doc.id] ?? 0);
    this.#setEditing(editing);
    this.textView.follow('instant');
  }

  /** Detiene la lectura y guarda lo pendiente antes de salir. */
  close() {
    if (!this.#doc) return;
    this.player.pause();
    this.flush();
    this.#doc = null;
  }

  /** Guarda ya los cambios que estuvieran esperando. */
  flush() {
    if (this.#saveTimer) this.#save();
  }

  get chapters() {
    return this.#doc?.chapters ?? []; // los textos antiguos no tienen capítulos
  }

  get text() {
    return this.#doc?.text ?? '';
  }

  /** Posición actual en el texto. */
  get position() {
    return this.#sentences[this.player.index]?.start ?? 0;
  }

  goToPosition(position) {
    this.textView.follow();
    this.player.goTo(sentenceAt(this.#sentences, position));
  }

  togglePlay() {
    this.textView.follow();
    this.player.toggle();
  }

  /** Actualiza la pantalla tras cambiar un ajuste. */
  applySettings() {
    document.body.style.setProperty('--font-size', `${prefs.fontSize}px`);
    $('cycleRate').textContent = formatRate(prefs.rate);
    $('cycleRate').setAttribute('aria-label', `Velocidad ${formatRate(prefs.rate)}. Tocar para cambiar`);
    if (this.#doc) this.#showProgress();
  }

  #bindControls() {
    $('play').onclick = () => this.togglePlay();
    $('previous').onclick = () => this.#skip(-1);
    $('next').onclick = () => this.#skip(1);
    $('seek').onchange = () => this.goToPosition((Number($('seek').value) / 100) * this.text.length);
    this.#bindWave();
    $('editToggle').onclick = () => this.#toggleEditing();
    $('editor').oninput = () => this.#changeText($('editor').value);
    $('docTitle').oninput = () => this.#changeTitle($('docTitle').value);
    $('docTitle').onkeydown = (event) => {
      if (event.key === 'Enter') event.target.blur();
    };
  }

  /**
   * Arrastrar el dedo por las ondas. No se deja al control deslizante porque en
   * iOS solo responde si se toca justo el tirador.
   */
  #bindWave() {
    const area = $('seekArea');
    const positionUnder = ({ clientX }) =>
      Math.min(this.text.length - 1, Math.floor(this.wave.progressAt(clientX) * this.text.length));
    // Al arrastrar solo se enseña el destino; al soltar se salta a él.
    area.onpointerdown = (event) => {
      if (!this.#sentences.length) return;
      area.setPointerCapture(event.pointerId);
      area.classList.add('dragging');
      this.#showProgress(positionUnder(event), { instant: true });
    };
    area.onpointermove = (event) => {
      if (area.hasPointerCapture(event.pointerId)) this.#showProgress(positionUnder(event), { instant: true });
    };
    area.onpointerup = (event) => {
      if (area.hasPointerCapture(event.pointerId)) this.goToPosition(positionUnder(event));
    };
    area.onpointercancel = () => this.#showProgress();
    area.onlostpointercapture = () => area.classList.remove('dragging');
  }

  // --- Lectura ---

  #renderText(position) {
    this.lang = detectLanguage(this.#doc.text);
    const { paragraphs, sentences } = parseText(this.#doc.text, this.lang);
    this.#sentences = sentences;
    this.textView.render(paragraphs, this.lang);
    this.player.load(sentences, sentenceAt(sentences, position));

    for (const id of ['play', 'previous', 'next', 'seek']) $(id).disabled = !sentences.length;
    this.textView.highlight(this.player.index);
    this.#showProgress(this.position, { instant: true });
  }

  #playFrom(index) {
    this.textView.follow();
    this.player.goTo(index);
    if (!this.player.playing) this.player.play();
  }

  #skip(step) {
    this.textView.follow();
    this.player.goTo(this.player.index + step);
  }

  #showSentence() {
    this.textView.highlight(this.player.index);
    this.#showProgress();
    this.#savePosition(this.#sentences[this.player.index].start);
    this.onSentence();
  }

  #showProgress(position = this.position, options) {
    const { length } = this.text;
    const percent = percentRead(position, length);
    this.wave.setProgress(length ? position / length : 0, options);
    $('seek').value = percent;
    $('seek').setAttribute('aria-valuetext', `${percent} %`);
    $('percent').textContent = `${percent} %`;
    $('remaining').textContent = timeLeft(length - position, prefs.rate);
  }

  #showPlaying() {
    const { playing } = this.player;
    $('play').classList.toggle('playing', playing);
    $('play').setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    this.wave.setPlaying(playing);
    keepScreenOn(playing);
  }

  #finish() {
    this.textView.highlight(this.player.index);
    this.#showProgress();
    this.#savePosition(this.#doc.text.length); // la biblioteca lo mostrará como terminado
    showToast('Fin del texto');
  }

  #savePosition(position) {
    prefs.positions[this.#doc.id] = position;
    savePrefs();
  }

  // --- Edición ---

  #toggleEditing() {
    if (this.#editing) {
      this.flush();
      this.#renderText(this.position);
    }
    this.#setEditing(!this.#editing);
    this.textView.follow('instant');
  }

  #setEditing(editing) {
    this.#editing = editing;
    if (editing) this.player.pause();
    $('text').hidden = editing;
    $('editor').hidden = !editing;
    $('playerBar').hidden = editing;
    $('openChapters').hidden = editing || !this.chapters.length;
    $('editToggle').classList.toggle('editing', editing);
    $('editToggle').setAttribute('aria-label', editing ? 'Listo' : 'Editar');
    if (!editing) return;

    const cursor = this.position;
    $('editor').value = this.#doc.text;
    $('editor').focus();
    $('editor').setSelectionRange(cursor, cursor);
  }

  #changeText(text) {
    const hadAutomaticTitle = !this.#doc.title || this.#doc.title === titleFrom(this.#doc.text);
    this.#doc.chapters = shiftChapters(this.chapters, this.#doc.text, text);
    this.#doc.text = text;
    if (hadAutomaticTitle) {
      this.#doc.title = text.trim() ? titleFrom(text) : '';
      $('docTitle').value = this.#doc.title;
    }
    this.#scheduleSave();
  }

  #changeTitle(title) {
    this.#doc.title = title;
    this.#scheduleSave();
  }

  #scheduleSave() {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => this.#save(), SAVE_DELAY);
  }

  #save() {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = null;
    if (!this.#doc.text.trim()) return; // un texto vacío no se guarda
    this.#doc.updatedAt = Date.now();
    putDoc({ ...this.#doc }).catch(() => showToast('No se pudo guardar el texto en este dispositivo.'));
  }
}
