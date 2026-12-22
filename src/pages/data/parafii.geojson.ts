import type { APIRoute } from 'astro';
import { getEnrichedGeoJson } from '@/lib/data';

export const GET: APIRoute = () => {
  const geoJson = getEnrichedGeoJson();
  return new Response(JSON.stringify(geoJson), {
    headers: {
      'Content-Type': 'application/geo+json; charset=utf-8',
    },
  });
};
