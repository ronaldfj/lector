// Botón y panel del temporizador para dormir.

import { $, bindSheet, el, showToast } from './ui.js';
import { SleepTimer } from './sleep-timer.js';

const OPTIONS = [15, 30, 60]; // minutos

/** @param stopReading () => detiene la lectura y dice si estaba sonando */
export function setupSleepTimer(stopReading) {
  const timer = new SleepTimer({
    onChange: () => renderButton(timer),
    onExpire: () => {
      if (stopReading()) showToast('El temporizador detuvo la lectura.');
    },
  });

  const choose = (action) => () => {
    action();
    $('sleep').close();
  };
  $('sleepOptions').replaceChildren(
    ...OPTIONS.map((minutes) =>
      el('button', { className: 'sheet-option', onclick: choose(() => timer.start(minutes)) }, `${minutes} minutos`),
    ),
  );
  $('cancelSleep').onclick = choose(() => timer.cancel());

  bindSheet($('sleep'), $('closeSleep'));
  $('openSleep').onclick = () => $('sleep').showModal();
  renderButton(timer);
  return timer;
}

function renderButton(timer) {
  const minutes = timer.minutesLeft;
  $('sleepLabel').textContent = minutes ? `${minutes} min` : 'Dormir';
  $('openSleep').classList.toggle('active', minutes > 0);
  $('openSleep').setAttribute(
    'aria-label',
    minutes ? `Temporizador: se detiene en ${minutes} minutos` : 'Temporizador para dormir',
  );
  $('cancelSleep').hidden = minutes === 0;
}
