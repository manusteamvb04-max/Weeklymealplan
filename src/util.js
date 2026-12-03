/** util.js — Utilidades de interfaz compartidas (escape HTML y miniaturas de recetas). */

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EMOJI = { desayuno: '🍳', comida: '🍲', cena: '🥗', snack: '🍎' };

/** Solo se aceptan imágenes https o data:image (evita esquemas peligrosos). */
export const imagenSegura = (u) => typeof u === 'string' && /^(https:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(u);

/** HTML de la foto de una receta; si no tiene, un cuadro con emoji. */
export function miniatura(r, clase = '') {
  if (imagenSegura(r.imagen)) {
    return `<img class="foto ${clase}" src="${esc(r.imagen)}" alt="${esc(r.nombre)}" loading="lazy" decoding="async">`;
  }
  return `<span class="foto ph ${clase}" aria-hidden="true">${EMOJI[r.tipo] || '🍽️'}</span>`;
}

/** Reduce una imagen subida a ≤ 480 px y JPEG 0,72 para no llenar localStorage. */
export function redimensionarImagen(archivo, maxLado = 480) {
  return new Promise((resolve, reject) => {
    if (!archivo.type.startsWith('image/')) return reject(new Error('El archivo no es una imagen.'));
    const img = new Image();
    const url = URL.createObjectURL(archivo);
    img.onload = () => {
      const k = Math.min(1, maxLado / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    img.src = url;
  });
}
