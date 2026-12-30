// Hilo que convierte texto en audio con Piper, sin trabar la pantalla.
//   1. piper_phonemize (espeak-ng) pasa el texto a fonemas.
//   2. El modelo de voz, con ONNX Runtime, convierte los fonemas en sonido.

importScripts('../vendor/ort.wasm.min.js', '../vendor/piper_phonemize.js');

const BATCH = 40; // frases por lote: cada lote crea una copia del motor de fonemas

let engine = null; // archivos del motor ya cargados
let model = null; // { url, session, config }
let phonemes = new Map(); // texto → fonemas ya calculados

self.onmessage = async ({ data }) => {
  try {
    const cache = await caches.open(data.cacheName);
    engine ??= await loadEngine(cache, data.engineFiles);
    if (model?.url !== data.modelUrl) await loadModel(cache, data);
    if (!phonemes.has(data.text)) await phonemize([data.text, ...data.nextTexts].slice(0, BATCH));
    const samples = await infer(phonemes.get(data.text), data.speaker);
    self.postMessage({ samples, sampleRate: model.config.audio.sample_rate }, [samples.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error), missing: error.name === 'MissingFile' });
  }
};

async function readFile(cache, url) {
  const response = await cache.match(url);
  if (response) return response;
  throw Object.assign(new Error(`Falta ${url}`), { name: 'MissingFile' });
}

async function loadEngine(cache, [ortWasm, phonemizeWasm, phonemizeData]) {
  const read = async (url) => (await readFile(cache, url)).arrayBuffer();
  const toUrl = (buffer) => URL.createObjectURL(new Blob([buffer], { type: 'application/wasm' }));
  ort.env.wasm.numThreads = 1; // varios hilos exigen cabeceras que GitHub Pages no envía
  ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': toUrl(await read(ortWasm)) };
  return { wasmUrl: toUrl(await read(phonemizeWasm)), data: await read(phonemizeData) };
}

async function loadModel(cache, { modelUrl, configUrl }) {
  await model?.session.release();
  model = null;
  phonemes = new Map();
  const config = await (await readFile(cache, configUrl)).json();
  const bytes = await (await readFile(cache, modelUrl)).arrayBuffer();
  const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  model = { url: modelUrl, session, config };
}

/** Calcula los fonemas de varias frases; se obtiene una línea JSON por frase. */
async function phonemize(texts) {
  const lines = [];
  const module = await createPiperPhonemize({
    print: (line) => lines.push(line),
    printErr: (line) => console.warn(line),
    locateFile: () => engine.wasmUrl,
    getPreloadedPackage: () => engine.data,
  });
  module.callMain([
    '-l', model.config.espeak.voice,
    '--input', JSON.stringify(texts.map((text) => ({ text: text.trim() }))),
    '--espeak_data', '/espeak-ng-data',
  ]);
  if (lines.length !== texts.length) throw new Error('No se pudo analizar el texto');
  phonemes = new Map(texts.map((text, i) => [text, JSON.parse(lines[i]).phoneme_ids]));
}

/** @param speaker número de voz, o null si el modelo solo tiene una */
async function infer(ids, speaker) {
  const { noise_scale, length_scale, noise_w } = model.config.inference;
  const inputs = {
    input: new ort.Tensor('int64', ids, [1, ids.length]),
    input_lengths: new ort.Tensor('int64', [ids.length]),
    scales: new ort.Tensor('float32', [noise_scale, length_scale, noise_w]),
  };
  if (speaker !== null) inputs.sid = new ort.Tensor('int64', [speaker]);
  const { output } = await model.session.run(inputs);
  return output.data.slice(); // copia propia, para poder enviarla al otro hilo
}
