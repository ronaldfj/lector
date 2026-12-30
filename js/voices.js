// Lista de voces del dispositivo: cuáles mostrar, en qué orden y cuál usar.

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
const allVoices = () => [...prefs.googleVoices, ...systemVoices()];

/** Primero las de alta calidad y después las del país del usuario. */
function score(voice) {
  return (HIGH_QUALITY.test(voice.name) ? 2 : 0) + (languageTag(voice) === navigator.language ? 1 : 0);
}

const speaks = (voice, lang) => languageTag(voice).toLowerCase().startsWith(lang);

function systemVoicesFor(lang) {
  const inLanguage = systemVoices().filter((voice) => speaks(voice, lang));
  const preferred = inLanguage.filter((voice) => !isRobotic(voice) && !isHidden(voice));
  // Si no queda ninguna, es mejor ofrecer las básicas que quedarse sin voz.
  const usable = preferred.length ? preferred : inLanguage;
  return usable.sort((a, b) => score(b) - score(a));
}

function googleVoicesFor(lang, tier) {
  return prefs.googleVoices
    .filter((voice) => voice.tier === tier && speaks(voice, lang) && !isHidden(voice))
    .sort((a, b) => score(b) - score(a));
}

/** Grupos para el selector: primero el idioma del texto y después el otro. */
export function voiceGroups(lang) {
  const other = lang === 'es' ? 'en' : 'es';
  return [lang, other]
    .flatMap((code) => [
      { label: `Google HD en ${LANGUAGE_NAMES[code]}`, voices: googleVoicesFor(code, 'hd'), collapsible: true },
      { label: `Google WaveNet en ${LANGUAGE_NAMES[code]}`, voices: googleVoicesFor(code, 'wavenet'), collapsible: true },
      { label: `Voces del dispositivo en ${LANGUAGE_NAMES[code]}`, voices: systemVoicesFor(code) },
    ])
    .filter((group) => group.voices.length);
}

export const countSystemVoices = () => systemVoices().length;

/** Voz elegida para ese idioma o, si no hay, la mejor del dispositivo. */
export function currentVoice(lang) {
  const chosen = allVoices().find((voice) => voice.voiceURI === prefs.voiceByLang[lang]);
  return chosen ?? systemVoicesFor(lang)[0] ?? null;
}

export function chooseVoice(lang, voice) {
  prefs.voiceByLang[lang] = voice.voiceURI;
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
  if (voice.engine === 'google') return [language, voice.gender].filter(Boolean).join(' · ');
  return voice.localService ? language : `${language} · en línea: envía el texto al proveedor`;
}
