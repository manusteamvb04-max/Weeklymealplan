/**
 * Cloudflare Worker de MenúSemanal (sustituye a proxy.js).
 *  - GET ?url=...            → devuelve el HTML de la página (importación JSON-LD, como antes).
 *  - GET ?modo=ia&url=...    → lee la página, la pasa a Workers AI y devuelve la receta estructurada en JSON.
 * No hay claves en el código: la IA se usa mediante el binding "AI" de Cloudflare.
 */
const ORIGEN_POR_DEFECTO = 'https://manusteamvb04-max.github.io';
const ORIGENES_LOCALES = ['http://localhost:3000', 'http://localhost:8080', 'http://127.0.0.1:3000'];
const MODELO_POR_DEFECTO = '@cf/meta/llama-3.1-8b-instruct-fast';
const MAX_HTML = 2_000_000;
const MAX_TEXTO = 12_000;

const SISTEMA = `Eres un extractor de recetas de cocina. Recibirás el texto de una receta (en cualquier idioma).
Responde SOLO con un objeto JSON válido, sin explicaciones ni markdown, con esta forma exacta:
{"nombre": string, "raciones": number|null, "minutos": number|null, "tipo": "desayuno"|"comida"|"cena"|"snack",
 "ingredientes": [{"nombre": string, "cantidad": number|null, "unidad": string}],
 "pasos": [string],
 "estimacion": {"kcal": number, "p": number, "c": number, "g": number} | null}
Reglas:
- Escribe los nombres de ingredientes en español, en singular y en genérico (p. ej. "tomate", "aceite de oliva", "pechuga de pollo"), sin cantidades ni adjetivos.
- "cantidad" es el TOTAL de la receta completa (no por ración), como número. Usa "g", "kg", "ml", "l", "cucharada", "cucharadita", "taza" o "" para unidades sueltas (p. ej. 2 huevos → cantidad 2, unidad ""). Si no hay cantidad, null.
- "estimacion" son kcal, proteínas, hidratos y grasas aproximados POR RACIÓN (en g las tres últimas). Si el texto trae datos nutricionales, úsalos; si no, estima con prudencia.
- No inventes ingredientes ni pasos que no estén en el texto. Traduce los pasos al español de forma breve.`;

export function urlSegura(s) {
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.startsWith('[') || h.endsWith('.local') || h.endsWith('.internal') ||
    /^(0|10|127)\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return null;
  return u;
}

function buscarReceta(n) {
  if (!n || typeof n !== 'object') return null;
  if (Array.isArray(n)) { for (const x of n) { const r = buscarReceta(x); if (r) return r; } return null; }
  if ([].concat(n['@type'] || []).includes('Recipe')) return n;
  return buscarReceta(n['@graph']);
}
function pasosPlanos(x) {
  if (!x) return [];
  if (typeof x === 'string') return x.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  return x.flatMap((p) => (typeof p === 'string' ? [p] : p.itemListElement ? pasosPlanos(p.itemListElement) : [p.text || p.name].filter(Boolean)));
}

/** Devuelve la receta schema.org del HTML (o null). */
export function extraerJsonLd(html) {
  const datos = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { datos.push(JSON.parse(m[1])); } catch { /* bloque inválido */ } }
  return buscarReceta(datos);
}

