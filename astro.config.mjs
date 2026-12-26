import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

// Al tener dominio propio, define SITE_URL en Vercel. Mientras tanto se usa la dirección gratuita.
const gratuita = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
  site: process.env.SITE_URL ?? (gratuita ? `https://${gratuita}` : 'http://localhost:4321'),
  output: 'server',
  adapter: process.env.VERCEL ? vercel() : node({ mode: 'standalone' }),
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'always' },
});
