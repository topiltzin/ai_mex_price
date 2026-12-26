// Levanta el sitio construido con una base vacía y recorre alta, revisión, publicación y cambio de precios.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const PUERTO = 4398;
const SITIO = `http://localhost:${PUERTO}`;
const CLAVE = 'clave-de-prueba-123456';
const carpeta = mkdtempSync(join(tmpdir(), 'precios-'));
const servidor = spawn(process.execPath, ['dist/server/entry.mjs'], {
  env: { ...process.env, HOST: 'localhost', PORT: String(PUERTO), DATABASE_URL: pathToFileURL(join(carpeta, 'prueba.db')).href, DATABASE_TOKEN: '', ADMIN_PASSWORD: CLAVE },
  stdio: ['ignore', 'ignore', 'inherit'],
});

const auth = { authorization: `Basic ${Buffer.from(`admin:${CLAVE}`).toString('base64')}` };
const pedir = (ruta, opciones = {}) => fetch(new URL(ruta, SITIO), { redirect: 'manual', ...opciones });
const enviar = (ruta, datos, headers = {}) => pedir(ruta, { method: 'POST', body: new URLSearchParams(datos), headers: { origin: SITIO, ...headers } });
const texto = async (ruta, opciones) => (await pedir(ruta, opciones)).text();
const datos = async (ruta) => (await pedir(ruta)).json();
const desescapar = (t) => t.replace(/&#34;|&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const admin = () => texto('/admin/', { headers: auth });
const primero = async () => {
  const html = await admin();
  return { id: html.match(/name="id" value="(\d+)"/)[1], vista: desescapar(html.match(/name="vista" value="([^"]*)"/)?.[1] ?? '') };
};

/** Sigue todos los enlaces internos y revisa cada página. */
async function recorrer() {
  const vistas = new Map();
  const cola = ['/'];
  while (cola.length) {
    const ruta = cola.pop();
    if (vistas.has(ruta)) continue;
    const r = await pedir(ruta);
    assert.equal(r.status, 200, `enlace roto: ${ruta}`);
    const html = await r.text();
    vistas.set(ruta, html);
    if (!r.headers.get('content-type').includes('html')) continue;
    assert(Buffer.byteLength(html) < 16000, `${ruta} pesa más de 16 KB`);
    assert(!/<script(?![^>]*ld\+json)/.test(html), `${ruta} carga JavaScript`);
    for (const [, ld] of html.matchAll(/ld\+json">(.*?)<\/script>/gs)) JSON.parse(ld);
    for (const [, otra] of html.matchAll(/href="(\/[^"]*)"/g)) cola.push(otra);
  }
  return vistas;
}

const ALTA = {
  nombre: 'Plomería Peña & Hijos', oficio: 'plomeros', whatsapp: '+52 222 123 4567', zonas: 'Centro, La Paz, Centro', horario: 'Lunes a sábado',
  descripcion: '', permiso: 'si', 'min-destapar-drenaje': '$1,100', 'max-destapar-drenaje': '1900', 'nota-destapar-drenaje': 'Materiales aparte',
  'min-instalar-lampara': '5', 'max-instalar-lampara': '6',
};
const FICHA = '/negocios/plomeria-pena-hijos/';

try {
  for (let i = 0; ; i++) {
    try { await pedir('/robots.txt'); break; } catch (e) { if (i > 50) throw e; await new Promise((r) => setTimeout(r, 100)); }
  }

  // Sin negocios reales, todo va marcado como ejemplo y fuera de buscadores.
  const antes = await recorrer();
  for (const [ruta, html] of antes) if (html.includes('<html')) {
    assert(html.includes('content="noindex"'), `${ruta}: falta noindex`);
    if (ruta !== '/alta/') assert(html.includes('Datos de ejemplo'), `${ruta}: falta el aviso`);
  }
  assert(!(await texto('/sitemap.xml')).includes('<loc>'));
  for (const ruta of ['/negocios/nada/', '/puebla/nada/', '/puebla/electricistas/destapar-drenaje/', '/api/servicios/nada.json', '/alta/editar/nada/']) assert.equal((await pedir(ruta)).status, 404, ruta);

  // Entradas malas: no se guardan, conservan lo escrito y no ejecutan HTML.
  const malas = [
    [{ nombre: '' }, 'Escribe el nombre'], [{ whatsapp: '12345' }, '10 dígitos'], [{ permiso: '' }, 'Necesitamos tu permiso'], [{ zonas: ' , ' }, 'al menos una zona'],
    [{ 'max-destapar-drenaje': '50' }, 'igual o mayor'], [{ 'min-destapar-drenaje': '10.5' }, 'sin centavos'], [{ 'min-destapar-drenaje': '-5' }, 'sin centavos'],
    [{ 'min-destapar-drenaje': '', 'max-destapar-drenaje': '' }, 'al menos a un servicio'], [{ horario: 'mira www.spam.com' }, 'No incluyas enlaces'], [{ oficio: 'otro' }, 'Elige tu oficio'],
    [{ nombre: '"><script>alert(1)</script>', whatsapp: '1' }, '&quot;>'],
  ];
  for (const [cambio, esperado] of malas) {
    const r = await enviar('/alta/', { ...ALTA, ...cambio });
    const html = await r.text();
    assert.equal(r.status, 400, JSON.stringify(cambio));
    assert(html.includes(esperado), `falta "${esperado}"`);
    assert(!html.includes('"><script>alert'), 'el HTML del usuario no se escapa');
  }
  assert.equal((await enviar('/alta/', { ...ALTA, sitio: 'x' })).status, 400);
  assert.equal((await enviar('/alta/', ALTA, { origin: 'https://otro.example' })).status, 403, 'acepta envíos de otro sitio');
  assert((await admin()).includes('Por revisar (0)'));

  // Alta válida: queda pendiente, no pública.
  const alta = await enviar('/alta/', ALTA);
  assert.equal(alta.status, 303);
  const enlace = alta.headers.get('location').split('?')[0];
  assert((await texto(`${enlace}?nuevo`)).includes('en revisión'));
  assert.equal((await pedir(FICHA)).status, 404, 'se publicó sin revisar');

  // Solo entra quien tiene la clave.
  for (const headers of [{}, { authorization: `Basic ${Buffer.from('admin:mala').toString('base64')}` }]) {
    for (const ruta of ['/admin', '/admin/', '/ADMIN/', '//admin/', '/%61dmin/']) {
      const r = await fetch(SITIO + ruta, { headers, redirect: 'manual' });
      assert(r.status !== 200 && !(await r.text()).includes('Peña'), `${ruta} abierto`);
    }
    assert.equal((await enviar('/admin/', { accion: 'aprobar', id: '1' }, headers)).status, 401);
  }

  // Aprobar.
  assert((await (await enviar('/admin/', { ...(await primero()), vista: '{}', accion: 'aprobar' }, auth)).text()).includes('Revísalos otra vez'));
  assert((await (await enviar('/admin/', { ...(await primero()), accion: 'aprobar' }, auth)).text()).includes('Negocio publicado'));
  let s = await datos('/api/servicios/destapar-drenaje.json');
  assert.deepEqual([s.es_ejemplo, s.precio_min, s.precio_max, s.ofertas.length], [false, 1100, 1900, 1]);
  assert.equal(s.ofertas[0].contacto.whatsapp, '+522221234567');
  assert.deepEqual(s.ofertas[0].zonas, ['Centro', 'La Paz']);
  const servicio = await texto('/puebla/plomeros/destapar-drenaje/');
  assert(servicio.includes('$1,100 a $1,900 MXN') && !servicio.includes('noindex') && !servicio.includes('Ejemplo Uno') && servicio.includes('ld+json'));
  assert((await texto('/puebla/plomeros/destapar-drenaje.md')).includes('$1,100 a $1,900 MXN'));
  assert((await texto('/sitemap.xml')).includes(FICHA));
  assert(!(await texto('/sitemap.xml')).includes('instalar-boiler') && (await datos('/api/servicios/instalar-lampara.json')).es_ejemplo);
  assert((await texto(FICHA)).includes('Plomería Peña &amp; Hijos'));

  // Cambio de precio: lo publicado no se mueve hasta aprobarlo.
  assert((await texto(enlace)).includes('value="1100"'));
  const minimo = async () => (await datos('/api/servicios/destapar-drenaje.json')).precio_min;
  const cambiar = (min) => enviar(enlace, { ...ALTA, 'min-destapar-drenaje': min });
  assert.equal((await cambiar('1300')).status, 303);
  assert.equal(await minimo(), 1100);
  await enviar('/admin/', { ...(await primero()), accion: 'rechazar' }, auth);
  assert.equal(await minimo(), 1100);
  await cambiar('1400');
  await enviar('/admin/', { ...(await primero()), accion: 'aprobar' }, auth);
  assert.equal(await minimo(), 1400);

  const despues = await recorrer();

  // Enlace nuevo, nombre repetido, rechazo y borrado.
  const { id } = await primero();
  const nuevo = (await (await enviar('/admin/', { id, accion: 'enlace' }, auth)).text()).match(/\/alta\/editar\/[\w-]+\//)[0];
  assert.equal((await pedir(enlace)).status, 404);
  assert.equal((await pedir(nuevo)).status, 200);
  const otra = (await enviar('/alta/', ALTA)).headers.get('location');
  await enviar('/admin/', { ...(await primero()), accion: 'rechazar' }, auth);
  assert.equal((await pedir(otra)).status, 404);
  assert.equal((await pedir(FICHA)).status, 200);
  await enviar('/admin/', { id, accion: 'borrar' }, auth);
  assert.equal((await pedir(FICHA)).status, 404);

  const maximo = Math.max(...[...despues].filter(([, h]) => h.includes('<html')).map(([, h]) => Buffer.byteLength(h)));
  console.log(`OK: ${despues.size} direcciones sin enlaces rotos, máximo ${(maximo / 1000).toFixed(1)} KB por página; alta, revisión, publicación, cambios y borrado funcionan.`);
} finally {
  servidor.kill();
  await new Promise((r) => (servidor.exitCode === null && servidor.signalCode === null ? servidor.once('exit', r) : r()));
  rmSync(carpeta, { recursive: true, force: true });
}
