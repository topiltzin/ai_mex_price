import type { APIRoute } from 'astro';
import { json } from '../../../lib/datos';
import { solicitud, solicitar, ErrorSolicitud } from '../../../lib/cotizacion';

export const POST: APIRoute = async ({ request, site }) => {
  const cuerpo = await request.json().catch(() => null);
  const r = solicitud.safeParse(cuerpo);
  if (!r.success) return json({ error: 'Solicitud no válida', campos: r.error.issues.map((i) => ({ campo: i.path.join('.'), problema: i.message })) }, 400);
  try {
    return json(await solicitar(r.data, site!), 201);
  } catch (e) {
    if (e instanceof ErrorSolicitud) return json({ error: e.message }, 422);
    throw e;
  }
};
