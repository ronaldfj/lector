// Extrae el texto de una página HTML, con un salto de línea por bloque.

/** @param prepare (document) => cambios en la página antes de extraer el texto */
export function htmlToText(html, prepare) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  prepare?.(page);
  const { body } = page;
  body.querySelectorAll('script, style, nav').forEach((element) => element.remove());

  const walker = page.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    walker.currentNode.data = walker.currentNode.data.replace(/\s+/g, ' ');
  }
  body.querySelectorAll('td, th').forEach((cell) => cell.after(' '));
  body
    .querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote, div, tr, br')
    .forEach((block) => block.after('\n'));
  return body.textContent;
}
