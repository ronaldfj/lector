// Convierte archivos (PDF, Word, EPUB, HTML, texto) en texto plano.
// Las librerías están en vendor/ y solo se cargan cuando hacen falta.

import { normalizeText } from './text.js';

/** Error cuyo mensaje se puede enseñar tal cual al usuario. */
export class ImportError extends Error {}

const READERS = {
  pdf: readPdf,
  epub: readEpub,
  docx: readDocx,
  html: readHtml,
  htm: readHtml,
  txt: (file) => file.text(),
  md: (file) => file.text(),
  csv: (file) => file.text(),
};

/** @param onProgress (mensaje) => avance de los archivos largos */
export async function importFile(file, onProgress) {
  const extension = file.name.split('.').pop().toLowerCase();
  const read = READERS[extension] ?? (file.type.startsWith('text/') ? READERS.txt : null);
  if (!read) throw new ImportError('Ese formato no se puede leer. Usa PDF, Word (.docx), EPUB o TXT.');

  let text;
  try {
    text = normalizeText(await read(file, onProgress));
  } catch (error) {
    if (error instanceof ImportError) throw error;
    console.error(error);
    if (error.name === 'PasswordException') {
      throw new ImportError('El PDF tiene contraseña. Quítasela y vuelve a abrirlo.');
    }
    throw new ImportError('No se pudo abrir el archivo. Puede estar dañado.');
  }

  if (!text) {
    throw new ImportError(
      extension === 'pdf'
        ? 'Este PDF no tiene texto: parece escaneado.'
        : 'El archivo no tiene texto.',
    );
  }
  return { title: file.name.replace(/\.[^.]+$/, ''), text };
}

function loadLibrary(fileName, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `vendor/${fileName}`;
    script.onload = () => resolve(window[globalName]);
    script.onerror = () => {
      script.remove();
      reject(new ImportError('No se pudo cargar el lector de ese formato. Revisa tu conexión.'));
    };
    document.head.append(script);
  });
}

async function readPdf(file, onProgress) {
  const pdfjs = await loadLibrary('pdf.min.js', 'pdfjsLib');
  pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  // isEvalSupported: false evita que un PDF malicioso ejecute código.
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;

  let text = '';
  for (let number = 1; number <= pdf.numPages; number++) {
    onProgress(`Abriendo PDF: página ${number} de ${pdf.numPages}`);
    const page = await pdf.getPage(number);
    const pageText = joinPdfItems((await page.getTextContent()).items);
    // Si la página acaba a mitad de frase, la siguiente continúa el mismo párrafo.
    const endsSentence = /[.!?:…»”"]\s*$/.test(pageText);
    text += pageText + (endsSentence ? '\n' : ' ');
    page.cleanup();
  }
  await pdf.destroy();
  return text.replace(/(\p{Ll})-\s+(?=\p{Ll})/gu, '$1'); // une palabras cortadas con guion
}

/** Une los fragmentos de una página; un salto vertical grande es otro párrafo. */
function joinPdfItems(items) {
  let text = '';
  let lastY = null;
  let lineHeight = 12;
  for (const item of items) {
    if (item.str.trim()) {
      const y = item.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > lineHeight * 1.9) text += '\n';
      lastY = y;
      lineHeight = item.height || lineHeight;
    }
    text += item.str + (item.hasEOL ? ' ' : '');
  }
  return text;
}

async function readDocx(file) {
  const mammoth = await loadLibrary('mammoth.browser.min.js', 'mammoth');
  return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
}

async function readHtml(file) {
  return htmlToText(await file.text());
}

async function readEpub(file) {
  const JSZip = await loadLibrary('jszip.min.js', 'JSZip');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const readXml = async (path) =>
    new DOMParser().parseFromString(await zip.file(path).async('string'), 'application/xml');
  const elements = (xml, name) => [...xml.getElementsByTagNameNS('*', name)];

  // container.xml indica dónde está el índice (OPF) y este, el orden de los capítulos.
  const container = await readXml('META-INF/container.xml');
  const opfPath = elements(container, 'rootfile')[0].getAttribute('full-path');
  const opf = await readXml(opfPath);
  const hrefById = new Map(
    elements(opf, 'item').map((item) => [item.getAttribute('id'), item.getAttribute('href')]),
  );

  let text = '';
  for (const reference of elements(opf, 'itemref')) {
    const href = hrefById.get(reference.getAttribute('idref'));
    const chapter = href && zip.file(resolveZipPath(opfPath, href));
    if (chapter) text += `${htmlToText(await chapter.async('string'))}\n`;
  }
  return text;
}

/** Ruta dentro del zip de un enlace relativo a otro archivo. */
function resolveZipPath(basePath, href) {
  return decodeURIComponent(new URL(href, `http://epub/${basePath}`).pathname.slice(1));
}

function htmlToText(html) {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  body.querySelectorAll('script, style, nav').forEach((element) => element.remove());

  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    walker.currentNode.data = walker.currentNode.data.replace(/\s+/g, ' ');
  }
  body.querySelectorAll('td, th').forEach((cell) => cell.after(' '));
  body
    .querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote, div, tr, br')
    .forEach((block) => block.after('\n'));
  return body.textContent;
}
