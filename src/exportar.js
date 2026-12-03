/**
 * exportar.js — Exportación del menú y la lista de la compra (funciones puras, sin DOM salvo descargar/copiar).
 *  - Documento estructurado → texto copiable
 *  - Documento estructurado → PDF (generador mínimo propio, sin librerías ni CDN)
 *  - CSV compatible con Excel en español (separador ";", coma decimal, BOM UTF-8)
 *  - Copia de seguridad JSON de todos los datos de la app
 */
import { DIAS } from './generadorMenu.js';

const NOMBRE_SLOT = { desayuno: 'Desayuno', comida: 'Comida', cena: 'Cena', snack: 'Snack' };
const AVISO = 'Herramienta orientativa: no sustituye el consejo de un dietista-nutricionista.';
const n0 = (x) => Math.round(x).toLocaleString('es-ES');
const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-ES');
const eur = (x) => x.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

/* ---------- Documentos estructurados ---------- */
/** doc = [{ t: 'titulo' | 'h2' | 'p' | 'li', x: string }] */

export function menuDocumento({ menu, mapa, obj }) {
  const doc = [{ t: 'titulo', x: 'Menú semanal' }];
  if (obj) doc.push({ t: 'p', x: `Objetivo diario: ${n0(obj.kcal)} kcal · P ${obj.macros.proteina} g · C ${obj.macros.carbos} g · G ${obj.macros.grasa} g` });
  menu.dias.forEach((dia, d) => {
    doc.push({ t: 'h2', x: DIAS[d] });
    const tot = { kcal: 0, p: 0, c: 0, g: 0 };
    for (const e of dia.comidas) {
      const r = mapa.get(e.recetaId);
      if (!r) continue;
      tot.kcal += r.kcal * e.factor; tot.p += r.p * e.factor; tot.c += r.c * e.factor; tot.g += r.g * e.factor;
      doc.push({ t: 'li', x: `${NOMBRE_SLOT[e.slot]}: ${r.nombre} (×${e.factor.toLocaleString('es-ES')} · ${n0(r.kcal * e.factor)} kcal${e.sobras ? ' · sobras' : ''})` });
    }
    doc.push({ t: 'p', x: `Total del día: ${n0(tot.kcal)} kcal · P ${n0(tot.p)} g · C ${n0(tot.c)} g · G ${n0(tot.g)} g` });
  });
  doc.push({ t: 'p', x: AVISO });
  return doc;
}

export function listaDocumento(lista, marcados = {}) {
  const doc = [{ t: 'titulo', x: 'Lista de la compra' }];
  for (const s of lista.secciones) {
    doc.push({ t: 'h2', x: s.nombre });
    for (const i of s.items) {
      doc.push({ t: 'li', x: `[${marcados[i.id] ? 'x' : ' '}] ${i.nombre}${i.cantidad ? ' — ' + i.cantidad : ''}${i.coste ? ' (' + eur(i.coste) + ')' : ''}` });
    }
  }
  doc.push({ t: 'p', x: `Coste estimado: ${eur(lista.total)}` });
  doc.push({ t: 'p', x: AVISO });
  return doc;
}

export function documentoATexto(doc) {
  return doc.map((b) => {
    if (b.t === 'titulo') return `${b.x.toUpperCase()}\n${'='.repeat(b.x.length)}`;
    if (b.t === 'h2') return `\n${b.x}\n${'-'.repeat(b.x.length)}`;
    if (b.t === 'li') return b.x.startsWith('[') ? b.x : `• ${b.x}`;
    return b.x;
  }).join('\n') + '\n';
}

/* ---------- CSV ---------- */

const celda = (v) => {
  const s = String(v ?? '');
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const num = (x) => (Math.round(x * 10) / 10).toString().replace('.', ',');
export const aCsv = (filas) => '\ufeff' + filas.map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n';

export function menuACsv({ menu, mapa }) {
  const filas = [['Día', 'Comida', 'Receta', 'Raciones', 'kcal', 'Proteínas (g)', 'Carbohidratos (g)', 'Grasas (g)', 'Minutos']];
  menu.dias.forEach((dia, d) => dia.comidas.forEach((e) => {
    const r = mapa.get(e.recetaId);
    if (r) filas.push([DIAS[d], NOMBRE_SLOT[e.slot], r.nombre, num(e.factor), Math.round(r.kcal * e.factor),
      num(r.p * e.factor), num(r.c * e.factor), num(r.g * e.factor), r.minutos]);
  }));
  return aCsv(filas);
}

export function listaACsv(lista, marcados = {}) {
  const filas = [['Sección', 'Producto', 'Cantidad', 'Comprado', 'Coste (€)']];
  for (const s of lista.secciones) for (const i of s.items) {
    filas.push([s.nombre, i.nombre, i.cantidad, marcados[i.id] ? 'Sí' : 'No', (Math.round(i.coste * 100) / 100).toFixed(2).replace('.', ',')]);
  }
  filas.push(['', 'TOTAL ESTIMADO', '', '', lista.total.toFixed(2).replace('.', ',')]);
  return aCsv(filas);
}

/* ---------- PDF mínimo (Helvetica, WinAnsi) ---------- */

const WIN = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

/** Convierte a caracteres de 1 byte (WinAnsi); lo que no existe (emojis, ✓…) se descarta. */
export function aWinAnsi(s) {
  let o = '';
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (WIN[ch]) o += String.fromCharCode(WIN[ch]);
    else if (c >= 32 && c <= 126 || c >= 160 && c <= 255) o += ch;
    else if (c < 32) o += ' ';
  }
  return o;
}
const escPdf = (s) => s.replace(/[\\()]/g, (c) => '\\' + c);

