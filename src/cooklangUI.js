/**
 * cooklangUI.js — Barra "Importar desde Cooklang" bajo la pestaña Recetas (pegar texto o subir .cook).
 * Se inserta DESPUÉS del panel para no perderse cuando recetasUI vuelve a pintarlo.
 */
import { cooklangAReceta } from './cooklang.js';
import { guardarRecetaUsuario } from './recetario.js';
import { esc } from './util.js';

export function iniciarCooklang(datos) {
  const panel = document.getElementById('panel-recetas');
  const barra = document.createElement('div');
  barra.className = 'cooklang-bar';
  barra.innerHTML = '<span>Importar desde Cooklang:</span><button type="button">🍳 Pegar o subir recetas (.cook)</button>';
  panel.after(barra);

  const dlg = document.createElement('dialog');
  dlg.innerHTML = `<h3>Importar recetas Cooklang</h3>
    <p class="mini">Pega el texto de una receta o sube uno o varios archivos <code>.cook</code>. Los ingredientes se emparejan con nuestra base y se pasan a gramos por ración. Respeta la licencia de cada receta que importes.</p>
    <label>Texto Cooklang<textarea id="ck-txt" rows="8" placeholder=">> title: Mi receta&#10;>> servings: 2&#10;Pela @patata{400%g} y fríela en @aceite de oliva{30%ml}."></textarea></label>
    <label>…o archivos<input id="ck-files" type="file" accept=".cook,.txt,text/plain" multiple></label>
    <div id="ck-res" role="status" aria-live="polite"></div>
    <div class="acc"><button class="primario" id="ck-ok" type="button">Importar</button><button id="ck-cerrar" type="button">Cerrar</button></div>`;
  document.body.append(dlg);

  barra.querySelector('button').addEventListener('click', () => dlg.showModal());
  dlg.querySelector('#ck-cerrar').addEventListener('click', () => dlg.close());
  dlg.querySelector('#ck-ok').addEventListener('click', async () => {
    const res = dlg.querySelector('#ck-res');
    const textos = [];
    const pegado = dlg.querySelector('#ck-txt').value.trim();
    if (pegado) textos.push({ nombre: 'texto pegado', t: pegado });
    for (const f of dlg.querySelector('#ck-files').files) textos.push({ nombre: f.name, t: await f.text() });
    if (!textos.length) { res.innerHTML = '<p class="errores">Pega una receta o elige un archivo.</p>'; return; }
    const html = [];
    for (const { nombre, t } of textos) {
      try {
        const { receta, avisos } = cooklangAReceta(t, datos.ingredientes, datos.precios);
        if (!receta.nombre || receta.nombre === 'Receta Cooklang') receta.nombre = nombre.replace(/\.(cook|txt)$/i, '');
        guardarRecetaUsuario(receta);
        html.push(`<p>✓ <strong>${esc(receta.nombre)}</strong>: ${receta.kcal} kcal/ración${receta.excluirDelMenu ? ' (fuera del menú hasta revisarla)' : ''}</p>` +
          (avisos.length ? `<ul class="mini">${avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''));
      } catch (e) { html.push(`<p class="errores">✗ ${esc(nombre)}: ${esc(e.message)}</p>`); }
    }
    res.innerHTML = html.join('');
    // Refresca la lista de recetas disparando el buscador
    panel.querySelector('[data-f="texto"]')?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
