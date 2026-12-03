import test from 'node:test';
import assert from 'node:assert/strict';
import { agregarIngredientes, descontarDespensa, construirLista, formatearCantidad, costeDe } from '../src/listaCompra.js';

const recetas = new Map([
  ['a', { id: 'a', nombre: 'Tortilla', ingredientes: [{ id: 'huevo', nombre: 'Huevos', g: 120 }, { id: 'patata', nombre: 'Patata', g: 150 }] }],
  ['b', { id: 'b', nombre: 'Ensalada', ingredientes: [{ id: 'tomate', nombre: 'Tomate', g: 100 }, { id: 'patata', nombre: 'Patata', g: 50 }] }],
  ['c', { id: 'c', nombre: 'Importada', ingredientes: [] }]
]);
const db = new Map([
  ['huevo', { seccion: 'lacteos_huevos' }], ['patata', { seccion: 'frutas_verduras' }], ['tomate', { seccion: 'frutas_verduras' }]
]);
const precios = { huevo: 3.5, patata: 1, tomate: 2 };
const menu = { dias: [
  { comidas: [{ recetaId: 'a', factor: 1 }, { recetaId: 'b', factor: 2 }] },
  { comidas: [{ recetaId: 'a', factor: 0.5 }, { recetaId: 'c', factor: 1 }] }
] };

test('agrega ingredientes multiplicando por factor y personas', () => {
  const { items, sinIngredientes } = agregarIngredientes(menu, recetas, 2);
  assert.equal(items.get('huevo').g, (120 * 1 + 120 * 0.5) * 2);
  assert.equal(items.get('patata').g, (150 * 1 + 50 * 2 + 150 * 0.5) * 2);
  assert.equal(items.get('tomate').g, 100 * 2 * 2);
  assert.deepEqual(sinIngredientes, ['Importada']);
});

test('con 1 persona las cantidades no se multiplican', () => {
  assert.equal(agregarIngredientes(menu, recetas, 1).items.get('tomate').g, 200);
});

test('la despensa se descuenta y nunca da cantidades negativas', () => {
  const { items } = agregarIngredientes(menu, recetas, 1);
  const f = Object.fromEntries(descontarDespensa(items, { patata: 100, tomate: 999 }).map((x) => [x.id, x]));
  assert.equal(f.patata.comprar, 325 - 100);
  assert.equal(f.patata.enDespensa, 100);
  assert.equal(f.tomate.comprar, 0);
  assert.equal(f.tomate.enDespensa, 200);
});

test('formatea cantidades: gramos, kg y huevos por unidades', () => {
  assert.equal(formatearCantidad(342, 'patata'), '350 g');
  assert.equal(formatearCantidad(1230, 'patata'), '1,25 kg');
  assert.equal(formatearCantidad(180, 'huevo'), '3 huevos');
  assert.equal(formatearCantidad(181, 'huevo'), '4 huevos');
});

test('coste = precio €/kg × kg', () => {
  assert.equal(costeDe(500, 4), 2);
  assert.equal(costeDe(500), 0);
});

test('construirLista agrupa por sección, suma coste y oculta cubiertos y quitados', () => {
  const l = construirLista(menu, recetas, db, precios, { personas: 1, despensa: { tomate: 500 }, quitados: [] });
  assert.deepEqual(l.secciones.map((s) => s.id), ['frutas_verduras', 'lacteos_huevos']);
  assert.deepEqual(l.cubiertos, ['Tomate']);
  const esperado = costeDe(325, 1) + costeDe(180, 3.5);
  assert.equal(l.total, +esperado.toFixed(2));
  const sin = construirLista(menu, recetas, db, precios, { quitados: ['huevo'] });
  assert.ok(!sin.secciones.some((s) => s.id === 'lacteos_huevos'));
});

test('productos manuales se añaden a su sección y suman al coste', () => {
  const l = construirLista(menu, recetas, db, precios, {
    manuales: [{ id: 'm1', nombre: 'Detergente', seccion: 'otros', cantidad: '1 ud', precio: 3.2 }] });
  const otros = l.secciones.find((s) => s.id === 'otros');
  assert.equal(otros.items[0].nombre, 'Detergente');
  assert.equal(otros.items[0].manual, true);
  const base = construirLista(menu, recetas, db, precios, {});
  assert.equal(l.total, +(base.total + 3.2).toFixed(2));
});
