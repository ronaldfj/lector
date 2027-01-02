// Lee un libro EPUB: un zip con páginas HTML, su orden de lectura y un índice.

import { chapterMarker, removeMarkerCharacters } from './chapters.js';
import { htmlToText } from './html-text.js';

/** Texto del libro con una marca al principio de cada capítulo (ver chapters.js). */
export async function readEpubText(zip) {
  const book = await openBook(zip);
  const contents = await readContents(book).catch((error) => {
    console.warn('Índice ilegible', error); // el libro se puede leer sin él
    return [];
  });

  let text = '';
  for (const path of book.pages) {
    const html = removeMarkerCharacters(await readPage(zip, path));
    const entries = contents.filter((entry) => entry.path === path);
    text += `${htmlToText(html, (page) => markChapters(page, entries, contents.length > 0))}\n`;
  }
  return text;
}

/** Localiza las páginas, en orden de lectura, y el archivo del índice. */
async function openBook(zip) {
  const container = await readXml(zip, 'META-INF/container.xml');
  const opfPath = elements(container, 'rootfile')[0].getAttribute('full-path');
  const opf = await readXml(zip, opfPath);

  const items = new Map(
    elements(opf, 'item').map((item) => [
      item.getAttribute('id'),
      {
        path: resolveLink(opfPath, item.getAttribute('href')).path,
        type: item.getAttribute('media-type'),
        properties: (item.getAttribute('properties') ?? '').split(/\s+/),
      },
    ]),
  );
  const all = [...items.values()];
  return {
    zip,
    pages: elements(opf, 'itemref')
      .map((reference) => items.get(reference.getAttribute('idref'))?.path)
      .filter((path) => path && zip.file(path)),
    navPath: all.find((item) => item.properties.includes('nav'))?.path, // EPUB 3
    ncxPath: all.find((item) => item.type === 'application/x-dtbncx+xml')?.path, // EPUB 2
  };
}

// --- Índice: lista de { title, level, path, fragment } ---

async function readContents({ zip, navPath, ncxPath }) {
  const fromNav = navPath && zip.file(navPath) ? await readNav(zip, navPath) : [];
  if (fromNav.length) return fromNav;
  return ncxPath && zip.file(ncxPath) ? readNcx(zip, ncxPath) : [];
}

async function readNav(zip, path) {
  const page = new DOMParser().parseFromString(await readPage(zip, path), 'text/html');
  const navs = [...page.querySelectorAll('nav')];
  const nav = navs.find((element) => element.getAttribute('epub:type')?.includes('toc')) ?? navs[0];
  return [...(nav?.querySelectorAll('li > a[href]') ?? [])]
    .map((link) => ({
      title: cleanTitle(link.textContent),
      level: Math.max(0, countAncestors(link, ['ol', 'ul'], nav) - 1),
      ...resolveLink(path, link.getAttribute('href')),
    }))
    .filter((entry) => entry.title);
}

async function readNcx(zip, path) {
  const ncx = await readXml(zip, path);
  return elements(ncx, 'navPoint')
    .map((point) => ({
      title: cleanTitle(elements(point, 'text')[0]?.textContent ?? ''),
      level: countAncestors(point, ['navPoint'], ncx),
      ...resolveLink(path, elements(point, 'content')[0].getAttribute('src')),
    }))
    .filter((entry) => entry.title);
}

function countAncestors(element, names, limit) {
  let count = 0;
  for (let parent = element.parentNode; parent && parent !== limit; parent = parent.parentNode) {
    if (names.includes(parent.localName)) count++;
  }
  return count;
}

const cleanTitle = (title) => removeMarkerCharacters(title).replace(/\s+/g, ' ').trim();

// --- Marcas de capítulo ---

/** Si el libro no trae índice, se usa el primer título de cada página. */
function markChapters(page, entries, hasContents) {
  if (!hasContents) {
    const heading = page.querySelector('h1, h2, h3');
    const title = cleanTitle(heading?.textContent ?? '');
    if (title) heading.before(chapterMarker(0, title));
    return;
  }
  const start = page.createTextNode('');
  page.body.prepend(start);
  for (const { title, level, fragment } of entries) {
    const target = (fragment && page.getElementById(fragment)) || start;
    target.before(chapterMarker(level, title));
  }
}

// --- Utilidades ---

/**
 * Las páginas son XHTML, pero se leen como HTML, que admite libros mal formados.
 * En HTML, `<title/>` no se cierra solo y ocultaría el resto de la página.
 */
async function readPage(zip, path) {
  const xhtml = await zip.file(path).async('string');
  return xhtml.replace(/<(title|script|style|textarea|iframe)(\s[^<>]*)?\/>/gi, '<$1$2></$1>');
}

async function readXml(zip, path) {
  return new DOMParser().parseFromString(await zip.file(path).async('string'), 'application/xml');
}

const elements = (xml, name) => [...xml.getElementsByTagNameNS('*', name)];

/** Ruta dentro del zip y fragmento (#…) de un enlace relativo a otro archivo. */
function resolveLink(basePath, href) {
  const url = new URL(href, `http://epub/${basePath}`);
  return {
    path: decodeURIComponent(url.pathname.slice(1)),
    fragment: decodeURIComponent(url.hash.slice(1)),
  };
}
