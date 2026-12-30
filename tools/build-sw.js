// Actualiza en sw.js la lista de archivos y una versión calculada con su contenido.
// También copia la versión de package.json a js/version.js.
// Con --check solo comprueba que esté al día (lo usan las pruebas).

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['css', 'js', 'fonts', 'icons', 'vendor'];

const { version: appVersion } = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
const versionFile = `${root}js/version.js`;
const versionCode = `// Generado por tools/build-sw.js a partir de package.json.\nexport const VERSION = '${appVersion}';\n`;
if (!process.argv.includes('--check')) writeFileSync(versionFile, versionCode);

const files = ['index.html', 'manifest.webmanifest'];
for (const folder of FOLDERS) {
  // vendor/piper queda fuera: son 29 MB que solo se descargan con las voces naturales.
  const names = readdirSync(root + folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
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
  if (current !== updated || readFileSync(versionFile, 'utf8') !== versionCode) {
    console.error('sw.js o version.js no están al día: ejecuta "npm run build:sw".');
    process.exit(1);
  }
} else {
  writeFileSync(`${root}sw.js`, updated);
  console.log(`sw.js actualizado: ${appVersion} (${version}), ${files.length} archivos`);
}
