import { toSlug } from './slug';

export function normalizeForUrl(str: string): string {
  return toSlug(str);
}

/**
 * Builds canonical hierarchy paths with trailing slashes to match Astro directory output
 * and preserve existing indexed URLs.
 */
export function getHierarchyUrl(
  region?: string,
  district?: string,
  hromada?: string,
): string {
  const segments = ['/hierarchy'];
  if (region) segments.push(normalizeForUrl(region));
  if (district) segments.push(normalizeForUrl(district));
  if (hromada) segments.push(normalizeForUrl(hromada));
  return `${segments.join('/')}/`;
}

export function getParishUrl(id: string): string {
  return `/parafia/${encodeURIComponent(id)}/`;
}
