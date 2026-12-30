// Panel "Copia de seguridad".

import { $, bindSheet, showToast } from './ui.js';
import { createBackup, restoreBackup } from './backup.js';

/** @param onRestored () => se añadieron textos */
export function setupBackup(onRestored) {
  bindSheet($('backup'), $('closeBackup'));
  $('openBackup').onclick = () => $('backup').showModal();
  $('saveBackup').onclick = saveBackup;
  $('restoreBackup').onclick = () => $('backupPicker').click();
  $('backupPicker').onchange = async (event) => {
    const [file] = event.target.files;
    if (file && (await restore(file))) onRestored();
    event.target.value = '';
  };
}

async function saveBackup() {
  try {
    const file = await createBackup();
    if (!file) showToast('Aún no hay textos que guardar.');
    else if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else download(file);
  } catch (error) {
    if (error.name === 'AbortError') return; // se cerró el menú de compartir
    console.error(error);
    showToast('No se pudo crear la copia.');
  }
}

/** En navegadores que no pueden compartir archivos. */
function download(file) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

async function restore(file) {
  try {
    const { added, skipped } = await restoreBackup(file);
    $('backup').close();
    showToast(describeResult(added, skipped));
    return true;
  } catch (error) {
    console.error(error);
    showToast('No se pudo restaurar. Elige un archivo creado con «Guardar copia».');
    return false;
  }
}

function describeResult(added, skipped) {
  if (!added) return 'No hay nada que añadir: ya tienes todos los textos de la copia.';
  const restored = added === 1 ? '1 texto recuperado' : `${added} textos recuperados`;
  return skipped ? `${restored}. Los que ya tenías no han cambiado.` : `${restored}.`;
}
