# Lector

App web para escuchar textos, PDF, Word y EPUB en voz alta. Está pensada para instalarse en el iPhone y funciona sin conexión. Los textos se guardan solo en el dispositivo.

## Instalar en el iPhone

1. Publica esta carpeta en cualquier alojamiento de archivos estáticos con **HTTPS**.
2. Abre la dirección en Safari.
3. Toca **Compartir** y elige **Añadir a pantalla de inicio**.

Añade tus textos desde la app ya instalada: Safari y la app instalada guardan sus datos por separado.

## Desarrollo

No hay dependencias que instalar ni compilación.

```sh
npm start          # abre http://localhost:8080
npm test           # pruebas de la lógica de texto y del service worker
npm run build:sw   # obligatorio antes de publicar cualquier cambio
```

`build:sw` cambia la versión de `sw.js`. Sin ese paso, los dispositivos instalados seguirían con la copia antigua. La versión nueva aparece la segunda vez que se abre la app.

## Estructura

| Archivo | Responsabilidad |
| --- | --- |
| `index.html` | Las dos pantallas y el panel de ajustes |
| `js/app.js` | Inicio, navegación y formas de añadir textos |
| `js/library-view.js` | Pantalla "Mis textos" |
| `js/reader-view.js` | Pantalla de lectura y edición |
| `js/text-view.js` | Pintar, resaltar y seguir el texto |
| `js/settings-view.js` | Panel de ajustes |
| `js/player.js` | Reproductor: frase actual, pausa y saltos |
| `js/silent-mode.js` | Que la voz suene con el iPhone en silencio |
| `js/speech-system.js` | Voz del dispositivo |
| `js/speech-google.js` | Voz de Google: descarga y reproduce el audio |
| `js/google-api.js` | Clave, voces y audio de Google Cloud |
| `js/voices.js` | Qué voces se ofrecen y cuál se usa |
| `js/importers.js` | De archivo a texto |
| `js/text.js` | Idioma, frases y formatos (funciones puras) |
| `js/storage.js` | Preferencias, posiciones y textos guardados |
| `js/wake-lock.js` | Mantener la pantalla encendida |
| `js/ui.js` | Utilidades de interfaz |
| `vendor/` | pdf.js 3.11.174, JSZip 3.10.1 y Mammoth 1.13.1 |
| `original/` | Versión inicial en un solo archivo |

## Voces de Google

Son opcionales. Cada persona pone en Ajustes su propia clave de Google Cloud, que se guarda solo en su dispositivo. **Nunca escribas una clave en el código: el repositorio es público.**

Conviene restringir la clave en Google Cloud a la API Cloud Text-to-Speech y a la web `https://ronaldfj.github.io/*`.

## Límites de iOS

- La voz del dispositivo se detiene al bloquear el iPhone o cambiar de app. La pantalla se mantiene encendida al leer y la lectura se retoma al volver.
- Safari decide qué voces ofrece a las páginas web; no siempre incluye las descargadas ni las de Siri.
- Los PDF escaneados no contienen texto y no se pueden leer.
