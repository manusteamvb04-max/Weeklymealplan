/**
 * exportUI.js — Botones de exportación (copiar, CSV, PDF, imprimir) y copia de seguridad.
 * Las barras se insertan DESPUÉS de cada panel para no perderse cuando el panel se vuelve a pintar.
 */
import { cargar, guardar } from './almacenamiento.js';
import { listarRecetas } from './recetario.js';
import { construirLista } from './listaCompra.js';
import { menuDocumento, listaDocumento, documentoATexto, documentoAPdf, menuACsv, listaACsv,
  descargar, copiarAlPortapapeles, crearCopia, validarCopia } from './exportar.js';

const fecha = () => new Date().toISOString().slice(0, 10);

export function iniciarExportacion(datos) {
  function contexto() {
    const menu = cargar('menu'), perfil = cargar('perfil'), obj = cargar('objetivos');
    if (!menu || !perfil) return null;
    const mapa = new Map(listarRecetas(datos).map((r) => [r.id, r]));
    const e = { marcados: {}, manuales: [], despensa: {}, quitados: [], ...cargar('compra', {}) };
    const lista = construirLista(menu, mapa, datos.ingredientes, datos.precios,
      { personas: perfil.personas || 1, despensa: e.despensa, manuales: e.manuales, quitados: e.quitados });
    return { menu, perfil, obj, mapa, lista, marcados: e.marcados };
  }

  function barra(panelId, tipo) {
    const panel = document.getElementById(panelId);
    const div = document.createElement('div');
    div.className = 'export-bar';
    div.innerHTML = `<span class="export-titulo">Exportar:</span>
      <button type="button" data-x="copiar">📋 Copiar texto</button>
      <button type="button" data-x="csv">📊 CSV</button>
      <button type="button" data-x="pdf">📄 PDF</button>
      <button type="button" data-x="imprimir">🖨️ Imprimir</button>
      <span class="aviso" role="status"></span>`;
    panel.after(div);
    const aviso = (t) => { div.querySelector('.aviso').textContent = t; setTimeout(() => { div.querySelector('.aviso').textContent = ''; }, 3000); };

    div.addEventListener('click', async (ev) => {
      const x = ev.target.closest('[data-x]')?.dataset.x;
      if (!x) return;
      const c = contexto();
      if (!c) return aviso('Genera primero el menú.');
      const doc = tipo === 'menu' ? menuDocumento(c) : listaDocumento(c.lista, c.marcados);
      const base = tipo === 'menu' ? 'menu-semanal' : 'lista-compra';
      if (x === 'copiar') aviso(await copiarAlPortapapeles(documentoATexto(doc)) ? 'Copiado al portapapeles.' : 'No se pudo copiar.');
      if (x === 'csv') descargar(tipo === 'menu' ? menuACsv(c) : listaACsv(c.lista, c.marcados), `${base}-${fecha()}.csv`, 'text/csv;charset=utf-8');
      if (x === 'pdf') descargar(documentoAPdf(doc, 'MenúSemanal'), `${base}-${fecha()}.pdf`, 'application/pdf');
      if (x === 'imprimir') {
        document.body.classList.add(`imprimir-${tipo}`);
        window.addEventListener('afterprint', () => document.body.classList.remove(`imprimir-${tipo}`), { once: true });
        window.print();
      }
    });
  }

  function copiaSeguridad() {
    const perfil = document.getElementById('panel-perfil');
    const s = document.createElement('section');
    s.className = 'copia';
    s.innerHTML = `<h3>Copia de seguridad</h3>
      <p class="mini">Guarda todos tus datos (perfil, menú, lista, recetas propias) en un archivo para pasarlos a otro dispositivo.</p>
      <div class="barra-acciones">
        <button type="button" data-x="exportar">⬇ Descargar copia (JSON)</button>
        <label class="boton-archivo">⬆ Restaurar copia<input type="file" accept="application/json,.json" hidden></label>
        <button type="button" data-x="borrar">🗑 Borrar todos los datos</button>
      </div>
      <div role="status" class="aviso"></div>`;
    perfil.append(s);
    const aviso = (t) => { s.querySelector('.aviso').textContent = t; };
    s.addEventListener('click', (ev) => {
      const x = ev.target.closest('[data-x]')?.dataset.x;
      if (x === 'exportar') descargar(JSON.stringify(crearCopia((k) => cargar(k)), null, 2), `menusemanal-copia-${fecha()}.json`, 'application/json');
      if (x === 'borrar' && confirm('¿Borrar perfil, menú, lista y recetas propias de este navegador?')) {
        for (const k of ['perfil', 'objetivos', 'menu', 'compra', 'recetasUsuario', 'colecciones']) localStorage.removeItem('menusemanal:' + k);
        location.reload();
      }
    });
    s.querySelector('input[type=file]').addEventListener('change', async (ev) => {
      try {
        const limpio = validarCopia(JSON.parse(await ev.target.files[0].text()));
        if (!confirm('Esto sustituirá tus datos actuales por los de la copia. ¿Continuar?')) return;
        for (const [k, v] of Object.entries(limpio)) guardar(k, v);
        location.reload();
      } catch (e) { aviso(e.message); }
    });
  }

  barra('panel-menu', 'menu');
  barra('panel-compra', 'compra');
  copiaSeguridad();
}
