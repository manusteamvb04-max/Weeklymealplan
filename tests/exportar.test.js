import test from 'node:test';
import assert from 'node:assert/strict';
import { menuDocumento, listaDocumento, documentoATexto, documentoAPdf, menuACsv, listaACsv, aCsv, aWinAnsi, crearCopia, validarCopia } from '../src/exportar.js';

const mapa = new Map([
  ['a', { id: 'a', nombre: 'Tortilla "especial"; con patata', kcal: 400, p: 20, c: 30, g: 25, minutos: 20 }],
  ['b', { id: 'b', nombre: 'Ensalada', kcal: 200, p: 5, c: 15, g: 12, minutos: 10 }]
]);
const dia = { comidas: [{ slot: 'comida', recetaId: 'a', factor: 1.5, sobras: false }, { slot: 'cena', recetaId: 'b', factor: 1, sobras: true }] };
const menu = { dias: Array.from({ length: 7 }, () => dia) };
const obj = { kcal: 2000, macros: { proteina: 120, carbos: 220, grasa: 70 } };
const lista = { total: 12.5, secciones: [{ id: 'despensa', nombre: 'Despensa', items: [
  { id: 'arroz', nombre: 'Arroz', cantidad: '500 g', coste: 0.8 }, { id: 'aceite', nombre: 'Aceite', cantidad: '1,00 kg', coste: 7 }] }] };

test('menuDocumento incluye los 7 días, totales y el aviso', () => {
  const t = documentoATexto(menuDocumento({ menu, mapa, obj }));
  for (const d of ['Lunes', 'Miércoles', 'Domingo']) assert.ok(t.includes(d));
  assert.ok(t.includes('Total del día: 800 kcal'));
  assert.ok(t.includes('sobras'));
  assert.ok(t.includes('no sustituye el consejo de un dietista-nutricionista'));
});

test('lista en texto marca lo comprado con [x]', () => {
  const t = documentoATexto(listaDocumento(lista, { arroz: true }));
  assert.ok(t.includes('[x] Arroz — 500 g'));
  assert.ok(t.includes('[ ] Aceite'));
  assert.ok(t.includes('Coste estimado: 12,50 €'));
});

test('CSV: BOM, separador ; y comillas escapadas', () => {
  const csv = menuACsv({ menu, mapa });
  assert.ok(csv.startsWith('\ufeffDía;Comida;Receta'));
  assert.ok(csv.includes('"Tortilla ""especial""; con patata"'));
  assert.equal(csv.trim().split('\r\n').length, 1 + 14);
  assert.ok(csv.includes(';1,5;600;'));
});

test('CSV de la lista con total y coma decimal', () => {
  const csv = listaACsv(lista, { arroz: true });
  assert.ok(csv.includes('Despensa;Arroz;500 g;Sí;0,80'));
  assert.ok(csv.includes('TOTAL ESTIMADO;;;12,50'));
  assert.equal(aCsv([['a', 'b;c']]), '\ufeffa;"b;c"\r\n');
});

test('WinAnsi conserva acentos y €, y descarta emojis', () => {
  assert.equal(aWinAnsi('Menú — 5 €'), 'Menú \x97 5 \x80');
  assert.equal(aWinAnsi('🥗 Ensalada ✓'), ' Ensalada ');
});

test('PDF: cabecera, xref coherente y varias páginas si hay mucho contenido', () => {
  const corto = documentoAPdf(menuDocumento({ menu, mapa, obj }));
  const s = Buffer.from(corto).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF'));
  const pos = Number(/startxref\n(\d+)/.exec(s)[1]);
  assert.equal(s.slice(pos, pos + 4), 'xref');
  const largo = Array.from({ length: 200 }, (_, i) => ({ t: 'li', x: `Línea ${i} con texto de prueba` }));
  const paginas = (Buffer.from(documentoAPdf(largo)).toString('latin1').match(/\/Type \/Page /g) || []).length;
  assert.ok(paginas >= 3);
});

test('copia de seguridad: ida y vuelta y rechazo de archivos ajenos', () => {
  const almacen = { perfil: { edad: 30 }, menu: { dias: [] }, otraCosa: 1 };
  const c = crearCopia((k) => almacen[k] ?? null);
  assert.deepEqual(Object.keys(c.datos).sort(), ['menu', 'perfil']);
  assert.deepEqual(validarCopia(JSON.parse(JSON.stringify(c))).perfil, { edad: 30 });
  assert.throws(() => validarCopia({ app: 'otra', datos: {} }));
  assert.throws(() => validarCopia({ app: 'menusemanal', datos: { hack: 1 } }));
});
