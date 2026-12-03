/** fase2.js — Arranque de las pestañas Menú, Recetas y Lista de la compra, exportación, Cooklang, IA y estilos. */
import { cargarDatos, completarReceta } from './recetario.js';
import { iniciarMenu } from './menuUI.js';
import { iniciarRecetas } from './recetasUI.js';
import { iniciarCompra } from './compraUI.js';
import { iniciarExportacion } from './exportUI.js';
import { iniciarCooklang } from './cooklangUI.js';
import { iniciarImportarIA } from './importarIAUI.js';

for (const archivo of ['./fase2.css', './fase3.css', './fase4.css', './fase5.css']) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL(archivo, import.meta.url).href;
  document.head.append(css);
}

/** Lee un JSON de data/ pidiendo al navegador que revalide la caché (GitHub Pages cachea unos minutos). */
const leerJson = (base, f) => fetch(`${base}/data/${f}.json`, { cache: 'no-cache' })
  .then((r) => { if (!r.ok) throw new Error(`${f} (${r.status})`); return r.json(); });

/** Recarga config.json sin caché y avisa en consola si no se puede leer. */
async function recargarConfig(base, datos) {
  try {
    datos.config = await leerJson(base, 'config');
  } catch (e) {
    console.warn('No se pudo leer data/config.json:', e.message);
  }
}

/** Añade las recetas, ingredientes y precios de los archivos *-extra.json (recetas de dominio público, etc.). */
async function cargarExtras(base, datos) {
  try {
    const [ing, pr, rec] = await Promise.all([leerJson(base, 'ingredientes-extra'), leerJson(base, 'prices-extra'), leerJson(base, 'recipes-extra')]);
    ing.forEach((i) => datos.ingredientes.set(i.id, i));
    Object.assign(datos.precios, pr.precios || {});
    datos.recetasBase.push(...rec.map((r) => completarReceta(r, datos.ingredientes, datos.precios)));
  } catch (e) {
    console.warn('Sin datos extra:', e.message);
  }
}

try {
  const base = new URL('..', import.meta.url).href.replace(/\/$/, '');
  const datos = await cargarDatos(base);
  await recargarConfig(base, datos);
  await cargarExtras(base, datos);
  iniciarRecetas(document.getElementById('panel-recetas'), datos);
  iniciarMenu(document.getElementById('panel-menu'), datos);
  iniciarCompra(document.getElementById('panel-compra'), datos);
  iniciarExportacion(datos);
  iniciarCooklang(datos);
  iniciarImportarIA(datos);
} catch (e) {
  document.getElementById('panel-menu').innerHTML =
    `<p class="errores" role="alert">No se pudieron cargar las recetas: ${e.message}. Abre la app desde un servidor (no con file://).</p>`;
}
