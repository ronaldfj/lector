// Qué voces mostrar, en qué orden y cuál usar. Cada idioma tiene su voz elegida.
//
// Si hay una voz natural descargada para un idioma, las de Apple de ese idioma
// no se ofrecen: se callan con el modo silencio y al apagar la pantalla.

import { isDownloaded, NATURAL_VOICES } from './natural-voices.js';
import { prefs, savePrefs } from './storage.js';

// Voces antiguas o de efecto que suenan robóticas; se reconocen por el nombre.
const HIGH_QUALITY = /natural|online|google|premium|enhanced|mejorada|siri/i;
const LOW_QUALITY =
  /^microsoft |espeak|^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|eddy|flo|fred|good news|grandma|grandpa|hysterical|jester|junior|kathy|organ|pipe organ|princess|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i;

const LANGUAGE_NAMES = { es: 'español', en: 'inglés' };

const isRobotic = (voice) => !HIGH_QUALITY.test(voice.name) && LOW_QUALITY.test(voice.name);
const isHidden = (voice) => prefs.hiddenVoices.includes(voice.voiceURI);
const languageTag = (voice) => voice.lang.replace('_', '-');

const systemVoices = () => window.speechSynthesis?.getVoices() ?? [];

/** Primero las de alta calidad y después las del país del usuario. */
function score(voice) {
  return (HIGH_QUALITY.test(voice.name) ? 2 : 0) + (languageTag(voice) === navigator.language ? 1 : 0);
}

const speaks = (voice, lang) => languageTag(voice).toLowerCase().startsWith(lang);

/** Idioma de una voz sin el país: 'es', 'en'… */
export const voiceLanguage = (voice) => languageTag(voice).split('-')[0].toLowerCase();

const naturalVoicesFor = (lang) =>
  NATURAL_VOICES.filter((voice) => isDownloaded(voice) && speaks(voice, lang));

function systemVoicesFor(lang) {
  const inLanguage = systemVoices().filter((voice) => speaks(voice, lang));
  const preferred = inLanguage.filter((voice) => !isRobotic(voice) && !isHidden(voice));
  // Si no queda ninguna, es mejor ofrecer las básicas que quedarse sin voz.
  const usable = preferred.length ? preferred : inLanguage;
  return usable.sort((a, b) => score(b) - score(a));
}

/** Voces que se pueden usar para leer en ese idioma. */
function voicesFor(lang) {
  const natural = naturalVoicesFor(lang);
  return natural.length ? natural : systemVoicesFor(lang);
}

/** Voces de Apple para el selector, en los idiomas que no tienen una natural. */
export function appleVoiceGroups() {
  return Object.entries(LANGUAGE_NAMES)
    .filter(([lang]) => !naturalVoicesFor(lang).length)
    .map(([lang, name]) => ({ label: `Voces de Apple en ${name}`, voices: systemVoicesFor(lang) }))
    .filter((group) => group.voices.length);
}

export const countSystemVoices = () => systemVoices().length;

/** Voz elegida para ese idioma o, si no hay, la primera disponible. */
export function currentVoice(lang) {
  const voices = voicesFor(lang);
  return voices.find((voice) => voice.voiceURI === prefs.voiceByLang[lang]) ?? voices[0] ?? null;
}

export const isCurrentVoice = (voice) =>
  currentVoice(voiceLanguage(voice))?.voiceURI === voice.voiceURI;

/** La elige para los textos en el idioma de la voz. */
export function chooseVoice(voice) {
  prefs.voiceByLang[voiceLanguage(voice)] = voice.voiceURI;
  savePrefs();
}

export function hideVoice(voice) {
  if (!isHidden(voice)) prefs.hiddenVoices.push(voice.voiceURI);
  for (const [lang, uri] of Object.entries(prefs.voiceByLang)) {
    if (uri === voice.voiceURI) delete prefs.voiceByLang[lang];
  }
  savePrefs();
}

export function restoreVoices() {
  prefs.hiddenVoices = [];
  savePrefs();
}

export function describeVoice(voice) {
  const tag = languageTag(voice);
  let language = tag;
  try {
    language = new Intl.DisplayNames('es', { type: 'language' }).of(tag);
  } catch {
    // Etiqueta de idioma no estándar: se muestra tal cual.
  }
  return voice.localService ? language : `${language} · en línea: envía el texto al proveedor`;
}
