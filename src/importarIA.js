/**
 * importarIA.js — Convierte la respuesta del Worker de IA en una receta de MenúSemanal.
 * Los ingredientes se emparejan con nuestra base y las calorías/macros se calculan con ella.
 * Si no se reconocen todos, se usan las cifras aproximadas de la IA (receta «importada», editable).
 */
import { emparejar, cantidadAGramos } from './cooklang.js';
import { calcularReceta } from './recetario.js';

const TIPOS = ['desayuno', 'comida', 'cena', 'snack'];

export function iaAReceta(resp, db, precios = {}) {
  const x = resp.receta || {};
  const avisos = ['Valores aproximados: revisa ingredientes y cantidades antes de usar la receta en tu menú.'];
  const raciones = x.raciones > 0 ? x.raciones : 0;
  if (!raciones) avisos.push('No se detectaron raciones: se ha supuesto 1.');
  const div = raciones || 1;
  const total = new Map();
  const lineas = [];
  let pendientes = 0;
  for (const ing of x.ingredientes || []) {
    lineas.push([ing.cantidad, ing.unidad, ing.nombre].filter((v) => v !== null && v !== undefined && v !== '').join(' '));
    const id = emparejar(ing.nombre, db);
    const g = id ? cantidadAGramos(ing.cantidad, ing.unidad, id) : null;
    if (id && g !== null) total.set(id, (total.get(id) || 0) + g); else pendientes++;
  }
  const calc = calcularReceta([...total].map(([id, g]) => ({ id, g: +(g / div).toFixed(1) })), db, precios);
  const completo = pendientes === 0 && calc.kcal > 0;
  const est = x.estimacion;
  const base = {
    id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nombre: x.nombre || 'Receta importada',
    tipo: TIPOS.includes(x.tipo) ? x.tipo : 'comida', minutos: x.minutos || 30, raciones: 1, temporada: ['todo'],
    pasos: x.pasos || [], imagen: /^https:\/\//.test(resp.imagen || '') ? resp.imagen : '', fuente: resp.fuente || ''
  };
  if (completo) {
    return { receta: { ...base, ...calc, etiquetas: ['importada', 'ia'], ingredientesTexto: [], origen: 'usuario', excluirDelMenu: false }, avisos };
  }
  avisos.push(`${pendientes} ingrediente(s) no se reconocieron: se usan las cifras estimadas por la IA${est ? '' : ' (no hay ninguna: la receta queda fuera del menú)'}.`);
  return {
    receta: { ...base, kcal: est?.kcal || 0, p: est?.p || 0, c: est?.c || 0, g: est?.g || 0, coste: 0, dietas: ['omnivora'], alergenos: [],
      etiquetas: ['importada', 'ia', 'estimado-ia'], ingredientes: [], ingredientesTexto: lineas, origen: 'importada', excluirDelMenu: !est?.kcal },
    avisos
  };
}

/** Llama al Worker (?modo=ia) y devuelve { receta, avisos }. */
export async function importarConIA(url, proxyUrl, db, precios) {
  if (!proxyUrl) throw new Error('Falta "proxyUrl" en data/config.json: despliega el Worker de IA y pon su dirección ahí.');
  const r = await fetch(`${proxyUrl}?modo=ia&url=${encodeURIComponent(url)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `El Worker respondió ${r.status}.`);
  return iaAReceta(j, db, precios);
}
