import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  RELIGION_ORDER,
  RELIGIONS,
  getReligionLabel,
  getReligionMeta,
  normalizeReligion,
} from './religion';

describe('religion metadata & custom map marker icons', () => {
  it('provides existing PNG marker icons and unique MapLibre image IDs for every confession', () => {
    const seenIds = new Set<string>();
    const publicDir = path.resolve(import.meta.dirname, '../../public');

    for (const key of RELIGION_ORDER) {
      const meta = RELIGIONS[key];
      expect(meta.key).toBe(key);
      expect(meta.markerIcon).toMatch(/^\/icons\/r_[a-z_]+\.png$/);
      expect(fs.existsSync(path.join(publicDir, meta.markerIcon.slice(1)))).toBe(true);
      expect(meta.mapColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(seenIds.has(meta.mapImageId)).toBe(false);
      seenIds.add(meta.mapImageId);
    }
  });

  it('normalizes legacy aliases and falls back safely to orthodox', () => {
    expect(normalizeReligion('jewish')).toBe('judaism');
    expect(getReligionMeta('jewish').markerIcon).toBe('/icons/r_judaism.png');
    expect(getReligionLabel('roman_catholic')).toBe('Римо-католицька');
    expect(normalizeReligion('unknown')).toBe('orthodox');
  });
});
