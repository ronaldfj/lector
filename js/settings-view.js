// Panel de ajustes: velocidad, tamaño de letra y voz.

import { $, el } from './ui.js';
import { prefs, savePrefs } from './storage.js';
import { formatRate } from './text.js';
import {
  chooseVoice, countVoices, currentVoice, describeVoice, hideVoice, restoreVoices, voiceGroups,
} from './voices.js';

const RATE = { min: 0.5, max: 2.5, step: 0.1 };
const FONT = { min: 15, max: 35, step: 2 };
const QUICK_RATES = [0.8, 1, 1.2, 1.5, 1.8, 2];
const SAMPLES = { es: 'Hola, así suena mi voz.', en: 'Hello, this is how I sound.' };

const clamp = (value, { min, max }) => Math.min(max, Math.max(min, value));

export class SettingsView {
  /** @param reader ReaderView a la que se aplican los cambios */
  constructor(reader) {
    this.reader = reader;
    $('openSettings').onclick = () => this.open();
    $('closeSettings').onclick = () => $('settings').close();
    $('settings').onclick = (event) => {
      if (event.target === $('settings')) this.#closeIfOutside(event);
    };
    $('slower').onclick = () => this.#setRate(prefs.rate - RATE.step);
    $('faster').onclick = () => this.#setRate(prefs.rate + RATE.step);
    $('cycleRate').onclick = () => this.#cycleRate();
    $('smallerText').onclick = () => this.#setFontSize(prefs.fontSize - FONT.step);
    $('largerText').onclick = () => this.#setFontSize(prefs.fontSize + FONT.step);
    $('restoreVoices').onclick = () => {
      restoreVoices();
      this.render();
    };
  }

  open() {
    this.render();
    $('settings').showModal();
  }

  render() {
    $('rateValue').textContent = formatRate(prefs.rate);
    $('slower').disabled = prefs.rate <= RATE.min;
    $('faster').disabled = prefs.rate >= RATE.max;
    $('fontSizeValue').textContent = prefs.fontSize;
    $('smallerText').disabled = prefs.fontSize <= FONT.min;
    $('largerText').disabled = prefs.fontSize >= FONT.max;
    this.#renderVoices();
  }

  #renderVoices() {
    const groups = voiceGroups(this.reader.lang);
    const selected = currentVoice(this.reader.lang);
    const sections = groups.map(({ label, voices }) =>
      el('section', {}, el('h3', {}, label), ...voices.map((voice) => this.#createVoiceRow(voice, selected))),
    );
    $('voiceList').replaceChildren(...(sections.length ? sections : ['Se usará la voz del sistema.']));

    const voiceName = selected?.name ?? 'la del sistema';
    $('diagnosis').textContent = `Diagnóstico: ${countVoices()} voces · ${voiceName} · ${this.reader.player.status}`;

    const hidden = prefs.hiddenVoices.length;
    $('restoreVoices').hidden = hidden === 0;
    $('restoreVoices').textContent = `Mostrar voces ocultas (${hidden})`;
  }

  #createVoiceRow(voice, selected) {
    const choose = el(
      'button',
      { className: 'voice-choose', onclick: () => this.#selectVoice(voice) },
      el('span', {}, voice.name, el('small', {}, describeVoice(voice))),
    );
    choose.setAttribute('aria-pressed', voice.voiceURI === selected?.voiceURI);

    const hide = el('button', { className: 'voice-hide', onclick: () => this.#hideVoice(voice) }, 'Ocultar');
    hide.setAttribute('aria-label', `Ocultar la voz ${voice.name}`);
    return el('div', { className: 'voice' }, choose, hide);
  }

  /** Si se está leyendo, continúa con la voz nueva; si no, suena una muestra. */
  #selectVoice(voice) {
    chooseVoice(this.reader.lang, voice);
    this.render();
    const { player } = this.reader;
    if (player.playing) player.refresh();
    else player.preview(voice, voice.lang.startsWith('en') ? SAMPLES.en : SAMPLES.es);
  }

  #hideVoice(voice) {
    const wasSelected = voice.voiceURI === currentVoice(this.reader.lang)?.voiceURI;
    hideVoice(voice);
    this.render();
    if (wasSelected) this.reader.player.refresh();
  }

  #setRate(rate) {
    prefs.rate = Number(clamp(rate, RATE).toFixed(1));
    this.#apply({ restartSpeech: true });
  }

  #cycleRate() {
    this.#setRate(QUICK_RATES.find((rate) => rate > prefs.rate) ?? QUICK_RATES[0]);
  }

  #setFontSize(size) {
    prefs.fontSize = clamp(size, FONT);
    this.#apply();
  }

  #apply(options) {
    savePrefs();
    this.render();
    this.reader.applySettings(options);
  }

  /** El fondo oscuro cuenta como parte del <dialog>: se comprueba la posición. */
  #closeIfOutside(event) {
    if (event.clientY < $('settings').getBoundingClientRect().top) $('settings').close();
  }
}
