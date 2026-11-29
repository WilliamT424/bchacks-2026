// Parts finder shapes (PLAN.md §14.3, §14.4, §14.8). Pure and isomorphic.
import { z } from "zod/v4";
import type { Config } from "../config";

export const TaxonomyEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  synonyms: z.array(z.string()),
  searchKeywords: z.array(z.string()),
  oemPreferredDefault: z.boolean(),
  laborDefault: z.object({ low: z.number().min(0), high: z.number().min(0) }).optional(),
  notes: z.array(z.string()),
  // Labor-only types (wiring repair, diagnostic labor) are never searched.
  pseudo: z.boolean().optional(),
});
export type TaxonomyEntry = z.infer<typeof TaxonomyEntrySchema>;

export const FitmentSchema = z.enum(["confirmed", "likely", "check"]);
export type Fitment = z.infer<typeof FitmentSchema>;

export const PartOfferSchema = z.object({
  title: z.string(),
  brand: z.string().optional(),
  partNumber: z.string().optional(),
  partNumberNormalized: z.string().optional(),
  kind: z.enum(["oem", "aftermarket", "remanufactured", "used", "unknown"]),
  price: z.object({ amount: z.number().nonnegative(), currency: z.string() }).optional(),
  supplier: z.string(),
  url: z.string().optional(),
  retrievedAt: z.string(),
  fitment: FitmentSchema,
  fitmentReason: z.string(),
  source: z.enum(["mock", "claude-web", "ebay"]),
  // True only if the URL check passed (§14.6) or the source is the mock catalog / eBay API.
  verified: z.boolean(),
  notes: z.array(z.string()).optional(),
});
export type PartOffer = z.infer<typeof PartOfferSchema>;

export const PartsResultSchema = z.object({
  needKey: z.string(),
  // Where the need came from in the diagnosis (additive to §14.8; the estimate and order use these).
  findingCode: z.string(),
  causeId: z.string(),
  partIndex: z.number().int().nonnegative(),
  partType: TaxonomyEntrySchema,
  taxonomyMatch: z.boolean(),
  position: z.string().optional(),
  qty: z.number().int().positive(),
  recommended: PartOfferSchema.nullable(),
  alternatives: z.array(PartOfferSchema),
  priceRange: z.object({ low: z.number(), high: z.number(), currency: z.string() }).nullable(),
  status: z.enum(["ok", "partial", "none", "error"]),
  // Deterministic search URLs, honestly labelled; never presented as listings.
  searchLinks: z.array(z.object({ label: z.string(), url: z.string() })),
  providerErrors: z.array(z.object({ provider: z.string(), message: z.string() })),
  retrievedAt: z.string(),
});
export type PartsResult = z.infer<typeof PartsResultSchema>;
export const PartsResultListSchema = z.array(PartsResultSchema);

export type VehicleForParts = {
  year: number;
  make: string;
  model: string;
  trim?: string;
  engine: { displacementL?: number; cylinders?: number; code?: string };
};

export type PartQuery = {
  vehicle: VehicleForParts;
  vin?: string;
  partType: TaxonomyEntry;
  position?: string;
  qty: number;
  region: string;
  currency: string;
  preferOem: boolean;
};

export interface PartsProvider {
  id: PartOffer["source"];
  // Live providers' results are cached; the mock catalog's aren't.
  live: boolean;
  isEnabled(cfg: Config): boolean;
  search(q: PartQuery, signal: AbortSignal): Promise<PartOffer[]>;
}
