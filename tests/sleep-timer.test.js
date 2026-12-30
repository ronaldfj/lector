import test from 'node:test';
import assert from 'node:assert/strict';
import { SleepTimer } from '../js/sleep-timer.js';

const MINUTE = 60_000;

function createTimer(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const timer = new SleepTimer({ onChange: () => {}, onExpire: () => timer.expired++ });
  timer.expired = 0;
  return timer;
}

test('avisa una sola vez al acabar', (t) => {
  const timer = createTimer(t);
  timer.start(15);
  t.mock.timers.tick(14.5 * MINUTE);
  assert.equal(timer.minutesLeft, 1);
  assert.equal(timer.expired, 0);
  t.mock.timers.tick(5 * MINUTE);
  assert.equal(timer.expired, 1);
  assert.equal(timer.minutesLeft, 0);
});

test('acierta aunque el reloj se haya congelado en segundo plano', (t) => {
  const timer = createTimer(t);
  timer.start(15);
  t.mock.timers.setTime(20 * MINUTE); // pasa el tiempo sin que salte el intervalo
  assert.equal(timer.expired, 0);
  timer.check(); // lo que ocurre al empezar la siguiente frase
  assert.equal(timer.expired, 1);
});

test('se puede cancelar y reiniciar', (t) => {
  const timer = createTimer(t);
  timer.start(15);
  timer.cancel();
  t.mock.timers.tick(20 * MINUTE);
  timer.start(15);
  t.mock.timers.tick(10 * MINUTE);
  timer.start(30);
  t.mock.timers.tick(29 * MINUTE);
  assert.equal(timer.expired, 0);
  t.mock.timers.tick(MINUTE);
  assert.equal(timer.expired, 1);
});
