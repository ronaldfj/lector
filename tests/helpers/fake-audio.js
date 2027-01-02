// Dobles de las API de sonido del navegador, para probar el reproductor en Node.
// Hay que importar este archivo antes que js/player.js.

/** Voz del dispositivo. Las pruebas disparan a mano los eventos de `last`. */
export const synth = {
  spoken: [],
  speaking: false,
  paused: false,
  pending: false,
  get last() {
    return this.spoken.at(-1);
  },
  speak(utterance) {
    this.spoken.push(utterance);
    this.speaking = true;
  },
  cancel() {
    this.speaking = false;
  },
  /** La frase actual termina como lo haría en el navegador. */
  finish() {
    this.speaking = false;
    this.last.onend();
  },
  fail(error) {
    this.speaking = false;
    this.last.onerror({ error });
  },
};

class FakeUtterance {
  constructor(text) {
    this.text = text;
  }
}

/** <audio>: el primero que crea cada reproductor es el que suena. */
class FakeAudio {
  static created = [];
  static playError = null;
  paused = true;
  ended = false;
  currentTime = 0;
  constructor(src = '') {
    this.src = src;
    FakeAudio.created.push(this);
  }
  async play() {
    if (FakeAudio.playError) throw FakeAudio.playError;
    this.paused = false;
    this.ended = false;
  }
  pause() {
    this.paused = true;
  }
  finish() {
    this.paused = true;
    this.ended = true;
    this.onended();
  }
}

/** Hilo del modelo de voz: responde con una muestra o con `failure`. */
class FakeWorker {
  static failure = null;
  static requested = [];
  postMessage({ text }) {
    FakeWorker.requested.push(text);
    const data = FakeWorker.failure ?? { samples: new Float32Array(10), sampleRate: 8000 };
    queueMicrotask(() => this.onmessage({ data }));
  }
  terminate() {}
}

export { FakeAudio, FakeWorker };

globalThis.window = { speechSynthesis: synth };
globalThis.document = { hidden: false };
globalThis.SpeechSynthesisUtterance = FakeUtterance;
globalThis.Audio = FakeAudio;
globalThis.Worker = FakeWorker;

export function resetAudio() {
  synth.spoken = [];
  synth.speaking = false;
  document.hidden = false;
  FakeAudio.playError = null;
  FakeWorker.failure = null;
  FakeWorker.requested = [];
}
