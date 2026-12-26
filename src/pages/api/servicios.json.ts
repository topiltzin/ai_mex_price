import type { APIRoute } from 'astro';
import { cargarCatalogo, servicios, servicioPublico, json, AVISO_PRECIO } from '../../lib/datos';
export const GET: APIRoute = async ({ site }) => {
  const catalogo = await cargarCatalogo();
  return json({ aviso: AVISO_PRECIO, servicios: servicios.map((s) => servicioPublico(catalogo, s, site!)) });
};
