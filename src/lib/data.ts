import { z } from 'astro/zod';
import rawCatalog from '@data/catalog.json';
import rawTree from '@data/parafii_tree.json';
import rawRomanCatholic from '@data/roman_catholic_parafii.json';
import rawGeoJsonText from '@data/parafii.geojson?raw';
import {
  GeoJsonCollectionSchema,
  RawCatalogParishSchema,
  RomanCatholicEntrySchema,
  TreeRegionSchema,
  type RawBookRecord,
  type TreeRegion,
} from './schemas';
import {
  createScanRegistry,
  makeArchiveCaseKey,
  type ResolvedScan,
  type ScanSourceStats,
} from './scan-sources';
import { normalizeReligion, type ReligionKey } from './religion';
import { normalizeForUrl } from './url';

export type { ResolvedScan, ScanSourceStats } from './scan-sources';

export type BookCategoryKey =
  | 'births'
  | 'marriages'
  | 'deaths'
  | 'parish_lists'
  | 'marriage_inspections'
  | 'divorces';

export interface EnrichedBookRecord extends RawBookRecord {
  /** All digitized scans resolved across all registered scan sources */
  scans: ResolvedScan[];
  /** Primary scan URL (first resolved scan, for convenience/backwards compatibility) */
  url?: string;
  /** Primary scan title */
  scanTitle?: string;
}

export interface ParishLocationInfo {
  regionName?: string;
  districtName?: string;
  hromadaName?: string;
  settlementName?: string;
  modernSettlement?: string;
  coordinates?: [number, number];
}

export interface ParishDetail {
  id: string;
  title: string;
  church?: string;
  territory?: string;
  povit?: string;
  volost?: string;
  gmina?: string;
  page?: number;
  religion: ReligionKey;
  churchSettlement: string;
  settlements: string;
  location: ParishLocationInfo;
  romanCatholicData?: {
    query?: string;
    geneteka?: string;
  };
  books: Record<BookCategoryKey, EnrichedBookRecord[]>;
  totalBooksCount: number;
  digitizedBooksCount: number;
}

export interface ParishSummary {
  id: string;
  title: string;
  churchSettlement: string;
  settlements: string;
  religion: ReligionKey;
  regionName?: string;
  districtName?: string;
  hromadaName?: string;
  settlementName?: string;
  booksCount: number;
  digitizedCount: number;
  coordinates?: [number, number];
}

export interface SearchIndexItem {
  id: string;
  title: string;
  churchSettlement: string;
  settlementsLine: string;
  settlements: string[];
  religion: ReligionKey;
  region: string;
  district: string;
  hromada: string;
  settlement: string;
  booksCount: number;
  digitizedCount: number;
  coordinates?: [number, number];
}

export interface Statistics {
  parishes: number;
  /** Total unique digitized PDF files across all registered scan sources */
  digitalCopies: number;
  /** Unique catalog metric books linked to at least one online scan */
  matchedDigitizedBooks: number;
  books: number;
  years: string | null;
  byReligion: Record<ReligionKey, number>;
  parishesWithScans: number;
  /** Per-source digitized scan breakdown from src/lib/scan-sources.ts */
  scanSources: ScanSourceStats[];
}

export interface EnrichedGeoJsonFeature {
  type: 'Feature';
  properties: {
    id: string;
    title: string;
    churchSettlement: string;
    religion: ReligionKey;
    settlements: string;
    modernSettlement: string;
    booksCount: number;
    digitizedCount: number;
  };
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
}

export interface EnrichedGeoJson {
  type: 'FeatureCollection';
  features: EnrichedGeoJsonFeature[];
}

export const BOOK_CATEGORY_LABELS: Record<BookCategoryKey, string> = {
  births: 'Народження',
  marriages: 'Шлюби',
  deaths: 'Смерті',
  parish_lists: 'Списки парафіян',
  marriage_inspections: 'Шлюбні обшуки',
  divorces: 'Припинення шлюбу',
};

