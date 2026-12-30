// Cuenta atrás del temporizador para dormir. Sin DOM.
//
// Guarda la hora de fin en vez de contar segundos: con la pantalla apagada iOS
// puede retrasar los relojes, y así el siguiente aviso siempre acierta.

const MINUTE = 60_000;
const CHECK_INTERVAL = 1000;

export class SleepTimer {
  #end = null; // hora de fin en milisegundos, o null si está apagado
  #interval = null;

  /**
   * @param onChange () => se encendió, se apagó o pasó un segundo
   * @param onExpire () => se acabó el tiempo
   */
  constructor({ onChange, onExpire }) {
    this.onChange = onChange;
    this.onExpire = onExpire;
  }

  /** Minutos que faltan, redondeados hacia arriba; 0 si está apagado. */
  get minutesLeft() {
    return this.#end === null ? 0 : Math.max(0, Math.ceil((this.#end - Date.now()) / MINUTE));
  }

  start(minutes) {
    clearInterval(this.#interval);
    this.#end = Date.now() + minutes * MINUTE;
    this.#interval = setInterval(() => this.check(), CHECK_INTERVAL);
    this.onChange();
  }

  cancel() {
    clearInterval(this.#interval);
    this.#end = null;
    this.onChange();
  }

  check() {
    if (this.#end === null) return;
    if (Date.now() < this.#end) {
      this.onChange();
      return;
    }
    this.cancel();
    this.onExpire();
  }
}
