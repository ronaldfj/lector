// Voces naturales y de Google: obtiene el audio de cada frase y lo reproduce como música.
// Por eso suena con el iPhone en silencio. Se usa igual que SystemSpeech.

import { GoogleError, synthesizeWithGoogle } from './google-voices.js';
import { cancelPending, synthesize } from './natural-voices.js';
import { createSilence, startSilentTrack, stopSilentTrack } from './silent-track.js';

const PREPARED = 3; // frases que se generan por adelantado
const MAX_CACHED = 20; // frases que se conservan en memoria

export class AudioSpeech {
  #audio = new Audio();
  #unlocked = false;
  #request = null;
  #loading = false;
  #cache = new Map(); // clave → Promise con la URL del audio

  get active() {
    return this.#loading || !this.#audio.paused;
  }

  /** Aquí `from` son segundos de audio. `nextTexts` son las frases siguientes. */
  async speak(request) {
    this.#request = request;
    const isCurrent = () => this.#request === request;
    this.#unlock();
    startSilentTrack();
    this.#loading = true;
    try {
      const url = await this.prepare(request.voice, request.text, request.nextTexts);
      if (!isCurrent()) return;
      this.#connectEvents(request);
      this.#audio.src = url;
      this.#audio.defaultPlaybackRate = request.rate;
      this.#audio.playbackRate = request.rate;
      if (request.from) this.#audio.currentTime = request.from;
      await this.#audio.play();
      if (!isCurrent()) return;
      this.#loading = false;
      request.onStart();
    } catch (error) {
      if (!isCurrent()) return;
      this.#loading = false;
      console.error(error);
      if (error instanceof GoogleError) request.onError(error.code, error.message);
      else request.onError(error.name === 'NotAllowedError' ? 'not-allowed' : 'audio-failed');
    }
  }

  stop() {
    this.#request = null;
    this.#loading = false;
    this.#audio.pause();
    stopSilentTrack();
    // Lo que aún no se empezó a generar ya no hace falta.
    for (const { voice, text } of cancelPending()) this.#cache.delete(cacheKey(voice, text));
    return false;
  }

  /** Genera el audio de una frase y encarga el de las siguientes. */
  prepare(voice, text, nextTexts = []) {
    const current = this.#load(voice, text, nextTexts);
    nextTexts.slice(0, PREPARED).forEach((next, i) => {
      this.#load(voice, next, nextTexts.slice(i + 1)).catch(() => {});
    });
    return current;
  }

  /** iOS solo deja sonar más tarde un <audio> que se inició dentro de un toque. */
  #unlock() {
    if (this.#unlocked) return;
    this.#unlocked = true;
    this.#audio.src = createSilence(1);
    this.#audio.play().catch(() => {});
  }

  #connectEvents(request) {
    const isCurrent = () => this.#request === request && !this.#loading;
    this.#audio.ontimeupdate = () => isCurrent() && request.onProgress(this.#audio.currentTime);
    this.#audio.onended = () => isCurrent() && request.onEnd();
    this.#audio.onpause = () => {
      // Pausa que no pidió la app: una llamada u otra app usando el audio.
      // Si ocurre en segundo plano, el reproductor la retoma al volver.
      if (isCurrent() && !this.#audio.ended && !document.hidden) request.onError('interrupted');
    };
  }

  #load(voice, text, nextTexts) {
    const key = cacheKey(voice, text);
    let url = this.#cache.get(key);
    this.#cache.delete(key); // al volver a añadirla queda como la más reciente
    url ??= createAudio(voice, text, nextTexts).then((blob) => URL.createObjectURL(blob));
    this.#cache.set(key, url);
    url.catch(() => {
      if (this.#cache.get(key) === url) this.#cache.delete(key); // un fallo no se recuerda
    });
    this.#trimCache();
    return url;
  }

  #trimCache() {
    if (this.#cache.size <= MAX_CACHED) return;
    const [oldestKey, oldestUrl] = this.#cache.entries().next().value;
    this.#cache.delete(oldestKey);
    oldestUrl.then((url) => URL.revokeObjectURL(url), () => {});
  }
}

const createAudio = (voice, text, nextTexts) =>
  voice.engine === 'google' ? synthesizeWithGoogle(voice, text) : synthesize(voice, text, nextTexts);

const cacheKey = (voice, text) => `${voice.voiceURI}|${text}`;