export function splitSettlements(settlements: string): string[] {
  return settlements
    .replace(/\p{L}+\s+вол\./giu, '')
    .replace(/\p{L}+\s+пов\./giu, '')
    .replace(/\p{L}+\s+гміни\./giu, '')
    .replaceAll('сс. ', '')
    .replaceAll('с. ', '')
    .replaceAll('м. ', '')
    .replace(/м-ко\.?\s*/gu, '')
    .split(/[;,]\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function parseYearRange(input: string): [number, number] | null {
  if (!input || typeof input !== 'string') return null;
  const matches = input.match(/\d{4}/g);
  if (!matches || matches.length === 0) return null;

  const years = matches
    .map((m) => Number(m))
    .filter((n) => !Number.isNaN(n))
    .sort((a, b) => a - b);

  if (years.length === 0) return null;
  return [years[0], years[years.length - 1]];
}

interface DataStore {
  parishes: ParishDetail[];
  parishesById: Map<string, ParishDetail>;
  tree: TreeRegion[];
  statistics: Statistics;
  searchIndex: SearchIndexItem[];
  geoJson: EnrichedGeoJson;
}

let cachedStore: DataStore | null = null;

function buildStore(): DataStore {
  const catalog = z.array(RawCatalogParishSchema).parse(rawCatalog);
  const tree = z.array(TreeRegionSchema).parse(rawTree);
  const scanRegistry = createScanRegistry();
  const romanCatholic = z.array(RomanCatholicEntrySchema).parse(rawRomanCatholic);
  const geoJson = GeoJsonCollectionSchema.parse(JSON.parse(rawGeoJsonText));

  // O(1) Roman Catholic metadata lookup
  const rcById = new Map<string, { query?: string; geneteka?: string }>();
  for (const entry of romanCatholic) {
    rcById.set(entry.id, { query: entry.query, geneteka: entry.geneteka });
  }

  // O(1) modern admin location lookup from parafii_tree.json
  const locationById = new Map<string, ParishLocationInfo>();
  for (const region of tree) {
    const isOthers = region.name.includes('Інші');
    for (const district of region.districts) {
      for (const hromada of district.hromadas) {
        for (const settlement of hromada.settlements) {
          for (const parishItem of settlement.parafii) {
            if (!isOthers) {
              locationById.set(parishItem.id, {
                regionName: region.name,
                districtName: district.name,
                hromadaName: hromada.name,
                settlementName: settlement.name,
                modernSettlement: [
                  region.name,
                  district.name,
                  hromada.name,
                  settlement.name,
                ]
                  .filter(Boolean)
                  .join(', '),
                coordinates: parishItem.location ?? undefined,
              });
            } else if (parishItem.location) {
              locationById.set(parishItem.id, {
                coordinates: parishItem.location,
              });
            }
          }
        }
      }
    }
  }

  // Merge exact map coordinates from parafii.geojson (overrides from locations_mapping.csv)
  for (const feature of geoJson.features) {
    const existing = locationById.get(feature.properties.id) ?? {};
    existing.coordinates = feature.geometry.coordinates;
    if (!existing.modernSettlement && feature.properties.modern_settlement) {
      existing.modernSettlement = feature.properties.modern_settlement;
    }
    locationById.set(feature.properties.id, existing);
  }

  const uniqueBooks = new Set<string>();
  const matchedDigitizedBooks = new Set<string>();
  const matchedKeysBySource = new Map<string, Set<string>>();
  let minYear = Infinity;
  let maxYear = -Infinity;
  const byReligion: Record<ReligionKey, number> = {
    orthodox: 0,
    roman_catholic: 0,
    greek_catholic: 0,
    judaism: 0,
    lutheran: 0,
  };
  let parishesWithScans = 0;

  const parishes: ParishDetail[] = catalog.map((raw) => {
    const religion = normalizeReligion(raw.religion);
    byReligion[religion] += 1;

    const enrichList = (items?: RawBookRecord[]): EnrichedBookRecord[] => {
      if (!items) return [];
      return items.map((book) => {
        const range = parseYearRange(book.years);
        if (range) {
          minYear = Math.min(minYear, range[0]);
          maxYear = Math.max(maxYear, range[1]);
        }
        const caseKey = makeArchiveCaseKey(book.fond, book.opys, book.book);
        uniqueBooks.add(caseKey);

        const resolvedScans = scanRegistry.lookup(book.fond, book.opys, book.book);
        if (resolvedScans.length > 0) {
          matchedDigitizedBooks.add(caseKey);
          for (const scan of resolvedScans) {
            let set = matchedKeysBySource.get(scan.sourceId);
            if (!set) {
              set = new Set<string>();
              matchedKeysBySource.set(scan.sourceId, set);
            }
            set.add(caseKey);
          }

          return {
            ...book,
            scans: resolvedScans,
            url: resolvedScans[0].url,
            scanTitle: resolvedScans[0].title,
          };
        }

        return { ...book, scans: [] };
      });
    };

    const books: Record<BookCategoryKey, EnrichedBookRecord[]> = {
      births: enrichList(raw.births),
      marriages: enrichList(raw.marriages),
      deaths: enrichList(raw.deaths),
      parish_lists: enrichList(raw.parish_lists),
      marriage_inspections: [
        ...enrichList(raw.marriage_inspections),
        ...enrichList(raw.marriage_inquiries),
      ],
      divorces: [
        ...enrichList(raw.divorces),
        ...enrichList(raw.marriage_terminations),
      ],
    };

    const allBooks = Object.values(books).flat();
    const totalBooksCount = allBooks.length;
    const digitizedBooksCount = allBooks.filter((b) => b.scans.length > 0).length;
    if (digitizedBooksCount > 0) parishesWithScans += 1;

    return {
      id: raw.id,
      title: raw.parafiya,
      church: raw.church,
      territory: raw.territory,
      povit: raw.povit,
      volost: raw.volost,
      gmina: raw.gmina,
      page: raw.page,
      religion,
      churchSettlement: raw.church_settlement,
      settlements: raw.settlements,
      location: locationById.get(raw.id) ?? {},
      romanCatholicData:
        religion === 'roman_catholic' ? rcById.get(raw.id) : undefined,
      books,
      totalBooksCount,
      digitizedBooksCount,
    };
  });

  const parishesById = new Map(parishes.map((p) => [p.id, p]));

  // Sort regions: Rivne first, "Інші" last, others alphabetically (Ukrainian locale)
  const sortedTree: TreeRegion[] = tree
    .toSorted((a, b) => {
      if (a.name === 'Рівненська область') return -1;
      if (b.name === 'Рівненська область') return 1;
      if (a.name === 'Інші') return 1;
      if (b.name === 'Інші') return -1;
      return a.name.localeCompare(b.name, 'uk');
    })
    .map((region) => ({
      ...region,
      districts: region.districts
        .toSorted((a, b) => a.name.localeCompare(b.name, 'uk'))
        .map((district) => ({
          ...district,
          hromadas: district.hromadas.toSorted((a, b) =>
            a.name.localeCompare(b.name, 'uk'),
          ),
        })),
    }));

  const searchIndex: SearchIndexItem[] = parishes.map((p) => ({
    id: p.id,
    title: p.title,
    churchSettlement: p.churchSettlement,
    settlementsLine: p.settlements,
    settlements: splitSettlements(p.settlements),
    religion: p.religion,
    region: p.location.regionName ?? '',
    district: p.location.districtName ?? '',
    hromada: p.location.hromadaName ?? '',
    settlement: p.location.settlementName ?? '',
    booksCount: p.totalBooksCount,
    digitizedCount: p.digitizedBooksCount,
    coordinates: p.location.coordinates,
  }));

  const enrichedGeoJson: EnrichedGeoJson = {
    type: 'FeatureCollection',
    features: geoJson.features.map((feature) => {
      const detail = parishesById.get(feature.properties.id);
      return {
        type: 'Feature',
        properties: {
          id: feature.properties.id,
          title: detail?.title ?? feature.properties.title,
          churchSettlement: detail?.churchSettlement ?? '',
          religion: detail?.religion ?? normalizeReligion(feature.properties.religion),
          settlements: detail?.settlements ?? feature.properties.settlements,
          modernSettlement:
            detail?.location.modernSettlement ??
            feature.properties.modern_settlement ??
            '',
          booksCount: detail?.totalBooksCount ?? 0,
          digitizedCount: detail?.digitizedBooksCount ?? 0,
        },
        geometry: feature.geometry,
      };
    }),
  };

  const scanSources = scanRegistry.buildSourceStats(matchedKeysBySource);

  const statistics: Statistics = {
    parishes: parishes.length,
    digitalCopies: scanRegistry.totalFilesCount,
    matchedDigitizedBooks: matchedDigitizedBooks.size,
    books: uniqueBooks.size,
    years:
      Number.isFinite(minYear) && Number.isFinite(maxYear)
        ? `${minYear}–${maxYear}`
        : null,
    byReligion,
    parishesWithScans,
    scanSources,
  };

  return {
    parishes,
    parishesById,
    tree: sortedTree,
    statistics,
    searchIndex,
    geoJson: enrichedGeoJson,
  };
}

function getStore(): DataStore {
  if (!cachedStore) {
    cachedStore = buildStore();
  }
  return cachedStore;
}

export function getAllParishes(): ParishDetail[] {
  return getStore().parishes;
}

export function getParishById(id: string): ParishDetail | undefined {
  return getStore().parishesById.get(id);
}

export function getHierarchyTree(): TreeRegion[] {
  return getStore().tree;
}

export function getStatistics(): Statistics {
  return getStore().statistics;
}

export function getSearchIndex(): SearchIndexItem[] {
  return getStore().searchIndex;
}

export function getEnrichedGeoJson(): EnrichedGeoJson {
  return getStore().geoJson;
}

export function toParishSummary(parish: ParishDetail): ParishSummary {
  return {
    id: parish.id,
    title: parish.title,
    churchSettlement: parish.churchSettlement,
    settlements: parish.settlements,
    religion: parish.religion,
    regionName: parish.location.regionName,
    districtName: parish.location.districtName,
    hromadaName: parish.location.hromadaName,
    settlementName: parish.location.settlementName,
    booksCount: parish.totalBooksCount,
    digitizedCount: parish.digitizedBooksCount,
    coordinates: parish.location.coordinates,
  };
}

export function countParishesInRegion(region: TreeRegion): number {
  let count = 0;
  for (const district of region.districts) {
    for (const hromada of district.hromadas) {
      for (const settlement of hromada.settlements) {
        count += settlement.parafii.length;
      }
    }
  }
  return count;
}

export function getOthersParishes(): ParishSummary[] {
  const { tree, parishesById } = getStore();
  const others = tree.find((r) => r.name === 'Інші');
  if (!others) return [];

  const list: ParishSummary[] = [];
  for (const district of others.districts) {
    for (const hromada of district.hromadas) {
      for (const settlement of hromada.settlements) {
        for (const p of settlement.parafii) {
          const detail = parishesById.get(p.id);
          if (detail) list.push(toParishSummary(detail));
        }
      }
    }
  }
  return list.sort((a, b) => a.title.localeCompare(b.title, 'uk'));
}

export function findRegionBySlug(regionSlug: string): TreeRegion | undefined {
  return getHierarchyTree().find(
    (r) => !r.name.includes('Інші') && normalizeForUrl(r.name) === regionSlug,
  );
}