export function textoPlano(html) {
  return html.replace(/<(script|style|noscript|nav|header|footer|svg|form)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
}

/** Texto compacto que se envía a la IA: la receta JSON-LD si existe, o el texto de la página. */
export function textoParaIA(html) {
  const r = extraerJsonLd(html);
  if (r) {
    const l = [`Nombre: ${r.name || ''}`, `Raciones: ${[].concat(r.recipeYield || []).join(' ')}`, `Tiempo total: ${r.totalTime || ''}`,
      'Ingredientes:', ...[].concat(r.recipeIngredient || []).map((i) => `- ${i}`), 'Pasos:', ...pasosPlanos(r.recipeInstructions).map((p, i) => `${i + 1}. ${p}`)];
    if (r.nutrition) l.push('Nutrición por ración: ' + JSON.stringify(r.nutrition));
    const img = [].concat(r.image || []).map((i) => (typeof i === 'string' ? i : i?.url)).find(Boolean);
    return { texto: l.join('\n').slice(0, MAX_TEXTO), imagen: img || '' };
  }
  return { texto: textoPlano(html).slice(0, MAX_TEXTO), imagen: '' };
}

const num = (v, min, max) => { const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v; return Number.isFinite(n) && n >= min && n <= max ? n : null; };

/** Valida y limpia la respuesta de la IA. Lanza un error si no hay ingredientes utilizables. */
export function parsearRespuestaIA(resp) {
  let t = resp?.response ?? resp?.choices?.[0]?.message?.content ?? resp;
  if (typeof t !== 'string') t = JSON.stringify(t);
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('La IA no devolvió un JSON válido.');
  let x;
  try { x = JSON.parse(t.slice(a, b + 1)); } catch { throw new Error('La IA devolvió un JSON mal formado.'); }
  const ingredientes = (Array.isArray(x.ingredientes) ? x.ingredientes : []).slice(0, 60).map((i) => ({
    nombre: String(i?.nombre ?? '').slice(0, 80).trim(), cantidad: num(i?.cantidad, 0, 100000), unidad: String(i?.unidad ?? '').slice(0, 20).trim()
  })).filter((i) => i.nombre);
  if (!ingredientes.length) throw new Error('No se detectaron ingredientes en esa página.');
  const e = x.estimacion || {};
  const est = { kcal: num(e.kcal, 1, 3000), p: num(e.p, 0, 300), c: num(e.c, 0, 500), g: num(e.g, 0, 300) };
  return {
    nombre: String(x.nombre || 'Receta importada').slice(0, 120), raciones: num(x.raciones, 1, 50), minutos: num(x.minutos, 1, 1440),
    tipo: ['desayuno', 'comida', 'cena', 'snack'].includes(x.tipo) ? x.tipo : 'comida', ingredientes,
    pasos: (Array.isArray(x.pasos) ? x.pasos : []).slice(0, 40).map((p) => String(p).slice(0, 500)).filter(Boolean),
    estimacion: est.kcal ? est : null
  };
}

const json = (o, status, cors) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

export default {
  async fetch(req, env) {
    const permitido = env.ORIGEN_PERMITIDO || ORIGEN_POR_DEFECTO;
    const validos = [permitido, ...ORIGENES_LOCALES];
    const origen = req.headers.get('Origin');
    const cors = { 'Access-Control-Allow-Origin': validos.includes(origen) ? origen : permitido, 'Vary': 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET' } });
    if (!validos.includes(origen)) return new Response('Origen no permitido', { status: 403 });
    const q = new URL(req.url).searchParams;
    const u = urlSegura(q.get('url'));
    if (!u) return json({ error: 'URL no válida.' }, 400, cors);
    let r;
    try { r = await fetch(u, { headers: { 'User-Agent': 'MenuSemanalBot/1.0', Accept: 'text/html' }, redirect: 'follow' }); }
    catch { return json({ error: 'No se pudo descargar esa página.' }, 502, cors); }
    const html = (await r.text()).slice(0, MAX_HTML);
    if (q.get('modo') !== 'ia') return new Response(html, { status: r.status, headers: { ...cors, 'Content-Type': 'text/html; charset=utf-8' } });
    if (!r.ok) return json({ error: `La página respondió ${r.status}.` }, 502, cors);
    if (!env.AI) return json({ error: 'El Worker no tiene el binding de IA configurado.' }, 501, cors);
    const { texto, imagen } = textoParaIA(html);
    if (texto.length < 80) return json({ error: 'La página no tiene texto suficiente para leer una receta.' }, 422, cors);
    try {
      const salida = await env.AI.run(env.MODELO || MODELO_POR_DEFECTO, {
        messages: [{ role: 'system', content: SISTEMA }, { role: 'user', content: texto }], max_tokens: 1800, temperature: 0.1
      });
      return json({ receta: parsearRespuestaIA(salida), fuente: u.href, imagen }, 200, cors);
    } catch (e) {
      const msg = /JSON|ingredientes/.test(e.message) ? e.message : 'La IA no está disponible ahora (puede haberse agotado el cupo diario gratuito).';
      return json({ error: msg }, /JSON|ingredientes/.test(e.message) ? 422 : 503, cors);
    }
  }
};
