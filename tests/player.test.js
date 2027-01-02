import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeAudio, FakeWorker, resetAudio, synth } from './helpers/fake-audio.js';
import { Player } from '../js/player.js';
import { prefs } from '../js/storage.js';

const RESTART_DELAY = 80;
const START_TIMEOUT = 3500;

const sentences = (...texts) => texts.map((text) => ({ text }));
const APPLE = { name: 'Mónica', lang: 'es-ES' };
const natural = (id) => ({
  engine: 'natural', name: 'Natural', lang: 'es-ES', voiceURI: id, modelUrl: 'https://voz.test/v.onnx',
});
const google = (id) => ({ engine: 'google', name: 'Kore', lang: 'es-ES', voiceURI: id, googleName: id });

/** Reproductor con tres frases y un registro de sus avisos. `voices`: por orden de preferencia. */
function createPlayer(t, { voices = [APPLE], texts = ['Uno.', 'Dos.', 'Tres.'], index = 0 } = {}) {
  resetAudio();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {}); // los fallos provocados no ensucian el informe
  const log = { sentences: [], words: [], states: [], messages: [], finished: 0 };
  const settings = { rate: 1, voices };
  const firstAudio = FakeAudio.created.length;
  const player = new Player({
    getVoice: (excluded) => settings.voices.find((voice) => !excluded.has(voice.engine ?? 'apple')) ?? null,
    getLang: () => 'es',
    getRate: () => settings.rate,
    onSentence: () => log.sentences.push(player.index),
    onWord: (...word) => log.words.push(word),
    onState: () => log.states.push(player.playing),
    onFinish: () => log.finished++,
    onMessage: (message) => log.messages.push(message),
  });
  player.load(sentences(...texts), index);
  return { player, log, settings, audio: FakeAudio.created[firstAudio] };
}

