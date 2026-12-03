import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { iaAReceta } from '../src/importarIA.js';
import { urlSegura, parsearRespuestaIA, textoParaIA, extraerJsonLd } from '../worker/ia.js';

const leer = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const db = new Map([...leer('ingredientes.json'), ...leer('ingredientes-extra.json')].map((i) => [i.id, i]));
const precios = { ...leer('prices.json').precios, ...leer('prices-extra.json').precios };

test('urlSegura rechaza direcciones internas y protocolos raros', () => {
  assert.ok(urlSegura('https://www.recetasgratis.net/receta'));
  for (const u of ['file:///etc/passwd', 'http://localhost/x', 'http://127.0.0.1/', 'http://192.168.1.5/', 'http://169.254.169.254/', 'http://[::1]/', 'ftp://x.com', 'no es url'])
    assert.equal(urlSegura(u), null, u);
});

test('parsearRespuestaIA extrae el JSON aunque venga con texto alrededor y limpia valores', () => {
  const r = parsearRespuestaIA({ response: 'Claro:\n```json\n{"nombre":"Tortilla","raciones":"4","tipo":"rara","ingredientes":[{"nombre":"huevos","cantidad":"6","unidad":""},{"nombre":"","cantidad":1}],"pasos":["Batir"],"estimacion":{"kcal":350,"p":15,"c":20,"g":22}}\n```' });
  assert.equal(r.raciones, 4);
  assert.equal(r.tipo, 'comida');
  assert.deepEqual(r.ingredientes, [{ nombre: 'huevos', cantidad: 6, unidad: '' }]);
  assert.equal(r.estimacion.kcal, 350);
  assert.throws(() => parsearRespuestaIA({ response: 'no json' }), /JSON/);
  assert.throws(() => parsearRespuestaIA({ response: '{"ingredientes":[]}' }), /ingredientes/);
  assert.equal(parsearRespuestaIA({ response: '{"ingredientes":[{"nombre":"sal"}],"estimacion":{"kcal":99999}}' }).estimacion, null);
});

test('textoParaIA usa el JSON-LD de la página si existe', () => {
  const html = '<html><script type="application/ld+json">{"@type":"Recipe","name":"Gazpacho","recipeYield":"4","recipeIngredient":["1 kg tomates","1 pepino"],"recipeInstructions":[{"@type":"HowToStep","text":"Triturar"}],"image":"https://x.com/a.jpg"}</script></html>';
  assert.equal(extraerJsonLd(html).name, 'Gazpacho');
  const { texto, imagen } = textoParaIA(html);
  assert.ok(texto.includes('1 kg tomates') && texto.includes('1. Triturar'));
  assert.equal(imagen, 'https://x.com/a.jpg');
  assert.ok(!textoParaIA('<body><script>var a=1</script><p>Hola mundo</p></body>').texto.includes('var a'));
});

test('iaAReceta calcula macros con nuestra base cuando se reconoce todo', () => {
  const { receta, avisos } = iaAReceta({ receta: { nombre: 'Tortilla', raciones: 2, minutos: 30, tipo: 'cena', pasos: ['Batir'],
    ingredientes: [{ nombre: 'huevos', cantidad: 4, unidad: '' }, { nombre: 'patatas', cantidad: 400, unidad: 'g' }, { nombre: 'aceite de oliva', cantidad: 2, unidad: 'cucharada' }] },
    fuente: 'https://x.com/r', imagen: 'https://x.com/a.jpg' }, db, precios);
  assert.equal(receta.origen, 'usuario');
  assert.equal(receta.tipo, 'cena');
  assert.equal(receta.ingredientes.find((i) => i.id === 'huevo').g, 120);
  assert.equal(receta.ingredientes.find((i) => i.id === 'patata').g, 200);
  assert.ok(receta.kcal > 300 && receta.kcal < 600);
  assert.ok(receta.etiquetas.includes('ia') && !receta.excluirDelMenu);
  assert.equal(receta.imagen, 'https://x.com/a.jpg');
  assert.ok(avisos.length >= 1);
});

test('iaAReceta usa la estimación de la IA si hay ingredientes desconocidos', () => {
  const { receta } = iaAReceta({ receta: { nombre: 'Rara', raciones: 1, ingredientes: [{ nombre: 'polvo de unicornio', cantidad: 3, unidad: 'g' }, { nombre: 'arroz', cantidad: 100, unidad: 'g' }],
    estimacion: { kcal: 420, p: 10, c: 70, g: 8 } } }, db, precios);
  assert.equal(receta.origen, 'importada');
  assert.equal(receta.kcal, 420);
  assert.ok(receta.etiquetas.includes('estimado-ia'));
  assert.equal(receta.ingredientesTexto.length, 2);
  const sin = iaAReceta({ receta: { nombre: 'X', ingredientes: [{ nombre: 'unicornio', cantidad: 1, unidad: 'g' }], estimacion: null } }, db, precios);
  assert.equal(sin.receta.excluirDelMenu, true);
});
