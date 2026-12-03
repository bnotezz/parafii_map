import { describe, expect, it } from 'vitest';
import { toSlug } from './slug';
import { getHierarchyUrl, getParishUrl } from './url';

describe('Ukrainian transliteration slugs (SEO URL parity)', () => {
  it('transliterates Ukrainian-specific letters consistently with existing indexed URLs', () => {
    expect(toSlug('Рівненська область')).toBe('rivnenska-oblast');
    expect(toSlug('Волинська область')).toBe('volinska-oblast');
    expect(toSlug('Житомирська область')).toBe('zhitomirska-oblast');
    expect(toSlug('Їжак Євген Ґанок Іван')).toBe('yizhak-yevgen-ganok-ivan');
  });

  it('builds canonical hierarchy URLs with trailing slashes', () => {
    expect(getHierarchyUrl()).toBe('/hierarchy/');
    expect(getHierarchyUrl('Рівненська область')).toBe(
      '/hierarchy/rivnenska-oblast/',
    );
    expect(getHierarchyUrl('Рівненська область', 'Дубенський район')).toBe(
      '/hierarchy/rivnenska-oblast/dubenskij-rajon/',
    );
  });

  it('builds canonical parish URLs with trailing slashes', () => {
    expect(getParishUrl('aed239fc')).toBe('/parafia/aed239fc/');
  });
});