/** Deja que se resuelvan las promesas pendientes. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

// --- Lectura con la voz del dispositivo ---

test('lee las frases en orden y al terminar vuelve al principio', (t) => {
  const { player, log } = createPlayer(t);
  player.play();
  synth.finish();
  synth.finish();
  assert.equal(player.index, 2);
  assert.equal(log.finished, 0);
  synth.finish();
  assert.deepEqual(synth.spoken.map(({ text }) => text), ['Uno.', 'Dos.', 'Tres.']);
  assert.deepEqual(log.sentences, [1, 2]);
  assert.deepEqual(log.states, [true, false]);
  assert.equal(log.finished, 1);
  assert.equal(player.index, 0);
  assert.equal(player.playing, false);
});

test('la primera voz sale sin esperas: iOS lo exige dentro del toque', (t) => {
  const { player } = createPlayer(t);
  player.play();
  assert.equal(synth.spoken.length, 1);
});

test('usa la voz, el idioma y la velocidad elegidos', (t) => {
  const { player, settings } = createPlayer(t);
  settings.rate = 1.5;
  player.play();
  assert.equal(synth.last.voice, APPLE);
  assert.equal(synth.last.lang, 'es-ES');
  assert.equal(synth.last.rate, 1.5);
});

test('sin ninguna voz elegida usa la del sistema en el idioma del texto', (t) => {
  const { player } = createPlayer(t, { voices: [] });
  player.play();
  assert.equal(synth.last.voice, undefined);
  assert.equal(synth.last.lang, 'es-ES');
});

test('no hace nada si no hay frases', (t) => {
  const { player, log } = createPlayer(t, { texts: [] });
  player.toggle();
  player.goTo(3);
  assert.equal(player.playing, false);
  assert.equal(synth.spoken.length, 0);
  assert.deepEqual(log.sentences, []);
});

// --- Pausa y reanudación ---

test('después de pausar sigue desde la misma palabra', (t) => {
  const { player, log } = createPlayer(t, { texts: ['Hola mundo entero.'] });
  player.toggle();
  synth.last.onstart();
  synth.last.onboundary({ name: 'word', charIndex: 5, charLength: 5 });
  player.toggle();
  assert.equal(player.playing, false);
  assert.equal(synth.speaking, false);

  player.toggle();
  assert.equal(synth.last.text, 'mundo entero.');
  synth.last.onboundary({ name: 'word', charIndex: 6 }); // Safari no da la longitud
  assert.deepEqual(log.words, [[5, 5], [11, 7]]);
});

test('ignora los avisos atrasados de una frase ya detenida', (t) => {
  const { player, log } = createPlayer(t);
  player.play();
  const old = synth.last;
  player.pause();
  old.onend();
  old.onerror({ error: 'synthesis-failed' });
  assert.equal(player.index, 0);
  assert.deepEqual(log.messages, []);
});

test('pausar durante la espera entre dos voces cancela la segunda', (t) => {
  const { player } = createPlayer(t);
  player.play();
  player.goTo(1);
  player.pause();
  t.mock.timers.tick(RESTART_DELAY);
  assert.equal(synth.spoken.length, 1);
});

test('cargar otro texto detiene la lectura', (t) => {
  const { player, log } = createPlayer(t);
  player.play();
  player.load(sentences('Otro.', 'Texto.'), 1);
  assert.equal(player.playing, false);
  assert.deepEqual(log.states, [true, false]);
  player.play();
  assert.equal(synth.last.text, 'Texto.');
});

// --- Saltos y cambios de ajustes ---

test('salta de frase sin salirse del texto', (t) => {
  const { player, log } = createPlayer(t);
  player.goTo(99);
  player.goTo(-5);
  assert.deepEqual(log.sentences, [2, 0]);
  assert.equal(synth.spoken.length, 0); // en pausa, saltar no empieza a leer
});

test('al saltar mientras lee, deja a Safari un respiro antes de hablar', (t) => {
  const { player } = createPlayer(t);
  player.play();
  player.goTo(2);
  assert.equal(synth.spoken.length, 1);
  t.mock.timers.tick(RESTART_DELAY);
  assert.equal(synth.last.text, 'Tres.');
});

test('cambiar la velocidad conserva el punto; cambiar la voz repite la frase', (t) => {
  const { player, settings } = createPlayer(t, { texts: ['Hola mundo.'] });
  player.play();
  synth.last.onboundary({ name: 'word', charIndex: 5, charLength: 5 });
  settings.rate = 2;
  player.rateChanged();
  t.mock.timers.tick(RESTART_DELAY);
  assert.equal(synth.last.text, 'mundo.');
  assert.equal(synth.last.rate, 2);

  player.voiceChanged();
  t.mock.timers.tick(RESTART_DELAY);
  assert.equal(synth.last.text, 'Hola mundo.');
});

test('probar una voz detiene la lectura y no cambia la frase', (t) => {
  const { player } = createPlayer(t, { index: 1 });
  player.play();
  player.preview(APPLE, 'Hola, soy tu voz.');
  t.mock.timers.tick(RESTART_DELAY);
  assert.equal(synth.last.text, 'Hola, soy tu voz.');
  synth.finish();
  assert.equal(player.playing, false);
  assert.equal(player.index, 1);
});

// --- Interrupciones y fallos ---

test('una interrupción pausa sin mostrar un error', (t) => {
  for (const code of ['interrupted', 'canceled']) {
    const { player, log } = createPlayer(t);
    player.play();
    synth.fail(code);
    assert.equal(player.playing, false);
    assert.deepEqual(log.messages, []);
    t.mock.timers.reset();
  }
});

test('si iOS corta la voz en segundo plano, la retoma al volver', (t) => {
  const { player } = createPlayer(t);
  player.play();
  player.recover(); // sigue sonando: no se repite
  assert.equal(synth.spoken.length, 1);
  document.hidden = true;
  synth.fail('interrupted');
  assert.equal(player.playing, true);
  document.hidden = false;
  player.recover();
  assert.equal(synth.spoken.length, 2);
  assert.equal(synth.last.text, 'Uno.');
});

test('si el navegador no deja sonar, pide otro toque y no cambia de voz', (t) => {
  const { player, log } = createPlayer(t);
  player.play();
  synth.fail('not-allowed');
  assert.equal(player.playing, false);
  assert.deepEqual(log.messages, ['Toca reproducir otra vez para activar el audio.']);
  assert.equal(synth.spoken.length, 1);
});

test('si la voz no arranca, prueba la del iPhone y después se rinde', (t) => {
  const { player, log } = createPlayer(t);
  player.play();
  t.mock.timers.tick(START_TIMEOUT);
  assert.match(log.messages[0], /Mónica no pudo sonar.*Sigo con la voz del iPhone/);
  t.mock.timers.tick(RESTART_DELAY);
  assert.equal(synth.last.voice, undefined);
  t.mock.timers.tick(START_TIMEOUT);
  assert.equal(log.messages[1], 'La voz no responde. Elige otra en Ajustes.');
  assert.equal(player.playing, false);
});

// --- Voces naturales y de Google ---

test('con una voz natural prepara la frase al abrir, y suena y avanza', async (t) => {
  const { player, audio, settings } = createPlayer(t, { voices: [natural('n1')] });
  settings.rate = 1.25;
  await settle();
  assert.deepEqual(FakeWorker.requested, ['Uno.', 'Dos.', 'Tres.']);
  player.play();
  await settle();
  assert.equal(audio.paused, false);
  assert.equal(audio.playbackRate, 1.25);
  const first = audio.src;
  audio.finish();
  await settle();
  assert.equal(player.index, 1);
  assert.notEqual(audio.src, first);
  assert.equal(FakeWorker.requested.length, 3); // ya estaba generada
  assert.equal(synth.spoken.length, 0);
});

test('con una voz natural, pausar y seguir retoma el segundo exacto', async (t) => {
  const { player, audio } = createPlayer(t, { voices: [natural('n2')] });
  player.play();
  await settle();
  audio.currentTime = 1.5;
  audio.ontimeupdate();
  player.pause();
  assert.equal(audio.paused, true);
  audio.currentTime = 0;
  player.play();
  await settle();
  assert.equal(audio.currentTime, 1.5);
});

test('una llamada pausa la voz natural', async (t) => {
  const { player, audio, log } = createPlayer(t, { voices: [natural('n3')] });
  player.play();
  await settle();
  audio.paused = true;
  audio.onpause();
  assert.equal(player.playing, false);
  assert.deepEqual(log.messages, []);
});

test('si la voz natural falla, sigue la misma frase con la siguiente', async (t) => {
  const { player, log } = createPlayer(t, { voices: [natural('n4'), APPLE] });
  await settle();
  FakeWorker.failure = { error: 'sin memoria' };
  player.load(sentences('Nueva.', 'Otra.'), 0);
  player.play();
  await settle();
  assert.deepEqual(log.messages, ['Natural no pudo sonar. Sigo con Mónica.']);
  assert.equal(synth.last.text, 'Nueva.');
  assert.equal(player.playing, true);
});

test('avisa si el iPhone borró la voz natural', async (t) => {
  const { player, log } = createPlayer(t, { voices: [natural('n5')] });
  await settle();
  FakeWorker.failure = { error: 'falta', missing: true };
  player.load(sentences('Borrada.'), 0);
  await settle();
  assert.deepEqual(log.messages, ['El iPhone borró la voz natural. Descárgala de nuevo en Ajustes.']);
});

test('abrir un texto no gasta caracteres de Google', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('no debe llamar a Google'));
  createPlayer(t, { voices: [google('g1')] });
  await settle();
  assert.equal(fetch.mock.callCount(), 0);
});

test('sin conexión sigue con otra voz y reintenta Google después de pausar', async (t) => {
  prefs.googleKey = 'clave-de-prueba';
  t.after(() => (prefs.googleKey = null));
  let online = false;
  t.mock.method(globalThis, 'fetch', async () => {
    if (!online) throw new TypeError('sin red');
    return Response.json({ audioContent: btoa('mp3') });
  });
  const { player, log, audio } = createPlayer(t, { voices: [google('g2'), APPLE] });
  player.play();
  await settle();
  assert.deepEqual(log.messages, ['No hay conexión con Google. Revisa tu internet. Sigo con Mónica.']);
  assert.equal(synth.last.text, 'Uno.');

  online = true;
  player.pause();
  player.play();
  await settle();
  t.mock.timers.tick(RESTART_DELAY);
  await settle();
  assert.equal(audio.paused, false);
  assert.equal(synth.spoken.length, 1);
});
