export type ReligionKey =
  | 'orthodox'
  | 'roman_catholic'
  | 'greek_catholic'
  | 'judaism'
  | 'lutheran';

export interface ReligionMeta {
  key: ReligionKey;
  label: string;
  shortLabel: string;
  /** Path to the user's custom 2x Retina map marker pin in public/icons/ */
  markerIcon: string;
  /** MapLibre image registry ID */
  mapImageId: string;
  /** Authentic hex color matching public/icons/r_*.png */
  mapColor: string;
  /** Semantic badge styling using design-system tokens */
  badgeClass: string;
}

export const RELIGIONS: Record<ReligionKey, ReligionMeta> = {
  orthodox: {
    key: 'orthodox',
    label: 'Православна',
    shortLabel: 'Православні',
    markerIcon: '/icons/r_orthodox.png',
    mapImageId: 'pin-orthodox',
    mapColor: '#E5B400',
    badgeClass:
      'bg-religion-orthodox/14 text-religion-orthodox-fg border-religion-orthodox/30',
  },
  roman_catholic: {
    key: 'roman_catholic',
    label: 'Римо-католицька',
    shortLabel: 'Римо-католицькі',
    markerIcon: '/icons/r_roman_catholic.png',
    mapImageId: 'pin-roman_catholic',
    mapColor: '#C8102E',
    badgeClass:
      'bg-religion-catholic/12 text-religion-catholic-fg border-religion-catholic/28',
  },
  greek_catholic: {
    key: 'greek_catholic',
    label: 'Греко-католицька',
    shortLabel: 'Греко-католицькі',
    markerIcon: '/icons/r_greek_catholic.png',
    mapImageId: 'pin-greek_catholic',
    mapColor: '#007FFF',
    badgeClass:
      'bg-religion-greek/12 text-religion-greek-fg border-religion-greek/28',
  },
  judaism: {
    key: 'judaism',
    label: 'Іудаїзм',
    shortLabel: 'Іудейські',
    markerIcon: '/icons/r_judaism.png',
    mapImageId: 'pin-judaism',
    mapColor: '#00388F',
    badgeClass:
      'bg-religion-judaism/12 text-religion-judaism-fg border-religion-judaism/28',
  },
  lutheran: {
    key: 'lutheran',
    label: 'Лютеранська',
    shortLabel: 'Лютеранські',
    markerIcon: '/icons/r_lutheran.png',
    mapImageId: 'pin-lutheran',
    mapColor: '#228B22',
    badgeClass:
      'bg-religion-lutheran/12 text-religion-lutheran-fg border-religion-lutheran/28',
  },
};

export const RELIGION_ORDER: ReligionKey[] = [
  'orthodox',
  'roman_catholic',
  'judaism',
  'lutheran',
  'greek_catholic',
];

export function normalizeReligion(religion: string): ReligionKey {
  if (religion === 'jewish') return 'judaism';
  if (religion in RELIGIONS) return religion as ReligionKey;
  return 'orthodox';
}

export function getReligionMeta(religion: string): ReligionMeta {
  return RELIGIONS[normalizeReligion(religion)];
}

export function getReligionLabel(religion: string): string {
  return getReligionMeta(religion).label;
}
