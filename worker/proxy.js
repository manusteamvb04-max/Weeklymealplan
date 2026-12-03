/**
 * Cloudflare Worker OPCIONAL: devuelve el HTML de una URL para poder leer su JSON-LD desde el navegador.
 * No lleva claves. Cambia ORIGEN_PERMITIDO por tu dominio de GitHub Pages.
 * Despliegue: wrangler deploy → copia la URL del worker en data/config.json (proxyUrl).
 */
const ORIGEN_PERMITIDO = 'https://manusteamvb04-max.github.io';
const MAX_BYTES = 2_000_000;

export default {
  async fetch(req) {
    const cors = { 'Access-Control-Allow-Origin': ORIGEN_PERMITIDO, 'Vary': 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'Access-Control-Allow-Methods': 'GET' } });
    if (req.headers.get('Origin') !== ORIGEN_PERMITIDO) return new Response('Origen no permitido', { status: 403 });
    let u;
    try { u = new URL(new URL(req.url).searchParams.get('url')); } catch { return new Response('URL no válida', { status: 400, headers: cors }); }
    if (!['http:', 'https:'].includes(u.protocol)) return new Response('Protocolo no permitido', { status: 400, headers: cors });
    const r = await fetch(u, { headers: { 'User-Agent': 'MenuSemanalBot/1.0' }, redirect: 'follow' });
    const texto = (await r.text()).slice(0, MAX_BYTES);
    return new Response(texto, { status: r.status, headers: { ...cors, 'Content-Type': 'text/html; charset=utf-8' } });
  }
};