function envolver(texto, maxChars) {
  const lineas = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/)) {
    if ((actual + ' ' + palabra).trim().length > maxChars && actual) { lineas.push(actual); actual = palabra; }
    else actual = (actual + ' ' + palabra).trim();
  }
  if (actual) lineas.push(actual);
  return lineas.length ? lineas : [''];
}

/** Genera un PDF A4 de texto con paginación automática. Devuelve Uint8Array. */
export function documentoAPdf(doc, pie = 'MenúSemanal') {
  const ANCHO = 595, ALTO = 842, M = 50;
  const estilos = { titulo: { s: 18, lh: 26, b: true, antes: 0 }, h2: { s: 13, lh: 18, b: true, antes: 10 },
    p: { s: 10, lh: 14, b: false, antes: 4 }, li: { s: 10.5, lh: 14, b: false, antes: 0 } };
  const paginas = [[]];
  let y = ALTO - 60;
  for (const b of doc) {
    const st = estilos[b.t] || estilos.p;
    const sangria = b.t === 'li' ? 14 : 0;
    const maxChars = Math.floor((ANCHO - 2 * M - sangria) / (st.s * 0.53));
    const lineas = envolver(aWinAnsi(b.x), maxChars);
    if (y - st.antes - st.lh * Math.min(lineas.length, 3) < 60) { paginas.push([]); y = ALTO - 60; }
    y -= st.antes;
    lineas.forEach((l, k) => {
      if (y < 60) { paginas.push([]); y = ALTO - 60; }
      paginas[paginas.length - 1].push({ x: M + sangria + (k && b.t === 'li' ? 10 : 0), y, s: st.s, b: st.b, t: l });
      y -= st.lh;
    });
  }
  const total = paginas.length;
  const contenidos = paginas.map((ls, i) => {
    const todas = [...ls, { x: M, y: 30, s: 8, b: false, t: aWinAnsi(`${pie} · página ${i + 1}/${total}`) }];
    return todas.map((l) => `BT /F${l.b ? 2 : 1} ${l.s} Tf 1 0 0 1 ${l.x} ${l.y.toFixed(1)} Tm (${escPdf(l.t)}) Tj ET`).join('\n');
  });

  let pdf = '%PDF-1.4\n';
  const off = [];
  const obj = (id, cuerpo) => { off[id] = pdf.length; pdf += `${id} 0 obj\n${cuerpo}\nendobj\n`; };
  const kids = paginas.map((_, i) => `${6 + 2 * i} 0 R`).join(' ');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${total} >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  contenidos.forEach((c, i) => {
    obj(5 + 2 * i, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
    obj(6 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Contents ${5 + 2 * i} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`);
  });
  const n = 5 + 2 * total;
  const xref = pdf.length;
  pdf += `xref\n0 ${n}\n0000000000 65535 f \n`;
  for (let id = 1; id < n; id++) pdf += `${String(off[id]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}

/* ---------- Copia de seguridad JSON ---------- */

export const CLAVES_COPIA = ['perfil', 'objetivos', 'menu', 'opcionesMenu', 'compra', 'recetasUsuario', 'colecciones', 'tema'];

export function crearCopia(leer) {
  const datos = {};
  for (const k of CLAVES_COPIA) { const v = leer(k); if (v !== null && v !== undefined) datos[k] = v; }
  return { app: 'menusemanal', version: 1, fecha: new Date().toISOString(), datos };
}

/** Valida una copia y devuelve solo las claves conocidas; lanza error si no es válida. */
export function validarCopia(obj) {
  if (!obj || obj.app !== 'menusemanal' || typeof obj.datos !== 'object') throw new Error('El archivo no es una copia de seguridad de MenúSemanal.');
  const limpio = {};
  for (const k of CLAVES_COPIA) if (k in obj.datos) limpio[k] = obj.datos[k];
  if (!Object.keys(limpio).length) throw new Error('La copia no contiene datos.');
  return limpio;
}

/* ---------- Utilidades de navegador ---------- */

export function descargar(contenido, nombre, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copiarAlPortapapeles(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch {
    const t = Object.assign(document.createElement('textarea'), { value: texto });
    document.body.append(t); t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}
