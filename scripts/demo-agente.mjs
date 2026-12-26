// Hace de agente del cliente: busca, pide una cotización y consulta su folio por MCP.
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const sitio = process.argv[2] ?? 'http://localhost:4321';
const agente = new Client({ name: 'agente-cliente', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
const pesos = (n) => `$${n.toLocaleString('es-MX')}`;
const usar = async (name, args) => {
  const r = await agente.callTool({ name, arguments: args });
  if (r.isError) throw new Error(r.content[0].text);
  return r.structuredContent;
};

try {
  await agente.connect(new StreamableHTTPClientTransport(new URL('/mcp', sitio)));
} catch {
  console.error(`No hay respuesta en ${sitio}. Enciende el sitio con "npm run dev" en otra terminal.`);
  process.exit(1);
}

const { ofertas } = await usar('buscar_negocios', { servicio: 'destapar-drenaje' });
console.log('Cliente: necesito destapar un drenaje hoy en La Paz.\n\nNegocios encontrados:');
for (const o of ofertas) console.log(`  ${o.nombre}: ${pesos(o.precio_min)} a ${pesos(o.precio_max)}${o.acepta_cotizacion ? ' (cotiza)' : ''}${o.es_ejemplo ? ' [ficticio]' : ''}`);

const { cotizaciones } = await usar('pedir_cotizacion', { servicio: 'destapar-drenaje', zona: 'La Paz', urgente: true, detalles: 'Coladera del patio tapada' });
if (!cotizaciones.length) console.log('\nNingún negocio acepta cotizaciones automáticas para este servicio.');
for (const c of cotizaciones) {
  console.log(`\nCotización de ${c.negocio.nombre}, folio ${c.folio}`);
  for (const d of c.desglose) console.log(`  ${d.concepto}: ${pesos(d.min)} a ${pesos(d.max)}`);
  console.log(`  Total: ${pesos(c.precio_min)} a ${pesos(c.precio_max)} MXN`);
  for (const x of c.condiciones) console.log(`  - ${x}`);
  const { estado, precio_final } = await usar('consultar_cotizacion', { folio: c.folio });
  console.log(`  Estado: ${estado}${precio_final ? `, precio final ${pesos(precio_final)}` : ''}`);
}
await agente.close();
