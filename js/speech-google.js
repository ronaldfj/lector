// Voz de Google: descarga el audio de cada frase y lo reproduce.
// Se usa igual que SystemSpeech (ver speech-system.js).

import { synthesize } from './google-api.js';
import { createSilentWav } from './silent-mode.js';

const MAX_CACHED = 40; // frases en memoria: retroceder no vuelve a gastar

export class GoogleSpeech {
  #audio = new Audio();
  #unlocked = false;
  #request = null;
  #loading = false;
  #cache = new Map(); // clave → Promise con la URL del audio

  get active() {
    return this.#loading || !this.#audio.paused;
  }

  /**
   * Aquí `from` son segundos de audio.
   * `nextText` es la frase siguiente: se descarga por adelantado para no hacer pausas.
   */
  async speak(request) {
    this.#request = request;
    this.#unlock();
    this.#loading = true;
    try {
      const url = await this.#load(request.voice, request.text);
      if (this.#request !== request) return;
      this.#connectEvents(request);
      this.#audio.src = url;
      this.#audio.defaultPlaybackRate = request.rate;
      this.#audio.playbackRate = request.rate;
      if (request.from) this.#audio.currentTime = request.from;
      await this.#audio.play();
      if (this.#request !== request) return;
      this.#loading = false;
      request.onStart();
    } catch (error) {
      if (this.#request !== request) return;
      this.#loading = false;
      request.onError(error.name === 'NotAllowedError' ? 'not-allowed' : error.code ?? 'audio', error.message);
      return;
    }
    if (request.nextText) this.#load(request.voice, request.nextText).catch(() => {});
  }

  stop() {
    this.#request = null;
    this.#loading = false;
    this.#audio.pause();
    return false;
  }

  /** iOS solo deja sonar más tarde un <audio> que se inició dentro de un toque. */
  #unlock() {
    if (this.#unlocked) return;
    this.#unlocked = true;
    this.#audio.src = URL.createObjectURL(createSilentWav(1));
    this.#audio.play().catch(() => {});
  }

  #connectEvents(request) {
    const isCurrent = () => this.#request === request && !this.#loading;
    this.#audio.ontimeupdate = () => isCurrent() && request.onProgress(this.#audio.currentTime);
    this.#audio.onended = () => isCurrent() && request.onEnd();
    this.#audio.onpause = () => {
      // Pausa que no pidió la app: una llamada u otra app usando el audio.
      if (isCurrent() && !this.#audio.ended) request.onError('interrupted');
    };
  }

  #load(voice, text) {
    const key = `${voice.voiceURI}|${text}`;
    let url = this.#cache.get(key);
    this.#cache.delete(key); // al volver a añadirla queda como la más reciente
    url ??= synthesize(voice, text).then((blob) => URL.createObjectURL(blob));
    this.#cache.set(key, url);
    url.catch(() => this.#cache.delete(key)); // un fallo no se recuerda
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
