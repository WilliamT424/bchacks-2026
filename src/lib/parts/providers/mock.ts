// MockCatalogProvider (PLAN.md §14.5 A): fixture offers for the demo vehicles. Always on; in live mode
// it still answers for the demo cars. Every offer is marked as fixture data.
import "server-only";
import { z } from "zod/v4";
import catalogJson from "../fixtures/catalog.json";
import { normalizePartNumber } from "../rank";
import { PartOfferSchema, type PartOffer, type PartsProvider } from "../types";

// Fixture prices are given per currency (USD and CAD) so CURRENCY=CAD demos have prices too.
const CatalogOfferSchema = PartOfferSchema.omit({ retrievedAt: true, source: true, verified: true, partNumberNormalized: true, price: true }).extend({
  prices: z.record(z.string(), z.number().nonnegative()),
});
const CatalogSchema = z.object({
  schemaVersion: z.literal(1),
  retrievedAt: z.string(),
  vehicles: z.array(
    z.object({
      make: z.string(),
      model: z.string(),
      year: z.number().int(),
      offers: z.record(z.string(), z.array(CatalogOfferSchema)),
    }),
  ),
});

const catalog = CatalogSchema.parse(catalogJson);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const FIXTURE_NOTE = "Demo data (fixture), not a real listing";

export const mockCatalogProvider: PartsProvider = {
  id: "mock",
  live: false,
  isEnabled: () => true,
  async search(q) {
    const vehicle = catalog.vehicles.find(
      (v) => v.year === q.vehicle.year && same(v.make, q.vehicle.make) && same(v.model, q.vehicle.model),
    );
    const offers = vehicle?.offers[q.partType.id] ?? [];
    return offers.map(
      ({ prices, ...o }): PartOffer => ({
        ...o,
        price: prices[q.currency] === undefined ? undefined : { amount: prices[q.currency], currency: q.currency },
        partNumberNormalized: o.partNumber ? normalizePartNumber(o.partNumber) : undefined,
        retrievedAt: catalog.retrievedAt,
        source: "mock",
        verified: true,
        notes: [FIXTURE_NOTE, ...(o.notes ?? [])],
      }),
    );
  },
};
