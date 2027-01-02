# Avisos de terceros

El código propio de Lector se publica bajo la [GPL 3.0 o posterior](LICENSE). Lector incluye además estos componentes, sin modificar, cada uno con su propia licencia.

| Componente | Archivos | Licencia | Texto |
| --- | --- | --- | --- |
| [espeak-ng](https://github.com/espeak-ng/espeak-ng) | `vendor/piper_phonemize.js`, `vendor/piper/piper_phonemize.*` | GPL 3.0 o posterior | [LICENSE](LICENSE), [código fuente](vendor/piper/FUENTE.md) |
| [piper-phonemize](https://github.com/wide-video/piper-phonemize) y librerías de compilación | Los mismos | MIT y otras permisivas | [piper-phonemize.txt](licenses/piper-phonemize.txt) |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.18.0 | `vendor/ort.wasm.min.js`, `vendor/piper/ort-wasm-simd.wasm` | MIT | [onnxruntime.txt](licenses/onnxruntime.txt), [sus terceros](licenses/onnxruntime-terceros.txt) |
| [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 | `vendor/pdf.min.js`, `vendor/pdf.worker.min.js` | Apache 2.0 | [pdfjs-apache-2.0.txt](licenses/pdfjs-apache-2.0.txt) |
| [JSZip](https://github.com/Stuk/jszip) 3.10.1 | `vendor/jszip.min.js` | MIT | [jszip.txt](licenses/jszip.txt) |
| [Mammoth](https://github.com/mwilliamson/mammoth.js) 1.13.1 | `vendor/mammoth.browser.min.js` | BSD de 2 cláusulas | [mammoth.txt](licenses/mammoth.txt) |
| [Literata](https://github.com/googlefonts/literata) | `fonts/literata.woff2` | OFL 1.1 | [literata-ofl.txt](licenses/literata-ofl.txt) |
| [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) | `fonts/schibsted-grotesk.woff2` | OFL 1.1 | [schibsted-grotesk-ofl.txt](licenses/schibsted-grotesk-ofl.txt) |

## Voces naturales

El repositorio no contiene las voces. La app las descarga de [Piper](https://huggingface.co/rhasspy/piper-voices) cuando alguien las elige.

| Voz | Grabaciones | Voz de partida |
| --- | --- | --- |
| `es_ES-davefx-medium` | [davefx](https://github.com/OHF-Voice/voice-datasets), CC0 | rdh, CC0 |
| `es_ES-sharvard-medium` | [Corpus Sharvard, Universidad de Edimburgo](https://datashare.ed.ac.uk/handle/10283/574), [CC BY 3.0](http://creativecommons.org/licenses/by/3.0/) | [Hi-Fi TTS](https://www.openslr.org/109/), lectora 92 (Cori Samuel), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `es_MX-claude-high` | [HirCoir](https://huggingface.co/spaces/HirCoir/Piper-TTS-Spanish), Apache 2.0 | No documentada |
| `es_MX-ald-medium` | [Ald](https://huggingface.co/datasets/rmcpantoja/Ald_Mexican_Spanish_speech_dataset), [Unlicense](http://unlicense.org) | rdh, CC0 |
| `en_US-ljspeech-medium` | [LJ Speech](https://keithito.com/LJ-Speech-Dataset/), dominio público | Entrenada desde cero |
