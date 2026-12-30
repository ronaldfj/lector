// Versión instalada y búsqueda de actualizaciones.

export { VERSION } from './version.js';

/**
 * Busca una versión nueva y la instala.
 * @returns true si hay que recargar la página para usarla
 */
export async function installUpdate() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return false;
  await registration.update();
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return false;
  await new Promise((resolve, reject) => {
    const check = () => {
      if (worker.state === 'activated') resolve();
      if (worker.state === 'redundant') reject(new Error('La instalación falló'));
    };
    worker.addEventListener('statechange', check);
    check();
  });
  return true;
}
