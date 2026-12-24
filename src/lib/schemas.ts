import { z } from 'astro/zod';

export const RawBookRecordSchema = z.object({
  fond: z.string(),
  opys: z.string(),
  book: z.string(),
  years: z.string(),
});

export const RawCatalogParishSchema = z.object({
  id: z.string().min(1),
  religion: z.string().min(1),
  page: z.number().optional(),
  territory: z.string().optional(),
  church: z.string().optional(),
  parafiya: z.string().min(1),
  settlements: z.string().default(''),
  church_settlement: z.string().default(''),
  povit: z.string().optional(),
  volost: z.string().optional(),
  gmina: z.string().optional(),
  births: z.array(RawBookRecordSchema).optional(),
  marriages: z.array(RawBookRecordSchema).optional(),
  deaths: z.array(RawBookRecordSchema).optional(),
  parish_lists: z.array(RawBookRecordSchema).optional(),
  divorces: z.array(RawBookRecordSchema).optional(),
  marriage_terminations: z.array(RawBookRecordSchema).optional(),
  marriage_inspections: z.array(RawBookRecordSchema).optional(),
  marriage_inquiries: z.array(RawBookRecordSchema).optional(),
});

export const FondScanSchema = z.object({
  opys: z.string(),
  sprava: z.string(),
  name: z.string(),
  url: z.url(),
});

export const JewArchiveScanSchema = z.object({
  name: z.string(),
  fond: z.string(),
  opys: z.string(),
  sprava: z.string(),
  size: z.number().nonnegative().optional(),
  url: z.url(),
});

export const RomanCatholicEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  query: z.string().optional(),
  geneteka: z.string().optional(),
});

export const TreeParishSchema = z.object({
  id: z.string(),
  title: z.string(),
  church_settlement: z.string().default(''),
  settlements: z.string().default(''),
  location: z.tuple([z.number(), z.number()]).nullable().optional(),
  religion: z.string(),
});

export const TreeSettlementSchema = z.object({
  name: z.string(),
  parafii: z.array(TreeParishSchema),
});

export const TreeHromadaSchema = z.object({
  name: z.string(),
  settlements: z.array(TreeSettlementSchema),
});

export const TreeDistrictSchema = z.object({
  name: z.string(),
  hromadas: z.array(TreeHromadaSchema),
});

export const TreeRegionSchema = z.object({
  name: z.string(),
  districts: z.array(TreeDistrictSchema),
});

export const GeoJsonFeatureSchema = z.object({
  type: z.literal('Feature'),
  properties: z.object({
    id: z.string(),
    osm_id: z.string().optional(),
    title: z.string(),
    religion: z.string(),
    settlements: z.string().default(''),
    modern_settlement: z.string().optional(),
  }),
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number(), z.number()]),
  }),
});

export const GeoJsonCollectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(GeoJsonFeatureSchema),
});

export const ChurchDescriptionCaseSchema = z.object({
  archive: z.string().min(1),
  fond: z.string().min(1),
  opys: z.string().min(1),
  sprava: z.string().min(1),
  year: z.number().int().min(1700).max(1950).nullable(),
  note: z.string().nullable(),
});

export const ChurchDescriptionLocationSchema = z.object({
  region: z.string().min(1),
  rayon: z.string().nullable(),
  hromada: z.string().nullable(),
  settlement: z.string().nullable(),
  katotth: z.string().optional(),
});

export const ChurchDescriptionRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  consistoryBoard: z.string().min(1),
  coordinates: z.tuple([z.number(), z.number()]),
  inRivneOblast: z.boolean(),
  status: z.enum(['matched_parish', 'affiliated_settlement_only', 'rivne_missing']),
  modernLocation: ChurchDescriptionLocationSchema.nullable(),
  cases: z.array(ChurchDescriptionCaseSchema).min(1),
  rawDescription: z.string().min(1),
  matchedParishIds: z.array(z.string().min(1)).optional(),
  matchMethod: z
    .enum([
      'exact_church_settlement',
      'historical_alias_and_coords',
      'historical_part_of_settlement',
      'settlement_multiple_parishes',
    ])
    .optional(),
  distanceKm: z.number().nonnegative().optional(),
  affiliatedToParishIds: z.array(z.string().min(1)).optional(),
  note: z.string().optional(),
  locationNote: z.string().optional(),
});

export const OtherConfessionDescriptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  consistoryBoard: z.string().min(1),
  coordinates: z.tuple([z.number(), z.number()]),
  inRivneOblast: z.boolean(),
  modernLocation: ChurchDescriptionLocationSchema.nullable(),
  relatedNonOrthodoxParishIds: z.array(z.string().min(1)).min(1),
  cases: z.array(ChurchDescriptionCaseSchema).min(1),
  rawDescription: z.string().min(1),
  note: z.string().optional(),
});

export const UnidentifiedDescriptionNoteSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  consistoryBoard: z.string().min(1),
  coordinates: z.tuple([z.number(), z.number()]),
  inRivneOblast: z.boolean(),
  cases: z.array(ChurchDescriptionCaseSchema).min(1),
  rawDescription: z.string().min(1),
});

export const ChurchDescriptionsDatasetSchema = z.object({
  metadata: z.object({
    title: z.string().min(1),
    sourceMapUrl: z.url(),
    mapId: z.string().min(1),
    historicalContext: z.string().min(1),
    extractedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    scope: z.string().min(1),
    totalSourcePlacemarks: z.number().int().positive(),
    excludedOutsideRivneUnmatched: z.number().int().nonnegative(),
    stats: z.object({
      totalRecords: z.number().int().nonnegative(),
      matchedParishRecords: z.number().int().nonnegative(),
      uniqueMatchedParishes: z.number().int().nonnegative(),
      rivneAffiliatedSettlementOnly: z.number().int().nonnegative(),
      rivneMissingWithoutParish: z.number().int().nonnegative(),
      otherConfessionOnlyOutsideRivne: z.number().int().nonnegative(),
      unidentifiedNotesCount: z.number().int().nonnegative(),
      totalArchiveCases: z.number().int().nonnegative(),
      byArchiveInRecords: z.record(z.string(), z.number().int().nonnegative()),
      byConsistoryBoard: z.record(z.string(), z.number().int().nonnegative()),
    }),
  }),
  records: z.array(ChurchDescriptionRecordSchema),
  otherConfessionSettlements: z.array(OtherConfessionDescriptionSchema),
  unidentifiedNotes: z.array(UnidentifiedDescriptionNoteSchema),
});

export type RawCatalogParish = z.infer<typeof RawCatalogParishSchema>;
export type RawBookRecord = z.infer<typeof RawBookRecordSchema>;
export type FondScan = z.infer<typeof FondScanSchema>;
export type JewArchiveScan = z.infer<typeof JewArchiveScanSchema>;
export type RomanCatholicEntry = z.infer<typeof RomanCatholicEntrySchema>;
export type TreeRegion = z.infer<typeof TreeRegionSchema>;
export type TreeDistrict = z.infer<typeof TreeDistrictSchema>;
export type TreeHromada = z.infer<typeof TreeHromadaSchema>;
export type GeoJsonCollection = z.infer<typeof GeoJsonCollectionSchema>;
export type ChurchDescriptionsDataset = z.infer<typeof ChurchDescriptionsDatasetSchema>;

