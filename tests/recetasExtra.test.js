import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { completarReceta } from '../src/recetario.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const db = new Map([...leer('ingredientes.json'), ...leer('ingredientes-extra.json')].map((i) => [i.id, i]));
const precios = { ...leer('prices.json').precios, ...leer('prices-extra.json').precios };
const extra = leer('recipes-extra.json');
const base = leer('recipes.json');

test('los ingredientes extra son válidos y tienen precio', () => {
  for (const i of leer('ingredientes-extra.json')) {
    assert.ok(i.kcal > 0 && i.seccion, i.id);
    assert.ok(precios[i.id] > 0, `sin precio: ${i.id}`);
  }
});

test('ids de recetas únicos entre base y extra', () => {
  const ids = [...base, ...extra].map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('todas las recetas extra usan ingredientes que existen y calorías razonables', () => {
  for (const r of extra) {
    for (const i of r.ingredientes) assert.ok(db.has(i.id), `${r.id}: ${i.id}`);
    const c = completarReceta(r, db, precios);
    assert.ok(c.kcal >= 200 && c.kcal <= 800, `${r.id}: ${c.kcal} kcal`);
    assert.ok(c.coste > 0 && c.coste < 6, `${r.id}: ${c.coste} €`);
  }
});

test('cada receta extra declara fuente, autor, licencia y enlace', () => {
  for (const r of extra) {
    assert.equal(r.fuente, 'ronaldl29/public-domain-recipes');
    assert.ok(r.autor && r.url.startsWith('https://github.com/ronaldl29/public-domain-recipes/') && r.licencia.includes('Dominio público'), r.id);
    assert.ok(r.etiquetas.includes('dominio-publico'));
  }
});

test('alérgenos y dietas de las recetas extra se calculan bien', () => {
  const c = Object.fromEntries(extra.map((r) => [r.id, completarReceta(r, db, precios)]));
  assert.ok(c.pd03.alergenos.includes('marisco'));
  assert.ok(!c.pd05.dietas.includes('vegana') && c.pd05.dietas.includes('vegetariana'));
  assert.ok(c.pd02.dietas.includes('singluten'));
  assert.ok(c.pd01.dietas.includes('omnivora') && !c.pd01.dietas.includes('vegetariana'));
});
