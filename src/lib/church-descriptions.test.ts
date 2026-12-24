import { describe, expect, it } from 'vitest';
import rawDescriptions from '@data/church_descriptions_1806.json';
import rawCatalog from '@data/catalog.json';
import { ChurchDescriptionsDatasetSchema, RawCatalogParishSchema } from './schemas';
import { z } from 'astro/zod';

describe('1806 Orthodox church descriptions dataset', () => {
  const dataset = ChurchDescriptionsDatasetSchema.parse(rawDescriptions);
  const catalog = z.array(RawCatalogParishSchema).parse(rawCatalog);
  const parishById = new Map(catalog.map((p) => [p.id, p]));

  it('passes Zod schema validation with HTTPS source URL and consistent metadata stats', () => {
    expect(new URL(dataset.metadata.sourceMapUrl).protocol).toBe('https:');

    const matched = dataset.records.filter((r) => r.status === 'matched_parish');
    const affiliated = dataset.records.filter((r) => r.status === 'affiliated_settlement_only');
    const missing = dataset.records.filter((r) => r.status === 'rivne_missing');
    const uniqueMatchedIds = new Set(matched.flatMap((r) => r.matchedParishIds ?? []));

    expect(dataset.metadata.stats.totalRecords).toBe(dataset.records.length);
    expect(dataset.metadata.stats.matchedParishRecords).toBe(matched.length);
    expect(dataset.metadata.stats.uniqueMatchedParishes).toBe(uniqueMatchedIds.size);
    expect(dataset.metadata.stats.rivneAffiliatedSettlementOnly).toBe(affiliated.length);
    expect(dataset.metadata.stats.rivneMissingWithoutParish).toBe(missing.length);
    expect(dataset.metadata.stats.otherConfessionOnlyOutsideRivne).toBe(
      dataset.otherConfessionSettlements.length,
    );
    expect(dataset.metadata.stats.unidentifiedNotesCount).toBe(
      dataset.unidentifiedNotes.length,
    );

    const totalCases =
      dataset.records.reduce((s, r) => s + r.cases.length, 0) +
      dataset.otherConfessionSettlements.reduce((s, r) => s + r.cases.length, 0) +
      dataset.unidentifiedNotes.reduce((s, r) => s + r.cases.length, 0);
    expect(dataset.metadata.stats.totalArchiveCases).toBe(totalCases);
  });

  it('has unique IDs, valid coordinates, and includes only project matches or Rivne Oblast entries', () => {
    const allIds = [
      ...dataset.records.map((r) => r.id),
      ...dataset.otherConfessionSettlements.map((r) => r.id),
      ...dataset.unidentifiedNotes.map((r) => r.id),
    ];
    expect(new Set(allIds).size).toBe(allIds.length);

    for (const r of dataset.records) {
      const [lon, lat] = r.coordinates;
      expect(lon).toBeGreaterThan(23);
      expect(lon).toBeLessThan(30);
      expect(lat).toBeGreaterThan(49);
      expect(lat).toBeLessThan(52.5);

      if (!r.inRivneOblast) {
        expect(r.status).toBe('matched_parish');
      }
      if (r.status === 'matched_parish') {
        expect(r.matchedParishIds?.length ?? 0).toBeGreaterThan(0);
        for (const pid of r.matchedParishIds ?? []) {
          const parish = parishById.get(pid);
          expect(parish, `Missing parish ${pid} for ${r.name}`).toBeDefined();
          expect(parish?.religion).toBe('orthodox');
        }
      } else {
        expect(r.inRivneOblast).toBe(true);
        for (const pid of r.affiliatedToParishIds ?? []) {
          expect(parishById.get(pid)?.religion).toBe('orthodox');
        }
      }
    }

    for (const r of dataset.otherConfessionSettlements) {
      expect(r.inRivneOblast).toBe(false);
      for (const pid of r.relatedNonOrthodoxParishIds) {
        const parish = parishById.get(pid);
        expect(parish).toBeDefined();
        expect(parish?.religion).not.toBe('orthodox');
      }
    }
  });

  it('preserves key verified edge cases accurately', () => {
    // Source typo "ДАТО ДАТО 272-1-12" normalized in structured case, preserved in rawDescription
    const holovnytsia = dataset.records.find((r) => r.name === 'Головниця');
    expect(holovnytsia?.cases[0]).toMatchObject({
      archive: 'ДАТО',
      fond: '272',
      opys: '1',
      sprava: '12',
      year: 1806,
    });
    expect(holovnytsia?.rawDescription).toContain('ДАТО ДАТО');

    // Non-Rivne orthodox parishes matched cleanly (including dual boards for Zhemelyntsi)
    const zhemelyntsi = dataset.records.filter((r) => r.name === 'Жемелинці');
    expect(zhemelyntsi).toHaveLength(2);
    expect(zhemelyntsi.every((r) => r.matchedParishIds?.includes('322d89d7'))).toBe(true);

    const tyranivka = dataset.records.find((r) => r.name === 'Тиранівка');
    expect(tyranivka?.matchedParishIds).toEqual(['ee566a57']);

    // City-level pins do not pull in merged suburban villages
    const rivne = dataset.records.find((r) => r.name === 'Рівне');
    expect(rivne?.matchedParishIds).not.toContain('6a1b6c4c'); // Басів Кут
    expect(rivne?.matchedParishIds).not.toContain('0b66f994'); // Тинне
    expect(rivne?.matchedParishIds).not.toContain('6cdfc677'); // Новий Двір

    // Both Tynne settlements resolve to distinct parishes
    const tynne = dataset.records.filter((r) => r.name === 'Тинне');
    expect(tynne).toHaveLength(2);
    const tynneIds = new Set(tynne.flatMap((r) => r.matchedParishIds ?? []));
    expect(tynneIds).toEqual(new Set(['0b66f994', '2199dd3f']));

    // Dual-archive Gubkiv and Bystrychi records both map to their parishes
    expect(dataset.records.filter((r) => r.name === 'Губків')).toHaveLength(2);
    expect(dataset.records.filter((r) => r.name === 'Бистричі')).toHaveLength(2);
  });
});
