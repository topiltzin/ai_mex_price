import { createClient, type Client } from '@libsql/client';
import { getSecret } from 'astro:env/server';
import { createHash, randomBytes } from 'node:crypto';
import ejemplos from '../data/negocios.json';
import type { Negocio } from './datos';

/** Lo que escribe el dueño. El resto (dirección, fecha) lo pone el sitio. */
export type Ficha = Omit<Negocio, 'slug' | 'ejemplo' | 'whatsapp'> & { whatsapp: string };
export interface Registro { id: number; slug: string; publicada: Ficha | null; pendiente: Ficha | null; creado: string }

let conexion: Promise<Client> | undefined;

async function conectar() {
  const url = getSecret('DATABASE_URL');
  // En Vercel el disco se borra: sin base de datos externa se perderían las altas.
  if (!url && process.env.VERCEL) throw new Error('Falta DATABASE_URL');
  const db = createClient({ url: url ?? 'file:datos.db', authToken: getSecret('DATABASE_TOKEN') });
  await db.execute(`CREATE TABLE IF NOT EXISTS negocios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    llave TEXT NOT NULL UNIQUE,
    publicada TEXT,
    pendiente TEXT,
    creado TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  return db;
}

async function consulta(sql: string, args: (string | number | null)[] = []) {
  conexion ??= conectar().catch((e) => { conexion = undefined; throw e; });
  return (await conexion).execute({ sql, args });
}

const huella = (llave: string) => createHash('sha256').update(llave).digest('hex');
const nuevaLlave = () => randomBytes(24).toString('base64url');
const leer = (v: unknown): Ficha | null => (v ? JSON.parse(String(v)) : null);
const registro = (f: Record<string, unknown>): Registro => ({
  id: Number(f.id), slug: String(f.slug), publicada: leer(f.publicada), pendiente: leer(f.pendiente), creado: String(f.creado),
});

export async function negociosPublicados(): Promise<Negocio[]> {
  const { rows } = await consulta('SELECT * FROM negocios WHERE publicada IS NOT NULL ORDER BY id');
  return rows.map((f) => { const r = registro(f); return { ...r.publicada!, slug: r.slug, ejemplo: false }; });
}

export async function registros(): Promise<Registro[]> {
  return (await consulta('SELECT * FROM negocios ORDER BY pendiente IS NULL, id DESC')).rows.map(registro);
}

const MAX_PENDIENTES = 300;

/** Guarda un alta y devuelve la llave del enlace privado. Solo se conserva su huella. */
export async function crear(ficha: Ficha): Promise<string | null> {
  const { rows } = await consulta('SELECT count(*) AS n FROM negocios WHERE publicada IS NULL');
  if (Number(rows[0].n) >= MAX_PENDIENTES) return null;
  const base = ficha.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'negocio';
  const llave = nuevaLlave();
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (ejemplos.some((e) => e.slug === slug)) continue;
    const r = await consulta('INSERT INTO negocios (slug, llave, pendiente) VALUES (?, ?, ?) ON CONFLICT (slug) DO NOTHING',
      [slug, huella(llave), JSON.stringify(ficha)]);
    if (r.rowsAffected) return llave;
  }
}

export async function porLlave(llave: string): Promise<Registro | null> {
  const { rows } = await consulta('SELECT * FROM negocios WHERE llave = ?', [huella(llave)]);
  return rows[0] ? registro(rows[0]) : null;
}

export const proponerCambio = (id: number, ficha: Ficha) =>
  consulta('UPDATE negocios SET pendiente = ? WHERE id = ?', [JSON.stringify(ficha), id]);

/** `vista` es lo que se mostró al revisar: si el dueño lo cambió entre tanto, no se aprueba a ciegas. */
export async function aprobar(id: number, vista: string): Promise<boolean> {
  const r = await consulta('UPDATE negocios SET publicada = pendiente, pendiente = NULL WHERE id = ? AND pendiente = ?', [id, vista]);
  return r.rowsAffected > 0;
}

/** Descarta el cambio; si el negocio nunca se publicó, se borra. */
export async function rechazar(id: number) {
  await consulta('DELETE FROM negocios WHERE id = ? AND publicada IS NULL', [id]);
  await consulta('UPDATE negocios SET pendiente = NULL WHERE id = ?', [id]);
}

export const borrar = (id: number) => consulta('DELETE FROM negocios WHERE id = ?', [id]);

export async function renovarLlave(id: number): Promise<string> {
  const llave = nuevaLlave();
  await consulta('UPDATE negocios SET llave = ? WHERE id = ?', [huella(llave), id]);
  return llave;
}
