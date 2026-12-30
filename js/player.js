// Motor de lectura en voz alta. No toca la página: avisa con callbacks.

const RESTART_DELAY = 80; // Safari ignora speak() justo después de cancel().
const START_TIMEOUT = 6000;

export class Player {
  playing = false;
  index = 0; // frase actual
  #offset = 0; // posición de la última palabra dentro de la frase
  #sentences = [];
  #session = 0; // cambia al parar; invalida los eventos de lecturas anteriores
  #utterance = null; // referencia viva: sin ella Safari puede perder los eventos
  #synth = window.speechSynthesis;

  /**
   * @param getVoice    () => voz a utilizar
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
    if (!this.options.getVoice()) {
      this.#fail('No hay voces disponibles. Cierra la app, vuelve a abrirla e inténtalo de nuevo.');
      return;
    }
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
    if (this.playing) this.play();
  }

  /** iOS corta la voz en segundo plano: al volver se retoma donde iba. */
  recover() {
    if (this.playing && (!this.#synth.speaking || this.#synth.paused)) this.play();
  }

  /** Muestra breve de una voz. */
  preview(voice, text) {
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
    const utterance = this.#createUtterance(sentence.text.slice(base), this.options.getVoice());
    const isCurrent = () => session === this.#session;
    let started = false;

    utterance.onstart = () => (started = true);

    utterance.onboundary = (event) => {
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
      if (event.error === 'interrupted' || event.error === 'canceled') this.pause();
      else if (event.error === 'not-allowed') this.#fail('Toca reproducir otra vez para activar el audio.');
      else this.#fail('Esa voz falló. Elige otra en Ajustes.');
    };

    this.#synth.speak(utterance);
    setTimeout(() => {
      const stuck = isCurrent() && this.#utterance === utterance && !started && !this.#synth.speaking;
      if (stuck && !document.hidden) this.#fail('Esa voz no responde. Elige otra en Ajustes.');
    }, START_TIMEOUT);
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
    utterance.voice = voice;
    utterance.lang = voice.lang;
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
