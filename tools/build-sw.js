// Actualiza en sw.js la lista de archivos y una versión calculada con su contenido.
// Con --check solo comprueba que esté al día (lo usan las pruebas).

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['css', 'js', 'icons', 'vendor'];

const files = ['index.html', 'manifest.webmanifest'];
for (const folder of FOLDERS) {
  const names = readdirSync(root + folder).filter((name) => !name.startsWith('.')).sort();
  files.push(...names.map((name) => `${folder}/${name}`));
}

const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(root + file));
const version = hash.digest('hex').slice(0, 12);

const list = ['./', ...files].map((file) => `  '${file}',\n`).join('');
const current = readFileSync(`${root}sw.js`, 'utf8');
const updated = current
  .replace(/const VERSION = .*;/, `const VERSION = '${version}';`)
  .replace(/const FILES = \[[^\]]*\];/, `const FILES = [\n${list}];`);

if (process.argv.includes('--check')) {
  if (current !== updated) {
    console.error('sw.js no está al día: ejecuta "npm run build:sw".');
    process.exit(1);
  }
} else {
  writeFileSync(`${root}sw.js`, updated);
  console.log(`sw.js actualizado: versión ${version}, ${files.length} archivos`);
}
