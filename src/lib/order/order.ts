// Parts order (PLAN.md §16.6 S7, grouping and totals only): one line per part need of the selected
// causes, using the chosen offer, grouped by supplier with "Unpriced" last. Pure; math in cents.
import { z } from "zod/v4";
import type { Diagnosis } from "../ai/schemas";
import type { NeedOverride } from "../estimate/estimate";
import { causeKey, defaultSelectedCauses } from "../estimate/estimate";
import { listNeeds } from "../parts/needs";
import { FitmentSchema, PartOfferSchema, type PartsResult } from "../parts/types";

export const UNPRICED = "Unpriced";

export const OrderLineSchema = z.object({
  line: z.number().int().positive(),
  needKey: z.string(),
  findingCode: z.string(),
  causeId: z.string(),
  partType: z.string(),
  position: z.string().optional(),
  partNumber: z.string().optional(),
  brand: z.string().optional(),
  kind: PartOfferSchema.shape.kind.optional(),
  qty: z.number().int().positive(),
  unitPrice: z.number().nullable(),
  extPrice: z.number().nullable(),
  currency: z.string(),
  supplier: z.string(),
  url: z.string().optional(),
  fitment: FitmentSchema.optional(),
  verified: z.boolean(),
  source: PartOfferSchema.shape.source.optional(),
  retrievedAt: z.string().optional(),
  notes: z.array(z.string()),
});
export type OrderLine = z.infer<typeof OrderLineSchema>;

export const OrderSchema = z.object({
  currency: z.string(),
  groups: z.array(z.object({ supplier: z.string(), lines: z.array(OrderLineSchema), total: z.number() })),
  total: z.number(),
  lineCount: z.number().int().nonnegative(),
  unpricedCount: z.number().int().nonnegative(),
});
export type Order = z.infer<typeof OrderSchema>;

export type OrderInput = {
  diagnosis: Diagnosis;
  parts: PartsResult[];
  selectedCauses?: string[];
  overrides?: Record<string, NeedOverride>;
  currency: string;
};

const toCents = (n: number) => Math.round(n * 100);

export function buildOrder(input: OrderInput): Order {
  const selected = new Set(input.selectedCauses ?? defaultSelectedCauses(input.diagnosis));
  const byKey = new Map(input.parts.map((p) => [p.needKey, p]));
  const draft: Array<Omit<OrderLine, "line">> = [];

  for (const need of listNeeds(input.diagnosis)) {
    if (!selected.has(causeKey(need.findingCode, need.causeId))) continue;
    const result = byKey.get(need.needKey);
    const override = input.overrides?.[need.needKey];
    const qty = override?.qty ?? result?.qty ?? need.qty;
    if (qty <= 0) continue;
    const offers = result
      ? [result.recommended, ...result.alternatives].filter((o): o is NonNullable<typeof o> => o != null)
      : [];
    const offer = offers[override?.offerIndex ?? 0] ?? offers[0] ?? null;
    const price = offer?.price && offer.price.currency === input.currency ? offer.price.amount : null;
    draft.push({
      needKey: need.needKey,
      findingCode: need.findingCode,
      causeId: need.causeId,
      partType: need.taxonomyMatch ? need.partType.name : need.aiPartType,
      position: need.position,
      partNumber: offer?.partNumber,
      brand: offer?.brand,
      kind: offer?.kind,
      qty,
      unitPrice: price,
      extPrice: price === null ? null : toCents(price * qty) / 100,
      currency: input.currency,
      supplier: price === null ? UNPRICED : (offer?.supplier ?? UNPRICED),
      url: offer?.url,
      fitment: offer?.fitment,
      verified: offer?.verified ?? false,
      source: offer?.source,
      retrievedAt: offer?.retrievedAt,
      notes: [
        ...(offer ? [] : ["No verified listing yet: ask the parts counter with the VIN"]),
        ...(offer?.notes ?? []),
        ...(need.notes ? [need.notes] : []),
      ],
    });
  }

  // Suppliers in first-seen order, "Unpriced" last; lines numbered in that order.
  const suppliers = [...new Set(draft.map((l) => l.supplier))].sort((a, b) => Number(a === UNPRICED) - Number(b === UNPRICED));
  let n = 0;
  const groups = suppliers.map((supplier) => {
    const lines = draft.filter((l) => l.supplier === supplier).map((l) => ({ ...l, line: ++n }));
    const total = lines.reduce((sum, l) => sum + (l.extPrice === null ? 0 : toCents(l.extPrice)), 0) / 100;
    return { supplier, lines, total };
  });
  const total = groups.reduce((sum, g) => sum + toCents(g.total), 0) / 100;
  return {
    currency: input.currency,
    groups,
    total,
    lineCount: n,
    unpricedCount: draft.filter((l) => l.unitPrice === null).length,
  };
}
