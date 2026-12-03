import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsearCooklang, cooklangAReceta, emparejar, cantidadNumerica, cantidadAGramos, tokens } from '../src/cooklang.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const db = new Map([...leer('ingredientes.json'), ...leer('ingredientes-extra.json')].map((i) => [i.id, i]));
const precios = { ...leer('prices.json').precios, ...leer('prices-extra.json').precios };

const TORTILLA = `>> title: Tortilla de patatas
>> servings: 2
>> course: dinner
>> time: 40 minutes
>> tags: clasica, espanola
-- esto es un comentario
Pela @patatas{400%g} y córtalas. [- comentario en bloque -]

Fríe en @aceite de oliva{30%ml} en una #sartén{} durante ~{20%minutos}.

Bate @huevos{4} con @sal{} y mezcla con la @cebolla{1}(picada).

> Déjala reposar 5 minutos.
`;

test('parsea metadatos, ingredientes, utensilios, temporizadores y notas', () => {
  const r = parsearCooklang(TORTILLA);
  assert.equal(r.meta.title, 'Tortilla de patatas');
  assert.equal(r.meta.servings, '2');
  assert.deepEqual(r.ingredientes.map((i) => i.nombre), ['patatas', 'aceite de oliva', 'huevos', 'sal', 'cebolla']);
  assert.deepEqual(r.ingredientes[0], { nombre: 'patatas', cantidad: '400', unidad: 'g', nota: '' });
  assert.equal(r.ingredientes[4].nota, 'picada');
  assert.deepEqual(r.utensilios, ['sartén']);
  assert.equal(r.pasos.length, 4);
  assert.ok(r.pasos[1].includes('20 minutos') && !r.pasos[1].includes('~'));
  assert.ok(r.pasos[3].startsWith('Nota:'));
  assert.ok(!r.pasos.join(' ').includes('comentario'));
});

test('cantidades: fracciones, rangos, decimales con coma y texto', () => {
  assert.equal(cantidadNumerica('1/2'), 0.5);
  assert.equal(cantidadNumerica('1 1/2'), 1.5);
  assert.equal(cantidadNumerica('2-4'), 3);
  assert.equal(cantidadNumerica('1,5'), 1.5);
  assert.equal(cantidadNumerica('al gusto'), null);
});

test('conversión a gramos: peso, volumen con densidad y unidades', () => {
  assert.equal(cantidadAGramos('2', 'kg', 'patata'), 2000);
  assert.equal(cantidadAGramos('1', 'tbsp', 'aceite'), 15 * 0.91);
  assert.equal(cantidadAGramos('1', 'cup', 'harina'), 240);
  assert.equal(cantidadAGramos('4', '', 'huevo'), 240);
  assert.equal(cantidadAGramos('2', '', 'harina'), null);
  assert.equal(cantidadAGramos('1', 'cucharadas', 'miel'), 15 * 1.4);
});

test('empareja nombres en español e inglés con la base de ingredientes', () => {
  const casos = { patatas: 'patata', 'aceite de oliva': 'aceite', 'olive oil': 'aceite', huevos: 'huevo', 'chicken breast': 'pollo_pechuga',
    'tomates maduros': 'tomate', 'tomate triturado': 'tomate_triturado', cebollas: 'cebolla', pulpo: 'pulpo', 'harina de trigo': 'harina', chorizo: 'chorizo' };
  for (const [n, id] of Object.entries(casos)) assert.equal(emparejar(n, db), id, n);
  assert.equal(emparejar('unicornio', db), null);
  assert.equal(emparejar('queso', db), null);
  assert.deepEqual(tokens('Aceite de Oliva Virgen Extra'), ['aceite', 'oliva']);
});

test('cooklangAReceta calcula gramos por ración, macros y metadatos', () => {
  const { receta, avisos } = cooklangAReceta(TORTILLA, db, precios);
  assert.equal(receta.nombre, 'Tortilla de patatas');
  assert.equal(receta.tipo, 'cena');
  assert.equal(receta.minutos, 40);
  const g = Object.fromEntries(receta.ingredientes.map((i) => [i.id, i.g]));
  assert.equal(g.patata, 200);
  assert.equal(g.huevo, 120);
  assert.equal(g.cebolla, 75);
  assert.ok(Math.abs(g.aceite - 13.65) < 0.1);
  assert.ok(receta.kcal > 300 && receta.kcal < 600);
  assert.ok(receta.etiquetas.includes('cooklang') && receta.etiquetas.includes('clasica'));
  assert.equal(receta.excluirDelMenu, false);
  assert.deepEqual(avisos, []);
  assert.ok(receta.ingredientesTexto.includes('sal'));
});

test('ingredientes desconocidos o sin raciones generan avisos y excluyen del menú', () => {
  const { receta, avisos } = cooklangAReceta('Mezcla @polvo de unicornio{3%g} con @arroz{100%g}.', db, precios);
  assert.equal(receta.excluirDelMenu, true);
  assert.ok(avisos.some((a) => a.includes('unicornio')));
  assert.ok(avisos.some((a) => a.includes('raciones')));
  assert.equal(receta.ingredientes[0].id, 'arroz');
});
