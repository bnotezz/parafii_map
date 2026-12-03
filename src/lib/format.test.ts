import { describe, expect, it } from 'vitest';
import { pluralUk } from './format';

describe('pluralUk', () => {
  it('handles Ukrainian plural forms across 0, 1, 2-4, 5-20, 21-24', () => {
    expect(pluralUk(0, 'парафія', 'парафії', 'парафій')).toBe('0 парафій');
    expect(pluralUk(1, 'парафія', 'парафії', 'парафій')).toBe('1 парафія');
    expect(pluralUk(2, 'парафія', 'парафії', 'парафій')).toBe('2 парафії');
    expect(pluralUk(4, 'парафія', 'парафії', 'парафій')).toBe('4 парафії');
    expect(pluralUk(5, 'парафія', 'парафії', 'парафій')).toBe('5 парафій');
    expect(pluralUk(11, 'парафія', 'парафії', 'парафій')).toBe('11 парафій');
    expect(pluralUk(14, 'парафія', 'парафії', 'парафій')).toBe('14 парафій');
    expect(pluralUk(21, 'парафія', 'парафії', 'парафій')).toBe('21 парафія');
    expect(pluralUk(23, 'парафія', 'парафії', 'парафій')).toBe('23 парафії');
    expect(pluralUk(102, 'громада', 'громади', 'громад')).toBe('102 громади');
  });
});
