// Hace que la voz suene aunque el iPhone esté en modo silencio.
//
// iOS silencia la voz de las páginas web, pero no la música. Mientras se lee
// suena en bucle una pista vacía para que iOS trate la app como un reproductor.

const SAMPLE_RATE = 8000;
const TRACK_SECONDS = 60; // con pistas de pocos segundos, WebKit se atasca al repetirlas

let track = null;

/** Hay que llamarla dentro de un toque: iOS no permite iniciar audio de otro modo. */
export function startSilentTrack() {
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  track ??= createTrack();
  track.play().catch(() => {}); // sin la pista se lee igual, salvo en modo silencio
}

export function stopSilentTrack() {
  track?.pause();
}

function createTrack() {
  const audio = new Audio(URL.createObjectURL(createSilentWav(TRACK_SECONDS)));
  audio.loop = true;
  return audio;
}

/** Archivo WAV mono de 16 bits con todas las muestras a cero. */
export function createSilentWav(seconds) {
  const dataSize = SAMPLE_RATE * seconds * 2;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const writeText = (offset, text) =>
    [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // tamaño del bloque de formato
  view.setUint16(20, 1, true); // PCM sin comprimir
  view.setUint16(22, 1, true); // un canal
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // bytes por segundo
  view.setUint16(32, 2, true); // bytes por muestra
  view.setUint16(34, 16, true); // bits por muestra
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);
  return new Blob([view], { type: 'audio/wav' });
}
