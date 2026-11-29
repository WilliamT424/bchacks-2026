// Validate a saved drive recording (JSON) before the app reads it back (team update, idea 2).
// Pure TypeScript: no React, DOM or Node APIs.

import { z } from "zod/v4";
import type { DriveRecording } from "./types";

const nonneg = z.number().nonnegative();

const sampleSchema = z.object({
  t: nonneg,
  speedKph: z.number().optional(),
  rpm: z.number().optional(),
  coolantC: z.number().optional(),
  moduleV: z.number().optional(),
  loadPct: z.number().optional(),
  throttlePct: z.number().optional(),
  stftPct: z.number().optional(),
  ltftPct: z.number().optional(),
  mafGs: z.number().optional(),
});

const dtcCheckSchema = z.object({
  t: nonneg,
  pending: z.array(z.string()),
  stored: z.array(z.string()),
});

const DriveRecordingSchema = z.object({
  schemaVersion: z.literal(1),
  startedAt: z.string(),
  durationMs: nonneg,
  samples: z.array(sampleSchema),
  dtcChecks: z.array(dtcCheckSchema),
  endedBy: z.enum(["stopped", "disconnected", "time-limit"]).optional(),
});

/**
 * Parse an unknown value into a `DriveRecording`. Returns the parsed data,
 * or `null` if it doesn't match. Unknown fields are dropped (zod's default).
 */
export function parseDriveRecording(input: unknown): DriveRecording | null {
  const result = DriveRecordingSchema.safeParse(input);
  return result.success ? (result.data as DriveRecording) : null;
}