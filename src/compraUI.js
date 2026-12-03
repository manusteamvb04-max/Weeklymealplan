/**
 * compraUI.js — Pestaña "Lista de la compra": casillas, productos manuales, despensa y coste.
 * El estado (marcados, manuales, despensa, quitados) se guarda en localStorage con la clave "compra".
 */
import { construirLista, SECCIONES } from './listaCompra.js';
import { listarRecetas } from './recetario.js';
import { cargar, guardar } from './almacenamiento.js';
import { esc } from './util.js';

const VACIO = { marcados: {}, manuales: [], despensa: {}, quitados: [] };

export function iniciarCompra(raiz, datos) {
  const leer = () => ({ ...VACIO, ...cargar('compra', {}) });
  const escribir = (e) => guardar('compra', e);
  const ingOpts = [...datos.ingredientes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  function pintar() {
    const menu = cargar('menu'), perfil = cargar('perfil');
    if (!menu || !perfil) {
      raiz.innerHTML = '<p>Primero rellena tu perfil y genera el menú semanal; la lista se crea sola.</p>';
      return;
    }
    const e = leer();
    const mapa = new Map(listarRecetas(datos).map((r) => [r.id, r]));
    const personas = perfil.personas || 1;
    const lista = construirLista(menu, mapa, datos.ingredientes, datos.precios,
      { personas, despensa: e.despensa, manuales: e.manuales, quitados: e.quitados });
    const marcados = lista.secciones.flatMap((s) => s.items).filter((i) => e.marcados[i.id]).length;
    const presupuesto = perfil.presupuesto || 0;
    const exceso = presupuesto && lista.total > presupuesto;

    raiz.innerHTML = `
      <div class="resumen-compra">
        <p><strong>${lista.nItems}</strong> productos para <strong>${personas}</strong> ${personas === 1 ? 'persona' : 'personas'} · comprados ${marcados}/${lista.nItems}</p>
        <p class="${exceso ? 'warn' : 'ok'}">Coste estimado: <strong>${lista.total.toFixed(2)} €</strong>${presupuesto ? ` de ${presupuesto} € de presupuesto${exceso ? ' (te pasas)' : ''}` : ''}</p>
        <p class="mini">Precios medios editables en data/prices.json. Es una estimación.</p>
        ${lista.sinIngredientes.length ? `<p class="mini">Sin ingredientes (no incluidas): ${lista.sinIngredientes.map(esc).join(', ')}</p>` : ''}
        ${lista.cubiertos.length ? `<p class="mini">Cubiertos por tu despensa: ${lista.cubiertos.map(esc).join(', ')}</p>` : ''}
      </div>
      ${lista.secciones.map((s) => `
        <section class="seccion-compra"><h3>${esc(s.nombre)}</h3><ul class="compra">
          ${s.items.map((i) => `<li class="${e.marcados[i.id] ? 'hecho' : ''}">
            <label><input type="checkbox" data-a="marcar" data-id="${esc(i.id)}" ${e.marcados[i.id] ? 'checked' : ''}>
              <span class="nom">${esc(i.nombre)}</span></label>
            <span class="cant">${esc(i.cantidad)}${i.enDespensa ? ` <small>(tienes ${Math.round(i.enDespensa)} g)</small>` : ''}</span>
            <span class="precio">${i.coste ? i.coste.toFixed(2) + ' €' : ''}</span>
            <button data-a="quitar" data-id="${esc(i.id)}" aria-label="Quitar ${esc(i.nombre)} de la lista">✕</button></li>`).join('')}
        </ul></section>`).join('')}
      ${e.quitados.length ? `<button data-a="restaurar">↩ Restaurar ${e.quitados.length} producto(s) quitado(s)</button>` : ''}

      <form id="f-manual" class="manual">
        <h3>Añadir producto</h3>
        <div class="rejilla">
          <label>Producto<input name="nombre" required></label>
          <label>Sección<select name="seccion">${SECCIONES.map((s) => `<option value="${s.id}" ${s.id === 'otros' ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</select></label>
          <label>Cantidad (texto)<input name="cantidad" placeholder="2 uds"></label>
          <label>Precio (€)<input name="precio" type="number" min="0" step="0.01"></label>
        </div>
        <button class="primario" type="submit">Añadir</button>
      </form>

      <details class="despensa"><summary>Mi despensa (se descuenta de la lista)</summary>
        <form id="f-despensa" class="rejilla">
          <label>Ingrediente<select name="id">${ingOpts.map((i) => `<option value="${i.id}">${esc(i.nombre)}</option>`).join('')}</select></label>
          <label>Gramos que tengo<input name="g" type="number" min="1" step="1" required></label>
          <button type="submit">Guardar en despensa</button>
        </form>
        <ul class="compra">${Object.entries(e.despensa).map(([id, g]) => `<li><span class="nom">${esc(datos.ingredientes.get(id)?.nombre || id)}</span>
          <span class="cant">${Math.round(g)} g</span>
          <button data-a="desp-del" data-id="${esc(id)}" aria-label="Quitar ${esc(datos.ingredientes.get(id)?.nombre || id)} de la despensa">✕</button></li>`).join('') || '<li class="mini">Despensa vacía.</li>'}</ul>
      </details>`;
  }

  raiz.addEventListener('change', (ev) => {
    const b = ev.target.closest('[data-a="marcar"]');
    if (!b) return;
    const e = leer();
    if (b.checked) e.marcados[b.dataset.id] = true; else delete e.marcados[b.dataset.id];
    escribir(e);
    pintar();
  });

  raiz.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.dataset.a === 'marcar') return;
    const e = leer(), id = b.dataset.id;
    if (b.dataset.a === 'quitar') {
      if (e.manuales.some((m) => m.id === id)) e.manuales = e.manuales.filter((m) => m.id !== id);
      else e.quitados = [...new Set([...e.quitados, id])];
    }
    if (b.dataset.a === 'restaurar') e.quitados = [];
    if (b.dataset.a === 'desp-del') delete e.despensa[id];
    escribir(e);
    pintar();
  });

  raiz.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target), e = leer();
    if (ev.target.id === 'f-manual') {
      e.manuales.push({ id: 'm-' + Date.now().toString(36), nombre: String(fd.get('nombre')).trim(), seccion: fd.get('seccion'),
        cantidad: String(fd.get('cantidad') || '').trim(), precio: +fd.get('precio') || 0 });
    }
    if (ev.target.id === 'f-despensa') e.despensa[fd.get('id')] = (+e.despensa[fd.get('id')] || 0) + (+fd.get('g') || 0);
    escribir(e);
    pintar();
  });

  document.addEventListener('menu-actualizado', pintar);
  document.addEventListener('perfil-actualizado', pintar);
  document.getElementById('tab-compra').addEventListener('click', pintar);
  pintar();
}
