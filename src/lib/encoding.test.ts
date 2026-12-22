import { describe, expect, it } from 'vitest';
import { encodeForMetryki } from './encoding';

describe('encodeForMetryki (Windows-1250)', () => {
  it('encodes Polish diacritics to Windows-1250 percent-encoding', () => {
    expect(encodeForMetryki('Równe')).toBe('R%F3wne');
    expect(encodeForMetryki('Łuck')).toBe('%A3uck');
    expect(encodeForMetryki('Żytyń')).toBe('%8Fyty%F1');
    expect(encodeForMetryki('Święta Góra')).toBe('%A6wi%EAta%20G%F3ra');
  });

  it('preserves ASCII text and handles empty input', () => {
    expect(encodeForMetryki('Beresteczko')).toBe('Beresteczko');
    expect(encodeForMetryki('')).toBe('');
  });
});
