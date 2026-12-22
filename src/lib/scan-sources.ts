import { z } from 'astro/zod';
import rawDaroP740 from '@data/fond_P720.json';
import rawJewArchive from '@data/jewarchive.json';
import { FondScanSchema, JewArchiveScanSchema } from './schemas';

/**
 * Single registry for all digitized archive scan sources (ДАРО, JewArchive, and future mirrors/fonds).
 *
 * To add a new digitized source in the future:
 * 1. Import its JSON data file here and validate it with a Zod schema.
 * 2. Append one entry to `SCAN_SOURCE_DEFINITIONS` below.
 * Statistics, map/search filters, parish PDF links, and About sources update automatically.
 */

export interface ScanSourceMeta {
  /** Stable machine identifier (e.g. 'daro_p740', 'jewarchive') */
  id: string;
  /** Full human-readable Ukrainian name shown in About & tooltips */
  label: string;
  /** Short badge/button label (e.g. 'ДАРО', 'JewArchive') */
  shortLabel: string;
  /** Concise description for the data sources overview */
  description: string;
  /** Public link to the upstream archive/source */
  homepageUrl: string;
}

export interface NormalizedScanInput {
  fond: string;
  opys: string;
  sprava: string;
  url: string;
  title?: string;
  sizeBytes?: number;
}

export interface ScanSourceDefinition {
  meta: ScanSourceMeta;
  load: () => NormalizedScanInput[];
}

export interface ResolvedScan {
  sourceId: string;
  sourceLabel: string;
  sourceShortLabel: string;
  url: string;
  title?: string;
  /** Optional part indicator extracted from multi-part cases (e.g. "ч. 1", "ч. 2") */
  partLabel?: string;
  /** Optional file size in bytes (e.g. provided by JewArchive) */
  sizeBytes?: number;
}

export interface ScanSourceStats extends ScanSourceMeta {
  /** Unique digitized PDF files (deduplicated by URL) in this source dataset */
  totalFiles: number;
  /** Unique archive cases (fond/opys/sprava) present in this source */
  uniqueCases: number;
  /** Unique catalog metric books linked to this source */
  matchedCatalogBooks: number;
}

/**
 * Normalizes archive fond labels so different dash variants and casing always match:
 * e.g. "Р–740", "Р—740", "р-740", " Р-740 " -> "Р-740"; " 259 " -> "259".
 */
export function normalizeArchiveFond(fond: string): string {
  return fond
    .trim()
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function makeArchiveCaseKey(
  fond: string,
  opys: string,
  sprava: string,
): string {
  return `${normalizeArchiveFond(fond)}::${opys.trim()}::${sprava.trim()}`;
}

export function extractPartLabel(title?: string): string | undefined {
  if (!title) return undefined;
  const match = title.match(/(?:ч\.|частина)\s*([0-9]+[а-яa-z]?)/iu);
  return match ? `ч. ${match[1]}` : undefined;
}

function isSafeHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Central list of all active digitized scan sources, ordered by display priority.
 * Add new sources here — no UI or data-layer changes are needed elsewhere.
 */
export const SCAN_SOURCE_DEFINITIONS: readonly ScanSourceDefinition[] = [
  {
    meta: {
      id: 'daro_p740',
      label: 'Оцифровані справи ДАРО (ф. Р–740)',
      shortLabel: 'ДАРО',
      description:
        'Основне джерело оцифрованих метричних книг фонду Р–740 із порталу Державного архіву Рівненської області',
      homepageUrl: 'https://rv.archives.gov.ua/ocifrovani-sprav?period=5&&fund=5',
    },
    load: () =>
      z
        .array(FondScanSchema)
        .parse(rawDaroP740)
        .map((scan) => ({
          fond: 'Р-740',
          opys: scan.opys,
          sprava: scan.sprava,
          url: scan.url,
          title: scan.name,
        })),
  },
  {
    meta: {
      id: 'jewarchive',
      label: 'JewArchive (єврейські фонди ДАРО)',
      shortLabel: 'JewArchive',
      description:
        'Оцифровані справи єврейських громад (метричні фонди 259–262, 271, 272 та додаткові фонди ДАРО)',
      homepageUrl: 'https://jewarchive.cdn.express/spravy/',
    },
    load: () =>
      z
        .array(JewArchiveScanSchema)
        .parse(rawJewArchive)
        .map((scan) => ({
          fond: scan.fond,
          opys: scan.opys,
          sprava: scan.sprava,
          url: scan.url,
          title: scan.name,
          sizeBytes: scan.size,
        })),
  },
];

export interface ScanRegistry {
  /** Returns all digitized scans matching (fond, opys, sprava) across all sources */
  lookup: (fond: string, opys: string, sprava: string) => ResolvedScan[];
  /** Total unique digitized PDF files across all registered sources */
  totalFilesCount: number;
  /** Returns per-source stats populated with unique matched catalog book counts */
  buildSourceStats: (matchedKeysBySource: Map<string, Set<string>>) => ScanSourceStats[];
}

export function createScanRegistry(
  definitions: readonly ScanSourceDefinition[] = SCAN_SOURCE_DEFINITIONS,
): ScanRegistry {
  const scansByCaseKey = new Map<string, ResolvedScan[]>();
  const sourceBaseStats: Array<{
    meta: ScanSourceMeta;
    totalFiles: number;
    uniqueCases: number;
  }> = [];

  let totalFilesCount = 0;

  for (const def of definitions) {
    const entries = def.load();
    const seenCasesInSource = new Set<string>();
    const seenUrlsInSource = new Set<string>();

    for (const entry of entries) {
      if (!isSafeHttpsUrl(entry.url)) continue;
      if (seenUrlsInSource.has(entry.url)) continue;
      seenUrlsInSource.add(entry.url);

      const caseKey = makeArchiveCaseKey(entry.fond, entry.opys, entry.sprava);
      seenCasesInSource.add(caseKey);

      const resolved: ResolvedScan = {
        sourceId: def.meta.id,
        sourceLabel: def.meta.label,
        sourceShortLabel: def.meta.shortLabel,
        url: entry.url,
        title: entry.title,
        partLabel: extractPartLabel(entry.title),
        sizeBytes: entry.sizeBytes,
      };

      const existing = scansByCaseKey.get(caseKey);
      if (!existing) {
        scansByCaseKey.set(caseKey, [resolved]);
      } else if (!existing.some((item) => item.url === resolved.url)) {
        existing.push(resolved);
      }
    }

    totalFilesCount += seenUrlsInSource.size;
    sourceBaseStats.push({
      meta: def.meta,
      totalFiles: seenUrlsInSource.size,
      uniqueCases: seenCasesInSource.size,
    });
  }

  return {
    lookup(fond: string, opys: string, sprava: string): ResolvedScan[] {
      const key = makeArchiveCaseKey(fond, opys, sprava);
      const found = scansByCaseKey.get(key);
      return found ? [...found] : [];
    },
    totalFilesCount,
    buildSourceStats(matchedKeysBySource: Map<string, Set<string>>): ScanSourceStats[] {
      return sourceBaseStats.map((item) => ({
        ...item.meta,
        totalFiles: item.totalFiles,
        uniqueCases: item.uniqueCases,
        matchedCatalogBooks: matchedKeysBySource.get(item.meta.id)?.size ?? 0,
      }));
    },
  };
}
