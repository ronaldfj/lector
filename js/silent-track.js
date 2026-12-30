// Pista vacía que suena en bucle mientras se lee con una voz natural.
//
// Entre frase y frase hay un instante sin audio. Con la pantalla apagada, iOS
// lo aprovecharía para suspender la app: esta pista lo evita.

import { encodeWav } from './wav.js';

const SAMPLE_RATE = 8000;
const SECONDS = 60; // con pistas de pocos segundos, WebKit se atasca al repetirlas

let track = null;

/** La primera vez hay que llamarla dentro de un toque: lo exige iOS. */
export function startSilentTrack() {
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  track ??= createTrack();
  track.play().catch(() => {}); // sin la pista se lee igual con la pantalla encendida
}

export function stopSilentTrack() {
  track?.pause();
}

export function createSilence(seconds) {
  return URL.createObjectURL(encodeWav(new Float32Array(SAMPLE_RATE * seconds), SAMPLE_RATE));
}

function createTrack() {
  const audio = new Audio(createSilence(SECONDS));
  audio.loop = true;
  return audio;
}
