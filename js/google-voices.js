// Voces Chirp 3 HD de Google Cloud, con la clave del usuario y un tope mensual para no pagar.
// La clave se guarda solo en este dispositivo y se envía únicamente a Google.

import { prefs, savePrefs } from './storage.js';

const API = 'https://texttospeech.googleapis.com/v1';
const TIMEOUT = 15000;
const LOCALES = ['es-ES', 'es-US', 'en-US'];
const GENDERS = { FEMALE: 'mujer', MALE: 'hombre' };

const CHIRP_HD = /-Chirp3-HD-(\w+)$/;

// Google regala 1 millón de caracteres HD al mes; el tope queda un 10 % por debajo.
// https://cloud.google.com/text-to-speech/pricing
export const MONTHLY_LIMIT = 900_000;

const ERROR_MESSAGES = {
  API_KEY_INVALID: 'La clave de Google no es válida. Cópiala de nuevo.',
  SERVICE_DISABLED: 'Falta activar la API Cloud Text-to-Speech en tu proyecto de Google.',
  BILLING_DISABLED: 'Falta activar la facturación en tu proyecto de Google.',
  API_KEY_SERVICE_BLOCKED: 'La clave no permite usar la API Cloud Text-to-Speech. Revisa sus restricciones.',
  API_KEY_HTTP_REFERRER_BLOCKED: 'La clave no permite usarse desde esta web. Revisa sus restricciones.',
  RATE_LIMIT_EXCEEDED: 'Google ha alcanzado su límite de uso. Espera un poco.',
};

/** `code`: 'offline' sin conexión, 'limit' al llegar al tope o 'google' si Google lo rechazó. */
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
    LOCALES.map((locale) => request(`voices?languageCode=${locale}`, key)),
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
export async function synthesizeWithGoogle(voice, text) {
  const input = text.trim();
  spend(input.length);
  const { audioContent } = await request('text:synthesize', prefs.googleKey, {
    input: { text: input },
    voice: { languageCode: voice.lang, name: voice.googleName },
    audioConfig: { audioEncoding: 'MP3' },
  });
  const bytes = Uint8Array.from(atob(audioContent), (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: 'audio/mpeg' });
}

// --- Tope mensual ---

/** Caracteres enviados este mes desde este dispositivo. */
export function monthlyUsage() {
  return prefs.googleUsage.month === currentMonth() ? prefs.googleUsage.characters : 0;
}

/** Recupera el contador de una copia. Si es del mes actual, queda el mayor de los dos. */
export function restoreUsage({ month, characters }) {
  if (month !== currentMonth() || characters <= monthlyUsage()) return;
  prefs.googleUsage = { month, characters };
  savePrefs();
}

/** Descuenta los caracteres antes de enviarlos: aunque algo falle, nunca cuenta de menos. */
function spend(characters) {
  const used = monthlyUsage() + characters;
  if (used > MONTHLY_LIMIT) {
    throw new GoogleError('limit', 'Las voces de Google llegaron al tope gratuito de este mes.');
  }
  prefs.googleUsage = { month: currentMonth(), characters: used };
  savePrefs();
}

/** Mes actual (AAAA-MM) en la hora del Pacífico, la que usa Google para facturar. */
const currentMonth = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }).slice(0, 7);

// --- Comunicación con Google ---

/** Adapta una voz de Google al mismo formato que las del dispositivo. */
function toVoice({ name, languageCodes, ssmlGender }) {
  const shortName = name.match(CHIRP_HD)?.[1];
  if (!shortName) return null; // otra gama, con otra cuota gratuita
  return {
    engine: 'google',
    googleName: name,
    localService: false,
    voiceURI: `google:${name}`,
    name: shortName,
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
