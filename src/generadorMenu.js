/**
 * generadorMenu.js — Generación del menú semanal (funciones puras, sin DOM).
 * Menú: { dias:[{ comidas:[{ slot, recetaId, factor, bloqueada, sobras }] }] }
 * "factor" = multiplicador de la ración base de la receta (pasos de 0,25).
 */

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const SLOTS_POR_N = {
  2: ['comida', 'cena'],
  3: ['desayuno', 'comida', 'cena'],
  4: ['desayuno', 'comida', 'snack', 'cena'],
  5: ['desayuno', 'snack', 'comida', 'snack', 'cena']
};
const PESO_SLOT = { desayuno: 0.25, comida: 0.38, cena: 0.27, snack: 0.10 };
const MARGEN = 0.10;

const limitar = (x, a, b) => Math.min(b, Math.max(a, x));
const aCuartos = (x) => Math.round(x * 4) / 4;

/** Generador pseudoaleatorio con semilla (mulberry32) para resultados reproducibles. */
export function crearRng(semilla = Date.now()) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function slotsDelDia(n) {
  return SLOTS_POR_N[limitar(Math.round(n) || 3, 2, 5)];
}

/** Reparte las kcal del día entre los slots según su peso relativo. */
export function repartoKcal(slots, kcal) {
  const total = slots.reduce((s, x) => s + PESO_SLOT[x], 0);
  return slots.map((x) => (kcal * PESO_SLOT[x]) / total);
}

/** ¿La receta respeta dieta, alérgenos y alimentos que no gustan? */
export function recetaCumple(r, perfil) {
  if (r.excluirDelMenu) return false;
  if (perfil.dieta && perfil.dieta !== 'omnivora' && !r.dietas.includes(perfil.dieta)) return false;
  if ((perfil.alergenos || []).some((a) => r.alergenos.includes(a))) return false;
  const texto = (r.nombre + ' ' + r.ingredientes.map((i) => i.nombre).join(' ')).toLowerCase();
  return !(perfil.noGustan || []).some((x) => x && texto.includes(x));
}
export const filtrarRecetas = (recetas, perfil) => recetas.filter((r) => recetaCumple(r, perfil));

export function nutricionEntrada(r, factor) {
  return { kcal: r.kcal * factor, p: r.p * factor, c: r.c * factor, g: r.g * factor };
}

export function totalDia(dia, mapa) {
  const t = { kcal: 0, p: 0, c: 0, g: 0 };
  for (const e of dia.comidas) {
    const r = mapa.get(e.recetaId);
    if (!r) continue;
    const n = nutricionEntrada(r, e.factor);
    t.kcal += n.kcal; t.p += n.p; t.c += n.c; t.g += n.g;
  }
  return t;
}

/** Puntuación (menor = mejor): pesa más las kcal que los macros. */
function puntuar(t, obj) {
  const m = obj.macros;
  return 3 * Math.abs(t.kcal - obj.kcal) / obj.kcal
    + Math.abs(t.p - m.proteina) / m.proteina
    + 0.5 * Math.abs(t.c - m.carbos) / m.carbos
    + 0.5 * Math.abs(t.g - m.grasa) / m.grasa;
}

/** Evalúa un día: ¿está dentro del margen ±10 % de kcal? */
export function evaluarDia(dia, obj, mapa) {
  const t = totalDia(dia, mapa);
  const desv = (t.kcal - obj.kcal) / obj.kcal;
  return { total: t, desviacion: desv, ok: Math.abs(desv) <= MARGEN };
}

export function evaluarMenu(menu, obj, mapa) {
  const dias = menu.dias.map((d) => evaluarDia(d, obj, mapa));
  return { dias, diasOk: dias.filter((d) => d.ok).length };
}

function reserva(recetas, tipo) {
  let p = recetas.filter((r) => r.tipo === tipo);
  if (!p.length && tipo === 'snack') p = recetas.filter((r) => r.tipo === 'desayuno');
  if (!p.length) p = recetas.filter((r) => r.tipo === 'comida' || r.tipo === 'cena');
  return p;
}

function factorPara(r, kcalSlot, slot) {
  return limitar(aCuartos(kcalSlot / r.kcal), 0.5, slot === 'snack' ? 2 : 2.5);
}

/** Ajusta (±0,25) los factores no bloqueados mientras mejore la puntuación. */
function ajustar(comidas, obj, mapa) {
  for (let it = 0; it < 30; it++) {
    const base = puntuar(totalDia({ comidas }, mapa), obj);
    let mejor = null;
    comidas.forEach((e, i) => {
      if (e.bloqueada) return;
      for (const d of [-0.25, 0.25]) {
        const f = e.factor + d;
        if (f < 0.5 || f > (e.slot === 'snack' ? 2 : 2.5)) continue;
        const prueba = comidas.map((x, j) => (j === i ? { ...x, factor: f } : x));
        const s = puntuar(totalDia({ comidas: prueba }, mapa), obj);
        if (s < base - 1e-9 && (!mejor || s < mejor.s)) mejor = { i, f, s };
      }
    });
    if (!mejor) break;
    comidas[mejor.i] = { ...comidas[mejor.i], factor: mejor.f };
  }
  return comidas;
}

/**
 * Genera un día probando varios candidatos aleatorios y quedándose con el mejor.
 * @param fijas array (misma longitud que slots) con entradas ya decididas (bloqueadas/sobras) o null
 */
