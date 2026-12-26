import type { APIRoute } from 'astro';
import { servicios, servicioPublico, cargarCatalogo, noEncontrado, negocioPublico, enlaceWhatsapp, json, AVISO_PRECIO } from '../../../lib/datos';
export const GET: APIRoute = async ({ params, site }) => {
  const s = servicios.find((x) => x.slug === params.slug);
  if (!s) return noEncontrado();
  const catalogo = await cargarCatalogo();
  return json({
    aviso: AVISO_PRECIO, ...servicioPublico(catalogo, s, site!),
    ofertas: catalogo.ofertasDe(s.slug).map(({ negocio, precio }) => {
      const { id, nombre, es_ejemplo, zonas, horario, contacto, actualizado, url } = negocioPublico(negocio, site!);
      return { negocio: id, nombre, es_ejemplo, precio_min: precio.min, precio_max: precio.max, moneda: 'MXN', unidad: s.unidad, nota: precio.nota ?? null,
        zonas, horario, contacto: { ...contacto, enlace: enlaceWhatsapp(negocio, s) }, actualizado, url };
    }),
  });
};
