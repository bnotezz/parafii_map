import { describe, expect, it } from 'vitest';
import { enhancedSearch, type SearchableParish } from './search';

const SAMPLE_PARISHES: SearchableParish[] = [
  {
    id: 'p1',
    title: 'Воскресенська церква, м. Рівне',
    churchSettlement: 'Рівне',
    settlementsLine: 'м. Рівне, с. Тинне',
    settlements: ['Рівне', 'Тинне'],
    religion: 'orthodox',
    region: 'Рівненська область',
    district: 'Рівненський район',
    hromada: 'Рівненська міська громада',
    settlement: 'Рівне',
    booksCount: 25,
    digitizedCount: 12,
  },
  {
    id: 'p2',
    title: 'Костел св. Антонія, м. Рівне',
    churchSettlement: 'Рівне',
    settlementsLine: 'м. Рівне, с. Бармаки',
    settlements: ['Рівне', 'Бармаки'],
    religion: 'roman_catholic',
    region: 'Рівненська область',
    district: 'Рівненський район',
    hromada: 'Рівненська міська громада',
    settlement: 'Рівне',
    booksCount: 10,
    digitizedCount: 0,
  },
  {
    id: 'p3',
    title: 'Параскевська церква, с. Бакорин',
    churchSettlement: 'Бакорин',
    settlementsLine: 'сс. Бакорин, Заболотинці, Тинне',
    settlements: ['Бакорин', 'Заболотинці', 'Тинне'],
    religion: 'orthodox',
    region: 'Рівненська область',
    district: 'Дубенський район',
    hromada: 'Ярославицька сільська громада',
    settlement: 'Бакорин',
    booksCount: 15,
    digitizedCount: 3,
  },
];

describe('enhancedSearch', () => {
  it('returns empty array for short queries (< 2 chars)', () => {
    expect(enhancedSearch(SAMPLE_PARISHES, '')).toEqual([]);
    expect(enhancedSearch(SAMPLE_PARISHES, 'Р')).toEqual([]);
  });

  it('ranks exact church_settlement matches and deduplicates results', () => {
    const results = enhancedSearch(SAMPLE_PARISHES, 'Рівне');
    expect(results.map((r) => r.parish.id)).toEqual(['p1', 'p2']);
  });

  it('finds parishes by subsidiary village name', () => {
    const results = enhancedSearch(SAMPLE_PARISHES, 'Заболотинці');
    expect(results).toHaveLength(1);
    expect(results[0].parish.id).toBe('p3');
  });

  it('filters by confession and digitized availability', () => {
    const catholicOnly = enhancedSearch(SAMPLE_PARISHES, 'Рівне', {
      religions: ['roman_catholic'],
    });
    expect(catholicOnly.map((r) => r.parish.id)).toEqual(['p2']);

    const digitizedOnly = enhancedSearch(SAMPLE_PARISHES, 'Рівне', {
      onlyDigitized: true,
    });
    expect(digitizedOnly.map((r) => r.parish.id)).toEqual(['p1']);
  });
});
