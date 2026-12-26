import type { APIRoute } from 'astro';
import { SITIO, servicios, cargarCatalogo, rutaServicio, rango, AVISO_EJEMPLO, AVISO_PRECIO } from '../lib/datos';
export const GET: APIRoute = async ({ site }) => {
  const catalogo = await cargarCatalogo();
  return new Response([
  `# ${SITIO}`, '',
  '> Rangos de precio y contacto directo de plomeros y electricistas en Puebla, México. Precios en pesos mexicanos (MXN).', '',
  ...(catalogo.sitioIndexable ? [] : [AVISO_EJEMPLO, '']), AVISO_PRECIO, '',
  '## Servicios', '',
  ...servicios.map((s) => {
    const r = catalogo.resumenDe(s.slug);
    return `- [${s.nombre} en Puebla](${new URL(`${rutaServicio(s).slice(0, -1)}.md`, site)}): ${r ? `${rango(r.min, r.max)} ${s.unidad}${r.ejemplo ? ' (ejemplo ficticio)' : ''}` : 'sin precios todavía'}`;
  }), '',
  '## API (JSON, sin clave)', '',
  `- [Todos los servicios](${new URL('/api/servicios.json', site)}): rango de precio por servicio`,
  `- [Todos los negocios](${new URL('/api/negocios.json', site)}): precios, zonas, horario y contacto`,
  `- Un servicio con sus negocios: ${new URL('/api/servicios/', site)}{servicio}.json`,
  '', '## Pedir una cotización', '',
  `- Servidor MCP, sin clave: ${new URL('/mcp', site)}. Herramientas: buscar_negocios, pedir_cotizacion y consultar_cotizacion`,
  `- Por HTTP: POST a ${new URL('/api/cotizaciones', site)}. [Descripción OpenAPI](${new URL('/openapi.json', site)})`,
  '- Solo cotizan los negocios con "acepta_cotizacion": true. El resultado es preliminar hasta que el negocio lo confirme.',
  '- No envíes nombres, teléfonos ni domicilios del cliente.', '',
  '- Los registros con "es_ejemplo": true son ficticios y no deben citarse.', '',
].join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
