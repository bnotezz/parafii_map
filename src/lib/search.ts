import Fuse from 'fuse.js';
import type { ReligionKey } from './religion';

export interface SearchableParish {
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

export interface SearchResult {
  parish: SearchableParish;
  score: number;
  matchedField: 'churchSettlement' | 'settlement' | 'settlements' | 'title';
  matchedValue: string;
  startsWithQuery: boolean;
}

export interface SearchFilterOptions {
  religions?: ReligionKey[];
  onlyDigitized?: boolean;
}

const FUSE_OPTIONS = {
  includeScore: true,
  threshold: 0.4,
  distance: 100,
  minMatchCharLength: 2,
  keys: [
    { name: 'churchSettlement', weight: 1.0 },
    { name: 'settlement', weight: 0.85 },
    { name: 'settlements', weight: 0.65 },
    { name: 'title', weight: 0.5 },
  ],
};

function findMatches(
  parish: SearchableParish,
  query: string,
): Array<{
  field: SearchResult['matchedField'];
  value: string;
  startsWithQuery: boolean;
}> {
  const matches: Array<{
    field: SearchResult['matchedField'];
    value: string;
    startsWithQuery: boolean;
  }> = [];

  if (parish.churchSettlement.toLowerCase().includes(query)) {
    matches.push({
      field: 'churchSettlement',
      value: parish.churchSettlement,
      startsWithQuery: parish.churchSettlement.toLowerCase().startsWith(query),
    });
  }

  if (parish.settlement.toLowerCase().includes(query)) {
    matches.push({
      field: 'settlement',
      value: parish.settlement,
      startsWithQuery: parish.settlement.toLowerCase().startsWith(query),
    });
  }

  for (const s of parish.settlements) {
    if (s.toLowerCase().includes(query)) {
      matches.push({
        field: 'settlements',
        value: s,
        startsWithQuery: s.toLowerCase().startsWith(query),
      });
    }
  }

  if (matches.length === 0 && parish.title.toLowerCase().includes(query)) {
    matches.push({
      field: 'title',
      value: parish.title,
      startsWithQuery: parish.title.toLowerCase().startsWith(query),
    });
  }

  return matches;
}

function calculateFinalScore(
  fuseScore: number,
  field: SearchResult['matchedField'],
  startsWithQuery: boolean,
): number {
  const fieldWeights: Record<SearchResult['matchedField'], number> = {
    churchSettlement: 0.1,
    settlement: 0.2,
    settlements: 0.3,
    title: 0.35,
  };
  const startsWithBonus = startsWithQuery ? 0.05 : 0;
  return fuseScore + fieldWeights[field] - startsWithBonus;
}

export function createParishSearcher(parishes: SearchableParish[]) {
  const fuse = new Fuse(parishes, FUSE_OPTIONS);

  return function search(
    query: string,
    options: SearchFilterOptions = {},
  ): SearchResult[] {
    const normalizedQuery = query.toLowerCase().trim();
    const religionSet =
      options.religions && options.religions.length > 0
        ? new Set(options.religions)
        : null;

    const matchesFilter = (parish: SearchableParish): boolean => {
      if (religionSet && !religionSet.has(parish.religion)) return false;
      if (options.onlyDigitized && parish.digitizedCount === 0) return false;
      return true;
    };

    if (normalizedQuery.length < 2) {
      return [];
    }

    const fuseResults = fuse.search(normalizedQuery);
    const candidates: SearchResult[] = [];

    for (const result of fuseResults) {
      const parish = result.item;
      if (!matchesFilter(parish)) continue;
      const baseScore = result.score ?? 1;
      const matches = findMatches(parish, normalizedQuery);

      if (matches.length === 0) {
        // Keep fuzzy match even if exact substring didn't match (typos/historical spelling)
        candidates.push({
          parish,
          score: baseScore + 0.4,
          matchedField: 'churchSettlement',
          matchedValue: parish.churchSettlement || parish.title,
          startsWithQuery: false,
        });
      } else {
        for (const match of matches) {
          candidates.push({
            parish,
            score: calculateFinalScore(
              baseScore,
              match.field,
              match.startsWithQuery,
            ),
            matchedField: match.field,
            matchedValue: match.value,
            startsWithQuery: match.startsWithQuery,
          });
        }
      }
    }

    // Deduplicate keeping best score per parish
    candidates.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.parish.title.localeCompare(b.parish.title, 'uk');
    });

    const seen = new Set<string>();
    return candidates.filter((item) => {
      if (seen.has(item.parish.id)) return false;
      seen.add(item.parish.id);
      return true;
    });
  };
}

export function enhancedSearch(
  parishes: SearchableParish[],
  query: string,
  options?: SearchFilterOptions,
): SearchResult[] {
  return createParishSearcher(parishes)(query, options);
}
