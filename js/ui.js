// Utilidades de interfaz compartidas.

export const $ = (id) => document.getElementById(id);

/** Crea un elemento: el('button', { className: 'x', onclick }, 'Texto', otroNodo) */
export function el(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}

let toastTimer;

/**
 * Mensaje breve sobre la pantalla.
 * @param action   { label, run } añade un botón, p. ej. "Deshacer"
 * @param duration milisegundos; 0 lo deja fijo hasta el siguiente mensaje
 */
export function showToast(message, { action, duration = 5000 } = {}) {
  const toast = $('toast');
  toast.replaceChildren(el('span', {}, message));
  if (action) {
    const onclick = () => {
      hideToast();
      action.run();
    };
    toast.append(el('button', { type: 'button', onclick }, action.label));
  }
  toast.hidden = false;
  // Un <dialog> abierto tapa todo lo demás: el aviso se muestra dentro de él.
  (document.querySelector('dialog[open]') ?? document.body).append(toast);
  clearTimeout(toastTimer);
  if (duration) toastTimer = setTimeout(hideToast, duration);
}

export function hideToast() {
  clearTimeout(toastTimer);
  $('toast').hidden = true;
}
