/** importarIAUI.js — Barra «Importar con IA desde una URL» bajo la pestaña Recetas. */
import { importarConIA } from './importarIA.js';
import { guardarRecetaUsuario } from './recetario.js';
import { esc } from './util.js';

export function iniciarImportarIA(datos) {
  const panel = document.getElementById('panel-recetas');
  const barra = document.createElement('div');
  barra.className = 'cooklang-bar ia-bar';
  barra.innerHTML = `<label>Importar con IA desde una URL
    <input type="url" placeholder="https://…" aria-label="URL de la receta" size="40"></label>
    <button type="button">✨ Importar</button><span class="mini" role="status" aria-live="polite"></span>`;
  panel.after(barra);
  const [campo, boton, estado] = [barra.querySelector('input'), barra.querySelector('button'), barra.querySelector('span')];
  boton.addEventListener('click', async () => {
    const url = campo.value.trim();
    if (!/^https?:\/\//i.test(url)) { estado.textContent = 'Escribe una URL que empiece por https://'; return; }
    boton.disabled = true;
    estado.textContent = 'Leyendo la receta… (puede tardar unos segundos)';
    try {
      const { receta, avisos } = await importarConIA(url, datos.config?.proxyUrl, datos.ingredientes, datos.precios);
      guardarRecetaUsuario(receta);
      estado.innerHTML = `✓ <strong>${esc(receta.nombre)}</strong>: ~${receta.kcal} kcal/ración. ${avisos.map(esc).join(' ')}`;
      campo.value = '';
      panel.querySelector('[data-f="texto"]')?.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (e) {
      estado.textContent = '✗ ' + e.message;
    } finally { boton.disabled = false; }
  });
}
