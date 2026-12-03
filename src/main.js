/**
 * main.js — Arranque: pestañas, tema, formulario de perfil y resultados.
 */
import { validarPerfil, calcularObjetivos } from './nutricion.js';
import { guardar, cargar } from './almacenamiento.js';

const $ = (s) => document.querySelector(s);
const form = $('#form-perfil');

/* ---------- Tema claro/oscuro ---------- */
function aplicarTema(t) { document.documentElement.dataset.tema = t; }
aplicarTema(cargar('tema', matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro'));
$('#btn-tema').addEventListener('click', () => {
  const nuevo = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
  aplicarTema(nuevo); guardar('tema', nuevo);
});

/* ---------- Pestañas accesibles (flechas, Inicio, Fin) ---------- */
const tabs = [...document.querySelectorAll('[role="tab"]')];
function activar(tab) {
  tabs.forEach((t) => {
    const activa = t === tab;
    t.setAttribute('aria-selected', activa);
    t.tabIndex = activa ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !activa;
  });
  tab.focus();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => activar(t));
  t.addEventListener('keydown', (e) => {
    const mapa = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
    if (e.key in mapa) { e.preventDefault(); activar(tabs[(mapa[e.key] + tabs.length) % tabs.length]); }
  });
});

/* ---------- Perfil ---------- */
function leerPerfil() {
  const d = new FormData(form);
  return {
    edad: +d.get('edad'), sexo: d.get('sexo'), peso: +d.get('peso'), altura: +d.get('altura'),
    actividad: d.get('actividad'), objetivo: d.get('objetivo'),
    dieta: d.get('dieta'), alergenos: d.getAll('alergenos'),
    noGustan: (d.get('noGustan') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    comidasDia: +d.get('comidasDia'), personas: +d.get('personas') || 1,
    presupuesto: +d.get('presupuesto') || 0,
    ayuno: d.get('ayuno'), primeraComida: d.get('primeraComida')
  };
}

function rellenarFormulario(p) {
  for (const [k, v] of Object.entries(p)) {
    if (k === 'alergenos') {
      form.querySelectorAll('[name="alergenos"]').forEach((c) => (c.checked = v.includes(c.value)));
    } else if (k === 'noGustan') {
      form.elements.noGustan.value = v.join(', ');
    } else if (form.elements[k]) {
      form.elements[k].value = v;
    }
  }
}

const NOMBRES_OBJ = { perder: 'perder grasa', mantener: 'mantener peso', ganar: 'ganar músculo' };

function pintarResultado(p, r) {
  const m = r.macros;
  let ayunoHtml = '';
  if (r.ayuno.activo) {
    ayunoHtml = `<p>⏱️ Ayuno <strong>${r.ayuno.protocolo}</strong>: ventana de comidas
      ${r.ayuno.ventana.inicio}–${r.ayuno.ventana.fin}. Comidas recomendadas: ${r.ayuno.comidas}
      (${r.ayuno.horarios.join(', ')}).</p>`;
  }
  $('#resultado').innerHTML = `
    <h2>Tus objetivos (${NOMBRES_OBJ[p.objetivo]})</h2>
    <div class="tarjetas">
      <div class="tarjeta"><strong>${r.tmb}</strong>kcal basal (TMB)</div>
      <div class="tarjeta"><strong>${r.get}</strong>kcal mantenimiento</div>
      <div class="tarjeta"><strong>${r.kcal}</strong>kcal objetivo/día</div>
      <div class="tarjeta"><strong>${r.kcal * 7}</strong>kcal/semana</div>
    </div>
    <div class="barra" role="img" aria-label="Proteínas ${m.pct.proteina}%, grasas ${m.pct.grasa}%, carbohidratos ${m.pct.carbos}%">
      <span style="width:${m.pct.proteina}%"></span><span style="width:${m.pct.grasa}%"></span><span style="width:${m.pct.carbos}%"></span>
    </div>
    <p class="leyenda">🔴 Proteínas ${m.proteina} g (${m.pct.proteina}%) · 🟠 Grasas ${m.grasa} g (${m.pct.grasa}%) · 🔵 Carbohidratos ${m.carbos} g (${m.pct.carbos}%)</p>
    ${ayunoHtml}
    <p class="leyenda">Margen de calorías diarias aceptado en el menú: ${Math.round(r.kcal * 0.9)}–${Math.round(r.kcal * 1.1)} kcal (±10 %).</p>`;
  $('#resultado').hidden = false;
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const perfil = leerPerfil();
  const errores = validarPerfil(perfil);
  $('#errores').innerHTML = errores.map((x) => `<div>${x}</div>`).join('');
  if (errores.length) return;
  const objetivos = calcularObjetivos(perfil);
  guardar('perfil', perfil);
  guardar('objetivos', objetivos);
  pintarResultado(perfil, objetivos);
});

const guardado = cargar('perfil');
if (guardado) {
  rellenarFormulario(guardado);
  if (validarPerfil(guardado).length === 0) pintarResultado(guardado, calcularObjetivos(guardado));
}
