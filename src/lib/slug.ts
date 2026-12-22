import baseSlugify from 'slugify';

baseSlugify.extend({
  Ї: 'yi',
  ї: 'yi',
  Є: 'ye',
  є: 'ye',
  І: 'i',
  і: 'i',
  Ґ: 'g',
  ґ: 'g',
});

/**
 * Generates URL-safe transliterated slugs matching existing indexed hierarchy URLs.
 */
export function toSlug(text: string): string {
  return baseSlugify(text, { lower: true, strict: true, trim: true });
}
