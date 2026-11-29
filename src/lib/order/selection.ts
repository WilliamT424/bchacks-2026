// What the dealer picked on the diagnosis and estimate screens (PLAN.md §18 PUT selection).
// Stored in appraisals.selected_causes_json. Pure.
import { z } from "zod/v4";

export const SelectionSchema = z.object({
  // `${findingCode}:${causeId}` for every cause whose parts go on the order.
  selectedCauses: z.array(z.string().min(3).max(120)).max(100),
  // Per needKey: qty (0 removes the line) and which offer (0 = recommended, 1-3 = alternatives).
  orderOverrides: z
    .record(
      z.string().min(1).max(200),
      z.object({ qty: z.number().int().min(0).max(99).optional(), offerIndex: z.number().int().min(0).max(3).optional() }),
    )
    .default({}),
  // Estimate settings chips (S6). Omitted → config defaults; reserve follows the red flags.
  laborRate: z.number().positive().max(1000).optional(),
  includeReserve: z.boolean().optional(),
  // Repairs the scan can't see (tires, glass, paint): a label and an all-in amount in the configured
  // currency. Counted in the totals and the suggested offer (issue #50).
  manualLines: z
    .array(z.object({ label: z.string().trim().min(1).max(80), amount: z.number().positive().max(1_000_000) }))
    .max(20)
    .optional(),
});
export type ManualLine = NonNullable<Selection["manualLines"]>[number];
export type Selection = z.infer<typeof SelectionSchema>;
