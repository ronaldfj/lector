// Mantiene la pantalla encendida mientras se lee: iOS corta la voz al bloquearse.

let wanted = false;
let lock = null;

export async function keepScreenOn(on) {
  wanted = on;
  if (!on) {
    lock?.release().catch(() => {});
    lock = null;
    return;
  }
  if (lock && !lock.released) return;
  try {
    const newLock = await navigator.wakeLock?.request('screen');
    if (wanted) lock = newLock;
    else newLock?.release(); // se pausó mientras se pedía
  } catch {
    // Batería baja o navegador sin soporte: la lectura funciona igual.
  }
}
