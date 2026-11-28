// Vehicle and recall shapes from NHTSA vPIC / recalls (PLAN.md §12). Use `import type` from client code.
import "server-only";
import { z } from "zod/v4";

export const VehicleInfoSchema = z.object({
  year: z.number().int().min(1981).max(2100),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  trim: z.string().max(80).optional(),
  engine: z.object({
    displacementL: z.number().positive().max(20).optional(),
    cylinders: z.number().int().positive().max(16).optional(),
    code: z.string().max(60).optional(),
  }),
  fuel: z.string().max(60).optional(),
  drive: z.string().max(60).optional(),
  body: z.string().max(80).optional(),
  electrification: z.string().max(80).optional(),
  // Where the data came from. "fixture" must be shown as demo data.
  source: z.enum(["vpic", "fixture", "manual"]).optional(),
});
export type VehicleInfo = z.infer<typeof VehicleInfoSchema>;

export const RecallSchema = z.object({
  campaignNumber: z.string(),
  component: z.string(),
  summary: z.string(),
  consequence: z.string(),
  remedy: z.string(),
  reportReceivedDate: z.string().nullable(),
  source: z.enum(["nhtsa", "fixture"]),
});
export type Recall = z.infer<typeof RecallSchema>;
