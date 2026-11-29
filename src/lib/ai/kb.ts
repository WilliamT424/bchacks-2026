// Trouble-code knowledge base (kb/dtc.json, PLAN.md §13.2). Validated once at load.
import "server-only";
import { z } from "zod/v4";
import kbJson from "../../../kb/dtc.json";
import { KbEntrySchema, type KbEntry } from "./schemas";

const KbFileSchema = z.object({ schemaVersion: z.literal(1), codes: z.array(KbEntrySchema) });

const entries = KbFileSchema.parse(kbJson).codes;
const byCode = new Map<string, KbEntry>(entries.map((e) => [e.code, e]));

export function kbLookup(code: string): KbEntry | undefined {
  return byCode.get(code.toUpperCase());
}

export function kbCodes(): string[] {
  return [...byCode.keys()];
}
