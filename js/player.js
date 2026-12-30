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

// Fallos que no son culpa de la voz: cambiarla no serviría de nada.
const PLAYBACK_ERRORS = ['not-allowed', 'unsupported'];

export class Player {
  playing = false;
  index = 0; // frase actual
  status = 'sin usar'; // último resultado de la voz, para el diagnóstico
  #sentences = [];
  #resumePoint = 0; // punto de la frase donde seguir; cada voz lo mide a su manera
  #session = 0; // cambia al parar; invalida los avisos de lecturas anteriores
  #failedEngines = new Set(); // tipos de voz que no pudieron sonar y no se reintentan
  #wasOffline = false; // Google falló por falta de conexión
  #system = new SystemSpeech();
  #audio = new AudioSpeech(); // voces naturales y de Google

  /**
   * @param getVoice    (tipos excluidos) => voz a utilizar, o null para la del sistema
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
    this.#failedEngines.clear();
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
    if (this.#wasOffline) this.#failedEngines.delete('google'); // quizá ya hay conexión
    this.#wasOffline = false;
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
    this.#failedEngines.clear();
    this.#resumePoint = 0;
    if (this.playing) this.play();
  }

  rateChanged() {
    if (this.playing) this.play();
  }

  /** iOS puede cortar la voz en segundo plano: al volver se retoma donde iba. */
  recover() {
    if (this.playing && !this.#system.active && !this.#audio.active) this.play();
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
        onError: ifCurrent((code, message) => this.#fail(code, message)),
      });
    }));
  }

  #speak(session) {
    if (session !== this.#session) return;
    const voice = this.options.getVoice(this.#failedEngines);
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
      onError: ifCurrent((code, message) => this.#handleError(code, message, voice)),
    });
  }

  /**
   * Genera ya la primera frase para que reproducir responda al instante.
   * Con Google no: gastaría caracteres solo por abrir un texto.
   */
  #prepare() {
    const voice = this.options.getVoice(this.#failedEngines);
    if (voice?.engine !== 'natural' || !this.#sentences.length) return;
    this.#audio.prepare(voice, this.#sentences[this.index].text, this.#nextTexts()).catch((error) => {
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
    return voice?.engine ? this.#audio : this.#system;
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

  #handleError(code, message, voice) {
    if (code === 'interrupted' || code === 'canceled') {
      this.pause();
      return;
    }
    // En segundo plano iOS puede negarse a iniciar audio: recover() lo retoma.
    if (code === 'not-allowed' && document.hidden) return;
    if (voice && !PLAYBACK_ERRORS.includes(code)) {
      this.#continueWithoutEngine(code, message, voice);
      return;
    }
    this.#fail(code, message);
  }

  /** La voz elegida no pudo sonar: se sigue leyendo con la siguiente mejor. */
  #continueWithoutEngine(code, message, voice) {
    this.status = `${voice.name} no sonó (${code})`;
    this.#failedEngines.add(engineOf(voice));
    this.#wasOffline = code === 'offline';
    this.#resumePoint = 0; // cada voz mide el punto de reanudación de otra forma
    const next = this.options.getVoice(this.#failedEngines)?.name ?? 'la voz del iPhone';
    this.options.onMessage(`${message ?? `${voice.name} no pudo sonar.`} Sigo con ${next}.`);
    this.play();
  }

  #fail(code, message) {
    this.status = `error: ${code}`;
    this.pause();
    this.options.onMessage(ERROR_MESSAGES[code] ?? message ?? 'Esa voz falló. Elige otra en Ajustes.');
  }

  #stopSpeech() {
    this.#session++;
    this.#audio.stop();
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

/** Las voces de Apple vienen del navegador y no indican su tipo. */
const engineOf = (voice) => voice.engine ?? 'apple';
