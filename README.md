# Lector

App web para escuchar textos, PDF, Word y EPUB en voz alta. Está pensada para instalarse en el iPhone y funciona sin conexión. Los textos se guardan solo en el dispositivo.

## Instalar en el iPhone

1. Publica esta carpeta en cualquier alojamiento de archivos estáticos con **HTTPS**.
2. Abre la dirección en Safari.
3. Toca **Compartir** y elige **Añadir a pantalla de inicio**.

Añade tus textos desde la app ya instalada: Safari y la app instalada guardan sus datos por separado.

## Desarrollo

La app no tiene dependencias ni compilación. Solo las pruebas de importación necesitan instalar algo: un navegador.

```sh
npm start          # abre http://localhost:8080
npm test           # pruebas de la lógica, del reproductor y del service worker
npm run build:sw   # obligatorio antes de publicar; antes, sube "version" en package.json
```

Pruebas de importación (PDF, Word y EPUB) en un navegador real:

```sh
npm ci
npx playwright-core install chromium   # solo la primera vez
npm run test:browser                   # con BROWSER=webkit usa el motor de Safari
```

GitHub Actions corre todas las pruebas en cada push y pull request (`.github/workflows/tests.yml`).

`build:sw` cambia la versión de `sw.js`. Sin ese paso, los dispositivos instalados seguirían con la copia antigua. La versión nueva aparece la segunda vez que se abre la app.

## Estructura

| Archivo | Responsabilidad |
| --- | --- |
| `index.html` | Las dos pantallas y el panel de ajustes |
| `js/app.js` | Inicio, navegación y formas de añadir textos |
| `js/library-view.js` | Pantalla "Mis textos" |
| `js/reader-view.js` | Pantalla de lectura y edición |
| `js/text-view.js` | Pintar, resaltar y seguir el texto |
| `js/settings-view.js` | Panel de ajustes: menú y páginas |
| `js/player.js` | Reproductor: frase actual, pausa y saltos |
| `js/silent-track.js` | Evitar que iOS suspenda la app entre frases |
| `js/speech-system.js` | Voz de Apple |
| `js/speech-audio.js` | Voces naturales y de Google: reproduce el audio de cada frase |
| `js/google-voices.js` | Voces de Google Cloud y su tope mensual |
| `js/natural-voices.js` | Descargar voces naturales y generar su audio |
| `js/natural-worker.js` | Hilo que ejecuta el modelo de voz |
| `js/wav.js` | Crear archivos de sonido |
| `js/updates.js` | Versión y actualizaciones |
| `js/voices.js` | Qué voces se ofrecen y cuál se usa |
| `js/backup.js`, `js/backup-view.js` | Copia de seguridad: archivo y panel |
| `js/chapters.js`, `js/chapters-view.js` | Capítulos: posiciones y panel |
| `js/sleep-timer.js`, `js/sleep-view.js` | Temporizador para dormir: cuenta atrás y panel |
| `js/epub.js` | Texto e índice de un EPUB |
| `js/html-text.js` | Texto de una página HTML |
| `js/importers.js` | De archivo a texto |
| `js/text.js` | Idioma, frases y formatos (funciones puras) |
| `js/storage.js` | Preferencias, posiciones y textos guardados |
| `js/flow-wave.js` | Las ondas del reproductor, que muestran el avance |
| `js/outline.js`, `js/wave.js` | La silueta del texto en barras: biblioteca, capítulos y temporizador |
| `js/themes.js`, `css/themes.css` | Paletas de color y modo claro u oscuro |
| `js/wake-lock.js` | Mantener la pantalla encendida |
| `js/ui.js` | Utilidades de interfaz |
| `vendor/` | pdf.js 3.11.174, JSZip 3.10.1 y Mammoth 1.13.1 |
| `fonts/` | [Literata](https://github.com/googlefonts/literata) y [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), con licencia [OFL 1.1](https://openfontlicense.org) |
| `original/` | Versión inicial en un solo archivo |

## Voces naturales

Son voces libres de [Piper](https://huggingface.co/rhasspy/piper-voices) que generan el audio en el propio dispositivo. Al descargar la primera se guardan también 29 MB del motor (`vendor/piper/`); después funcionan sin conexión. Para añadir otra, basta con una línea en `NATURAL_VOICES`, en `js/natural-voices.js`.

La licencia y el origen de cada voz y del motor están en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Voces de Google

Son opcionales. Cada persona conecta en Ajustes su clave de un proyecto de Google Cloud o Firebase con facturación. **Nunca escribas una clave en el código: el repositorio es público.** Conviene restringirla a la API Cloud Text-to-Speech y a la web `https://ronaldfj.github.io/*`. No añadas `/lector/`: el navegador solo envía el dominio y Google rechazaría la clave.

La clave y los textos se guardan en el navegador, y cualquier otra página de `ronaldfj.github.io` podría leerlos. Por eso conviene no publicar más páginas en esa cuenta.

`js/google-voices.js` corta el uso al 90 % de la [cuota gratuita](https://cloud.google.com/text-to-speech/pricing) de cada mes. Solo cuenta lo que gasta cada dispositivo.

## Límites de iOS

- Las voces de Apple se callan en modo silencio y al apagar la pantalla. Las naturales suenan como música.
- Safari decide qué voces ofrece a las páginas web; no siempre incluye las descargadas ni las de Siri.
- Los PDF escaneados no contienen texto y no se pueden leer.

## Licencia

Copyright © 2026 ronaldfj.

Lector es software libre: puedes redistribuirlo y modificarlo según la Licencia Pública General de GNU publicada por la Free Software Foundation, en su versión 3 o, si lo prefieres, en cualquier versión posterior. Se distribuye sin ninguna garantía. El texto completo está en [LICENSE](LICENSE).

Los componentes de `vendor/` y `fonts/` conservan sus propias licencias, detalladas en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). El motor de las voces naturales incluye espeak-ng, bajo GPL 3.0 o posterior; su código fuente está en [vendor/piper/FUENTE.md](vendor/piper/FUENTE.md).