function generarDia({ slots, obj, recetas, mapa, usadas, rand, fijas, intentos = 120 }) {
  const reparto = repartoKcal(slots, obj.kcal);
  let mejor = null;
  for (let n = 0; n < intentos; n++) {
    const enDia = new Set();
    let comidas = slots.map((slot, i) => {
      const f = fijas[i];
      if (f) {
        const r = mapa.get(f.recetaId);
        enDia.add(f.recetaId);
        return { ...f, factor: f.factor ?? factorPara(r, reparto[i], slot) };
      }
      const pool = reserva(recetas, slot);
      let cand = pool.filter((r) => !usadas.has(r.id) && !enDia.has(r.id));
      if (!cand.length) cand = pool.filter((r) => !enDia.has(r.id));
      if (!cand.length) cand = pool;
      const r = cand[Math.floor(rand() * cand.length)];
      enDia.add(r.id);
      return { slot, recetaId: r.id, factor: factorPara(r, reparto[i], slot), bloqueada: false, sobras: false };
    });
    comidas = ajustar(comidas, obj, mapa);
    const repetidas = comidas.filter((e) => !e.sobras && usadas.has(e.recetaId)).length;
    const s = puntuar(totalDia({ comidas }, mapa), obj) + 2 * repetidas;
    if (!mejor || s < mejor.s) mejor = { comidas, s };
  }
  return mejor.comidas;
}

/**
 * Genera el menú de 7 días.
 * opciones: { sobras (batch cooking), semilla, menuPrevio (conserva comidas bloqueadas) }
 */
export function generarMenu(perfil, obj, recetas, opciones = {}) {
  const { sobras = true, semilla, menuPrevio = null } = opciones;
  const rand = crearRng(semilla);
  const validas = filtrarRecetas(recetas, perfil);
  if (validas.length < 4) throw new Error('Hay muy pocas recetas compatibles con tus preferencias.');
  const mapa = new Map(recetas.map((r) => [r.id, r]));
  const n = obj.ayuno?.activo ? obj.ayuno.comidas : perfil.comidasDia;
  const slots = slotsDelDia(n);
  const usadas = new Set();
  const dias = [];

  for (let d = 0; d < 7; d++) {
    const fijas = slots.map(() => null);
    const previo = menuPrevio?.dias?.[d]?.comidas;
    if (previo && previo.length === slots.length) {
      previo.forEach((e, i) => { if (e.bloqueada && e.slot === slots[i] && mapa.has(e.recetaId)) fijas[i] = { ...e }; });
    }
    // Batch cooking: las sobras de la comida batch del día anterior se reutilizan hoy
    if (sobras && d % 2 === 1) {
      const ant = dias[d - 1].find((e) => e.slot === 'comida' && !e.sobras);
      const iC = slots.indexOf('comida');
      if (ant && iC >= 0 && !fijas[iC] && mapa.get(ant.recetaId)?.etiquetas.includes('batch')) {
        fijas[iC] = { slot: 'comida', recetaId: ant.recetaId, factor: null, bloqueada: false, sobras: true };
      }
    }
    const comidas = generarDia({ slots, obj, recetas: validas, mapa, usadas, rand, fijas });
    comidas.forEach((e) => usadas.add(e.recetaId));
    dias.push(comidas);
  }
  return { dias: dias.map((comidas) => ({ comidas })), semilla: semilla ?? null, creado: new Date().toISOString() };
}

/** Cambia una comida concreta por otra receta (mantiene el resto del día). */
export function regenerarComida(menu, d, i, perfil, obj, recetas, rand = crearRng()) {
  const dia = menu.dias[d];
  const actual = dia.comidas[i];
  if (actual.bloqueada) return menu;
  const mapa = new Map(recetas.map((r) => [r.id, r]));
  const validas = filtrarRecetas(recetas, perfil);
  const usadas = new Set(menu.dias.flatMap((x) => x.comidas.map((e) => e.recetaId)));
  const enDia = new Set(dia.comidas.map((e) => e.recetaId));
  let cand = reserva(validas, actual.slot).filter((r) => !usadas.has(r.id));
  if (!cand.length) cand = reserva(validas, actual.slot).filter((r) => !enDia.has(r.id));
  if (!cand.length) return menu;
  const muestra = [...cand].sort(() => rand() - 0.5).slice(0, 30);
  let mejor = null;
  for (const r of muestra) {
    const otros = dia.comidas.filter((_, j) => j !== i).reduce((s, e) => s + mapa.get(e.recetaId).kcal * e.factor, 0);
    const f = factorPara(r, Math.max(obj.kcal - otros, r.kcal * 0.5), actual.slot);
    const comidas = dia.comidas.map((e, j) => (j === i ? { ...e, recetaId: r.id, factor: f, sobras: false } : e));
    const s = puntuar(totalDia({ comidas }, mapa), obj);
    if (!mejor || s < mejor.s) mejor = { comidas, s };
  }
  const nuevo = structuredClone(menu);
  nuevo.dias[d].comidas = ajustar(mejor.comidas, obj, mapa);
  return nuevo;
}

export function alternarBloqueo(menu, d, i) {
  const nuevo = structuredClone(menu);
  nuevo.dias[d].comidas[i].bloqueada = !nuevo.dias[d].comidas[i].bloqueada;
  return nuevo;
}

/** Intercambia dos comidas (arrastrar y soltar). Los slots se mantienen en su sitio. */
export function intercambiar(menu, a, b) {
  const nuevo = structuredClone(menu);
  const ea = nuevo.dias[a.d].comidas[a.i];
  const eb = nuevo.dias[b.d].comidas[b.i];
  for (const k of ['recetaId', 'factor', 'bloqueada', 'sobras']) [ea[k], eb[k]] = [eb[k], ea[k]];
  return nuevo;
}
