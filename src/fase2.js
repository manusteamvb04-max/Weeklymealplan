/** fase2.js — Arranque de las pestañas Menú y Recetas (carga datos y estilos propios). */
import { cargarDatos } from './recetario.js';
import { iniciarMenu } from './menuUI.js';
import { iniciarRecetas } from './recetasUI.js';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./fase2.css', import.meta.url).href;
document.head.append(css);

try {
  const datos = await cargarDatos(new URL('..', import.meta.url).href.replace(/\/$/, ''));
  iniciarRecetas(document.getElementById('panel-recetas'), datos);
  iniciarMenu(document.getElementById('panel-menu'), datos);
} catch (e) {
  document.getElementById('panel-menu').innerHTML =
    `<p class="errores" role="alert">No se pudieron cargar las recetas: ${e.message}. Abre la app desde un servidor (no con file://).</p>`;
}
