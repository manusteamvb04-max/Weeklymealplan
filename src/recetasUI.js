/**
 * recetasUI.js — Pestaña "Recetas": buscador, colecciones, editor con cálculo de macros en vivo,
 * fotos, importación JSON-LD / URL.
 */
import { listarRecetas, guardarRecetaUsuario, borrarRecetaUsuario, duplicarReceta, calcularReceta,
  parsearJsonLd, importarDesdeUrl, listarColecciones, guardarColeccion, borrarColeccion, filtrarPorColeccion, COLECCIONES_BASE } from './recetario.js';
import { esc, miniatura, imagenSegura, redimensionarImagen } from './util.js';

const TIPOS = ['desayuno', 'comida', 'cena', 'snack'];

export function iniciarRecetas(raiz, datos) {
  const filtros = { texto: '', tipo: '', coleccion: '' };
  const ingOpts = [...datos.ingredientes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  function pintar() {
    const cols = listarColecciones();
    const f = { ...(cols.find((c) => c.id === filtros.coleccion)?.filtros || {}), texto: filtros.texto, ...(filtros.tipo ? { tipo: filtros.tipo } : {}) };
    const lista = filtrarPorColeccion(listarRecetas(datos), f);
    raiz.innerHTML = `
      <div class="barra-acciones">
        <button class="primario" data-a="nueva">➕ Nueva receta</button>
        <button data-a="importar">📥 Importar</button>
      </div>
      <div class="filtros">
        <label>Buscar<input type="search" data-f="texto" value="${esc(filtros.texto)}" placeholder="nombre o ingrediente"></label>
        <label>Tipo<select data-f="tipo"><option value="">Todos</option>${TIPOS.map((t) => `<option ${filtros.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Colección<select data-f="coleccion"><option value="">Todas las recetas</option>
          ${cols.map((c) => `<option value="${c.id}" ${filtros.coleccion === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
        <button data-a="guardar-col">💾 Guardar filtro como colección</button>
        ${filtros.coleccion && !COLECCIONES_BASE.some((c) => c.id === filtros.coleccion) ? '<button data-a="borrar-col">🗑️ Borrar colección</button>' : ''}
      </div>
      <p class="leyenda">${lista.length} recetas</p>
      <div class="rejilla-recetas">${lista.map((r) => `
        <article class="receta">
          ${miniatura(r, 'portada')}
          <h3>${esc(r.nombre)}</h3>
          <p class="mini">${r.tipo} · ${r.kcal} kcal · P ${r.p} · C ${r.c} · G ${r.g} · ${r.minutos} min${r.coste ? ' · ~' + r.coste.toFixed(2) + ' €' : ''}</p>
          <p class="etiquetas">${r.etiquetas.map((e) => `<span>${esc(e)}</span>`).join('')}${r.excluirDelMenu ? '<span>sin datos nutricionales</span>' : ''}</p>
          <div class="acc">
            <button data-a="ver" data-id="${esc(r.id)}">Ver</button>
            <button data-a="duplicar" data-id="${esc(r.id)}">Duplicar</button>
            ${r.origen !== 'base' ? `<button data-a="editar" data-id="${esc(r.id)}">Editar</button><button data-a="borrar" data-id="${esc(r.id)}">Borrar</button>` : ''}
          </div></article>`).join('')}</div>
      <dialog id="dlg"></dialog>`;
  }

  const dlg = () => raiz.querySelector('#dlg');
  const buscar = (id) => listarRecetas(datos).find((r) => r.id === id);

  function filaIng(sel = '', g = '') {
    return `<div class="fila-ing"><select name="ing" aria-label="Ingrediente"><option value="">—</option>
      ${ingOpts.map((i) => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.nombre)}</option>`).join('')}</select>
      <input type="number" name="g" min="1" step="1" placeholder="g" aria-label="Gramos por ración" value="${g}"></div>`;
  }
  const leerIngredientes = (form) => {
    const fd = new FormData(form), gs = fd.getAll('g');
    return fd.getAll('ing').map((id, k) => ({ id, g: +gs[k] })).filter((i) => i.id && i.g > 0);
  };

  /** Vista previa en vivo de calorías, macros y coste mientras se editan los ingredientes. */
  function actualizarPrevia() {
    const form = raiz.querySelector('#f-rec');
    if (!form) return;
    const c = calcularReceta(leerIngredientes(form), datos.ingredientes, datos.precios);
    raiz.querySelector('#previa').innerHTML = `<strong>${c.kcal} kcal</strong> por ración · Proteínas ${c.p} g · Carbohidratos ${c.c} g · Grasas ${c.g} g · ~${c.coste.toFixed(2)} €
      <br><span class="mini">Dietas: ${c.dietas.join(', ')}${c.alergenos.length ? ' · Alérgenos: ' + c.alergenos.join(', ') : ''}</span>`;
  }

  function editor(r) {
    const nueva = !r;
    r = r || { id: 'u-' + Date.now().toString(36), nombre: '', tipo: 'comida', minutos: 20, etiquetas: [], pasos: [], ingredientes: [], origen: 'usuario', imagen: '' };
    const manual = r.origen === 'importada';
    dlg().innerHTML = `<form id="f-rec"><h3>${nueva ? 'Nueva receta' : 'Editar receta'}</h3>
      <label>Nombre<input name="nombre" required value="${esc(r.nombre)}"></label>
      <label>Tipo<select name="tipo">${TIPOS.map((t) => `<option ${r.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Minutos<input type="number" name="minutos" min="1" value="${r.minutos}"></label>
      <label>Etiquetas (separadas por comas)<input name="etiquetas" value="${esc(r.etiquetas.join(', '))}"></label>
      <fieldset><legend>Foto (opcional)</legend>
        ${imagenSegura(r.imagen) ? `<p>${miniatura(r, 'portada')}</p>` : ''}
        <label>Subir imagen<input type="file" name="foto" accept="image/*"></label>
        <label>…o enlace https a una imagen<input type="url" name="imagenUrl" value="${imagenSegura(r.imagen) && !r.imagen.startsWith('data:') ? esc(r.imagen) : ''}" placeholder="https://"></label>
        <p class="mini">Usa solo fotos propias o con licencia libre. Las subidas se reducen y se guardan en tu navegador.</p>
      </fieldset>
      <fieldset><legend>Ingredientes por ración</legend><div id="ings">${(r.ingredientes.length ? r.ingredientes : [{}, {}, {}]).map((i) => filaIng(i.id, i.g)).join('')}</div>
        <button type="button" data-a="mas-ing">+ ingrediente</button>
        <p id="previa" class="previa" aria-live="polite"></p></fieldset>
      ${manual ? `<fieldset><legend>Datos nutricionales (importada)</legend>
        <label>kcal<input type="number" name="kcal" value="${r.kcal}"></label><label>Proteína g<input type="number" name="p" value="${r.p}"></label>
        <label>Carbohidratos g<input type="number" name="c" value="${r.c}"></label><label>Grasa g<input type="number" name="g_" value="${r.g}"></label></fieldset>` : ''}
      <label>Pasos (uno por línea)<textarea name="pasos" rows="4">${esc(r.pasos.join('\n'))}</textarea></label>
      <div role="alert" id="ed-err" class="errores"></div>
      <div class="acc"><button class="primario" type="submit">Guardar</button><button type="button" data-a="cerrar">Cancelar</button></div></form>`;
    dlg().showModal();
    actualizarPrevia();
    dlg().querySelector('#f-rec').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const fd = new FormData(e.target);
        const calc = calcularReceta(leerIngredientes(e.target), datos.ingredientes, datos.precios);
        let imagen = r.imagen || '';
        const archivo = fd.get('foto');
        if (archivo && archivo.size) imagen = await redimensionarImagen(archivo);
        else if (fd.get('imagenUrl')) imagen = String(fd.get('imagenUrl')).trim();
        else if (!fd.get('imagenUrl') && !String(imagen).startsWith('data:')) imagen = '';
        if (imagen && !imagenSegura(imagen)) throw new Error('La imagen debe ser un enlace https o un archivo subido.');
        const base = { ...r, nombre: fd.get('nombre').trim(), tipo: fd.get('tipo'), minutos: +fd.get('minutos') || 20, imagen,
          etiquetas: fd.get('etiquetas').split(',').map((s) => s.trim()).filter(Boolean),
          pasos: fd.get('pasos').split('\n').map((s) => s.trim()).filter(Boolean), origen: r.origen === 'importada' ? 'importada' : 'usuario' };
        const rec = manual
          ? { ...base, ingredientes: calc.ingredientes, kcal: +fd.get('kcal') || 0, p: +fd.get('p') || 0, c: +fd.get('c') || 0, g: +fd.get('g_') || 0, excluirDelMenu: !(+fd.get('kcal') > 0) }
          : { ...base, ...calc, temporada: ['todo'], excluirDelMenu: calc.kcal === 0 };
        if (!manual && !calc.ingredientes.length) throw new Error('Añade al menos un ingrediente con sus gramos para calcular los macros.');
        guardarRecetaUsuario(rec);
        dlg().close();
        pintar();
      } catch (err) { raiz.querySelector('#ed-err').textContent = err.message; }
    };
  }

  function importar() {
    dlg().innerHTML = `<h3>Importar receta</h3>
      <p>Pega el JSON-LD (schema.org/Recipe) o el HTML de una página de receta.</p>
      <label>Contenido<textarea id="imp-txt" rows="6"></textarea></label>
      <label>…o URL (requiere proxy en data/config.json)<input id="imp-url" type="url" placeholder="https://"></label>
      <div role="alert" id="imp-err" class="errores"></div>
      <div class="acc"><button class="primario" data-a="imp-ok">Importar</button><button data-a="cerrar">Cancelar</button></div>`;
    dlg().showModal();
  }

  raiz.addEventListener('input', (e) => {
    if (e.target.closest('#f-rec')) return actualizarPrevia();
    const k = e.target.dataset.f;
    if (!k) return;
    filtros[k] = e.target.value;
    const pos = e.target.selectionStart;
    pintar();
    const n = raiz.querySelector(`[data-f="${k}"]`);
    n.focus();
    try { n.setSelectionRange(pos, pos); } catch { /* select no admite selección */ }
  });

  raiz.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, id = b.dataset.id;
    if (a === 'cerrar') dlg().close();
    if (a === 'nueva') editor(null);
    if (a === 'editar') editor(buscar(id));
    if (a === 'duplicar') { duplicarReceta(buscar(id)); pintar(); }
    if (a === 'borrar' && confirm('¿Borrar esta receta?')) { borrarRecetaUsuario(id); pintar(); }
    if (a === 'mas-ing') raiz.querySelector('#ings').insertAdjacentHTML('beforeend', filaIng());
    if (a === 'importar') importar();
    if (a === 'imp-ok') {
      try {
        const url = raiz.querySelector('#imp-url').value.trim(), txt = raiz.querySelector('#imp-txt').value.trim();
        const r = url ? await importarDesdeUrl(url, datos.config.proxyUrl) : parsearJsonLd(txt);
        guardarRecetaUsuario(r); dlg().close(); pintar();
      } catch (err) { raiz.querySelector('#imp-err').textContent = err.message; }
    }
    if (a === 'guardar-col') {
      const nombre = prompt('Nombre de la colección:');
      if (nombre) { guardarColeccion(nombre, { texto: filtros.texto, ...(filtros.tipo ? { tipo: filtros.tipo } : {}) }); pintar(); }
    }
    if (a === 'borrar-col') { borrarColeccion(filtros.coleccion); filtros.coleccion = ''; pintar(); }
    if (a === 'ver') {
      const r = buscar(id);
      dlg().innerHTML = `${miniatura(r, 'grande')}<h3>${esc(r.nombre)}</h3><p>${r.kcal} kcal · P ${r.p} g · C ${r.c} g · G ${r.g} g · ${r.minutos} min</p>
        <ul>${r.ingredientes.map((i) => `<li>${esc(i.nombre)}: ${i.g} g</li>`).join('')}${(r.ingredientesTexto || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <ol>${r.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol><button class="primario" data-a="cerrar">Cerrar</button>`;
      dlg().showModal();
    }
  });
  pintar();
}
