# Código fuente del motor de fonemas

`piper_phonemize.wasm`, `piper_phonemize.data` y `../piper_phonemize.js` contienen [espeak-ng](https://github.com/espeak-ng/espeak-ng), bajo la [GPL 3.0 o posterior](../../LICENSE). Son los archivos del paquete npm [`@diffusionstudio/piper-wasm` 1.0.0](https://www.npmjs.com/package/@diffusionstudio/piper-wasm), sin modificar.

Su código fuente se descarga aquí:

| Parte | Código fuente |
| --- | --- |
| espeak-ng, programa | [revisión 0f65aa3](https://github.com/rhasspy/espeak-ng/archive/0f65aa301e0d6bae5e172cc74197d32a6182200f.zip) |
| espeak-ng, datos de idiomas | [revisión 8593723](https://github.com/rhasspy/espeak-ng/archive/8593723f10cfd9befd50de447f14bf0a9d2a14a4.zip) |
| piper-phonemize | [revisión cfff8e5](https://github.com/wide-video/piper-phonemize/archive/cfff8e52ebaea37c7e953ae2d06b174acb827ac4.zip) |
| Instrucciones de compilación (Emscripten 3.1.47) | [README de piper-wasm](https://github.com/diffusionstudio/piper-wasm#readme) |

La primera revisión está fijada en el `CMakeLists.txt` de piper-phonemize. Las otras dos se dedujeron: las instrucciones toman la última revisión disponible en junio de 2024, y estas lo eran.

Si algún enlace deja de funcionar, abre una incidencia en [ronaldfj/lector](https://github.com/ronaldfj/lector/issues).
