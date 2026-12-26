import { defineMiddleware } from 'astro:middleware';
import { getSecret } from 'astro:env/server';
import { createHash, timingSafeEqual } from 'node:crypto';

const huella = (t: string) => createHash('sha256').update(t).digest();

function autorizado(cabecera: string | null, clave: string) {
  if (!cabecera?.startsWith('Basic ')) return false;
  const texto = Buffer.from(cabecera.slice(6), 'base64').toString('utf8');
  return timingSafeEqual(huella(texto.slice(texto.indexOf(':') + 1)), huella(clave));
}

export const onRequest = defineMiddleware(async ({ url, request }, next) => {
  const admin = /^\/admin(\/|$)/i.test(url.pathname);
  if (admin) {
    const clave = getSecret('ADMIN_PASSWORD') ?? '';
    if (clave.length < 16) return new Response('Define ADMIN_PASSWORD con 16 caracteres o más.\n', { status: 503 });
    if (!autorizado(request.headers.get('authorization'), clave)) {
      return new Response('Acceso restringido.\n', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Revision", charset="UTF-8"', 'Cache-Control': 'no-store' } });
    }
  }
  const r = await next();
  r.headers.set('X-Content-Type-Options', 'nosniff');
  r.headers.set('X-Frame-Options', 'DENY');
  const datosAbiertos = /^\/(api\/|mcp|openapi\.json)/.test(url.pathname);
  if (datosAbiertos) r.headers.set('Access-Control-Allow-Origin', '*');
  if (admin || /^\/(alta|mcp|api\/cotizaciones)/.test(url.pathname)) {
    r.headers.set('Cache-Control', 'no-store');
    r.headers.set('Referrer-Policy', 'same-origin');
  } else if (r.status === 200) {
    // Copia de un minuto en la red de Vercel: los agentes reciben la página sin tocar la base de datos.
    r.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  }
  return r;
});
