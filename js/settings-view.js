// Panel de ajustes: un menú que lleva a las páginas de lectura, tema, voces y
// acerca de.

import { $, bindSheet, el, showToast } from './ui.js';
import { prefs, requestPersistence, savePrefs } from './storage.js';
import { formatRate } from './text.js';
import { applyTheme, MODES, PALETTES } from './themes.js';
import { connectGoogle, disconnectGoogle, isGoogleConnected, MONTHLY_LIMIT, monthlyUsage } from './google-voices.js';
import { installUpdate, VERSION } from './updates.js';
import {
  deleteVoice, downloadSize, downloadVoice, isDownloaded, NATURAL_VOICES,
} from './natural-voices.js';
import {
  appleVoiceGroups, chooseVoice, countSystemVoices, currentVoice, describeVoice, googleVoiceGroups,
  hideVoice, isCurrentVoice, restoreVoices, voiceLanguage,
} from './voices.js';

const RATE = { min: 0.5, max: 2.5, step: 0.1 };
const FONT = { min: 15, max: 35, step: 2 };
const QUICK_RATES = [0.8, 1, 1.2, 1.5, 1.8, 2];
const PAGES = [
  { id: 'readingPage', title: 'Lectura' },
  { id: 'themePage', title: 'Tema' },
  { id: 'voicesPage', title: 'Voces' },
  { id: 'aboutPage', title: 'Acerca de' },
];
const CHEVRON = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" class="stroke"/></svg>';
const SAMPLES = { es: 'Hola, así suena mi voz.', en: 'Hello, this is how I sound.' };

const nameOf = (options, id) => options.find((option) => option.id === id)?.name;
const clamp = (value, { min, max }) => Math.min(max, Math.max(min, value));

export class SettingsView {
  /** @param reader ReaderView a la que se aplican los cambios */
  constructor(reader) {
    this.reader = reader;
    this.downloading = null; // voz natural que se está descargando
    this.openGroups = new Set(); // grupos de voces desplegados
    $('openSettings').onclick = () => this.open();
    bindSheet($('settings'), $('closeSettings'));
    $('settingsBack').onclick = () => this.#showPage(null);
    $('slower').onclick = () => this.#setRate(prefs.rate - RATE.step);
    $('faster').onclick = () => this.#setRate(prefs.rate + RATE.step);
    $('cycleRate').onclick = () => this.#cycleRate();
    $('smallerText').onclick = () => this.#setFontSize(prefs.fontSize - FONT.step);
    $('largerText').onclick = () => this.#setFontSize(prefs.fontSize + FONT.step);
    $('version').textContent = `Versión ${VERSION}`;
    $('checkUpdate').onclick = () => this.#checkUpdate();
    $('googleForm').onsubmit = (event) => {
      event.preventDefault(); // evita que se recargue la página
      this.#connectGoogle();
    };
    $('googleDisconnect').onclick = () => this.#changeVoices(disconnectGoogle);
    $('restoreVoices').onclick = () => {
      restoreVoices();
      this.render();
    };
  }

  /** Siempre empieza por el menú y con las listas de voces plegadas. */
  open() {
    this.openGroups.clear();
    $('naturalGroup').open = false;
    this.#showPage(null);
    this.render();
    $('settings').showModal();
  }

