// Tema de la app: paleta de colores y modo claro u oscuro.
// Los colores están en css/themes.css. index.html aplica lo guardado antes de
// pintar, para que no se vea un destello con otro color al abrir.

import { prefs } from './storage.js';

export const PALETTES = [
  { id: 'salvia', name: 'Salvia' },
  { id: 'fenix', name: 'Fénix' },
  { id: 'brasa', name: 'Brasa' },
  { id: 'marea', name: 'Marea' },
];

export const MODES = [
  { id: 'auto', name: 'Automático' }, // sigue al iPhone
  { id: 'light', name: 'Claro' },
  { id: 'dark', name: 'Oscuro' },
];

export function applyTheme() {
  const root = document.documentElement;
  root.dataset.palette = prefs.palette;
  root.dataset.mode = prefs.mode;
  // La barra de estado del iPhone toma el color del fondo.
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
