/**
 * recetario.js — Datos de recetas: carga, recetas propias, colecciones e importación JSON-LD.
 * Inspirado en funciones de Mealie (recetas propias, importación, cookbooks), escrito desde cero.
 * recipes.json solo guarda ingredientes (id + gramos); kcal, macros, dietas, alérgenos y coste
 * se calculan al cargar con calcularReceta(), igual que en las recetas creadas por el usuario.
 */
import { guardar, cargar } from './almacenamiento.js';

const ALERGENOS = ['gluten', 'lacteo', 'huevo', 'frutos_secos', 'pescado', 'marisco', 'soja'];

/** Calcula nutrición, dietas, alérgenos y coste de [{id, g}] por ración. */
export function calcularReceta(ings, db, precios = {}) {
  const t = { kcal: 0, p: 0, c: 0, g: 0, coste: 0 };
  const flags = new Set();
  const lista = [];
  for (const { id, g } of ings) {
    const n = db.get(id);
    if (!n || !(g > 0)) continue;
    t.kcal += (n.kcal * g) / 100; t.p += (n.p * g) / 100; t.c += (n.c * g) / 100; t.g += (n.g * g) / 100;
    t.coste += ((precios[id] || 0) * g) / 1000;
    if (n.flags) flags.add(n.flags);
    lista.push({ id, nombre: n.nombre, g });
  }
  const animal = ['carne', 'pescado', 'marisco'];
  const dietas = ['omnivora'];
  if (!animal.some((a) => flags.has(a))) dietas.push('vegetariana');
  if (![...animal, 'lacteo', 'huevo', 'animal'].some((a) => flags.has(a))) dietas.push('vegana');
  if (!flags.has('gluten')) dietas.push('singluten');
  if (!flags.has('lacteo')) dietas.push('sinlactosa');
  const alergenos = ALERGENOS.filter((a) => flags.has(a)).map((a) => (a === 'lacteo' ? 'lactosa' : a));
  return { kcal: Math.round(t.kcal), p: +t.p.toFixed(1), c: +t.c.toFixed(1), g: +t.g.toFixed(1),
    coste: +t.coste.toFixed(2), dietas, alergenos, ingredientes: lista };
}

/** Completa una receta base: añade valores calculados y etiquetas automáticas. */
export function completarReceta(raw, db, precios = {}) {
  const c = calcularReceta(raw.ingredientes, db, precios);
  const etiquetas = new Set(raw.etiquetas || []);
  if (raw.minutos <= 20) etiquetas.add('rapida');
  if (c.coste > 0 && c.coste <= 1.5) etiquetas.add('economica');
  return { ...raw, ...c, raciones: 1, etiquetas: [...etiquetas], origen: 'base' };
}

export async function cargarDatos(base = '.') {
  const json = (f) => fetch(`${base}/data/${f}`).then((r) => { if (!r.ok) throw new Error(`No se pudo leer ${f}`); return r.json(); });
  const [rec, ing, pr, cfg] = await Promise.all([
    json('recipes.json'), json('ingredientes.json'), json('prices.json'), json('config.json').catch(() => ({ proxyUrl: '' }))
  ]);
  const ingredientes = new Map(ing.map((i) => [i.id, i]));
  const precios = pr.precios || {};
  return { recetasBase: rec.map((r) => completarReceta(r, ingredientes, precios)), ingredientes, precios, config: cfg };
}

export const listarUsuario = () => cargar('recetasUsuario', []);
export const listarRecetas = (datos) => [...datos.recetasBase, ...listarUsuario()];

export function guardarRecetaUsuario(receta) {
  const todas = listarUsuario();
  const i = todas.findIndex((r) => r.id === receta.id);
  if (i >= 0) todas[i] = receta; else todas.push(receta);
  if (!guardar('recetasUsuario', todas)) throw new Error('No hay espacio en el navegador; prueba con una foto más pequeña.');
}
export function borrarRecetaUsuario(id) {
  guardar('recetasUsuario', listarUsuario().filter((r) => r.id !== id));
}
export function duplicarReceta(r) {
  const copia = structuredClone(r);
  copia.id = 'u-' + Date.now().toString(36);
  copia.nombre += ' (copia)';
  copia.origen = 'usuario';
  guardarRecetaUsuario(copia);
  return copia;
}

/* ---------- Importación schema.org/Recipe (JSON-LD) ---------- */

