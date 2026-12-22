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

describe('Archive data integrity & multi-source scan resolution', () => {
  it('validates all catalog parishes and joins scans from both ДАРО (ф. Р–740) and JewArchive', () => {
    const parishes = getAllParishes();
    expect(parishes.length).toBeGreaterThanOrEqual(400);

    const sample = getParishById(parishes[0].id);
    expect(sample).toBeDefined();
    expect(sample?.title.length).toBeGreaterThan(0);

    // JewArchive-only Jewish community (fond 260 — Stepanska hromada)
    const stepan = getParishById('09d68e52');
    expect(stepan).toBeDefined();
    expect(stepan!.digitizedBooksCount).toBeGreaterThan(0);
    const stepanBooks = Object.values(stepan!.books).flat();
    expect(
      stepanBooks.some((b) => b.scans.some((s) => s.sourceId === 'jewarchive')),
    ).toBe(true);

    // Multi-source Jewish community (fonds 271 + Р–740 — Berezne hromada)
    const berezne = getParishById('db465883');
    expect(berezne).toBeDefined();
    const berezneSources = new Set(
      Object.values(berezne!.books)
        .flat()
        .flatMap((b) => b.scans.map((s) => s.sourceId)),
    );
    expect(berezneSources.has('daro_p740')).toBe(true);
    expect(berezneSources.has('jewarchive')).toBe(true);
  });

  it('builds sorted hierarchy tree with Rivne Oblast first and Інші last', () => {
    const tree = getHierarchyTree();
    expect(tree[0].name).toBe('Рівненська область');
    expect(tree[tree.length - 1].name).toBe('Інші');
  });

  it('computes accurate multi-source statistics and enriched GeoJSON features', () => {
    const stats = getStatistics();
    expect(stats.parishes).toBe(getAllParishes().length);
    expect(stats.books).toBeGreaterThan(0);
    expect(stats.years).toMatch(/^\d{4}–\d{4}$/);

    // Multi-source stats sum cleanly
    expect(stats.scanSources.length).toBeGreaterThanOrEqual(2);
    const daroSource = stats.scanSources.find((s) => s.id === 'daro_p740');
    const jewSource = stats.scanSources.find((s) => s.id === 'jewarchive');
    expect(daroSource?.totalFiles).toBeGreaterThan(2500);
    expect(daroSource?.matchedCatalogBooks).toBeGreaterThan(2500);
    expect(jewSource?.totalFiles).toBeGreaterThan(150);
    expect(jewSource?.matchedCatalogBooks).toBeGreaterThan(100);

    const expectedTotal = stats.scanSources.reduce((sum, s) => sum + s.totalFiles, 0);
    expect(stats.digitalCopies).toBe(expectedTotal);
    expect(stats.matchedDigitizedBooks).toBeGreaterThan(2800);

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
