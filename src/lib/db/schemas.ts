// zod schemas for JSON columns that have no other home in the backend (PLAN.md §17.1).
import "server-only";
import { z } from "zod/v4";

// Red flag as produced by the rules engine (PLAN.md §11). Stored in appraisals.redflags_json.
export const RedFlagSchema = z.object({
  id: z.string(),
  severity: z.enum(["high", "medium", "info"]),
  title: z.string(),
  dealerText: z.string(),
  customerText: z.string(),
  evidence: z.array(z.object({ label: z.string(), value: z.string() })),
});
export type RedFlag = z.infer<typeof RedFlagSchema>;
export const RedFlagListSchema = z.array(RedFlagSchema);
