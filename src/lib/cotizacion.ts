import * as z from 'zod';
import { SITIO, servicios, buscarServicio, cargarCatalogo, atiende, ofertasPublicas, rutaNegocio, type Negocio, type Precio, type Servicio } from './datos';
import { guardarCotizacion, cotizacionPorFolio, type FilaCotizacion } from './db';
import { limpiar } from './formulario';

export const VIGENCIA_DIAS = 7;
const MAX_NEGOCIOS = 5;
const slugs = servicios.map((s) => s.slug) as [string, ...string[]];

export const campoServicio = z.enum(slugs).describe(`Servicio. ${servicios.map((s) => `${s.slug}: ${s.nombre} (${s.unidad})`).join('; ')}`);
export const campoZona = z.string().trim().min(2).max(60).describe('Colonia o zona de Puebla, por ejemplo "La Paz". Sin calle ni número.');
export const solicitud = z.object({
  servicio: campoServicio,
  negocio: z.string().max(80).optional().describe('Identificador del negocio. Si falta, cotizan hasta 5 negocios que ofrecen el servicio.'),
  cantidad: z.number().int().min(1).max(50).default(1).describe('Número de piezas, equipos o servicios.'),
  zona: campoZona.optional(),
  urgente: z.boolean().default(false).describe('true si el trabajo se necesita hoy.'),
  detalles: z.string().max(300).optional().describe('Descripción breve del trabajo. No incluyas nombres, teléfonos ni domicilios.'),
});
export type Solicitud = z.infer<typeof solicitud>;

/** Error que el agente puede corregir. */
export class ErrorSolicitud extends Error {}

export interface Calculo { min: number; max: number; desglose: { concepto: string; min: number; max: number }[]; condiciones: string[] }

/** El presupuesto sale solo de los precios y reglas del negocio, sin un modelo de lenguaje de por medio. */
export function calcular(n: Negocio, p: Precio, s: Servicio, q: Pick<Solicitud, 'cantidad' | 'urgente' | 'zona'>): Calculo {
  const reglas = n.cotiza ?? {};
  const desglose = [{ concepto: `${s.nombre} x ${q.cantidad}`, min: p.min * q.cantidad, max: p.max * q.cantidad }];
  const condiciones = ['Presupuesto preliminar. El negocio confirma el precio final.'];
  if (q.urgente && reglas.urgente) {
    const recargo = (x: number) => Math.round((x * reglas.urgente!) / 100);
    desglose.push({ concepto: `Recargo por urgencia (${reglas.urgente}%)`, min: recargo(desglose[0].min), max: recargo(desglose[0].max) });
  } else if (q.urgente) condiciones.push('El negocio debe confirmar si puede ir hoy y si cobra recargo.');
  if (reglas.visita) desglose.push({ concepto: 'Costo de visita', min: reglas.visita, max: reglas.visita });
  if (p.nota) condiciones.push(p.nota);
  if (q.zona && !atiende(n, q.zona)) condiciones.push(`"${q.zona}" no está entre las zonas publicadas (${n.zonas.join(', ')}). Confirma si llega.`);
  const suma = (k: 'min' | 'max') => desglose.reduce((t, d) => t + d[k], 0);
  return { min: suma('min'), max: suma('max'), desglose, condiciones };
}

interface Guardado {
  negocio: { id: string; nombre: string; es_ejemplo: boolean; whatsapp: string | null };
  servicio: string; cantidad: number; zona: string | null; urgente: boolean; detalles: string | null; calculo: Calculo;
}
export const datosDe = (f: FilaCotizacion) => JSON.parse(f.datos) as Guardado;

const vence = (f: FilaCotizacion) => new Date(f.creado.getTime() + VIGENCIA_DIAS * 86_400_000);
export const estadoDe = (f: FilaCotizacion) => (f.estado === 'preliminar' && vence(f) < new Date() ? 'vencida' : f.estado);

const SIGUIENTE: Record<string, string> = {
  preliminar: 'Pide al cliente que escriba al negocio por el enlace de contacto para que confirme. Después consulta el folio otra vez.',
  confirmada: 'El negocio confirmó el precio final. El cliente acuerda la fecha por el enlace de contacto.',
  rechazada: 'El negocio no puede tomar este trabajo. Pide una cotización a otro.',
  vencida: 'La cotización venció. Pide una nueva.',
};

