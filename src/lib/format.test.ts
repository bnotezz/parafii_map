import { describe, expect, it } from 'vitest';
import { formatFileSizeUk, pluralUk } from './format';

describe('format helpers', () => {
  it('pluralizes Ukrainian nouns accurately across 1, few, many, and teens', () => {
    expect(pluralUk(0, 'парафія', 'парафії', 'парафій')).toBe('0 парафій');
    expect(pluralUk(1, 'парафія', 'парафії', 'парафій')).toBe('1 парафія');
    expect(pluralUk(2, 'парафія', 'парафії', 'парафій')).toBe('2 парафії');
    expect(pluralUk(4, 'парафія', 'парафії', 'парафій')).toBe('4 парафії');
    expect(pluralUk(5, 'парафія', 'парафії', 'парафій')).toBe('5 парафій');
    expect(pluralUk(11, 'парафія', 'парафії', 'парафій')).toBe('11 парафій');
    expect(pluralUk(12, 'парафія', 'парафії', 'парафій')).toBe('12 парафій');
    expect(pluralUk(14, 'парафія', 'парафії', 'парафій')).toBe('14 парафій');
    expect(pluralUk(21, 'парафія', 'парафії', 'парафій')).toBe('21 парафія');
    expect(pluralUk(22, 'парафія', 'парафії', 'парафій')).toBe('22 парафії');
    expect(pluralUk(25, 'парафія', 'парафії', 'парафій')).toBe('25 парафій');
    expect(pluralUk(101, 'район', 'райони', 'районів')).toBe('101 район');
    expect(pluralUk(112, 'громада', 'громади', 'громад')).toBe('112 громад');
  });

  it('formats byte sizes cleanly in Ukrainian units', () => {
    expect(formatFileSizeUk(512)).toBe('512 Б');
    expect(formatFileSizeUk(2048)).toBe('2 КБ');
    expect(formatFileSizeUk(23_195_444)).toMatch(/^22[.,]1 МБ$/);
    expect(formatFileSizeUk(-10)).toBe('');
    expect(formatFileSizeUk(undefined)).toBe('');
  });
});
