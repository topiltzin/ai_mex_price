import type { APIRoute } from 'astro';
import { oficios, servicios, rutaOficio, rutaServicio, rutaNegocio, cargarCatalogo } from '../lib/datos';
export const GET: APIRoute = async ({ site }) => {
  const catalogo = await cargarCatalogo();
  const rutas = [
    ...(catalogo.sitioIndexable ? ['/'] : []),
    ...oficios.filter((o) => catalogo.oficioIndexable(o.slug)).map((o) => rutaOficio(o.slug)),
    ...servicios.filter((s) => catalogo.servicioIndexable(s.slug)).map(rutaServicio),
    ...catalogo.reales.map(rutaNegocio),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rutas.map((r) => `<url><loc>${new URL(r, site)}</loc></url>`).join('')}</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
};
