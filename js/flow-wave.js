// Las ondas del reproductor: tres curvas suaves que fluyen mientras suena la voz
// y se calman al pausar. Lo ya leído va en el color de acento.

const LINES = [
  { length: 92, speed: 1.9, height: 1, phase: 0 }, // la principal: lleva el punto
  { length: 128, speed: -1.3, height: 0.8, phase: 2 },
  { length: 70, speed: 2.6, height: 0.55, phase: 4 },
];
const CALM = 0.4; // altura de las ondas en pausa
const STEP = 4; // píxeles entre puntos de la curva
const MARGIN = 10; // sitio para el punto en los extremos
const SETTLED = 0.001;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export class FlowWave {
  #playing = false;
  #energy = CALM; // de CALM a 1
  #progress = 0; // lo que se ve; se desliza hacia #target
  #target = 0;
  #time = 0;
  #lastFrame = 0;
  #frame = null;

  /** @param svg elemento con tres .flow-line, un .flow-dot y el degradado #flowColor */
  constructor(svg) {
    this.svg = svg;
    this.lines = [...svg.querySelectorAll('.flow-line')];
    this.dot = svg.querySelector('.flow-dot');
    this.gradient = svg.querySelector('linearGradient');
    new ResizeObserver(() => this.#draw()).observe(svg);
  }

  /** @param progress de 0 a 1. Con `instant` no se desliza: al abrir un texto o arrastrar. */
  setProgress(progress, { instant = false } = {}) {
    this.#target = progress;
    if (instant) this.#progress = progress;
    this.#start();
  }

  /** Avance, de 0 a 1, que corresponde a un punto horizontal de la pantalla. */
  progressAt(clientX) {
    const { left, width } = this.svg.getBoundingClientRect();
    return Math.min(Math.max((clientX - left - MARGIN) / (width - 2 * MARGIN), 0), 1);
  }

  setPlaying(playing) {
    this.#playing = playing;
    this.#start();
  }

  #start() {
    if (reducedMotion.matches) {
      this.#progress = this.#target;
      this.#draw();
      return;
    }
    if (this.#frame) return;
    this.#lastFrame = performance.now();
    this.#frame = requestAnimationFrame((now) => this.#animate(now));
  }

  #animate(now) {
    const seconds = Math.min(Math.max(now - this.#lastFrame, 0) / 1000, 0.05);
    this.#lastFrame = now;
    const energy = this.#playing ? 1 : CALM;
    this.#energy += (energy - this.#energy) * (1 - Math.exp(-4 * seconds));
    this.#progress += (this.#target - this.#progress) * (1 - Math.exp(-6 * seconds));
    this.#time += (seconds * (this.#energy - CALM)) / (1 - CALM); // en pausa se detiene poco a poco
    this.#draw();

    // En reposo no se gasta batería.
    const settled = Math.abs(energy - this.#energy) + Math.abs(this.#target - this.#progress) < SETTLED;
    this.#frame = this.#playing || !settled ? requestAnimationFrame((next) => this.#animate(next)) : null;
  }

  #draw() {
    const { clientWidth: width, clientHeight: height } = this.svg;
    if (!width) return; // pantalla oculta
    this.lines.forEach((line, index) => {
      let path = '';
      for (let x = 0; x < width + STEP; x += STEP) {
        path += `${x ? 'L' : 'M'}${x} ${this.#heightAt(x, LINES[index], width, height).toFixed(2)}`;
      }
      line.setAttribute('d', path);
    });
    const x = MARGIN + this.#progress * (width - 2 * MARGIN);
    this.dot.setAttribute('cx', x);
    this.dot.setAttribute('cy', this.#heightAt(x, LINES[0], width, height));
    this.gradient.setAttribute('x1', x - 1);
    this.gradient.setAttribute('x2', x + 1);
  }

  #heightAt(x, { length, speed, height, phase }, width, total) {
    const edges = Math.sqrt(Math.sin(Math.PI * Math.min(Math.max(x / width, 0), 1))); // planas en los extremos
    const swell = 0.65 + 0.35 * Math.sin(x / 47 + phase - this.#time * 0.8);
    const size = (total / 2 - MARGIN) * height * edges * swell * this.#energy;
    return total / 2 + size * Math.sin((x / length) * 2 * Math.PI + phase - this.#time * speed);
  }
}