  /** @param page una de PAGES, o null para volver al menú */
  #showPage(page) {
    for (const { id } of PAGES) $(id).hidden = id !== page?.id;
    $('settingsMenu').hidden = Boolean(page);
    $('settingsBack').hidden = !page;
    $('settingsTitle').textContent = page?.title ?? 'Ajustes';
    $('settings').scrollTop = 0;
  }

  render() {
    this.#renderMenu();
    $('rateValue').textContent = formatRate(prefs.rate);
    $('slower').disabled = prefs.rate <= RATE.min;
    $('faster').disabled = prefs.rate >= RATE.max;
    $('fontSizeValue').textContent = prefs.fontSize;
    $('smallerText').disabled = prefs.fontSize <= FONT.min;
    $('largerText').disabled = prefs.fontSize >= FONT.max;
    this.#renderThemes();
    this.#renderNaturalVoices();
    this.#renderGoogleVoices();
    this.#renderVoices();
  }

  /** Cada opción enseña lo que hay elegido. */
  #renderMenu() {
    const values = {
      readingPage: `${formatRate(prefs.rate)} · letra ${prefs.fontSize}`,
      themePage: `${nameOf(PALETTES, prefs.palette)} · ${nameOf(MODES, prefs.mode)}`,
      voicesPage: currentVoice(this.reader.lang)?.name ?? 'La del iPhone',
      aboutPage: `Versión ${VERSION}`,
    };
    $('settingsMenu').replaceChildren(
      ...PAGES.map((page) => {
        const label = el('span', {}, page.title, el('small', {}, values[page.id]));
        const button = el('button', { className: 'menu-option', onclick: () => this.#showPage(page) }, label);
        button.insertAdjacentHTML('beforeend', CHEVRON);
        return button;
      }),
    );
  }

  #renderThemes() {
    $('palettes').replaceChildren(
      ...PALETTES.map(({ id, name }) => {
        const sample = el('span', { className: 'palette-sample', innerHTML: '<i></i><i></i><i></i><i></i><i></i>' });
        sample.dataset.palette = id;
        return this.#createThemeButton('palette', id, sample, name);
      }),
    );
    $('modes').replaceChildren(...MODES.map(({ id, name }) => this.#createThemeButton('mode', id, name)));
  }

  /** @param setting preferencia que cambia: 'palette' o 'mode' */
  #createThemeButton(setting, id, ...content) {
    const onclick = () => {
      prefs[setting] = id;
      savePrefs();
      applyTheme();
      this.render();
    };
    const button = el('button', { onclick }, ...content);
    button.setAttribute('aria-pressed', prefs[setting] === id);
    return button;
  }

  #renderNaturalVoices() {
    $('naturalCurrent').textContent = describeCurrent(NATURAL_VOICES);
    $('naturalVoices').replaceChildren(
      ...NATURAL_VOICES.map((voice) =>
        isDownloaded(voice) ? this.#createVoiceRow(voice) : this.#createDownloadRow(voice),
      ),
    );
  }

  #renderGoogleVoices() {
    const connected = isGoogleConnected();
    $('googleSetup').hidden = connected;
    $('googleAccount').hidden = !connected;
    $('googleMeter').hidden = !connected;
    $('googleMeter').style.setProperty('--used', `${(100 * monthlyUsage()) / MONTHLY_LIMIT}%`);
    const [used, limit] = [monthlyUsage(), MONTHLY_LIMIT].map((number) => number.toLocaleString('es'));
    $('googleUsage').textContent = `${used} de ${limit} caracteres`;
    $('googleVoices').replaceChildren(...googleVoiceGroups().map((group) => this.#createVoiceGroup(group)));
  }

  /** Grupo plegado: enseña la voz elegida y se recuerda si estaba abierto. */
  #createVoiceGroup({ label, voices }) {
    const rows = voices.map((voice) => this.#createVoiceRow(voice));
    const title = el('span', {}, label, el('small', {}, describeCurrent(voices)));
    const group = el('details', {}, el('summary', {}, title), ...rows);
    group.open = this.openGroups.has(label);
    group.ontoggle = () => {
      if (group.open) this.openGroups.add(label);
      else this.openGroups.delete(label);
    };
    return group;
  }

  #createDownloadRow(voice) {
    const isDownloading = this.downloading === voice;
    const button = el(
      'button',
      { className: 'text-button', disabled: Boolean(this.downloading), onclick: () => this.#download(voice) },
      isDownloading ? 'Descargando…' : 'Descargar',
    );
    if (isDownloading) button.id = 'downloadProgress';
    const details = el('small', {}, `${describeVoice(voice)} · ${downloadSize(voice)} MB`);
    return el('div', { className: 'setting' }, el('span', {}, voice.name, details), button);
  }

  #renderVoices() {
    const groups = appleVoiceGroups();
    $('voiceList').replaceChildren(...groups.map((group) => this.#createVoiceGroup(group)));
    $('appleHint').hidden = !groups.length;

    const voiceName = currentVoice(this.reader.lang)?.name ?? 'la del sistema';
    $('diagnosis').textContent = `Diagnóstico: ${countSystemVoices()} voces · ${voiceName} · ${this.reader.player.status}`;

    const hidden = prefs.hiddenVoices.length;
    $('restoreVoices').hidden = hidden === 0;
    $('restoreVoices').textContent = `Mostrar voces ocultas (${hidden})`;
  }

  #createVoiceRow(voice) {
    const choose = el(
      'button',
      { className: 'voice-choose', onclick: () => this.#selectVoice(voice) },
      el('span', {}, voice.name, el('small', {}, describeVoice(voice))),
    );
    choose.setAttribute('aria-pressed', isCurrentVoice(voice));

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

  /** Hace un cambio en las voces y, si afecta a la lectura actual, lo aplica. */
  async #changeVoices(change) {
    const previous = currentVoice(this.reader.lang)?.voiceURI;
    await change();
    if (previous !== currentVoice(this.reader.lang)?.voiceURI) this.reader.player.voiceChanged();
    this.render();
  }

  /** Si se está leyendo, continúa con la voz nueva; si no, suena una muestra. */
  #selectVoice(voice) {
    const { player } = this.reader;
    const lang = voiceLanguage(voice);
    const wasPlaying = player.playing;
    this.#changeVoices(() => chooseVoice(voice));
    if (!wasPlaying) player.preview(voice, SAMPLES[lang] ?? SAMPLES.es);
    else if (lang !== this.reader.lang) showToast(`${voice.name} se usará en los textos en su idioma.`);
  }

  #hideVoice(voice) {
    this.#changeVoices(() => hideVoice(voice));
  }

  async #connectGoogle() {
    const key = $('googleKey').value.trim();
    if (!key) return;
    $('googleConnect').disabled = true;
    try {
      await connectGoogle(key);
      $('googleKey').value = '';
      this.render();
      showToast('Conectado. Elige una voz de Google en la lista.');
    } catch (error) {
      showToast(error.message, { duration: 9000 });
    }
    $('googleConnect').disabled = false;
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
      this.#changeVoices(() => chooseVoice(voice));
      showToast(`${voice.name} está lista.`);
    } catch (error) {
      console.error(error);
      this.downloading = null;
      showToast('No se pudo descargar la voz. Revisa tu conexión y el espacio libre.');
    }
    this.render();
  }

  #deleteVoice(voice) {
    this.#changeVoices(() => deleteVoice(voice).catch(console.error));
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
}

function describeCurrent(voices) {
  const names = voices.filter(isCurrentVoice).map(({ name }) => name);
  return names.length ? `En uso: ${names.join(', ')}` : `${voices.length} ${voices.length === 1 ? 'voz' : 'voces'}`;
}
