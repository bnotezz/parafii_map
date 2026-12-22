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

export type RawCatalogParish = z.infer<typeof RawCatalogParishSchema>;
export type RawBookRecord = z.infer<typeof RawBookRecordSchema>;
export type FondScan = z.infer<typeof FondScanSchema>;
export type JewArchiveScan = z.infer<typeof JewArchiveScanSchema>;
export type RomanCatholicEntry = z.infer<typeof RomanCatholicEntrySchema>;
export type TreeRegion = z.infer<typeof TreeRegionSchema>;
export type TreeDistrict = z.infer<typeof TreeDistrictSchema>;
export type TreeHromada = z.infer<typeof TreeHromadaSchema>;
export type GeoJsonCollection = z.infer<typeof GeoJsonCollectionSchema>;
