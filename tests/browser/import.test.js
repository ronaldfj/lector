// Importación de archivos en un navegador real, con las librerías de vendor/.

import test, { after, afterEach, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createZip, startApp } from '../helpers/browser.js';
import { createPdf, docxFiles, epubFiles } from '../helpers/files.js';

let app;
let page;

before(async () => (app = await startApp()));
after(() => app?.close());
beforeEach(async () => {
  page = await app.browser.newPage();
  await page.goto(app.url);
});
afterEach(() => page.close());

/** Importa un archivo. Devuelve { title, text, chapters, progress } o { error } con su mensaje. */
function importBytes(name, bytes, type = '') {
  return page.evaluate(async ({ name, base64, type }) => {
    const { importFile, ImportError } = await import('/js/importers.js');
    const data = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const progress = [];
    try {
      const result = await importFile(new File([data], name, { type }), (message) => progress.push(message));
      return { ...result, progress };
    } catch (error) {
      return { error: error instanceof ImportError ? error.message : `inesperado: ${error}` };
    }
  }, { name, base64: Buffer.from(bytes).toString('base64'), type });
}

const importZip = async (name, files) => importBytes(name, await createZip(app.browser, files));

/** Capítulos como [nivel, título, texto que empieza en su posición]. */
const outline = ({ text, chapters }) =>
  chapters.map(({ level, title, start }) => [level, title, text.slice(start).trim().split('\n')[0]]);

// --- PDF ---

test('PDF: une líneas, separa párrafos y conserva los acentos', async () => {
  const result = await importBytes('Mi informe.v2.pdf', createPdf([[
    { text: 'El pingüino comió', y: 780 },
    { text: ' una piña (madura).', y: 766 },
    { text: 'Otro párrafo.', y: 720 },
  ]]));
  assert.equal(result.title, 'Mi informe.v2');
  assert.equal(result.text, 'El pingüino comió una piña (madura).\nOtro párrafo.');
  assert.deepEqual(result.chapters, []);
});

test('PDF: une frases y palabras cortadas entre páginas', async () => {
  const result = await importBytes('libro.PDF', createPdf([
    [{ text: 'La frase conti-', y: 780 }],
    [{ text: 'núa aquí y', y: 780 }],
    [{ text: 'acaba.', y: 780 }],
    [{ text: 'Otra página.', y: 780 }],
  ]));
  assert.equal(result.text, 'La frase continúa aquí y acaba.\nOtra página.');
  assert.equal(result.progress.length, 4);
  assert.equal(result.progress[1], 'Abriendo PDF: página 2 de 4');
});

test('PDF: explica si está escaneado, protegido o dañado', async () => {
  assert.equal((await importBytes('a.pdf', createPdf([[]]))).error, 'Este PDF no tiene texto: parece escaneado.');
  assert.equal(
    (await importBytes('a.pdf', createPdf([[{ text: 'Secreto', y: 780 }]], { locked: true }))).error,
    'El PDF tiene contraseña. Quítasela y vuelve a abrirlo.',
  );
  assert.equal((await importBytes('a.pdf', 'no es un PDF')).error, 'No se pudo abrir el archivo. Puede estar dañado.');
});

// --- Word ---

test('Word: lee los párrafos', async () => {
  const result = await importZip('Carta.docx', docxFiles(['Hola,   Ana:', 'Tom &amp; Jerry llegarán mañana.']));
  assert.equal(result.title, 'Carta');
  assert.equal(result.text, 'Hola, Ana:\n\nTom & Jerry llegarán mañana.');
  assert.deepEqual(result.chapters, []);
});

test('Word: explica si está vacío o dañado, o si es un .doc antiguo', async () => {
  assert.equal((await importZip('a.docx', docxFiles(['']))).error, 'El archivo no tiene texto.');
  assert.equal((await importBytes('a.docx', 'no es un zip')).error, 'No se pudo abrir el archivo. Puede estar dañado.');
  assert.match((await importBytes('a.doc', 'x', 'application/msword')).error, /^Ese formato no se puede leer/);
});

// --- EPUB ---

test('EPUB 3: sigue el orden de lectura y sitúa los capítulos del índice', async () => {
  const result = await importZip('Novela.epub', epubFiles({
    'uno.xhtml': '<h1>Primero</h1><p>Érase una vez.</p><h2 id="b">Parte B</h2><p>Y siguió.</p>',
    'capítulo dos.xhtml': '<h1>Segundo</h1><p>Fin.</p><script>alert(1)</script>',
  }, {
    nav: `<ol><li><a href="uno.xhtml">Capítulo  1</a><ol><li><a href="uno.xhtml#b">Parte B</a></li></ol></li>
      <li><a href="cap%C3%ADtulo%20dos.xhtml">Capítulo 2</a></li></ol>`,
  }));
  assert.equal(result.title, 'Novela');
  assert.deepEqual(result.text.split(/\n+/), ['Primero', 'Érase una vez.', 'Parte B', 'Y siguió.', 'Segundo', 'Fin.']);
  assert.deepEqual(outline(result), [
    [0, 'Capítulo 1', 'Primero'],
    [1, 'Parte B', 'Parte B'],
    [0, 'Capítulo 2', 'Segundo'],
  ]);
});

