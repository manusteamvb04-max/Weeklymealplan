import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularTMB, calcularGET, calcularCaloriasObjetivo, calcularMacros, calcularVentanaAyuno, validarPerfil } from '../src/nutricion.js';

const hombre = { sexo: 'hombre', edad: 30, peso: 80, altura: 180, actividad: 'moderado', objetivo: 'mantener' };
const mujer = { sexo: 'mujer', edad: 25, peso: 60, altura: 165, actividad: 'ligero', objetivo: 'perder' };

test('TMB hombre: 1780', () => {
  assert.equal(calcularTMB(hombre), 1780);
});

test('TMB mujer: 1345.25', () => {
  assert.equal(calcularTMB(mujer), 1345.25);
});

test('GET aplica el factor de actividad', () => {
  assert.equal(calcularGET(hombre), 1780 * 1.55);
});

test('Perder grasa aplica déficit del 20 %', () => {
  assert.equal(calcularCaloriasObjetivo(mujer), Math.round(1345.25 * 1.375 * 0.8));
});

test('Se respeta el suelo mínimo de seguridad', () => {
  const p = { ...mujer, peso: 40, altura: 150, edad: 60, actividad: 'sedentario' };
  assert.ok(calcularCaloriasObjetivo(p) >= 1200);
});

test('Los macros suman aproximadamente las kcal objetivo', () => {
  const kcal = calcularCaloriasObjetivo(hombre);
  const m = calcularMacros(hombre, kcal);
  const total = m.proteina * 4 + m.carbos * 4 + m.grasa * 9;
  assert.ok(Math.abs(total - kcal) <= 15);
  assert.equal(m.proteina, 128);
});

test('Ayuno 16:8 desde las 13:00 termina a las 21:00 y limita a 3 comidas', () => {
  const a = calcularVentanaAyuno('16:8', '13:00', 5);
  assert.equal(a.ventana.fin, '21:00');
  assert.equal(a.comidas, 3);
  assert.equal(a.horarios.length, 3);
});

test('Validación detecta datos inválidos', () => {
  assert.ok(validarPerfil({ ...hombre, edad: 5 }).length > 0);
  assert.equal(validarPerfil(hombre).length, 0);
});
