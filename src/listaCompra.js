/**
 * listaCompra.js — Lista de la compra a partir del menú semanal (funciones puras, sin DOM).
 *  1) agregarIngredientes: suma ingredientes de todo el menú × factor de ración × personas.
 *  2) descontarDespensa: resta lo que ya tienes en casa.
 *  3) construirLista: agrupa por sección de supermercado y calcula el coste estimado.
 */

export const SECCIONES = [
  { id: 'frutas_verduras', nombre: 'Frutas y verduras' },
  { id: 'carne_pescado', nombre: 'Carne y pescado' },
  { id: 'lacteos_huevos', nombre: 'Lácteos y huevos' },
  { id: 'panaderia', nombre: 'Panadería' },
  { id: 'despensa', nombre: 'Despensa' },
  { id: 'congelados', nombre: 'Congelados' },
  { id: 'otros', nombre: 'Otros' }
];

/** Ingredientes que se compran por unidades: gramos por unidad y etiqueta. */
export const UNIDADES = { huevo: { g: 60, texto: 'huevos' } };

/**
 * Suma las cantidades de todo el menú.
 * @param menu  { dias:[{ comidas:[{ recetaId, factor }] }] }
 * @param recetas Map id → receta con ingredientes [{ id, nombre, g }] (g = gramos por ración base)
 * @returns { items: Map id → { id, nombre, g }, sinIngredientes: string[] }
 */
export function agregarIngredientes(menu, recetas, personas = 1) {
  const items = new Map();
  const sinIngredientes = new Set();
  for (const dia of menu.dias) {
    for (const e of dia.comidas) {
      const r = recetas.get(e.recetaId);
      if (!r) continue;
      if (!r.ingredientes.length) { sinIngredientes.add(r.nombre); continue; }
      for (const ing of r.ingredientes) {
        const prev = items.get(ing.id) || { id: ing.id, nombre: ing.nombre, g: 0 };
        prev.g += ing.g * e.factor * personas;
        items.set(ing.id, prev);
      }
    }
  }
  return { items, sinIngredientes: [...sinIngredientes] };
}

/** Resta la despensa ({ id: gramos }). Devuelve cada ingrediente con necesario, enDespensa y comprar. */
export function descontarDespensa(items, despensa = {}) {
  return [...items.values()].map((it) => {
    const tengo = Math.max(0, +despensa[it.id] || 0);
    return { ...it, necesario: it.g, enDespensa: Math.min(tengo, it.g), comprar: Math.max(0, it.g - tengo) };
  });
}

/** "1,25 kg", "350 g" o "12 huevos": se redondea hacia arriba a un paso práctico de compra. */
export function formatearCantidad(g, id) {
  const u = UNIDADES[id];
  if (u) return `${Math.ceil(g / u.g - 1e-9)} ${u.texto}`;
  if (g >= 1000) return `${(Math.ceil(g / 50) * 50 / 1000).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg`;
  return `${Math.ceil(g / 10) * 10} g`;
}

/** Coste estimado: precio €/kg × kg a comprar. */
export const costeDe = (g, precioKg = 0) => (precioKg * g) / 1000;

/**
 * Construye la lista completa agrupada por secciones.
 * opciones: { personas, despensa, manuales:[{id,nombre,seccion,cantidad,precio}], quitados:[ids] }
 */
export function construirLista(menu, recetas, db, precios = {}, opciones = {}) {
  const { personas = 1, despensa = {}, manuales = [], quitados = [] } = opciones;
  const { items, sinIngredientes } = agregarIngredientes(menu, recetas, personas);
  const filas = descontarDespensa(items, despensa);
  const ocultos = new Set(quitados);
  const porSeccion = new Map(SECCIONES.map((s) => [s.id, []]));
  const cubiertos = [];
  let total = 0;

  for (const f of filas) {
    if (f.comprar <= 0) { cubiertos.push(f.nombre); continue; }
    if (ocultos.has(f.id)) continue;
    const coste = costeDe(f.comprar, precios[f.id]);
    total += coste;
    const sec = porSeccion.has(db.get(f.id)?.seccion) ? db.get(f.id).seccion : 'otros';
    porSeccion.get(sec).push({ id: f.id, nombre: f.nombre, cantidad: formatearCantidad(f.comprar, f.id),
      comprar: f.comprar, enDespensa: f.enDespensa, coste, manual: false });
  }
  for (const m of manuales) {
    const sec = porSeccion.has(m.seccion) ? m.seccion : 'otros';
    total += +m.precio || 0;
    porSeccion.get(sec).push({ id: m.id, nombre: m.nombre, cantidad: m.cantidad || '', comprar: 0, enDespensa: 0, coste: +m.precio || 0, manual: true });
  }
  const secciones = SECCIONES.map((s) => ({ ...s, items: porSeccion.get(s.id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) }))
    .filter((s) => s.items.length);
  return { secciones, total: +total.toFixed(2), cubiertos, sinIngredientes,
    nItems: secciones.reduce((n, s) => n + s.items.length, 0) };
}
