import type { APIRoute } from 'astro';
import { cargarCatalogo, negocioPublico, json, AVISO_PRECIO } from '../../lib/datos';
export const GET: APIRoute = async ({ site }) => {
  const { negocios } = await cargarCatalogo();
  return json({ aviso: AVISO_PRECIO, negocios: negocios.map((n) => negocioPublico(n, site!)) });
};
