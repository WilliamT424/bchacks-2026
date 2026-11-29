/**
 * DTC knowledge base lookup (PLAN.md §7.3).
 *
 * Pure TypeScript: a static JSON import only — no I/O, no React, no Node APIs.
 * The KB at kb/dtc.json is fixture data for the demo; costs and part numbers
 * are illustrative placeholders, never real quotes or catalog entries (§5).
 */

import rawKb from "../../../kb/dtc.json";

export type DtcSeverity = "low" | "medium" | "high";

export interface DtcPart {
  name: string;
  partNumber: string;
}

export interface DtcEntry {
  code: string;
  name: string;
  severity: DtcSeverity;
  summary: string;
  commonCauses: readonly string[];
  typicalFixes: readonly string[];
  estimatedCostRangeUsd: { min: number; max: number };
  parts: readonly DtcPart[];
  laborMinutes: number;
}

interface KbFile {
  fixture: boolean;
  note: string;
  entries: Record<string, DtcEntry>;
}

const KB = rawKb as unknown as KbFile;

/** Normalize a raw code (e.g. " p0420 ") to canonical form ("P0420"). */
export function normalizeDtcCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** All codes present in the knowledge base, sorted for stable display. */
export const KNOWN_DTC_CODES: readonly string[] = Object.keys(KB.entries)
  .map(normalizeDtcCode)
  .sort();

/**
 * Look up a DTC entry by code. Case-insensitive; returns null when the code
 * is unknown or empty so callers can fall back to generic handling.
 */
export function lookupDtc(raw: string): DtcEntry | null {
  const code = normalizeDtcCode(raw);
  if (code.length === 0) return null;
  return KB.entries[code] ?? null;
}

/** True when the knowledge base has an entry for this code. */
export function isKnownDtc(raw: string): boolean {
  return lookupDtc(raw) !== null;
}
