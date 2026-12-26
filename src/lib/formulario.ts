import { oficios, serviciosDe, type Precio, type Reglas } from './datos';
import type { Ficha } from './db';

export type Valores = Record<string, string>;
export type Resultado = { ficha: Ficha; errores: null } | { ficha: null; errores: Valores };

export const MAX_PRECIO = 1_000_000;

/** Deja texto plano en una línea: lo leerán agentes, así que no admite formato ni caracteres ocultos. */
export const limpiar = (v: string) => v.normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').replace(/[<>[\]`*_#|\\]/g, '').trim();
const tieneEnlace = (v: string) => /https?:|www\.|\b[\w-]+\.(com|mx|net|org|info|io)\b/i.test(v);

/** Entero en pesos o porcentaje; NaN si no es válido. */
export const entero = (v: string | undefined, max: number) => {
  const n = Number((v ?? '').replace(/[$,%\s]/g, '') || NaN);
  return Number.isInteger(n) && n > 0 && n <= max ? n : NaN;
};

export const valoresDe = (datos: FormData): Valores =>
  Object.fromEntries([...datos].map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 500) : '']));

export const valoresDeFicha = (f: Ficha): Valores => ({
  nombre: f.nombre, oficio: f.oficio, descripcion: f.descripcion, zonas: f.zonas.join(', '), horario: f.horario, whatsapp: f.whatsapp.slice(2),
  ...(f.cotiza && { cotiza: 'si', visita: String(f.cotiza.visita ?? ''), urgente: String(f.cotiza.urgente ?? '') }),
  ...Object.fromEntries(f.precios.flatMap((p) => [[`min-${p.servicio}`, String(p.min)], [`max-${p.servicio}`, String(p.max)], [`nota-${p.servicio}`, p.nota ?? '']])),
});

export function validar(v: Valores): Resultado {
  const errores: Valores = {};
  const texto = (campo: string, etiqueta: string, max: number, obligatorio = true) => {
    const t = limpiar(v[campo] ?? '');
    if (!t && obligatorio) errores[campo] = `Escribe ${etiqueta}.`;
    else if (t.length > max) errores[campo] = `Usa ${max} caracteres o menos.`;
    else if (tieneEnlace(t)) errores[campo] = 'No incluyas enlaces.';
    return t;
  };

  const nombre = texto('nombre', 'el nombre del negocio', 60);
  const descripcion = texto('descripcion', 'una descripción', 200, false);
  const horario = texto('horario', 'tu horario', 80);
  const zonas = [...new Set(texto('zonas', 'al menos una zona', 200).split(',').map((z) => z.trim()).filter(Boolean))];
  if (!zonas.length) errores.zonas ??= 'Escribe al menos una zona.';

  const oficio = oficios.find((o) => o.slug === v.oficio)?.slug ?? '';
  if (!oficio) errores.oficio = 'Elige tu oficio.';

  // Acepta 222 123 4567, +52 222 123 4567 y el formato antiguo 521.
  const digitos = (v.whatsapp ?? '').replace(/\D/g, '');
  const local = digitos.length > 10 ? digitos.replace(/^521?(?=\d{10}$)/, '') : digitos;
  if (!/^[1-9]\d{9}$/.test(local)) errores.whatsapp = 'Escribe un número de WhatsApp de 10 dígitos.';

  const precios: Precio[] = [];
  for (const s of serviciosDe(oficio)) {
    const [a, b] = ['min', 'max'].map((k) => (v[`${k}-${s.slug}`] ?? '').replace(/[$,\s]/g, ''));
    if (!a && !b) continue;
    const [min, max] = [Number(a || b), Number(b || a)];
    if (![min, max].every((n) => Number.isInteger(n) && n > 0 && n <= MAX_PRECIO)) errores[`min-${s.slug}`] = 'Escribe precios en pesos, sin centavos.';
    else if (max < min) errores[`min-${s.slug}`] = 'El precio máximo debe ser igual o mayor que el mínimo.';
    const nota = texto(`nota-${s.slug}`, '', 120, false);
    precios.push({ servicio: s.slug, min, max, ...(nota && { nota }) });
  }
  if (oficio && !precios.length) errores.precios = 'Pon precio al menos a un servicio.';
  let cotiza: Reglas | undefined;
  if (v.cotiza === 'si') {
    cotiza = {};
    if (v.visita?.trim()) {
      cotiza.visita = entero(v.visita, MAX_PRECIO);
      if (!cotiza.visita) errores.visita = 'Escribe el costo en pesos, sin centavos, o déjalo vacío.';
    }
    if (v.urgente?.trim()) {
      cotiza.urgente = entero(v.urgente, 200);
      if (!cotiza.urgente) errores.urgente = 'Escribe un porcentaje entre 1 y 200, o déjalo vacío.';
    }
  }
  if (v.permiso !== 'si') errores.permiso = 'Necesitamos tu permiso para publicar estos datos.';

  if (Object.keys(errores).length) return { ficha: null, errores };
  const actualizado = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  return { errores: null, ficha: { nombre, oficio, descripcion, zonas, horario, whatsapp: `52${local}`, actualizado, precios, ...(cotiza && { cotiza }) } };
}