test('EPUB 2: lee los capítulos del índice NCX', async () => {
  const point = (title, src, children = '') =>
    `<navPoint><navLabel><text>${title}</text></navLabel><content src="${src}"/>${children}</navPoint>`;
  const result = await importZip('viejo.epub', epubFiles(
    { 'a.html': '<p>Inicio.</p><p id="x">Detalle.</p>', 'b.html': '<p>Final.</p>' },
    { ncx: point('Uno', 'a.html', point('Detalle', 'a.html#x')) + point('Dos', 'b.html') },
  ));
  assert.deepEqual(outline(result), [[0, 'Uno', 'Inicio.'], [1, 'Detalle', 'Detalle.'], [0, 'Dos', 'Final.']]);
});

test('EPUB sin índice: usa el primer título de cada página', async () => {
  const result = await importZip('simple.epub', epubFiles({
    'a.html': '<h1>Uno</h1><p>Texto.</p>',
    'b.html': '<p>Sin título.</p>',
    'c.html': '<h2>Tres</h2><p>Más.</p>',
  }));
  assert.deepEqual(outline(result), [[0, 'Uno', 'Uno'], [0, 'Tres', 'Tres']]);
});

test('EPUB: explica si está vacío o dañado', async () => {
  assert.equal((await importZip('a.epub', epubFiles({ 'a.html': '' }))).error, 'El archivo no tiene texto.');
  assert.equal((await importBytes('a.epub', 'no es un zip')).error, 'No se pudo abrir el archivo. Puede estar dañado.');
  assert.equal((await importZip('a.epub', { 'otro.txt': 'x' })).error, 'No se pudo abrir el archivo. Puede estar dañado.');
});

// --- Otros formatos y carga de librerías ---

test('lee HTML y texto, y rechaza lo que no conoce', async () => {
  const html = '<style>p{}</style><h1>Hola</h1><p>Un  <b>texto</b><br>corto.</p>';
  assert.equal((await importBytes('a.html', html)).text, 'Hola\nUn texto\ncorto.');
  assert.equal((await importBytes('a.txt', 'Año\r\nnuevo')).text, 'Año\nnuevo');
  assert.equal((await importBytes('notas.log', 'Hola', 'text/plain')).text, 'Hola');
  assert.match((await importBytes('a.png', 'x', 'image/png')).error, /^Ese formato no se puede leer/);
});

test('si la librería no se descarga, avisa y permite reintentar', async () => {
  const files = docxFiles(['Hola.']);
  await page.route('**/vendor/mammoth*', (route) => route.abort());
  assert.match((await importZip('a.docx', files)).error, /Revisa tu conexión/);
  await page.unroute('**/vendor/mammoth*');
  assert.equal((await importZip('a.docx', files)).text, 'Hola.');
});

// --- Archivos imperfectos ---

test('EPUB: lee las páginas con etiquetas vacías como <title/>', async () => {
  const head = '<title/><script src="a.js"/><style type="text/css" />';
  const files = epubFiles({ 'a.html': '<p>Hola.</p>' }, { head, nav: '<ol><li><a href="a.html">Uno</a></li></ol>' });
  files['OEBPS/nav.xhtml'] = files['OEBPS/nav.xhtml'].replace('<title>Libro</title>', '<title/>');
  const result = await importZip('a.epub', files);
  assert.equal(result.text, 'Hola.');
  assert.deepEqual(outline(result), [[0, 'Uno', 'Hola.']]);
});

test('EPUB: admite un índice hecho con <ul>', async () => {
  const result = await importZip('a.epub', epubFiles({ 'a.html': '<p>Hola.</p><p id="b">Más.</p>' }, {
    nav: '<ul><li><a href="a.html">Uno</a><ul><li><a href="a.html#b">Dos</a></li></ul></li></ul>',
  }));
  assert.equal(result.text, 'Hola.\nMás.');
  assert.deepEqual(outline(result), [[0, 'Uno', 'Hola.'], [1, 'Dos', 'Más.']]);
});

test('TXT y HTML: lee archivos antiguos de Windows', async () => {
  assert.equal((await importBytes('a.txt', Buffer.from('Año', 'latin1'))).text, 'Año');
  assert.equal((await importBytes('a.html', Buffer.from('<p>Año</p>', 'latin1'))).text, 'Año');
});

// --- De principio a fin ---

test('abrir un Word lo muestra en el lector, y reproducir avanza de frase', async () => {
  await page.addInitScript(() => {
    const synth = { speaking: false, getVoices: () => [], cancel() { this.speaking = false; } };
    synth.speak = (utterance) => {
      window.spoken = [...(window.spoken ?? []), utterance];
      synth.speaking = true;
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  });
  await page.reload();
  const buffer = await createZip(app.browser, docxFiles(['Hola mundo. Adiós mundo.']));
  await page.setInputFiles('#filePicker', { name: 'Saludo.docx', mimeType: '', buffer });
  await page.waitForSelector('#play:visible');
  assert.equal(await page.inputValue('#docTitle'), 'Saludo');
  assert.match(await page.textContent('#text'), /Hola mundo\. Adiós mundo\./);

  await page.click('#play');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Pausar');
  await page.evaluate(() => {
    window.speechSynthesis.speaking = false;
    window.spoken[0].onend();
  });
  assert.deepEqual(
    (await page.evaluate(() => window.spoken.map(({ text }) => text.trim()))),
    ['Hola mundo.', 'Adiós mundo.'],
  );
});
