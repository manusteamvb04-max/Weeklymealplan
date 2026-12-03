/**
 * menuUI.js — Pestaña "Menú": generar, bloquear, cambiar y arrastrar comidas.
 */
import { generarMenu, regenerarComida, alternarBloqueo, intercambiar, evaluarDia, DIAS, crearRng } from './generadorMenu.js';
import { listarRecetas } from './recetario.js';
import { guardar, cargar } from './almacenamiento.js';
import { esc, miniatura } from './util.js';

const NOMBRE_SLOT = { desayuno: 'Desayuno', comida: 'Comida', cena: 'Cena', snack: 'Snack' };

export function iniciarMenu(raiz, datos) {
  let menu = cargar('menu');
  let opciones = cargar('opcionesMenu', { sobras: true });
  const recetas = () => listarRecetas(datos);
  const mapa = () => new Map(recetas().map((r) => [r.id, r]));

  function contexto() {
    const perfil = cargar('perfil'), obj = cargar('objetivos');
    return perfil && obj ? { perfil, obj } : null;
  }
  const poner = (m, msg = '') => { menu = m; guardar('menu', m); document.dispatchEvent(new CustomEvent('menu-actualizado')); pintar(msg); };

  function pintar(aviso = '') {
    const ctx = contexto();
    const cab = `
      <div class="barra-acciones">
        <button class="primario" data-a="generar">🎲 ${menu ? 'Regenerar todo el menú' : 'Generar menú semanal'}</button>
        <label class="inline"><input type="checkbox" data-a="sobras" ${opciones.sobras ? 'checked' : ''}> Reutilizar sobras (batch cooking)</label>
      </div>
      <p class="leyenda">Arrastra una comida sobre otra para intercambiarlas. 🔒 mantiene la comida al regenerar.</p>
      <div role="status" class="aviso">${esc(aviso)}</div>`;
    if (!ctx) { raiz.innerHTML = '<p>Primero rellena tu perfil y pulsa «Calcular mis objetivos».</p>'; return; }
    if (!menu) { raiz.innerHTML = cab; return; }
    const m = mapa();
    const dias = menu.dias.map((dia, d) => {
      const ev = evaluarDia(dia, ctx.obj, m);
      const items = dia.comidas.map((e, i) => {
        const r = m.get(e.recetaId);
        if (!r) return '';
        return `<li class="comida" draggable="true" data-d="${d}" data-i="${i}">
          ${miniatura(r, 'mini-foto')}
          <div class="cuerpo">
            <div class="slot">${NOMBRE_SLOT[e.slot]}${e.sobras ? ' · <em>sobras</em>' : ''}</div>
            <button class="enlace" data-a="ver" data-id="${esc(r.id)}">${esc(r.nombre)}</button>
            <div class="mini">×${e.factor} · ${Math.round(r.kcal * e.factor)} kcal · ${r.minutos} min</div>
            <div class="acc">
              <button data-a="bloquear" data-d="${d}" data-i="${i}" aria-pressed="${e.bloqueada}" title="Bloquear comida" aria-label="Bloquear ${esc(r.nombre)}">${e.bloqueada ? '🔒' : '🔓'}</button>
              <button data-a="cambiar" data-d="${d}" data-i="${i}" title="Cambiar por otra receta" aria-label="Cambiar ${esc(r.nombre)}" ${e.bloqueada ? 'disabled' : ''}>🔄</button>
            </div>
          </div></li>`;
      }).join('');
      const t = ev.total;
      return `<article class="dia"><h3>${DIAS[d]}</h3><ul>${items}</ul>
        <p class="total ${ev.ok ? 'ok' : 'warn'}">${ev.ok ? '✓' : '⚠'} ${Math.round(t.kcal)} / ${ctx.obj.kcal} kcal<br>
        P ${Math.round(t.p)} g · C ${Math.round(t.c)} g · G ${Math.round(t.g)} g</p></article>`;
    }).join('');
    raiz.innerHTML = cab + `<div class="semana">${dias}</div><dialog id="dlg-receta"></dialog>`;
  }

  function verReceta(id) {
    const r = mapa().get(id);
    const dlg = raiz.querySelector('#dlg-receta');
    dlg.innerHTML = `${miniatura(r, 'grande')}<h3>${esc(r.nombre)}</h3>
      <p>${r.kcal} kcal/ración · P ${r.p} g · C ${r.c} g · G ${r.g} g · ${r.minutos} min</p>
      <h4>Ingredientes (por ración)</h4><ul>${r.ingredientes.map((i) => `<li>${esc(i.nombre)}: ${i.g} g</li>`).join('')}
      ${(r.ingredientesTexto || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <h4>Preparación</h4><ol>${r.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
      <button data-a="cerrar" class="primario">Cerrar</button>`;
    dlg.showModal();
  }

  raiz.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, ctx = contexto();
    if (a === 'sobras') { opciones = { ...opciones, sobras: b.checked }; guardar('opcionesMenu', opciones); return; }
    if (a === 'cerrar') return raiz.querySelector('#dlg-receta').close();
    if (a === 'ver') return verReceta(b.dataset.id);
    if (!ctx) return;
    try {
      if (a === 'generar') poner(generarMenu(ctx.perfil, ctx.obj, recetas(), { sobras: opciones.sobras, menuPrevio: menu }), 'Menú generado.');
      if (a === 'bloquear') poner(alternarBloqueo(menu, +b.dataset.d, +b.dataset.i));
      if (a === 'cambiar') poner(regenerarComida(menu, +b.dataset.d, +b.dataset.i, ctx.perfil, ctx.obj, recetas(), crearRng()), 'Comida cambiada.');
    } catch (e) { pintar(e.message); }
  });

  // Arrastrar y soltar (escritorio). Alternativa por teclado/táctil: botón 🔄.
  let origen = null;
  raiz.addEventListener('dragstart', (e) => {
    const li = e.target.closest('.comida');
    if (li) { origen = { d: +li.dataset.d, i: +li.dataset.i }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'x'); }
  });
  raiz.addEventListener('dragover', (e) => { if (e.target.closest('.comida')) e.preventDefault(); });
  raiz.addEventListener('drop', (e) => {
    const li = e.target.closest('.comida');
    if (!li || !origen) return;
    e.preventDefault();
    const destino = { d: +li.dataset.d, i: +li.dataset.i };
    if (origen.d !== destino.d || origen.i !== destino.i) poner(intercambiar(menu, origen, destino), 'Comidas intercambiadas.');
    origen = null;
  });

  document.addEventListener('perfil-actualizado', () => pintar());
  document.getElementById('tab-menu').addEventListener('click', () => pintar());
  pintar();
}
