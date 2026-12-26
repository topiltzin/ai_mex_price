// Levanta el sitio construido con una base vacía y recorre alta, revisión, publicación y cambio de precios.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const PUERTO = 4398;
const SITIO = `http://localhost:${PUERTO}`;
const CLAVE = 'clave-de-prueba-123456';
const carpeta = mkdtempSync(join(tmpdir(), 'precios-'));
const servidor = spawn(process.execPath, ['dist/server/entry.mjs'], {
  env: { ...process.env, HOST: 'localhost', PORT: String(PUERTO), DATABASE_URL: '', DATOS_DIR: join(carpeta, 'datos'), ADMIN_PASSWORD: CLAVE },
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
    if (!['/alta/', '/privacidad/'].includes(ruta)) assert(html.includes('Datos de ejemplo'), `${ruta}: falta el aviso`);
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

  // Cotización por MCP, con los clientes actuales y los anteriores.
  const base = { ...ALTA, 'min-destapar-drenaje': '1000', 'max-destapar-drenaje': '2000' };
  for (const [cambio, esperado] of [[{ visita: 'mucho' }, 'costo en pesos'], [{ urgente: '900' }, 'porcentaje entre 1 y 200']]) {
    assert((await (await enviar(enlace, { ...base, cotiza: 'si', ...cambio })).text()).includes(esperado));
  }
  const conectar = async (mode) => {
    const c = new Client({ name: 'prueba', version: '1.0.0' }, { versionNegotiation: { mode } });
    await c.connect(new StreamableHTTPClientTransport(new URL('/mcp', SITIO)));
    return c;
  };
  const cotizar = (c, args) => c.callTool({ name: 'pedir_cotizacion', arguments: { servicio: 'destapar-drenaje', ...args } });
  const NEGOCIO = 'plomeria-pena-hijos';
  let agente = await conectar('legacy');
  assert((await cotizar(agente, { negocio: NEGOCIO })).isError, 'cotizó sin permiso del dueño');
  const sinPermiso = (await cotizar(agente, {})).structuredContent;
  assert.deepEqual([sinPermiso.cotizaciones.length, sinPermiso.solo_rango[0].negocio], [0, NEGOCIO]);
  await agente.close();

  assert.equal((await enviar(enlace, { ...base, cotiza: 'si', visita: '150', urgente: '30' })).status, 303);
  await enviar('/admin/', { ...(await primero()), accion: 'aprobar' }, auth);
  agente = await conectar('auto');
  assert.deepEqual((await agente.listTools()).tools.map((x) => x.name).sort(), ['buscar_negocios', 'consultar_cotizacion', 'pedir_cotizacion']);
  const busqueda = async (zona) => (await agente.callTool({ name: 'buscar_negocios', arguments: { servicio: 'destapar-drenaje', zona } })).structuredContent.ofertas;
  assert.equal((await busqueda('la paz'))[0].acepta_cotizacion, true);
  assert.equal((await busqueda('Amozoc')).length, 0);
  const [q] = (await cotizar(agente, { cantidad: 2, urgente: true, zona: 'Amozoc', detalles: 'WC <b>tapado</b>' })).structuredContent.cotizaciones;
  // (1000 x 2) + 30% + 150 y (2000 x 2) + 30% + 150
  assert.deepEqual([q.precio_min, q.precio_max, q.estado, q.precio_final, q.es_ejemplo], [2750, 5350, 'preliminar', null, false]);
  assert(q.condiciones.some((x) => x.includes('Amozoc')) && !q.detalles.includes('<') && q.contacto.includes(q.folio));
  assert((await cotizar(agente, { cantidad: 0 }).catch(() => ({ isError: true }))).isError);
  assert((await cotizar(agente, { servicio: 'pintar' }).catch(() => ({ isError: true }))).isError);

  // El dueño responde una sola vez y el agente ve el precio final.
  const panel = `${enlace}cotizaciones/`;
  assert((await texto(enlace)).includes('1 por responder') && (await texto(panel)).includes(q.folio));
  assert.equal((await enviar(panel, { folio: q.folio, accion: 'confirmar', precio: '' })).status, 400);
  assert.equal((await enviar(panel, { folio: q.folio, accion: 'confirmar', precio: '$3,100', mensaje: 'Voy mañana' })).status, 303);
  assert.equal((await enviar(panel, { folio: q.folio, accion: 'rechazar' })).status, 400);
  const final = (await agente.callTool({ name: 'consultar_cotizacion', arguments: { folio: q.folio } })).structuredContent;
  assert.deepEqual([final.estado, final.precio_final, final.mensaje_del_negocio], ['confirmada', 3100, 'Voy mañana']);
  assert((await agente.callTool({ name: 'consultar_cotizacion', arguments: { folio: 'COT-NADA' } })).isError);
  await agente.close();

  // Lo mismo por HTTP. Otro dueño no puede responder una cotización ajena, y un ejemplo se marca como tal.
  const http = (cuerpo) => pedir('/api/cotizaciones', { method: 'POST', body: JSON.stringify(cuerpo), headers: { 'content-type': 'application/json' } });
  assert.equal((await http({ servicio: 'nada' })).status, 400);
  assert.equal((await http({ servicio: 'destapar-drenaje', negocio: 'nadie' })).status, 422);
  assert.equal((await http({ servicio: 'destapar-drenaje', negocio: 'plomeria-ejemplo-dos' })).status, 422);
  const ajena = (await (await http({ servicio: 'instalar-lampara', cantidad: 3 })).json()).cotizaciones[0];
  assert.deepEqual([ajena.es_ejemplo, ajena.precio_min, ajena.precio_max, ajena.contacto], [true, 600, 1350, null]);
  assert.equal((await enviar(panel, { folio: ajena.folio, accion: 'confirmar', precio: '1' })).status, 400);
  assert.equal((await datos(`/api/cotizaciones/${ajena.folio}.json`)).estado, 'preliminar');
  assert.equal((await pedir('/api/cotizaciones/COT-NADA.json')).status, 404);
  assert.equal((await datos('/openapi.json')).paths['/api/cotizaciones'].post.operationId, 'pedirCotizacion');
  let limite;
  for (let i = 0; i < 65 && limite !== 422; i++) limite = (await http({ servicio: 'instalar-lampara', negocio: 'electricista-ejemplo-uno' })).status;
  assert.equal(limite, 422, 'no hay límite diario');

  // Cada pregunta de prueba tiene una página que la responde.
  const preguntas = readFileSync('docs/preguntas.csv', 'utf8').trim().split(/\r?\n/).slice(1);
  assert.equal(preguntas.length, 20);
  for (const l of preguntas) assert.equal((await pedir(l.match(/,(\/[^,]*),/)[1])).status, 200, l);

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
  assert.equal((await pedir(`/api/cotizaciones/${q.folio}.json`)).status, 404, 'quedaron cotizaciones de un negocio borrado');
  assert.equal((await pedir(FICHA)).status, 404);

  const maximo = Math.max(...[...despues].filter(([, h]) => h.includes('<html')).map(([, h]) => Buffer.byteLength(h)));
  console.log(`OK: ${despues.size} direcciones sin enlaces rotos, máximo ${(maximo / 1000).toFixed(1)} KB por página; alta, revisión, publicación, cambios, cotización entre agentes y borrado funcionan.`);
} finally {
  servidor.kill();
  await new Promise((r) => (servidor.exitCode === null && servidor.signalCode === null ? servidor.once('exit', r) : r()));
  rmSync(carpeta, { recursive: true, force: true });
}
