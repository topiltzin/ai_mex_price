import type { APIRoute } from 'astro';
import * as z from 'zod';
import { SITIO, json } from '../lib/datos';
import { solicitud } from '../lib/cotizacion';

const respuesta = (description: string) => ({ description, content: { 'application/json': { schema: { type: 'object' } } } });
const { $schema, ...cuerpo } = z.toJSONSchema(solicitud, { io: 'input' });

export const GET: APIRoute = ({ site }) => json({
  openapi: '3.1.0',
  info: { title: SITIO, version: '1.0.0', description: 'Precios y cotizaciones preliminares de plomeros y electricistas en Puebla, México. Los registros con es_ejemplo true son ficticios.' },
  servers: [{ url: site!.origin }],
  paths: {
    '/api/servicios.json': { get: { operationId: 'listarServicios', summary: 'Rango de precio de cada servicio', responses: { 200: respuesta('Servicios') } } },
    '/api/servicios/{servicio}.json': { get: {
      operationId: 'verServicio', summary: 'Negocios que ofrecen un servicio, con precio y contacto',
      parameters: [{ name: 'servicio', in: 'path', required: true, schema: { type: 'string' } }],
      responses: { 200: respuesta('Servicio y ofertas'), 404: respuesta('No existe') },
    } },
    '/api/cotizaciones': { post: {
      operationId: 'pedirCotizacion', summary: 'Pide un presupuesto preliminar',
      requestBody: { required: true, content: { 'application/json': { schema: cuerpo } } },
      responses: { 201: respuesta('Cotizaciones con folio'), 400: respuesta('Datos no válidos'), 422: respuesta('El negocio no puede cotizar') },
    } },
    '/api/cotizaciones/{folio}.json': { get: {
      operationId: 'consultarCotizacion', summary: 'Estado de una cotización y precio final si ya se confirmó',
      parameters: [{ name: 'folio', in: 'path', required: true, schema: { type: 'string' } }],
      responses: { 200: respuesta('Cotización'), 404: respuesta('No existe') },
    } },
  },
});
