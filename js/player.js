// Motor de lectura en voz alta. No toca la página: avisa con callbacks.

const RESTART_DELAY = 80; // Safari ignora speak() justo después de cancel().
const START_TIMEOUT = 3500;
const SYSTEM_LANG = { es: 'es-ES', en: 'en-US' }; // para hablar sin elegir voz

/** Pide a iOS tratar la lectura como música, que suena aun con el modo silencio. */
function allowSoundInSilentMode() {
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
}

export class Player {
  playing = false;
  status = 'sin usar'; // último resultado de la voz, para el diagnóstico
  index = 0; // frase actual
  #offset = 0; // posición de la última palabra dentro de la frase
  #sentences = [];
  #session = 0; // cambia al parar; invalida los eventos de lecturas anteriores
  #useSystemVoice = false; // true si la voz elegida no llegó a sonar
  #utterance = null; // referencia viva: sin ella Safari puede perder los eventos
  #synth = window.speechSynthesis;

  /**
   * @param getVoice    () => voz a utilizar, o null para la del sistema
   * @param getLang     () => idioma del texto: 'es' o 'en'
   * @param getRate     () => velocidad
   * @param onSentence  () => cambió la frase actual
   * @param onWord      (inicio, longitud) => palabra que está sonando
   * @param onState     () => empezó o se detuvo la lectura
   * @param onFinish    () => se terminó el texto
   * @param onError     (mensaje) => no se pudo leer
   */
  constructor(options) {
    this.options = options;
  }

  load(sentences, index) {
    this.pause();
    this.#sentences = sentences;
    this.index = index;
    this.#offset = 0;
  }

  play() {
    if (!this.#sentences.length) return;
    const wasBusy = this.#stopSpeech();
    if (!this.#synth) {
      this.#fail('Este navegador no puede leer en voz alta.');
      return;
    }
    allowSoundInSilentMode();
    this.#setPlaying(true);
    const session = this.#session;
    this.#afterStop(wasBusy, () => this.#speak(session));
  }

  /** Conserva la palabra actual, así que play() sigue desde el mismo punto. */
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
    this.#offset = 0;
    this.options.onSentence();
    if (this.playing) this.play();
  }

  /** Aplica una voz o velocidad nueva si se está leyendo. */
  refresh() {
    this.#useSystemVoice = false;
    if (this.playing) this.play();
  }

  /** iOS corta la voz en segundo plano: al volver se retoma donde iba. */
  recover() {
    if (this.playing && (!this.#synth.speaking || this.#synth.paused)) this.play();
  }

  /** Muestra breve de una voz. */
  preview(voice, text) {
    allowSoundInSilentMode();
    this.#useSystemVoice = false;
    const wasBusy = this.#stopSpeech();
    this.#setPlaying(false);
    const session = this.#session;
    const utterance = this.#createUtterance(text, voice);
    this.#afterStop(wasBusy, () => session === this.#session && this.#synth.speak(utterance));
  }

  #speak(session) {
    if (session !== this.#session) return;
    const sentence = this.#sentences[this.index];
    const base = this.#offset;
    const voice = this.#useSystemVoice ? null : this.options.getVoice();
    const utterance = this.#createUtterance(sentence.text.slice(base), voice);
    const isCurrent = () => session === this.#session;
    let started = false;

    utterance.onstart = () => {
      started = true;
      this.status = 'la voz arrancó';
    };

    utterance.onboundary = (event) => {
      started = true;
      if (!isCurrent() || event.name === 'sentence') return;
      this.#offset = base + event.charIndex;
      const word = sentence.text.slice(this.#offset).match(/^\S+/)?.[0] ?? '';
      this.options.onWord(this.#offset, event.charLength || word.length);
    };

    utterance.onend = () => {
      if (isCurrent()) this.#advance(session);
    };

    utterance.onerror = (event) => {
      if (!isCurrent() || document.hidden) return; // en segundo plano actúa recover()
      this.status = `error: ${event.error}`;
      if (event.error === 'interrupted' || event.error === 'canceled') this.pause();
      else if (event.error === 'not-allowed') this.#fail('Toca reproducir otra vez para activar el audio.');
      else this.#fail('Esa voz falló. Elige otra en Ajustes.');
    };

    this.#synth.speak(utterance);
    setTimeout(() => {
      const stuck = isCurrent() && this.#utterance === utterance && !started;
      if (stuck && !document.hidden) this.#handleStuckVoice(voice);
    }, START_TIMEOUT);
  }

  /** Si la voz elegida no arranca, prueba una vez con la del sistema. */
  #handleStuckVoice(voice) {
    this.status = `${voice?.name ?? 'la voz del sistema'} no arrancó`;
    if (voice) {
      this.#useSystemVoice = true;
      this.play();
    } else {
      this.#fail('La voz no responde. Mira «¿No se oye?» en Ajustes.');
    }
  }

  #advance(session) {
    this.#offset = 0;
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

  #createUtterance(text, voice) {
    const utterance = new SpeechSynthesisUtterance(text);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? SYSTEM_LANG[this.options.getLang()];
    utterance.rate = this.options.getRate();
    this.#utterance = utterance;
    return utterance;
  }

  /** Detiene la voz y dice si había algo sonando. */
  #stopSpeech() {
    this.#session++;
    const wasBusy = Boolean(this.#synth?.speaking || this.#synth?.pending);
    if (wasBusy) this.#synth.cancel();
    return wasBusy;
  }

  /** Si no sonaba nada, actúa ya: iOS exige que la primera voz salga dentro del toque. */
  #afterStop(wasBusy, action) {
    if (wasBusy) setTimeout(action, RESTART_DELAY);
    else action();
  }

  #setPlaying(playing) {
    if (this.playing === playing) return;
    this.playing = playing;
    this.options.onState();
  }

  #fail(message) {
    this.pause();
    this.options.onError(message);
  }
}
