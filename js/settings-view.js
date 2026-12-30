// Panel de ajustes: velocidad, tamaño de letra y voz.

import { $, el, showToast } from './ui.js';
import { prefs, requestPersistence, savePrefs } from './storage.js';
import { formatRate } from './text.js';
import { installUpdate, VERSION } from './updates.js';
import {
  deleteVoice, downloadSize, downloadVoice, isDownloaded, NATURAL_VOICES,
} from './natural-voices.js';
import {
  chooseVoice, countSystemVoices, currentVoice, describeVoice, hideVoice, restoreVoices, voiceGroups,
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
    this.downloading = null; // voz natural que se está descargando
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
    $('version').textContent = `Versión ${VERSION}`;
    $('checkUpdate').onclick = () => this.#checkUpdate();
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
    this.#renderNaturalVoices();
    this.#renderVoices();
  }

  #renderNaturalVoices() {
    const selected = currentVoice(this.reader.lang);
    $('naturalVoices').replaceChildren(
      ...NATURAL_VOICES.map((voice) =>
        isDownloaded(voice) ? this.#createVoiceRow(voice, selected) : this.#createDownloadRow(voice),
      ),
    );
  }

  #createDownloadRow(voice) {
    const isDownloading = this.downloading === voice;
    const button = el(
      'button',
      { className: 'text-button', disabled: Boolean(this.downloading), onclick: () => this.#download(voice) },
      isDownloading ? 'Descargando…' : 'Descargar',
    );
    if (isDownloading) button.id = 'downloadProgress';
    const size = el('small', {}, `${downloadSize(voice)} MB`);
    return el('div', { className: 'setting' }, el('span', {}, voice.name, size), button);
  }

  #renderVoices() {
    const groups = voiceGroups(this.reader.lang);
    const selected = currentVoice(this.reader.lang);
    const sections = groups.map((group) => this.#createVoiceGroup(group, selected));
    $('voiceList').replaceChildren(...(sections.length ? sections : ['Se usará la voz del sistema.']));

    const voiceName = selected?.name ?? 'la del sistema';
    $('diagnosis').textContent = `Diagnóstico: ${countSystemVoices()} voces · ${voiceName} · ${this.reader.player.status}`;

    const hidden = prefs.hiddenVoices.length;
    $('restoreVoices').hidden = hidden === 0;
    $('restoreVoices').textContent = `Mostrar voces ocultas (${hidden})`;
  }

  #createVoiceGroup({ label, voices }, selected) {
    return el('section', {}, el('h3', {}, label), ...voices.map((voice) => this.#createVoiceRow(voice, selected)));
  }

  #createVoiceRow(voice, selected) {
    const choose = el(
      'button',
      { className: 'voice-choose', onclick: () => this.#selectVoice(voice) },
      el('span', {}, voice.name, el('small', {}, describeVoice(voice))),
    );
    choose.setAttribute('aria-pressed', voice.voiceURI === selected?.voiceURI);

    return el('div', { className: 'voice' }, choose, this.#createRemoveButton(voice));
  }

  /** Las voces naturales se borran del dispositivo; las de Apple solo se ocultan. */
  #createRemoveButton(voice) {
    const isNatural = voice.engine === 'natural';
    const label = isNatural ? 'Borrar' : 'Ocultar';
    const onclick = () => (isNatural ? this.#deleteVoice(voice) : this.#hideVoice(voice));
    const button = el('button', { className: 'voice-hide', onclick }, label);
    button.setAttribute('aria-label', `${label} la voz ${voice.name}`);
    return button;
  }

  /** Si se está leyendo, continúa con la voz nueva; si no, suena una muestra. */
  #selectVoice(voice) {
    chooseVoice(this.reader.lang, voice);
    this.render();
    const { player } = this.reader;
    const wasPlaying = player.playing;
    player.voiceChanged();
    if (!wasPlaying) player.preview(voice, voice.lang.startsWith('en') ? SAMPLES.en : SAMPLES.es);
  }

  #hideVoice(voice) {
    const wasSelected = voice.voiceURI === currentVoice(this.reader.lang)?.voiceURI;
    hideVoice(voice);
    this.render();
    if (wasSelected) this.reader.player.voiceChanged();
  }

  async #download(voice) {
    this.downloading = voice;
    this.render();
    requestPersistence();
    try {
      await downloadVoice(voice, (percent) => {
        $('downloadProgress').textContent = `${percent} %`;
      });
      this.downloading = null;
      chooseVoice('es', voice);
      this.reader.player.voiceChanged();
      showToast(`${voice.name} está lista.`);
    } catch (error) {
      console.error(error);
      this.downloading = null;
      showToast('No se pudo descargar la voz. Revisa tu conexión y el espacio libre.');
    }
    this.render();
  }

  async #deleteVoice(voice) {
    const wasSelected = voice.voiceURI === currentVoice(this.reader.lang)?.voiceURI;
    await deleteVoice(voice).catch(console.error);
    if (wasSelected) this.reader.player.voiceChanged();
    this.render();
  }

  async #checkUpdate() {
    $('checkUpdate').disabled = true;
    try {
      if (await installUpdate()) location.reload();
      else showToast('Ya tienes la última versión.');
    } catch {
      showToast('No se pudo comprobar. Revisa tu conexión.');
    }
    $('checkUpdate').disabled = false;
  }

  #setRate(rate) {
    prefs.rate = Number(clamp(rate, RATE).toFixed(1));
    this.#apply();
    this.reader.player.rateChanged();
  }

  #cycleRate() {
    this.#setRate(QUICK_RATES.find((rate) => rate > prefs.rate) ?? QUICK_RATES[0]);
  }

  #setFontSize(size) {
    prefs.fontSize = clamp(size, FONT);
    this.#apply();
  }

  #apply() {
    savePrefs();
    this.render();
    this.reader.applySettings();
  }

  /** El fondo oscuro cuenta como parte del <dialog>: se comprueba la posición. */
  #closeIfOutside(event) {
    if (event.clientY < $('settings').getBoundingClientRect().top) $('settings').close();
  }
}
