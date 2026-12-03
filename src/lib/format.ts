/**
 * Ukrainian grammatical pluralization helper.
 * Examples:
 * - pluralUk(1, 'парафія', 'парафії', 'парафій') -> '1 парафія'
 * - pluralUk(2, 'парафія', 'парафії', 'парафій') -> '2 парафії'
 * - pluralUk(5, 'парафія', 'парафії', 'парафій') -> '5 парафій'
 * - pluralUk(11, 'парафія', 'парафії', 'парафій') -> '11 парафій'
 */
export function pluralUk(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const abs = Math.abs(count);
  const mod100 = abs % 100;
  const mod10 = abs % 10;

  let form = many;
  if (mod100 < 11 || mod100 > 14) {
    if (mod10 === 1) form = one;
    else if (mod10 >= 2 && mod10 <= 4) form = few;
  }

  return `${count} ${form}`;
}
