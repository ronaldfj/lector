// Reproductor: qué frase toca, pausar, saltar y reanudar. No toca la página:
// avisa con callbacks. El sonido lo ponen SystemSpeech y AudioSpeech.

import { AudioSpeech } from './speech-audio.js';
import { SystemSpeech } from './speech-system.js';

const RESTART_DELAY = 80; // Safari ignora speak() justo después de cancel().
const LOOKAHEAD = 40; // frases siguientes que se anuncian a la voz natural

const ERROR_MESSAGES = {
  'not-allowed': 'Toca reproducir otra vez para activar el audio.',
  unsupported: 'Este navegador no puede leer en voz alta.',
  'no-start': 'La voz no responde. Mira «¿No se oye?» en Ajustes.',
};

export class Player {
  playing = false;
  index = 0; // frase actual
  status = 'sin usar'; // último resultado de la voz, para el diagnóstico
  #sentences = [];
  #resumePoint = 0; // punto de la frase donde seguir; cada voz lo mide a su manera
  #session = 0; // cambia al parar; invalida los avisos de lecturas anteriores
  #useSystemVoice = false; // true si la voz elegida no pudo sonar
  #system = new SystemSpeech();
  #natural = new AudioSpeech();

  /**
   * @param getVoice    () => voz a utilizar, o null para la del sistema
   * @param getLang     () => idioma del texto: 'es' o 'en'
   * @param getRate     () => velocidad
   * @param onSentence  () => cambió la frase actual
   * @param onWord      (inicio, longitud) => palabra que está sonando
   * @param onState     () => empezó o se detuvo la lectura
   * @param onFinish    () => se terminó el texto
   * @param onMessage   (mensaje) => aviso para el usuario
   */
  constructor(options) {
    this.options = options;
  }

  load(sentences, index) {
    this.pause();
    this.#sentences = sentences;
    this.index = index;
    this.#resumePoint = 0;
    this.#prepare();
  }

  play() {
    if (!this.#sentences.length) return;
    const mustWait = this.#stopSpeech();
    this.#setPlaying(true);
    const session = this.#session;
    this.#afterStop(mustWait, () => this.#speak(session));
  }

  /** Conserva el punto actual, así que play() sigue desde el mismo sitio. */
  pause() {
    this.#stopSpeech();
    this.#setPlaying(false);
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  goTo(index) {
    if (!this.#sentences.length) return;
    this.index = Math.max(0, Math.min(this.#sentences.length - 1, index));
    this.#resumePoint = 0;
    this.options.onSentence();
    if (this.playing) this.play();
  }

  /** Hay que llamarlo al cambiar de voz: repite la frase actual con la nueva. */
  voiceChanged() {
    this.#useSystemVoice = false;
    this.#resumePoint = 0;
    if (this.playing) this.play();
  }

  rateChanged() {
    if (this.playing) this.play();
  }

  /** iOS puede cortar la voz en segundo plano: al volver se retoma donde iba. */
  recover() {
    if (this.playing && !this.#system.active && !this.#natural.active) this.play();
  }

  /** Muestra breve de una voz. */
  preview(voice, text) {
    const mustWait = this.#stopSpeech();
    this.pause();
    const session = this.#session;
    const ifCurrent = (action) => (...values) => {
      if (session === this.#session) action(...values);
    };
    this.#afterStop(mustWait, ifCurrent(() => {
      this.#engineFor(voice).speak({
        ...this.#baseRequest(text, voice),
        onEnd: ifCurrent(() => this.pause()),
        onError: ifCurrent((code) => this.#fail(code)),
      });
    }));
  }

  #speak(session) {
    if (session !== this.#session) return;
    const voice = this.#useSystemVoice ? null : this.options.getVoice();
    const ifCurrent = (action) => (...values) => {
      if (session === this.#session) action(...values);
    };
    this.#engineFor(voice).speak({
      ...this.#baseRequest(this.#sentences[this.index].text, voice),
      from: this.#resumePoint,
      nextTexts: this.#nextTexts(),
      onStart: ifCurrent(() => (this.status = 'la voz arrancó')),
      onProgress: ifCurrent((point) => (this.#resumePoint = point)),
      onWord: ifCurrent(this.options.onWord),
      onEnd: ifCurrent(() => this.#advance(session)),
      onError: ifCurrent((code) => this.#handleError(code, voice)),
    });
  }

  /** Genera ya la primera frase para que reproducir responda al instante. */
  #prepare() {
    const voice = this.options.getVoice();
    if (!isNatural(voice) || !this.#sentences.length) return;
    this.#natural.prepare(voice, this.#sentences[this.index].text, this.#nextTexts()).catch((error) => {
      if (error.missing) this.options.onMessage('El iPhone borró la voz natural. Descárgala de nuevo en Ajustes.');
    });
  }

  #nextTexts() {
    return this.#sentences.slice(this.index + 1, this.index + LOOKAHEAD).map(({ text }) => text);
  }

  #baseRequest(text, voice) {
    const ignore = () => {};
    return {
      text,
      voice,
      lang: this.options.getLang(),
      rate: this.options.getRate(),
      from: 0,
      onStart: ignore,
      onProgress: ignore,
      onWord: ignore,
    };
  }

  #engineFor(voice) {
    return isNatural(voice) ? this.#natural : this.#system;
  }

  #advance(session) {
    this.#resumePoint = 0;
    if (this.index + 1 < this.#sentences.length) {
      this.index++;
      this.options.onSentence();
      this.#speak(session);
      return;
    }
    this.index = 0;
    this.pause();
    this.options.onFinish();
  }

  #handleError(code, voice) {
    if (code === 'interrupted' || code === 'canceled') {
      this.pause();
      return;
    }
    // La voz elegida no pudo sonar: se sigue con la del sistema.
    if (voice && (code === 'no-start' || code === 'natural-failed')) {
      this.status = `${voice.name} no arrancó (${code})`;
      this.#useSystemVoice = true;
      this.#resumePoint = 0;
      this.options.onMessage(`${voice.name} no pudo sonar: sigo con la voz del iPhone.`);
      this.play();
      return;
    }
    // En segundo plano iOS puede negarse a iniciar audio: recover() lo retoma.
    if (code === 'not-allowed' && document.hidden) return;
    this.#fail(code);
  }

  #fail(code) {
    this.status = `error: ${code}`;
    this.pause();
    this.options.onMessage(ERROR_MESSAGES[code] ?? 'Esa voz falló. Elige otra en Ajustes.');
  }

  #stopSpeech() {
    this.#session++;
    this.#natural.stop();
    return this.#system.stop();
  }

  /** Si no sonaba nada, actúa ya: iOS exige que la primera voz salga dentro del toque. */
  #afterStop(mustWait, action) {
    if (mustWait) setTimeout(action, RESTART_DELAY);
    else action();
  }

  #setPlaying(playing) {
    if (this.playing === playing) return;
    this.playing = playing;
    this.options.onState();
  }
}

const isNatural = (voice) => voice?.engine === 'natural';
