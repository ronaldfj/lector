// Versión instalada y búsqueda de actualizaciones.

import { VERSION } from './version.js';

export { VERSION };

/**
 * Busca una versión nueva y la instala.
 * @returns true si hay que recargar la página para usarla
 */
export async function installUpdate() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return false;
  await registration.update();
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return isNewerInstalled();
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

/**
 * El iPhone puede instalar la versión nueva por su cuenta con la app abierta:
 * los archivos guardados ya son los nuevos, pero en pantalla sigue la anterior.
 */
async function isNewerInstalled() {
  const response = await fetch('js/version.js');
  return response.ok && !(await response.text()).includes(`'${VERSION}'`);
}
