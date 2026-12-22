import type { APIRoute } from 'astro';
import { getSearchIndex } from '@/lib/data';

export const GET: APIRoute = () => {
  const index = getSearchIndex();
  return new Response(JSON.stringify(index), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
