import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcularObjetivos } from '../src/nutricion.js';
import { generarMenu, evaluarMenu, regenerarComida, intercambiar, alternarBloqueo, crearRng } from '../src/generadorMenu.js';
import { parsearJsonLd, calcularReceta, completarReceta, filtrarPorColeccion } from '../src/recetario.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const ingredientes = new Map(leer('ingredientes.json').map((i) => [i.id, i]));
const precios = leer('prices.json').precios;
const recetas = leer('recipes.json').map((r) => completarReceta(r, ingredientes, precios));
const mapa = new Map(recetas.map((r) => [r.id, r]));
const perfil = { sexo: 'hombre', edad: 30, peso: 75, altura: 178, actividad: 'moderado', objetivo: 'mantener',
  dieta: 'omnivora', alergenos: [], noGustan: [], comidasDia: 4, ayuno: 'ninguno', primeraComida: '13:00' };
const obj = calcularObjetivos(perfil);

test('hay al menos 40 recetas con datos calculados', () => {
  assert.ok(recetas.length >= 40);
  for (const r of recetas) assert.ok(r.kcal > 0 && r.ingredientes.length && r.minutos > 0 && r.coste > 0, r.id);
});

test('todos los ingredientes de las recetas existen en la base', () => {
  for (const r of leer('recipes.json')) for (const i of r.ingredientes) assert.ok(ingredientes.has(i.id), `${r.id}: ${i.id}`);
});

test('menú de 7 días con kcal dentro de ±10 % cada día', () => {
  const m = generarMenu(perfil, obj, recetas, { semilla: 42 });
  assert.equal(m.dias.length, 7);
  assert.equal(evaluarMenu(m, obj, mapa).diasOk, 7);
});

test('sin sobras no se repite ninguna comida principal', () => {
  const m = generarMenu(perfil, obj, recetas, { semilla: 7, sobras: false });
  const ids = m.dias.flatMap((d) => d.comidas.filter((e) => e.slot === 'comida').map((e) => e.recetaId));
  assert.equal(new Set(ids).size, ids.length);
});

test('batch cooking reutiliza solo recetas batch', () => {
  const m = generarMenu(perfil, obj, recetas, { semilla: 3, sobras: true });
  for (const e of m.dias.flatMap((d) => d.comidas).filter((x) => x.sobras)) assert.ok(mapa.get(e.recetaId).etiquetas.includes('batch'));
});

test('dieta vegana y alérgenos se respetan', () => {
  const p = { ...perfil, dieta: 'vegana', alergenos: ['soja'] };
  const m = generarMenu(p, calcularObjetivos(p), recetas, { semilla: 5 });
  for (const e of m.dias.flatMap((d) => d.comidas)) {
    const r = mapa.get(e.recetaId);
    assert.ok(r.dietas.includes('vegana') && !r.alergenos.includes('soja'), r.nombre);
  }
});

test('bloqueo se conserva al regenerar; cambiar e intercambiar funcionan', () => {
  let m = generarMenu(perfil, obj, recetas, { semilla: 1 });
  const fijo = m.dias[2].comidas[1].recetaId;
  m = alternarBloqueo(m, 2, 1);
  const m2 = generarMenu(perfil, obj, recetas, { semilla: 99, menuPrevio: m });
  assert.equal(m2.dias[2].comidas[1].recetaId, fijo);
  const m3 = regenerarComida(m2, 0, 0, perfil, obj, recetas, crearRng(5));
  assert.notEqual(m3.dias[0].comidas[0].recetaId, m2.dias[0].comidas[0].recetaId);
  const m4 = intercambiar(m3, { d: 0, i: 1 }, { d: 1, i: 1 });
  assert.equal(m4.dias[0].comidas[1].recetaId, m3.dias[1].comidas[1].recetaId);
});

test('calcularReceta (recetas propias): macros, coste, dieta y alérgenos', () => {
  const r = calcularReceta([{ id: 'aceite', g: 10 }, { id: 'huevo', g: 100 }], ingredientes, precios);
  assert.equal(r.kcal, 231);
  assert.equal(r.p, 12.6);
  assert.equal(r.g, 19.5);
  assert.equal(r.coste, 0.42);
  assert.ok(r.dietas.includes('vegetariana') && !r.dietas.includes('vegana'));
  assert.deepEqual(r.alergenos, ['huevo']);
});

test('parsearJsonLd lee una receta schema.org dentro de HTML', () => {
  const html = `<html><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Recipe","name":"Gazpacho","totalTime":"PT15M","image":["https://x.es/g.jpg"],"recipeIngredient":["1 kg tomate"],"recipeInstructions":[{"@type":"HowToStep","text":"Triturar"}],"nutrition":{"calories":"120 kcal","proteinContent":"3 g"}}]}</script></html>`;
  const r = parsearJsonLd(html);
  assert.equal(r.nombre, 'Gazpacho');
  assert.equal(r.minutos, 15);
  assert.equal(r.kcal, 120);
  assert.equal(r.imagen, 'https://x.es/g.jpg');
  assert.deepEqual(r.pasos, ['Triturar']);
  assert.throws(() => parsearJsonLd('{"@type":"Person"}'));
});

test('colecciones filtran por etiqueta y dieta', () => {
  const v = filtrarPorColeccion(recetas, { dieta: 'vegana' });
  assert.ok(v.length > 0 && v.every((r) => r.dietas.includes('vegana')));
  assert.ok(filtrarPorColeccion(recetas, { etiqueta: 'batch' }).length > 0);
  assert.ok(filtrarPorColeccion(recetas, { etiqueta: 'economica' }).length > 0);
});
