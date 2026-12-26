import type { APIRoute } from 'astro';
import { servicios, servicioPublico, ofertasPublicas, cargarCatalogo, noEncontrado, json, AVISO_PRECIO } from '../../../lib/datos';
export const GET: APIRoute = async ({ params, site }) => {
  const s = servicios.find((x) => x.slug === params.slug);
  if (!s) return noEncontrado();
  const catalogo = await cargarCatalogo();
  return json({ aviso: AVISO_PRECIO, ...servicioPublico(catalogo, s, site!), ofertas: ofertasPublicas(catalogo, s, site!) });
};
