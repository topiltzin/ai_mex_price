import type { APIRoute } from 'astro';
import { json, noEncontrado } from '../../../lib/datos';
import { consultar } from '../../../lib/cotizacion';

export const GET: APIRoute = async ({ params, site }) => {
  const c = await consultar(params.folio ?? '', site!);
  return c ? json(c) : noEncontrado();
};