export function cotizacionPublica(f: FilaCotizacion, base: URL) {
  const d = datosDe(f);
  const s = buscarServicio(d.servicio);
  const estado = estadoDe(f);
  const texto = `Hola, tengo la cotización ${f.folio} de ${SITIO}: ${s.nombre.toLowerCase()} x ${d.cantidad}. ¿Me confirmas precio y fecha?`;
  return {
    folio: f.folio, estado, es_ejemplo: d.negocio.es_ejemplo,
    negocio: { id: d.negocio.id, nombre: d.negocio.nombre, url: new URL(rutaNegocio({ slug: d.negocio.id }), base).href },
    servicio: s.slug, cantidad: d.cantidad, unidad: s.unidad, zona: d.zona, urgente: d.urgente, detalles: d.detalles,
    precio_min: d.calculo.min, precio_max: d.calculo.max, precio_final: f.precio_final, moneda: 'MXN',
    desglose: d.calculo.desglose, condiciones: d.calculo.condiciones, mensaje_del_negocio: f.mensaje,
    vigente_hasta: vence(f).toISOString(),
    contacto: d.negocio.whatsapp ? `https://wa.me/${d.negocio.whatsapp}?text=${encodeURIComponent(texto)}` : null,
    siguiente_paso: d.negocio.es_ejemplo ? 'Negocio ficticio: sirve para probar y no debe presentarse como una oferta real.' : SIGUIENTE[estado],
    consultar: new URL(`/api/cotizaciones/${f.folio}.json`, base).href,
  };
}

export async function solicitar(q: Solicitud, base: URL) {
  const catalogo = await cargarCatalogo();
  const s = buscarServicio(q.servicio);
  const zona = q.zona ? limpiar(q.zona) : undefined;
  let ofertas = catalogo.ofertasDe(s.slug);
  if (q.negocio) {
    // Se busca en todos, para poder probar un ejemplo aunque ya haya negocios reales.
    const n = catalogo.negocios.find((x) => x.slug === q.negocio);
    const precio = n?.precios.find((p) => p.servicio === s.slug);
    if (!n) throw new ErrorSolicitud(`No existe el negocio "${limpiar(q.negocio)}".`);
    if (!precio) throw new ErrorSolicitud(`${n.nombre} no ofrece ${s.nombre.toLowerCase()}.`);
    if (!n.cotiza) throw new ErrorSolicitud(`${n.nombre} no acepta cotizaciones automáticas. Usa su rango publicado y su contacto: ${new URL(rutaNegocio(n), base)}`);
    ofertas = [{ negocio: n, precio }];
  }
  // Primero quien atiende la zona; el orden por precio se conserva.
  if (zona) ofertas = ofertas.toSorted((a, b) => Number(atiende(b.negocio, zona)) - Number(atiende(a.negocio, zona)));

  const cotizaciones = [];
  for (const { negocio: n, precio } of ofertas.filter((o) => o.negocio.cotiza).slice(0, MAX_NEGOCIOS)) {
    const datos: Guardado = {
      negocio: { id: n.slug, nombre: n.nombre, es_ejemplo: n.ejemplo, whatsapp: n.whatsapp },
      servicio: s.slug, cantidad: q.cantidad, zona: zona ?? null, urgente: q.urgente, detalles: q.detalles ? limpiar(q.detalles) || null : null,
      calculo: calcular(n, precio, s, { ...q, zona }),
    };
    const fila = await guardarCotizacion(n.slug, JSON.stringify(datos));
    if (fila) cotizaciones.push(cotizacionPublica(fila, base));
    else if (q.negocio) throw new ErrorSolicitud(`${n.nombre} ya recibió muchas solicitudes hoy. Intenta mañana o usa su contacto.`);
  }
  return {
    cotizaciones,
    // Quienes solo publican su rango también son una opción para el cliente.
    solo_rango: q.negocio ? [] : ofertasPublicas(catalogo, s, base, zona).filter((o) => !o.acepta_cotizacion),
  };
}

export async function consultar(folio: string, base: URL) {
  const f = await cotizacionPorFolio(folio.trim().toUpperCase());
  return f ? cotizacionPublica(f, base) : null;
}
