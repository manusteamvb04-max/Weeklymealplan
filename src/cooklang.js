/**
 * cooklang.js — Importador de recetas en formato Cooklang (.cook), escrito desde cero a partir de la
 * sintaxis pública del formato (https://cooklang.org). Funciones puras, sin DOM.
 *
 * Sintaxis admitida: metadatos ">> clave: valor" (y bloque "---" al inicio), ingredientes @nombre{cantidad%unidad},
 * utensilios #nombre{}, temporizadores ~{25%minutes}, comentarios "--" y "[- ... -]", notas "> texto".
 */
import { calcularReceta } from './recetario.js';

/* ---------- Normalización y emparejado con nuestra base de ingredientes ---------- */

const quitarAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'of', 'the', 'a', 'fresco', 'fresca', 'picado', 'picada',
  'molido', 'molida', 'grande', 'pequeno', 'pequena', 'maduro', 'madura', 'fresh', 'chopped', 'ground', 'large', 'small', 'ripe',
  'extra', 'virgen', 'virgin', 'peeled', 'pelado', 'pelada', 'sliced', 'diced', 'cooked', 'cocido', 'cocida', 'blanco', 'blanca', 'white', 'free-range']);

function singular(w) {
  if (w.endsWith('ces')) return w.slice(0, -3) + 'z';
  if (/(ones|oes|ales|eres)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
export function tokens(nombre) {
  return quitarAcentos(String(nombre).toLowerCase()).replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean)
    .map(singular).filter((w) => !VACIAS.has(w));
}

/** Alias español/inglés → id de ingrediente (claves ya normalizadas con tokens()). */
const ALIAS = {
  'tomato': 'tomate', 'onion': 'cebolla', 'garlic': 'ajo', 'ajos': 'ajo', 'diente ajo': 'ajo', 'clove garlic': 'ajo', 'garlic clove': 'ajo',
  'egg': 'huevo', 'potato': 'patata', 'papa': 'patata', 'carrot': 'zanahoria', 'spinach': 'espinacas', 'espinaca': 'espinacas',
  'bell pepper': 'pimiento', 'pepper': 'pimiento', 'zucchini': 'calabacin', 'courgette': 'calabacin', 'eggplant': 'berenjena',
  'aubergine': 'berenjena', 'lettuce': 'lechuga', 'cucumber': 'pepino', 'broccoli': 'brocoli', 'mushroom': 'champinon', 'seta': 'champinon',
  'pumpkin': 'calabaza', 'lemon': 'limon', 'orange': 'naranja', 'apple': 'manzana', 'banana': 'platano', 'strawberry': 'fresa', 'avocado': 'aguacate',
  'leek': 'puerro', 'chicken': 'pollo_pechuga', 'pollo': 'pollo_pechuga', 'chicken breast': 'pollo_pechuga', 'chicken thigh': 'pollo_muslo',
  'pork': 'cerdo_lomo', 'cerdo': 'cerdo_lomo', 'beef': 'ternera_picada', 'ternera': 'ternera_picada', 'ground beef': 'ternera_picada',
  'ham': 'jamon', 'octopus': 'pulpo', 'sausage': 'chorizo', 'bacon': 'panceta', 'hake': 'merluza', 'salmon': 'salmon', 'tuna': 'atun',
  'cod': 'bacalao', 'sardine': 'sardinas', 'shrimp': 'gambas', 'prawn': 'gambas', 'gamba': 'gambas', 'milk': 'leche', 'yogurt': 'yogur',
  'yoghurt': 'yogur', 'butter': 'mantequilla', 'cheese': 'queso_curado', 'olive oil': 'aceite', 'oil': 'aceite', 'rice': 'arroz',
  'pasta': 'pasta', 'spaghetti': 'pasta', 'macarrones': 'pasta', 'bread': 'pan', 'oat': 'avena', 'oatmeal': 'avena', 'chickpea': 'garbanzos',
  'garbanzo': 'garbanzos', 'lentil': 'lentejas', 'lenteja': 'lentejas', 'bean': 'alubias', 'alubia': 'alubias', 'judia': 'alubias',
  'green bean': 'judias_verdes', 'quinoa': 'quinoa', 'couscous': 'cuscus', 'almond': 'almendras', 'almendra': 'almendras', 'walnut': 'nueces',
  'nuez': 'nueces', 'honey': 'miel', 'sugar': 'azucar', 'flour': 'harina', 'tofu': 'tofu', 'olive': 'aceitunas', 'aceituna': 'aceitunas',
  'paprika': 'especias', 'pimenton': 'especias', 'cumin': 'especias', 'comino': 'especias', 'oregano': 'especias', 'pepper spice': 'especias',
  'tomato sauce': 'tomate_triturado', 'crushed tomato': 'tomate_triturado', 'passata': 'tomate_triturado', 'sweet potato': 'boniato',
  'batata': 'boniato', 'pea': 'guisantes', 'guisante': 'guisantes', 'chia': 'chia', 'peanut butter': 'cacahuete', 'mantequilla cacahuete': 'cacahuete'
};
const ALIAS_NORM = new Map(Object.entries(ALIAS).map(([k, v]) => [tokens(k).join(' '), v]));

/** Devuelve el id de ingrediente que corresponde a un nombre libre, o null. */
export function emparejar(nombre, db) {
  const q = tokens(nombre);
  if (!q.length) return null;
  const clave = q.join(' ');
  if (ALIAS_NORM.has(clave)) return ALIAS_NORM.get(clave);
  let mejor = null;
  for (const ing of db.values()) {
    const t = tokens(ing.nombre);
    if (t.length && t.every((w) => q.includes(w)) && (!mejor || t.length > mejor.n)) mejor = { id: ing.id, n: t.length };
  }
  if (mejor) return mejor.id;
  for (const w of q) if (ALIAS_NORM.has(w)) return ALIAS_NORM.get(w);
  return null;
}

/* ---------- Cantidades y unidades ---------- */

const UNIDADES_G = { g: 1, gr: 1, gramo: 1, gram: 1, mg: 0.001, kg: 1000, kilo: 1000, oz: 28.35, lb: 453.6, pound: 453.6,
  ml: 1, l: 1000, litro: 1000, liter: 1000, litre: 1000, cl: 10, dl: 100, tsp: 5, cdta: 5, cucharadita: 5, teaspoon: 5,
  tbsp: 15, cda: 15, cucharada: 15, tablespoon: 15, cup: 240, taza: 240, pinch: 0.5, pizca: 0.5 };
const DENSIDAD = { aceite: 0.91, leche: 1.03, miel: 1.4 };
/** Peso medio (g) de una unidad cuando la cantidad viene sin unidad (p. ej. "2 huevos"). */
const PESO_UNIDAD = { huevo: 60, cebolla: 150, ajo: 5, tomate: 120, patata: 170, zanahoria: 80, limon: 100, pimiento: 150, manzana: 180,
  platano: 120, naranja: 200, calabacin: 200, berenjena: 250, aguacate: 150, boniato: 250, puerro: 150, pepino: 200, pan: 30, pulpo: 1500 };

export function cantidadNumerica(s) {
  const t = String(s ?? '').trim().replace(',', '.');
  if (!t || /[^\d./\s-]/.test(t)) return null;
  const rango = /^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/.exec(t);
  if (rango) return (+rango[1] + +rango[2]) / 2;
  const mixta = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (mixta) return +mixta[1] + +mixta[2] / +mixta[3];
  const frac = /^(\d+)\/(\d+)$/.exec(t);
  if (frac) return +frac[1] / +frac[2];
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

/** Convierte cantidad + unidad a gramos; null si no se puede (p. ej. "al gusto"). */
export function cantidadAGramos(cantidad, unidad, id) {
  const n = typeof cantidad === 'number' ? cantidad : cantidadNumerica(cantidad);
  if (n === null) return null;
  const u = quitarAcentos(String(unidad || '').toLowerCase().trim()).replace(/s$/, '').replace(/\.$/, '');
  if (!u) return PESO_UNIDAD[id] ? n * PESO_UNIDAD[id] : null;
  if (!(u in UNIDADES_G)) return PESO_UNIDAD[id] && /^(ud|unidad|unit|piece|pieza|diente|clove|slice|rebanada)$/.test(u) ? n * PESO_UNIDAD[id] : null;
  const esVolumen = ['ml', 'l', 'litro', 'liter', 'litre', 'cl', 'dl', 'tsp', 'cdta', 'cucharadita', 'teaspoon', 'tbsp', 'cda', 'cucharada', 'tablespoon', 'cup', 'taza'].includes(u);
  return n * UNIDADES_G[u] * (esVolumen ? DENSIDAD[id] || 1 : 1);
}

/* ---------- Analizador de sintaxis ---------- */

const RE_ING = /@(?:([^@#~\n{}]+?)\{([^}]*)\}|([\p{L}\p{N}_-]+))(?:\(([^)]*)\))?/gu;
const RE_UTE = /#(?:([^@#~\n{}]+?)\{([^}]*)\}|([\p{L}\p{N}_-]+))/gu;
const RE_TMP = /~([^@#~\n{}]*)\{([^}]*)\}/gu;

/** Analiza el texto de un .cook y devuelve { meta, ingredientes, utensilios, pasos }. */
export function parsearCooklang(fuente) {
  let t = String(fuente).replace(/\r/g, '').replace(/\[-[\s\S]*?-\]/g, '');
  const meta = {};
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(t);
  if (fm) {
    for (const l of fm[1].split('\n')) { const m = /^([^:#]+):\s*(.*)$/.exec(l); if (m) meta[m[1].trim().toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, ''); }
    t = t.slice(fm[0].length);
  }
  const ingredientes = [], utensilios = [], pasos = [];
  let parrafo = [];
  const cerrar = () => {
    if (!parrafo.length) return;
    let s = parrafo.join(' ').trim();
    parrafo = [];
    s = s.replace(RE_ING, (_, n1, q, n2, nota) => {
      const nombre = (n1 || n2).trim();
      const [cant = '', unidad = ''] = (q || '').split('%').map((x) => x.trim());
      ingredientes.push({ nombre, cantidad: cant, unidad, nota: nota || '' });
      return nombre;
    });
    s = s.replace(RE_UTE, (_, n1, _q, n2) => { const n = (n1 || n2).trim(); utensilios.push(n); return n; });
    s = s.replace(RE_TMP, (_, _n, q) => { const [c = '', u = ''] = q.split('%'); return `${c.trim()} ${u.trim()}`.trim(); });
    if (s) pasos.push(s);
  };
  for (const cruda of t.split('\n')) {
    const l = cruda.replace(/(^|\s)--.*$/, '').trim();
    if (!l) { cerrar(); continue; }
    const m = /^>>\s*([^:]+):\s*(.*)$/.exec(l);
    if (m) { meta[m[1].trim().toLowerCase()] = m[2].trim(); continue; }
    if (/^=+[^=]*=*$/.test(l)) { cerrar(); continue; }
    if (l.startsWith('>')) { cerrar(); pasos.push('Nota: ' + l.replace(/^>\s*/, '')); continue; }
    parrafo.push(l);
  }
  cerrar();
  return { meta, ingredientes, utensilios: [...new Set(utensilios)], pasos };
}

/* ---------- De Cooklang a receta de MenúSemanal ---------- */

const CURSO = { breakfast: 'desayuno', desayuno: 'desayuno', lunch: 'comida', comida: 'comida', almuerzo: 'comida', dinner: 'cena', cena: 'cena',
  snack: 'snack', merienda: 'snack', main: 'comida', 'main course': 'comida', dessert: 'snack', postre: 'snack' };

function minutosDe(s) {
  if (!s) return 0;
  const t = String(s).toLowerCase();
  const h = /(\d+(?:[.,]\d+)?)\s*(?:h|hora|hour)/.exec(t), m = /(\d+)\s*(?:m|min)/.exec(t);
  if (h || m) return Math.round((h ? parseFloat(h[1].replace(',', '.')) * 60 : 0) + (m ? +m[1] : 0));
  return Math.round(cantidadNumerica(t) || 0);
}

/**
 * Convierte el texto Cooklang en una receta por ración.
 * Devuelve { receta, avisos[] }. Si algún ingrediente no se reconoce, la receta se marca
 * excluirDelMenu hasta que se revise con «Editar».
 */
export function cooklangAReceta(texto, db, precios = {}) {
  const { meta, ingredientes, pasos } = parsearCooklang(texto);
  const avisos = [];
  const raciones = cantidadNumerica(meta.servings || meta.raciones || meta.serves || meta.yield || meta.porciones) || 0;
  if (!raciones) avisos.push('La receta no indica raciones (servings): se ha supuesto 1.');
  const div = raciones || 1;
  const total = new Map();
  const textoIng = [];
  let pendientes = 0;
  for (const ing of ingredientes) {
    const etiqueta = [ing.cantidad, ing.unidad, ing.nombre].filter(Boolean).join(' ') + (ing.nota ? ` (${ing.nota})` : '');
    const id = emparejar(ing.nombre, db);
    const g = id ? cantidadAGramos(ing.cantidad, ing.unidad, id) : null;
    if (id && g !== null) { total.set(id, (total.get(id) || 0) + g); continue; }
    textoIng.push(etiqueta);
    if (ing.cantidad) { pendientes++; avisos.push(id ? `«${ing.nombre}»: no se pudo convertir "${ing.cantidad} ${ing.unidad}" a gramos.` : `«${ing.nombre}»: ingrediente desconocido (añádelo al editar).`); }
  }
  const calc = calcularReceta([...total].map(([id, g]) => ({ id, g: +(g / div).toFixed(1) })), db, precios);
  const img = /^https:\/\//.test(meta.image || '') ? meta.image : '';
  const receta = {
    id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    nombre: meta.title || meta.name || meta.titulo || 'Receta Cooklang',
    tipo: CURSO[String(meta.course || meta.curso || '').toLowerCase()] || 'comida',
    minutos: minutosDe(meta.time || meta['time required'] || meta.duration || meta.tiempo || meta['total time']) || 30,
    raciones: 1, ...calc, temporada: ['todo'],
    etiquetas: ['cooklang', ...String(meta.tags || meta.etiquetas || '').split(',').map((s) => s.trim()).filter(Boolean)],
    ingredientesTexto: textoIng, pasos, origen: 'usuario', imagen: img, fuente: meta.source || meta.fuente || '',
    excluirDelMenu: calc.kcal === 0 || pendientes > 0
  };
  if (pendientes) avisos.push(`${pendientes} ingrediente(s) sin calcular: abre la receta con «Editar», añádelos y se actualizarán los macros.`);
  return { receta, avisos };
}
