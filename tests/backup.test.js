import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/backup.js';

const backup = (docs) => JSON.stringify({ app: 'lector', format: 1, docs });

test('lee los textos válidos y descarta el resto', () => {
  const valid = { id: 'abc1', title: 'T', text: 'Hola', chapters: [{ title: 'A', level: 0, start: 0 }, {}], updatedAt: 5, position: 2 };
  const { docs } = parseBackup(backup([valid, { id: '__proto__', text: 'x' }, { id: 'b', text: 3 }, { text: 'sin id' }, null]));
  assert.deepEqual(docs, [{ ...valid, chapters: [valid.chapters[0]] }]);
});

test('rechaza archivos que no son una copia', () => {
  for (const json of ['no es json', 'null', '{}', '{"app":"otra","format":1,"docs":[]}']) {
    assert.throws(() => parseBackup(json));
  }
});

test('lee el contador de Google y acepta copias que no lo llevan', () => {
  const read = (googleUsage) =>
    parseBackup(JSON.stringify({ app: 'lector', format: 1, docs: [], googleUsage })).googleUsage;
  assert.deepEqual(read({ month: '2026-12', characters: 1234 }), { month: '2026-12', characters: 1234 });
  assert.deepEqual(read(undefined), { month: '', characters: 0 });
  assert.equal(read({ month: '2026-12', characters: 'x' }).characters, 0);
});
