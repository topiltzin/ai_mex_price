import type { APIRoute } from 'astro';
import { servicios, cargarCatalogo, rutaNegocio, rutaServicio, rango, enlaceWhatsapp, markdown, AVISO_EJEMPLO, AVISO_PRECIO } from '../../../lib/datos';
export const GET: APIRoute = async ({ params, site }) => {
  const s = servicios.find((x) => x.slug === params.servicio && x.oficio === params.oficio);
  if (!s) return new Response('No encontrado\n', { status: 404 });
  const catalogo = await cargarCatalogo();
  const r = catalogo.resumenDe(s.slug);
  return markdown([
    `# ${s.nombre} en Puebla`, '',
    ...(r?.ejemplo ? [`> ${AVISO_EJEMPLO}`, ''] : []),
    s.descripcion, '',
    r ? `Precio: ${rango(r.min, r.max)} ${s.unidad}. Negocios: ${r.negocios}. Actualizado: ${r.actualizado}.` : 'Sin precios todavía.', '',
    ...catalogo.ofertasDe(s.slug).map(({ negocio: n, precio: p }) =>
      `- [${n.nombre}](${new URL(rutaNegocio(n), site)}): ${rango(p.min, p.max)}. Zonas: ${n.zonas.join(', ')}. Horario: ${n.horario}.${p.nota ? ` ${p.nota}` : ''}${n.whatsapp ? ` WhatsApp: ${enlaceWhatsapp(n, s)}` : ''}`),
    '', AVISO_PRECIO, '', `Fuente: ${new URL(rutaServicio(s), site)}`,
  ]);
};
