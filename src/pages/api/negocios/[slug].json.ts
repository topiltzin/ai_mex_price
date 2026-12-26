import type { APIRoute } from 'astro';
import { cargarCatalogo, negocioPublico, noEncontrado, json } from '../../../lib/datos';
export const GET: APIRoute = async ({ params, site }) => {
  const n = (await cargarCatalogo()).negocios.find((x) => x.slug === params.slug);
  return n ? json(negocioPublico(n, site!)) : noEncontrado();
};
