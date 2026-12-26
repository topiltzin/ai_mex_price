import type { APIRoute } from 'astro';
import { oficios, servicios, rutaOficio, rutaServicio, rutaNegocio, cargarCatalogo } from '../lib/datos';
export const GET: APIRoute = async ({ site }) => {
  const catalogo = await cargarCatalogo();
  const { reales } = catalogo;
  const ultima = (lista: { actualizado: string }[]) => lista.map((x) => x.actualizado).sort().at(-1);
  const rutas: [string, string | undefined][] = !catalogo.sitioIndexable ? [] : [
    ['/', ultima(reales)], ['/alta/', undefined],
    ...oficios.filter((o) => catalogo.oficioIndexable(o.slug)).map((o): [string, string | undefined] => [rutaOficio(o.slug), ultima(catalogo.delOficio(o.slug))]),
    ...servicios.filter((s) => catalogo.servicioIndexable(s.slug)).map((s): [string, string | undefined] => [rutaServicio(s), catalogo.resumenDe(s.slug)?.actualizado]),
    ...reales.map((n): [string, string | undefined] => [rutaNegocio(n), n.actualizado]),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rutas.map(([r, f]) => `<url><loc>${new URL(r, site)}</loc>${f ? `<lastmod>${f}</lastmod>` : ''}</url>`).join('')}</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
};
