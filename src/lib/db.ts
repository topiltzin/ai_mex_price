import { getSecret } from 'astro:env/server';
import { createHash, randomBytes } from 'node:crypto';
import ejemplos from '../data/negocios.json';
import type { Negocio } from './datos';

/** Lo que escribe el dueño. El resto (dirección, fecha) lo pone el sitio. */
export type Ficha = Omit<Negocio, 'slug' | 'ejemplo' | 'whatsapp'> & { whatsapp: string };
export interface Registro { id: number; slug: string; publicada: Ficha | null; pendiente: Ficha | null }

type Fila = Record<string, unknown>;
type Consulta = (sql: string, args?: unknown[]) => Promise<Fila[]>;

let conexion: Promise<Consulta> | undefined;

/** Neon si hay DATABASE_URL. Si no, un Postgres local guardado en la carpeta `datos/`. */
async function abrir(): Promise<Consulta> {
  const url = getSecret('DATABASE_URL');
  if (url) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(url);
    return (texto, args) => sql.query(texto, args) as Promise<Fila[]>;
  }
  // En Vercel el disco se borra: sin base de datos externa se perderían las altas.
  if (process.env.VERCEL) throw new Error('Falta DATABASE_URL');
  const { PGlite } = await import('@electric-sql/pglite');
  const db = await PGlite.create(process.env.DATOS_DIR ?? 'datos');
  return async (texto, args) => (await db.query<Fila>(texto, args)).rows;
}

async function conectar() {
  const consultar = await abrir();
  const [{ existe }] = await consultar("SELECT to_regclass('negocios') IS NOT NULL AS existe");
  if (!existe) {
    await consultar(`CREATE TABLE IF NOT EXISTS negocios (
      id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      llave TEXT NOT NULL UNIQUE,
      publicada TEXT,
      pendiente TEXT,
      creado TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  }
  return consultar;
}

async function consulta(sql: string, args: unknown[] = []) {
  conexion ??= conectar().catch((e) => { conexion = undefined; throw e; });
  return (await conexion)(sql, args);
}

const huella = (llave: string) => createHash('sha256').update(llave).digest('hex');
const nuevaLlave = () => randomBytes(24).toString('base64url');
const leer = (v: unknown): Ficha | null => (v ? JSON.parse(String(v)) : null);
const registro = (f: Fila): Registro => ({
  id: Number(f.id), slug: String(f.slug), publicada: leer(f.publicada), pendiente: leer(f.pendiente),
});

export async function negociosPublicados(): Promise<Negocio[]> {
  const filas = await consulta('SELECT * FROM negocios WHERE publicada IS NOT NULL ORDER BY id');
  return filas.map((f) => { const r = registro(f); return { ...r.publicada!, slug: r.slug, ejemplo: false }; });
}

export async function registros(): Promise<Registro[]> {
  return (await consulta('SELECT * FROM negocios ORDER BY pendiente IS NULL, id DESC')).map(registro);
}

const MAX_PENDIENTES = 300;

/** Guarda un alta y devuelve la llave del enlace privado. Solo se conserva su huella. */
export async function crear(ficha: Ficha): Promise<string | null> {
  const [{ n }] = await consulta('SELECT count(*) AS n FROM negocios WHERE publicada IS NULL');
  if (Number(n) >= MAX_PENDIENTES) return null;
  const base = ficha.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'negocio';
  const llave = nuevaLlave();
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (ejemplos.some((e) => e.slug === slug)) continue;
    const r = await consulta('INSERT INTO negocios (slug, llave, pendiente) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING RETURNING id',
      [slug, huella(llave), JSON.stringify(ficha)]);
    if (r.length) return llave;
  }
}

export async function porLlave(llave: string): Promise<Registro | null> {
  const [fila] = await consulta('SELECT * FROM negocios WHERE llave = $1', [huella(llave)]);
  return fila ? registro(fila) : null;
}

export const proponerCambio = (id: number, ficha: Ficha) =>
  consulta('UPDATE negocios SET pendiente = $1 WHERE id = $2', [JSON.stringify(ficha), id]);

/** `vista` es lo que se mostró al revisar: si el dueño lo cambió entre tanto, no se aprueba a ciegas. */
export async function aprobar(id: number, vista: string): Promise<boolean> {
  const r = await consulta('UPDATE negocios SET publicada = pendiente, pendiente = NULL WHERE id = $1 AND pendiente = $2 RETURNING id', [id, vista]);
  return r.length > 0;
}

/** Descarta el cambio; si el negocio nunca se publicó, se borra. */
export async function rechazar(id: number) {
  await consulta('DELETE FROM negocios WHERE id = $1 AND publicada IS NULL', [id]);
  await consulta('UPDATE negocios SET pendiente = NULL WHERE id = $1', [id]);
}

export const borrar = (id: number) => consulta('DELETE FROM negocios WHERE id = $1', [id]);

export async function renovarLlave(id: number): Promise<string> {
  const llave = nuevaLlave();
  await consulta('UPDATE negocios SET llave = $1 WHERE id = $2', [huella(llave), id]);
  return llave;
}
