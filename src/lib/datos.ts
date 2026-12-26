import oficiosJson from '../data/oficios.json';
import serviciosJson from '../data/servicios.json';
import ejemplosJson from '../data/negocios.json';
import { negociosPublicados } from './db';

export interface Oficio { slug: string; nombre: string; singular: string; schema: string }
export interface Servicio { slug: string; oficio: string; nombre: string; unidad: string; descripcion: string }
export interface Precio { servicio: string; min: number; max: number; nota?: string }
/** Reglas del negocio para que un agente cotice. Si faltan, solo se publica el rango. */
export interface Reglas { visita?: number; urgente?: number }
export interface Negocio {
  slug: string; nombre: string; ejemplo: boolean; oficio: string; descripcion: string;
  zonas: string[]; horario: string; whatsapp: string | null; actualizado: string; precios: Precio[]; cotiza?: Reglas;
}

export const SITIO = 'Precios PYME Puebla';
export const CIUDAD = 'Puebla';

export const oficios: Oficio[] = oficiosJson;
export const servicios: Servicio[] = serviciosJson;
/** Negocios ficticios. Se muestran solo donde todavía no hay reales. */
export const ejemplos = ejemplosJson as Negocio[];

export const buscarServicio = (slug: string) => servicios.find((s) => s.slug === slug)!;
export const buscarOficio = (slug: string) => oficios.find((o) => o.slug === slug)!;
export const serviciosDe = (oficio: string) => servicios.filter((s) => s.oficio === oficio);

export const rutaOficio = (o: string) => `/puebla/${o}/`;
export const rutaServicio = (s: Servicio) => `/puebla/${s.oficio}/${s.slug}/`;
export const rutaNegocio = (n: Pick<Negocio, 'slug'>) => `/negocios/${n.slug}/`;

const numero = new Intl.NumberFormat('es-MX');
export const rango = (min: number, max: number) =>
  min === max ? `$${numero.format(min)} MXN` : `$${numero.format(min)} a $${numero.format(max)} MXN`;

const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fecha = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  return `${d} de ${meses[m - 1]} de ${a}`;
};

export interface Oferta { negocio: Negocio; precio: Precio }

export interface Resumen { min: number; max: number; negocios: number; actualizado: string; ejemplo: boolean }

/** Todo lo que muestran las páginas y la API, a partir de una sola lectura de la base de datos. */
export async function cargarCatalogo() {
  const reales = await negociosPublicados();
  const negocios = [...reales, ...ejemplos];

  /** Si ya hay negocios reales para el servicio, los ejemplos dejan de aparecer. */
  const ofertasDe = (servicio: string): Oferta[] => {
    const buscar = (lista: Negocio[]) => lista.flatMap((negocio) =>
      negocio.precios.filter((p) => p.servicio === servicio).map((precio) => ({ negocio, precio })));
    const propias = buscar(reales);
    return (propias.length ? propias : buscar(ejemplos)).sort((a, b) => a.precio.min - b.precio.min);
  };

  const resumenDe = (servicio: string): Resumen | null => {
    const o = ofertasDe(servicio);
    if (!o.length) return null;
    return {
      min: Math.min(...o.map((x) => x.precio.min)),
      max: Math.max(...o.map((x) => x.precio.max)),
      negocios: o.length,
      actualizado: o.map((x) => x.negocio.actualizado).sort().at(-1)!,
      ejemplo: o.every((x) => x.negocio.ejemplo),
    };
  };

  const delOficio = (oficio: string) => {
    const propios = reales.filter((n) => n.oficio === oficio);
    return propios.length ? propios : ejemplos.filter((n) => n.oficio === oficio);
  };

  return {
    negocios, reales, ofertasDe, resumenDe, delOficio,
    // Las páginas sin negocios reales no se ofrecen a buscadores.
    servicioIndexable: (s: string) => resumenDe(s)?.ejemplo === false,
    oficioIndexable: (o: string) => reales.some((n) => n.oficio === o),
    sitioIndexable: reales.length > 0,
  };
}
export type Catalogo = Awaited<ReturnType<typeof cargarCatalogo>>;

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const atiende = (n: Negocio, zona: string) => {
  const z = sinAcentos(zona);
  return n.zonas.some((x) => { const y = sinAcentos(x); return y.includes(z) || z.includes(y); });
};

export const enlaceWhatsapp = (n: Negocio, servicio?: Servicio) => n.whatsapp
  ? `https://wa.me/${n.whatsapp}?text=${encodeURIComponent(
      `Hola, vi sus precios en ${SITIO}.${servicio ? ` Me interesa: ${servicio.nombre.toLowerCase()}.` : ''}`)}`
  : null;

export const AVISO_EJEMPLO = 'Datos de ejemplo. Los negocios y precios de esta página son ficticios y no deben citarse.';
export const AVISO_PRECIO = 'Los rangos los publica cada negocio y son orientativos. El precio final lo confirma el negocio.';

export function negocioPublico(n: Negocio, base: URL) {
  return {
    id: n.slug, nombre: n.nombre, es_ejemplo: n.ejemplo, oficio: n.oficio, descripcion: n.descripcion,
    ciudad: CIUDAD, zonas: n.zonas, horario: n.horario,
    contacto: { whatsapp: n.whatsapp ? `+${n.whatsapp}` : null, enlace: enlaceWhatsapp(n) },
    precios: n.precios.map((p) => {
      const s = buscarServicio(p.servicio);
      return { servicio: s.slug, nombre: s.nombre, precio_min: p.min, precio_max: p.max, moneda: 'MXN', unidad: s.unidad, nota: p.nota ?? null };
    }),
    acepta_cotizacion: !!n.cotiza, actualizado: n.actualizado, url: new URL(rutaNegocio(n), base).href,
  };
}

export function ofertasPublicas(c: Catalogo, s: Servicio, base: URL, zona?: string) {
  return c.ofertasDe(s.slug).filter((o) => !zona || atiende(o.negocio, zona)).map(({ negocio, precio }) => {
    const { id, nombre, es_ejemplo, zonas, horario, contacto, acepta_cotizacion, actualizado, url } = negocioPublico(negocio, base);
    return {
      negocio: id, nombre, es_ejemplo, precio_min: precio.min, precio_max: precio.max, moneda: 'MXN', unidad: s.unidad, nota: precio.nota ?? null,
      zonas, horario, contacto: { ...contacto, enlace: enlaceWhatsapp(negocio, s) }, acepta_cotizacion, actualizado, url,
    };
  });
}

export function servicioPublico(c: Catalogo, s: Servicio, base: URL) {
  const r = c.resumenDe(s.slug);
  return {
    id: s.slug, nombre: s.nombre, oficio: s.oficio, ciudad: CIUDAD, descripcion: s.descripcion, unidad: s.unidad,
    es_ejemplo: r?.ejemplo ?? false,
    precio_min: r?.min ?? null, precio_max: r?.max ?? null, moneda: 'MXN', negocios: r?.negocios ?? 0, actualizado: r?.actualizado ?? null,
    url: new URL(rutaServicio(s), base).href, api: new URL(`/api/servicios/${s.slug}.json`, base).href,
  };
}

export const json = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos, null, 2), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
export const markdown = (lineas: string[]) =>
  new Response(lineas.join('\n') + '\n', { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
export const noEncontrado = () =>
  new Response(JSON.stringify({ error: 'No encontrado' }), { status: 404, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
