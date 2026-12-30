// Google Cloud Text-to-Speech: conexión con la clave del usuario, voces y audio.
// La clave se guarda solo en este dispositivo y se envía únicamente a Google.

import { prefs, savePrefs } from './storage.js';

const API = 'https://texttospeech.googleapis.com/v1';
const TIMEOUT = 15000;
const LANGUAGES = ['es', 'en'];
const GENDERS = { FEMALE: 'mujer', MALE: 'hombre' };

const TIERS = [
  { id: 'hd', pattern: /-Chirp3-HD-(\w+)$/, name: (suffix) => suffix },
  { id: 'wavenet', pattern: /-Wavenet-(\w+)$/, name: (suffix) => `WaveNet ${suffix}` },
];

const ERROR_MESSAGES = {
  API_KEY_INVALID: 'La clave de Google no es válida. Cópiala de nuevo.',
  SERVICE_DISABLED: 'Falta activar la API Cloud Text-to-Speech en tu proyecto de Google.',
  BILLING_DISABLED: 'Falta activar la facturación en tu proyecto de Google.',
  API_KEY_SERVICE_BLOCKED: 'La clave no permite usar la API Cloud Text-to-Speech. Revisa sus restricciones.',
  API_KEY_HTTP_REFERRER_BLOCKED: 'La clave no permite usarse desde esta web. Revisa sus restricciones.',
  RATE_LIMIT_EXCEEDED: 'Google ha alcanzado su límite de uso. Espera un poco o usa una voz del iPhone.',
};

/** `code` es 'offline' si no hubo conexión o 'google' si Google rechazó la petición. */
export class GoogleError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const isGoogleConnected = () => Boolean(prefs.googleKey);

/** Comprueba la clave pidiendo las voces y, si funciona, guarda ambas. */
export async function connectGoogle(key) {
  const lists = await Promise.all(
    LANGUAGES.map((lang) => request(`voices?languageCode=${lang}`, key)),
  );
  prefs.googleVoices = lists.flatMap((list) => list.voices ?? []).map(toVoice).filter(Boolean);
  prefs.googleKey = key;
  savePrefs();
}

export function disconnectGoogle() {
  prefs.googleKey = null;
  prefs.googleVoices = [];
  savePrefs();
}

/** Audio MP3 de un texto. */
export async function synthesize(voice, text) {
  const input = text.trim();
  const { audioContent } = await request('text:synthesize', prefs.googleKey, {
    input: { text: input },
    voice: { languageCode: voice.lang, name: voice.googleName },
    audioConfig: { audioEncoding: 'MP3' },
  });
  countUsage(input.length);
  const bytes = Uint8Array.from(atob(audioContent), (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: 'audio/mpeg' });
}

/** Caracteres enviados este mes desde este dispositivo: Google cobra según ellos. */
export function monthlyUsage() {
  return prefs.googleUsage.month === currentMonth() ? prefs.googleUsage.characters : 0;
}

function countUsage(characters) {
  prefs.googleUsage = { month: currentMonth(), characters: monthlyUsage() + characters };
  savePrefs();
}

const currentMonth = () => new Date().toISOString().slice(0, 7);

/** Adapta una voz de Google al mismo formato que las del dispositivo. */
function toVoice({ name, languageCodes, ssmlGender }) {
  const tier = TIERS.find(({ pattern }) => pattern.test(name));
  if (!tier) return null; // otras gamas: más caras o de menor calidad
  return {
    engine: 'google',
    tier: tier.id,
    googleName: name,
    voiceURI: `google:${name}`,
    name: tier.name(name.match(tier.pattern)[1]),
    lang: languageCodes[0],
    gender: GENDERS[ssmlGender] ?? '',
  };
}

async function request(path, key, body) {
  let response;
  try {
    response = await fetch(`${API}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Goog-Api-Key': key, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch {
    throw new GoogleError('offline', 'No hay conexión con Google. Revisa tu internet.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;

  const reason = data.error?.details?.find((detail) => detail.reason)?.reason
    ?? (response.status === 429 ? 'RATE_LIMIT_EXCEEDED' : '');
  const detail = data.error?.message ?? `código ${response.status}`;
  throw new GoogleError('google', ERROR_MESSAGES[reason] ?? `Google respondió: ${detail}`);
}
