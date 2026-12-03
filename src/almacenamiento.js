/**
 * almacenamiento.js — Persistencia en localStorage con prefijo y manejo de errores.
 */
const PREFIJO = 'menusemanal:';

export function guardar(clave, valor) {
  try {
    localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
    return true;
  } catch (e) {
    console.warn('No se pudo guardar', clave, e);
    return false;
  }
}

export function cargar(clave, porDefecto = null) {
  try {
    const raw = localStorage.getItem(PREFIJO + clave);
    return raw === null ? porDefecto : JSON.parse(raw);
  } catch {
    return porDefecto;
  }
}

export function borrar(clave) {
  localStorage.removeItem(PREFIJO + clave);
}
