const CP1250_MAP: Readonly<Record<number, number>> = {
  0x0104: 0xa5, // Ą
  0x0105: 0xb9, // ą
  0x0106: 0xc6, // Ć
  0x0107: 0xe6, // ć
  0x0118: 0xca, // Ę
  0x0119: 0xea, // ę
  0x0141: 0xa3, // Ł
  0x0142: 0xb3, // ł
  0x0143: 0xd1, // Ń
  0x0144: 0xf1, // ń
  0x00d3: 0xd3, // Ó
  0x00f3: 0xf3, // ó
  0x015a: 0xa6, // Ś
  0x015b: 0xb6, // ś
  0x0179: 0x8c, // Ź
  0x017a: 0x9c, // ź
  0x017b: 0x8f, // Ż
  0x017c: 0x9f, // ż
};

/**
 * Encodes Polish parish names to percent-encoded Windows-1250 expected by wolyn-metryki.pl.
 * Example: "Równe" -> "R%F3wne"
 */
export function encodeForMetryki(str: string): string {
  if (!str) return '';

  let encoded = '';
  for (const char of str) {
    const code = char.codePointAt(0) ?? 0;

    if (code < 128) {
      encoded += char === ' ' ? '%20' : char;
    } else if (CP1250_MAP[code] !== undefined) {
      encoded += `%${CP1250_MAP[code].toString(16).toUpperCase().padStart(2, '0')}`;
    } else {
      const utf8 = new TextEncoder().encode(char);
      for (const byte of utf8) {
        encoded += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
      }
    }
  }

  return encoded;
}
