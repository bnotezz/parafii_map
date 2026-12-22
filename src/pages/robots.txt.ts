import type { APIRoute } from 'astro';
import { resolveSiteUrl } from '@/lib/site';

export const GET: APIRoute = ({ site }) => {
  const baseUrl = resolveSiteUrl(site);
  const body = [
    '# Allow all crawlers except utility routes',
    'User-agent: *',
    'Allow: /',
    'Disallow: /search/',
    'Disallow: /api/',
    'Disallow: /admin/',
    '',
    `Sitemap: ${baseUrl}/sitemap-index.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