function duracionIso(s) {
  const m = /P(?:T)?(?:(\d+)H)?(?:(\d+)M)?/i.exec(s || '') || [];
  return (+m[1] || 0) * 60 + (+m[2] || 0);
}
const numero = (s) => {
  const m = /[\d.,]+/.exec(String(s ?? ''));
  return m ? parseFloat(m[0].replace(',', '.')) : 0;
};
function aplanarPasos(x) {
  if (!x) return [];
  if (typeof x === 'string') return x.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  return x.flatMap((p) => (typeof p === 'string' ? [p] : p.itemListElement ? aplanarPasos(p.itemListElement) : [p.text || p.name].filter(Boolean)));
}
function buscarReceta(nodo) {
  if (!nodo || typeof nodo !== 'object') return null;
  if (Array.isArray(nodo)) { for (const n of nodo) { const r = buscarReceta(n); if (r) return r; } return null; }
  if ([].concat(nodo['@type'] || []).includes('Recipe')) return nodo;
  return buscarReceta(nodo['@graph']);
}

/** Acepta JSON-LD puro o el HTML completo de una página; devuelve una receta o lanza un error. */
export function parsearJsonLd(texto) {
  const datos = [];
  const bloques = [...texto.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  for (const f of bloques.length ? bloques.map((b) => b[1]) : [texto]) { try { datos.push(JSON.parse(f)); } catch { /* bloque inválido */ } }
  const r = buscarReceta(datos);
  if (!r) throw new Error('No se encontró ninguna receta (schema.org/Recipe) en el texto.');
  const n = r.nutrition || {};
  const kcal = Math.round(numero(n.calories));
  const img = [].concat(r.image || []).map((i) => (typeof i === 'string' ? i : i?.url)).find(Boolean);
  return {
    id: 'u-' + Date.now().toString(36), nombre: String(r.name || 'Receta importada'), tipo: 'comida',
    minutos: duracionIso(r.totalTime) || duracionIso(r.cookTime) || 30, raciones: numero(r.recipeYield) || 1,
    kcal, p: numero(n.proteinContent), c: numero(n.carbohydrateContent), g: numero(n.fatContent),
    coste: 0, dietas: ['omnivora'], alergenos: [], etiquetas: ['importada'], temporada: ['todo'],
    ingredientes: [], ingredientesTexto: [].concat(r.recipeIngredient || []).map(String),
    pasos: aplanarPasos(r.recipeInstructions), origen: 'importada', imagen: img || '',
    excluirDelMenu: kcal === 0 // sin datos nutricionales no entra en el generador
  };
}

/** Importa desde URL usando un proxy propio (p. ej. Cloudflare Worker). Sin proxy no es posible por CORS. */
export async function importarDesdeUrl(url, proxyUrl) {
  if (!proxyUrl) throw new Error('Configura "proxyUrl" en data/config.json o pega el JSON-LD manualmente.');
  const resp = await fetch(`${proxyUrl}?url=${encodeURIComponent(url)}`);
  if (!resp.ok) throw new Error(`El proxy respondió ${resp.status}.`);
  return parsearJsonLd(await resp.text());
}

/* ---------- Colecciones (cookbooks) ---------- */

export const COLECCIONES_BASE = [
  { id: 'rapidas', nombre: 'Rápidas (≤ 20 min)', filtros: { etiqueta: 'rapida' } },
  { id: 'economicas', nombre: 'Económicas', filtros: { etiqueta: 'economica' } },
  { id: 'batch', nombre: 'Batch cooking', filtros: { etiqueta: 'batch' } },
  { id: 'veganas', nombre: 'Veganas', filtros: { dieta: 'vegana' } },
  { id: 'singluten', nombre: 'Sin gluten', filtros: { dieta: 'singluten' } }
];
export const listarColecciones = () => [...COLECCIONES_BASE, ...cargar('colecciones', [])];
export function guardarColeccion(nombre, filtros) {
  const c = cargar('colecciones', []);
  c.push({ id: 'c-' + Date.now().toString(36), nombre, filtros });
  guardar('colecciones', c);
}
export function borrarColeccion(id) {
  guardar('colecciones', cargar('colecciones', []).filter((c) => c.id !== id));
}

export function filtrarPorColeccion(recetas, f = {}) {
  const q = (f.texto || '').toLowerCase();
  return recetas.filter((r) =>
    (!f.tipo || r.tipo === f.tipo) &&
    (!f.etiqueta || r.etiquetas.includes(f.etiqueta)) &&
    (!f.dieta || r.dietas.includes(f.dieta)) &&
    (!f.maxMin || r.minutos <= f.maxMin) &&
    (!q || (r.nombre + ' ' + r.ingredientes.map((i) => i.nombre).join(' ')).toLowerCase().includes(q)));
}
