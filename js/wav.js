// Convierte muestras de sonido en un archivo WAV mono de 16 bits.

/** @param samples números entre -1 y 1 */
export function encodeWav(samples, sampleRate) {
  const dataSize = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const writeText = (offset, text) =>
    [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // tamaño del bloque de formato
  view.setUint16(20, 1, true); // PCM sin comprimir
  view.setUint16(22, 1, true); // un canal
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes por segundo
  view.setUint16(32, 2, true); // bytes por muestra
  view.setUint16(34, 16, true); // bits por muestra
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);

  const volume = 0.9 / Math.max(0.01, peak(samples)); // mismo volumen en todas las frases
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, sample * volume * 32767, true));
  return new Blob([view], { type: 'audio/wav' });
}

const peak = (samples) => samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
