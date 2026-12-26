import type { APIRoute } from 'astro';
// Todos pueden entrar, incluidos OAI-SearchBot y Claude-SearchBot. Las páginas de ejemplo llevan noindex.
export const GET: APIRoute = ({ site }) => new Response(`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /alta/editar/\n\nSitemap: ${new URL('/sitemap.xml', site)}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
