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
  /** Hex color for MapLibre WebGL expressions (MapLibre style spec does not parse oklch) */
  mapColor: string;
  /** Contrasting stroke/border color on map markers */
  mapStroke: string;
  /** Semantic badge styling using design-system tokens */
  badgeClass: string;
}

export const RELIGIONS: Record<ReligionKey, ReligionMeta> = {
  orthodox: {
    key: 'orthodox',
    label: 'Православна',
    shortLabel: 'Православні',
    mapColor: '#d97706',
    mapStroke: '#fffbeb',
    badgeClass: 'bg-religion-orthodox/15 text-religion-orthodox-fg border-religion-orthodox/30',
  },
  roman_catholic: {
    key: 'roman_catholic',
    label: 'Римо-католицька',
    shortLabel: 'Римо-католицькі',
    mapColor: '#dc2626',
    mapStroke: '#fef2f2',
    badgeClass: 'bg-religion-catholic/15 text-religion-catholic-fg border-religion-catholic/30',
  },
  greek_catholic: {
    key: 'greek_catholic',
    label: 'Греко-католицька',
    shortLabel: 'Греко-католицькі',
    mapColor: '#0284c7',
    mapStroke: '#f0f9ff',
    badgeClass: 'bg-religion-greek/15 text-religion-greek-fg border-religion-greek/30',
  },
  judaism: {
    key: 'judaism',
    label: 'Іудаїзм',
    shortLabel: 'Іудейські',
    mapColor: '#2563eb',
    mapStroke: '#eff6ff',
    badgeClass: 'bg-religion-judaism/15 text-religion-judaism-fg border-religion-judaism/30',
  },
  lutheran: {
    key: 'lutheran',
    label: 'Лютеранська',
    shortLabel: 'Лютеранські',
    mapColor: '#15803d',
    mapStroke: '#f0fdf4',
    badgeClass: 'bg-religion-lutheran/15 text-religion-lutheran-fg border-religion-lutheran/30',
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
