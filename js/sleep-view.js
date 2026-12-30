// Botón y panel del temporizador para dormir.

import { $, bindSheet, el, showToast } from './ui.js';
import { SleepTimer } from './sleep-timer.js';
import { prefs } from './storage.js';
import { charactersIn } from './text.js';
import { Wave } from './wave.js';

const OPTIONS = [15, 30, 60]; // minutos
const MAX_BARS = 48;

/**
 * @param reader      ReaderView, para enseñar hasta dónde llegará la voz
 * @param stopReading () => detiene la lectura y dice si estaba sonando
 */
export function setupSleepTimer(reader, stopReading) {
  const wave = new Wave($('sleepWave'));
  const render = () => {
    renderButton(timer.minutesLeft);
    if ($('sleep').open) renderPanel(timer.minutesLeft, reader, wave);
  };
  const timer = new SleepTimer({
    onChange: render,
    onExpire: () => {
      if (stopReading()) showToast('El temporizador detuvo la lectura.');
    },
  });

  $('sleepOptions').replaceChildren(
    ...OPTIONS.map((minutes) => {
      const button = el('button', { onclick: () => choose(minutes) }, el('strong', {}, minutes), ' minutos');
      button.dataset.minutes = minutes;
      return button;
    }),
  );
  $('cancelSleep').onclick = () => choose(0);

  function choose(minutes) {
    markOption(minutes);
    if (minutes) timer.start(minutes);
    else timer.cancel();
  }

  bindSheet($('sleep'), $('closeSleep'));
  $('openSleep').onclick = () => {
    if (!timer.minutesLeft) markOption(0);
    wave.draw(reader.text, MAX_BARS);
    $('sleep').showModal();
    render();
  };
  render();
  return timer;
}

function markOption(minutes) {
  for (const button of $('sleepOptions').children) {
    button.setAttribute('aria-pressed', Number(button.dataset.minutes) === minutes);
  }
}

function renderButton(minutes) {
  $('sleepLabel').textContent = minutes ? `${minutes} min` : 'Dormir';
  $('openSleep').classList.toggle('active', minutes > 0);
  $('openSleep').setAttribute(
    'aria-label',
    minutes ? `Temporizador: se detiene en ${minutes} minutos` : 'Temporizador para dormir',
  );
}

function renderPanel(minutes, reader, wave) {
  const end = reader.text.length;
  const stop = reader.position + charactersIn(minutes, prefs.rate);
  $('cancelSleep').hidden = minutes === 0;
  $('sleepTime').textContent = minutes ? `${minutes} min` : 'Sin límite';
  if (minutes && stop < end) {
    $('sleepReach').textContent = 'La voz llegará hasta la barra de color.';
    wave.showStretch(reader.position, stop);
  } else {
    $('sleepReach').textContent = minutes ? 'El texto termina antes.' : 'La lectura sigue hasta el final.';
    wave.showPosition(reader.position);
  }
}
