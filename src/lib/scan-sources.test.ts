import { describe, expect, it } from 'vitest';
import {
  SCAN_SOURCE_DEFINITIONS,
  createScanRegistry,
  extractPartLabel,
  makeArchiveCaseKey,
  normalizeArchiveFond,
  type ScanSourceDefinition,
} from './scan-sources';

describe('unified scan-sources registry', () => {
  it('normalizes fond dashes, whitespace, and casing into a canonical archive key', () => {
    expect(normalizeArchiveFond('Р–740')).toBe('Р-740');
    expect(normalizeArchiveFond(' р—740 ')).toBe('Р-740');
    expect(normalizeArchiveFond(' 259 ')).toBe('259');
    expect(makeArchiveCaseKey('Р–740', ' 4 ', ' 12 ')).toBe('Р-740::4::12');
    expect(makeArchiveCaseKey('Р-740', '4', '12')).toBe('Р-740::4::12');
  });

  it('extracts multi-part PDF labels cleanly', () => {
    expect(extractPartLabel('Метрична книга, с. Яблунне, 1880-1897рр., ч.1')).toBe('ч. 1');
    expect(extractPartLabel('Справа, частина 2а')).toBe('ч. 2а');
    expect(extractPartLabel('Звичайна книга 1900 р.')).toBeUndefined();
  });

  it('merges multiple sources, preserves multi-part cases, deduplicates URLs, and rejects non-https URLs', () => {
    const mockSources: ScanSourceDefinition[] = [
      {
        meta: {
          id: 'source_a',
          label: 'Джерело А',
          shortLabel: 'А',
          description: 'Перше тестове джерело',
          homepageUrl: 'https://example.org/a',
        },
        load: () => [
          {
            fond: 'Р–740',
            opys: '2',
            sprava: '40',
            url: 'https://example.org/a/40-1.pdf',
            title: 'Книга, ч.1',
          },
          {
            // Duplicate URL in same source should be deduplicated
            fond: 'Р–740',
            opys: '2',
            sprava: '40',
            url: 'https://example.org/a/40-1.pdf',
            title: 'Книга, ч.1',
          },
          {
            // Second part of same case should be preserved
            fond: 'Р–740',
            opys: '2',
            sprava: '40',
            url: 'https://example.org/a/40-2.pdf',
            title: 'Книга, ч.2',
          },
          {
            // Insecure http:// URL must be rejected
            fond: 'Р–740',
            opys: '1',
            sprava: '99',
            url: 'http://insecure.example.org/99.pdf',
            title: 'Insecure',
          },
        ],
      },
      {
        meta: {
          id: 'source_b',
          label: 'Джерело Б',
          shortLabel: 'Б',
          description: 'Друге тестове джерело',
          homepageUrl: 'https://example.org/b',
        },
        load: () => [
          {
            // Overlaps with source_a on normalized fond "Р-740"
            fond: 'Р-740',
            opys: '2',
            sprava: '40',
            url: 'https://example.org/b/40-mirror.pdf',
            title: 'Mirror PDF',
            sizeBytes: 12_500_000,
          },
          {
            fond: '259',
            opys: '1',
            sprava: '7',
            url: 'https://example.org/b/259-1-7.pdf',
            title: '259-1-7.pdf',
            sizeBytes: 23_195_444,
          },
        ],
      },
    ];

    const registry = createScanRegistry(mockSources);

    // 2 unique valid files in source_a + 2 in source_b = 4
    expect(registry.totalFilesCount).toBe(4);

    // Multi-part + multi-source resolution on normalized fond
    const case40 = registry.lookup('Р–740', '2', '40');
    expect(case40).toHaveLength(3);
    expect(case40.map((s) => s.sourceId)).toEqual(['source_a', 'source_a', 'source_b']);
    expect(case40[0].partLabel).toBe('ч. 1');
    expect(case40[1].partLabel).toBe('ч. 2');
    expect(case40[2].sizeBytes).toBe(12_500_000);

    // Insecure http:// link filtered out
    expect(registry.lookup('Р-740', '1', '99')).toEqual([]);

    // Separate fond from source_b
    const case259 = registry.lookup('259', '1', '7');
    expect(case259).toHaveLength(1);
    expect(case259[0].sourceShortLabel).toBe('Б');

    const stats = registry.buildSourceStats(
      new Map([
        ['source_a', new Set(['Р-740::2::40'])],
        ['source_b', new Set(['Р-740::2::40', '259::1::7'])],
      ]),
    );
    expect(stats[0]).toMatchObject({
      id: 'source_a',
      totalFiles: 2,
      uniqueCases: 1,
      matchedCatalogBooks: 1,
    });
    expect(stats[1]).toMatchObject({
      id: 'source_b',
      totalFiles: 2,
      uniqueCases: 2,
      matchedCatalogBooks: 2,
    });
  });

  it('registers both ДАРО (fond Р–740) and JewArchive in production definitions', () => {
    const ids = SCAN_SOURCE_DEFINITIONS.map((d) => d.meta.id);
    expect(ids).toContain('daro_p740');
    expect(ids).toContain('jewarchive');
  });
});
