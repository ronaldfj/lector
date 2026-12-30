// Voz del dispositivo (Web Speech API).
//
// Las dos voces, SystemSpeech y GoogleSpeech, se usan igual:
//   speak({ text, voice, lang, rate, from, onStart, onProgress, onWord, onEnd, onError })
//   stop()   detiene la voz y dice si hay que esperar un poco antes de otro speak()
//   active   si está sonando o a punto de sonar
// `from` es el punto donde reanudar, tal como lo dio onProgress (0 = principio).

const START_TIMEOUT = 3500;
const SYSTEM_LANG = { es: 'es-ES', en: 'en-US' }; // para hablar sin elegir voz

export class SystemSpeech {
  #synth = window.speechSynthesis;
  #request = null;
  #utterance = null; // referencia viva: sin ella Safari puede perder los eventos

  get active() {
    return Boolean(this.#synth?.speaking && !this.#synth.paused);
  }

  /** Aquí `from` es la posición de una letra dentro del texto. */
  speak(request) {
    if (!this.#synth) {
      request.onError('unsupported');
      return;
    }
    this.#request = request;
    const { text, voice, lang, rate, from } = request;
    const isCurrent = () => this.#request === request;
    let started = false;

    const utterance = new SpeechSynthesisUtterance(text.slice(from));
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? SYSTEM_LANG[lang];
    utterance.rate = rate;

    utterance.onstart = () => {
      started = true;
      if (isCurrent()) request.onStart();
    };
    utterance.onboundary = (event) => {
      started = true;
      if (!isCurrent() || event.name === 'sentence') return;
      const start = from + event.charIndex;
      const word = text.slice(start).match(/^\S+/)?.[0] ?? '';
      request.onProgress(start);
      request.onWord(start, event.charLength || word.length);
    };
    utterance.onend = () => isCurrent() && request.onEnd();
    utterance.onerror = (event) => {
      // En segundo plano iOS corta la voz: el reproductor la retoma al volver.
      if (isCurrent() && !document.hidden) request.onError(event.error);
    };

    this.#utterance = utterance;
    this.#synth.speak(utterance);
    setTimeout(() => {
      if (isCurrent() && this.#utterance === utterance && !started && !document.hidden) {
        request.onError('no-start');
      }
    }, START_TIMEOUT);
  }

  stop() {
    this.#request = null;
    const wasBusy = Boolean(this.#synth?.speaking || this.#synth?.pending);
    if (wasBusy) this.#synth.cancel();
    return wasBusy;
  }
}
