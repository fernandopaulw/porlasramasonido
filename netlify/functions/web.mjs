/* API de la web de PORLASRAMAS SONIDO: contenido y archivos que se cargan en /admin/web/.
   Públicas:   GET /web-api/contenido · GET /web-api/archivo/:id
   Del panel:  /web-api/admin/...  (misma contraseña ADMIN_PASSWORD que las reservas)
   Usa su propio espacio en Netlify Blobs ("web"): no toca los datos de Música Inmersiva. */
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';

export const config = { path: '/web-api/*' };

const store = () => getStore({ name: 'web', consistency: 'strong' });
const SECCIONES = ['inicio', 'producciones', 'inmersiva', 'servicios', 'equipamiento', 'sobre', 'contacto'];
const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const TOPE = 4.5 * 1024 * 1024;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
class HttpError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const bad = (msg, status) => { throw new HttpError(msg, status); };
const sha = s => createHash('sha256').update(String(s)).digest();

async function requireAdmin(req) {
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) bad('Falta cargar la contraseña ADMIN_PASSWORD en Netlify.', 503);
  if (!timingSafeEqual(sha(req.headers.get('x-admin-key') || ''), sha(pass))) { await new Promise(r => setTimeout(r, 700)); bad('Contraseña incorrecta.', 401); }
}

async function leer(clave = 'contenido') {
  const got = await store().getWithMetadata(clave, { type: 'json' });
  return got?.data ? { contenido: got.data, rev: got.etag } : { contenido: null, rev: null };
}
function validar(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) bad('Contenido inválido.');
  const out = {};
  for (const s of SECCIONES) { if (!c[s] || typeof c[s] !== 'object') bad(`Falta la sección ${s}.`); out[s] = c[s]; }
  if (!Array.isArray(out.producciones.items) || !Array.isArray(out.servicios.items) || !Array.isArray(out.equipamiento.grupos)) bad('Contenido inválido.');
  if (JSON.stringify(out).length > 800000) bad('Es demasiado contenido para guardar junto.');
  return out;
}
async function guardar(nuevo, rev) {
  const s = store(), antes = await leer();
  if ((antes.rev || null) !== (rev || null)) bad('La web se cambió desde otro dispositivo. Actualizá el panel para ver esa versión antes de publicar.', 409);
  if (antes.contenido) await s.setJSON('anterior', antes.contenido);
  const { modified, etag } = await s.setJSON('contenido', nuevo, antes.rev ? { onlyIfMatch: antes.rev } : { onlyIfNew: true });
  if (!modified) bad('La web se cambió desde otro dispositivo. Actualizá el panel para ver esa versión antes de publicar.', 409);
  return { contenido: nuevo, rev: etag || (await leer()).rev, hayAnterior: !!antes.contenido };
}

async function admin(req, [que]) {
  await requireAdmin(req);
  if (que === 'contenido' && req.method === 'GET') return json({ ...(await leer()), hayAnterior: !!(await store().getMetadata('anterior')) });
  if (que === 'contenido' && req.method === 'PUT') {
    let b; try { b = await req.json(); } catch { bad('Pedido inválido.'); }
    return json(await guardar(validar(b.contenido), b.rev));
  }
  if (que === 'restaurar' && req.method === 'POST') {
    const viejo = await leer('anterior'); if (!viejo.contenido) bad('No hay una versión anterior guardada.', 404);
    return json(await guardar(viejo.contenido, (await leer()).rev));
  }
  if (que === 'archivo' && req.method === 'POST') {
    const tipo = (req.headers.get('content-type') || '').split(';')[0], ext = TIPOS[tipo];
    if (!ext) bad('Subí una imagen JPG, PNG o WebP, o un PDF.');
    const buf = await req.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > TOPE) bad('El archivo tiene que pesar menos de 4,5 MB.');
    const id = `${randomBytes(9).toString('hex')}.${ext}`;
    await store().set('archivo/' + id, buf, { metadata: { tipo } });
    return json({ src: '/web-api/archivo/' + id });
  }
  bad('Ruta desconocida.', 404);
}

export default async (req) => {
  const partes = new URL(req.url).pathname.replace(/^\/web-api\/?/, '').split('/').filter(Boolean);
  try {
    if (partes[0] === 'admin') return await admin(req, partes.slice(1));
    if (req.method !== 'GET') bad('Ruta desconocida.', 404);
    if (partes[0] === 'contenido') {
      const { contenido } = await leer();
      if (contenido) contenido.producciones.items = contenido.producciones.items.filter(p => !p.oculta);
      return json({ contenido });
    }
    if (partes[0] === 'archivo' && /^[0-9a-f]{18}\.(jpg|png|webp|pdf)$/.test(partes[1] || '')) {
      const got = await store().getWithMetadata('archivo/' + partes[1], { type: 'arrayBuffer' });
      if (!got) return new Response('No encontrado', { status: 404 });
      return new Response(got.data, { headers: { 'content-type': got.metadata?.tipo || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable', ...(partes[1].endsWith('.pdf') ? { 'content-disposition': 'inline; filename="CV-Fernando-Paul-Wheden.pdf"' } : {}) } });
    }
    bad('Ruta desconocida.', 404);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Error del servidor. Probá de nuevo en un rato.' }, 500);
  }
};
