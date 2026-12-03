import { describe, expect, it } from 'vitest';
import {
  getAllParishes,
  getEnrichedGeoJson,
  getHierarchyTree,
  getParishById,
  getSearchIndex,
  getStatistics,
  parseYearRange,
  splitSettlements,
} from './data';

describe('Archive data integrity & Zod validation', () => {
  it('validates all catalog parishes and joins digitized fond Р–740 scans', () => {
    const parishes = getAllParishes();
    expect(parishes.length).toBeGreaterThanOrEqual(400);

    const sample = getParishById(parishes[0].id);
    expect(sample).toBeDefined();
    expect(sample?.title.length).toBeGreaterThan(0);

    const digitizedParishes = parishes.filter((p) => p.digitizedBooksCount > 0);
    expect(digitizedParishes.length).toBeGreaterThan(0);
  });

  it('builds sorted hierarchy tree with Rivne Oblast first and Інші last', () => {
    const tree = getHierarchyTree();
    expect(tree[0].name).toBe('Рівненська область');
    expect(tree[tree.length - 1].name).toBe('Інші');
  });

  it('computes accurate statistics and enriched GeoJSON features', () => {
    const stats = getStatistics();
    expect(stats.parishes).toBe(getAllParishes().length);
    expect(stats.digitalCopies).toBeGreaterThan(0);
    expect(stats.books).toBeGreaterThan(0);
    expect(stats.years).toMatch(/^\d{4}–\d{4}$/);

    const geo = getEnrichedGeoJson();
    expect(geo.type).toBe('FeatureCollection');
    expect(geo.features.length).toBe(stats.parishes);
    expect(geo.features[0].geometry.coordinates).toHaveLength(2);

    const searchIndex = getSearchIndex();
    expect(searchIndex.length).toBe(stats.parishes);
  });

  it('parses complex year ranges and splits historical settlement strings', () => {
    expect(parseYearRange('1895, 1925–1926, 1933–1934')).toEqual([1895, 1934]);
    expect(parseYearRange('1842')).toEqual([1842, 1842]);
    expect(parseYearRange('без року')).toBeNull();

    expect(
      splitSettlements('сс. Бакорин, Заболотинці, Оликської вол. Дідичі'),
    ).toEqual(['Бакорин', 'Заболотинці', 'Дідичі']);
  });
});
