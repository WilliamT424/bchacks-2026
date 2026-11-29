// Red-flag types (PLAN.md §11). Pure and isomorphic: the browser imports these for instant UI, the
// server uses the same schema to validate what it stores.
import { z } from "zod/v4";

export const SeveritySchema = z.enum(["high", "medium", "info"]);
export type Severity = z.infer<typeof SeveritySchema>;

// Table order in §11. Flags with the same severity keep this order.
export const RED_FLAG_IDS = [
  "RF-PERMANENT-ONLY",
  "RF-CLEARED-RECENT",
  "RF-MONITORS-INCOMPLETE",
  "RF-MIL-ON",
  "RF-MIL-DISTANCE",
  "RF-PENDING",
  "RF-ODO-MISMATCH",
  "RF-BATTERY",
  "RF-NETWORK",
  "RF-CODES-UNREAD",
  "RF-RECALLS",
  "RF-SCAN-INCOMPLETE",
] as const;
export type RedFlagId = (typeof RED_FLAG_IDS)[number];

export const EvidenceSchema = z.object({ label: z.string(), value: z.string() });
export type Evidence = z.infer<typeof EvidenceSchema>;

// `id` stays a plain string so rows stored before a rule was renamed still read back.
export const RedFlagSchema = z.object({
  id: z.string(),
  severity: SeveritySchema,
  title: z.string(),
  dealerText: z.string(),
  customerText: z.string(),
  evidence: z.array(EvidenceSchema),
});
export type RedFlag = z.infer<typeof RedFlagSchema>;
export const RedFlagListSchema = z.array(RedFlagSchema);

export type Units = "imperial" | "metric";

export type RulesConfig = {
  units: Units;
  // CLEARED_KM_THRESHOLD (§19): a reset closer than this counts as recent.
  clearedKmThreshold: number;
};

// §19 defaults, for callers (like the browser) that don't read the server config.
export const DEFAULT_RULES_CONFIG: RulesConfig = { units: "imperial", clearedKmThreshold: 160 };

export const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, info: 2 };
