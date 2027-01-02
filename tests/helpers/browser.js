// Abre la app en un navegador real, servida desde esta carpeta.
// BROWSER elige el motor: chromium (por defecto) o webkit, el de Safari.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import playwright from 'playwright-core';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

export async function startApp() {
  const server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://app').pathname));
    try {
      const body = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
      response.writeHead(200, { 'Content-Type': TYPES[extname(path) || '.html'] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await playwright[process.env.BROWSER || 'chromium'].launch();
  return {
    browser,
    url: `http://127.0.0.1:${server.address().port}/`,
    async close() {
      await browser.close();
      server.closeAllConnections();
      server.close();
    },
  };
}

/** Comprime `files` ({ ruta: contenido }) en una página aparte, para no precargar JSZip en la app. */
export async function createZip(browser, files) {
  const page = await browser.newPage();
  try {
    await page.addScriptTag({ path: join(ROOT, 'vendor/jszip.min.js') });
    const base64 = await page.evaluate((entries) => {
      const zip = new window.JSZip();
      for (const [path, content] of Object.entries(entries)) zip.file(path, content);
      return zip.generateAsync({ type: 'base64' });
    }, files);
    return Buffer.from(base64, 'base64');
  } finally {
    await page.close();
  }
}
