// Part type normalization via kb/part-taxonomy.json (PLAN.md §14.3). Pure.
import { z } from "zod/v4";
import taxonomyJson from "../../../kb/part-taxonomy.json";
import { TaxonomyEntrySchema, type TaxonomyEntry } from "./types";

const TaxonomyFileSchema = z.object({ schemaVersion: z.literal(1), types: z.array(TaxonomyEntrySchema) });
const TAXONOMY: TaxonomyEntry[] = TaxonomyFileSchema.parse(taxonomyJson).types;

export function taxonomyEntries(): TaxonomyEntry[] {
  return TAXONOMY;
}

export function taxonomyById(id: string): TaxonomyEntry | undefined {
  return TAXONOMY.find((t) => t.id === id);
}

function norm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9/+]+/g, " ")
    .trim();
}

const singular = (text: string) => text.replace(/\b([a-z]{3,})s\b/g, "$1");

// Every name a type answers to, normalized, longest first so the most specific phrase wins.
const ALIASES: Array<{ alias: string; entry: TaxonomyEntry }> = TAXONOMY.flatMap((entry) =>
  [entry.id.replace(/-/g, " "), entry.name, ...entry.synonyms].map((a) => ({ alias: singular(norm(a)), entry })),
).sort((a, b) => b.alias.length - a.alias.length);

function exact(text: string): TaxonomyEntry | undefined {
  const key = singular(norm(text));
  return key ? ALIASES.find((a) => a.alias === key)?.entry : undefined;
}

function contained(text: string): TaxonomyEntry | undefined {
  const padded = ` ${singular(norm(text))} `;
  return ALIASES.find((a) => a.alias && padded.includes(` ${a.alias} `))?.entry;
}

// Maps an AI part type (plus position, which can disambiguate e.g. "O2 sensor" + "Bank 1 Sensor 2").
// Unknown types become { id: "other" } with taxonomyMatch false.
export function normalizePartType(partType: string, position?: string): { entry: TaxonomyEntry; taxonomyMatch: boolean } {
  const withPosition = position ? `${partType} ${position}` : partType;
  const entry = exact(partType) ?? exact(withPosition) ?? contained(withPosition);
  if (entry) return { entry, taxonomyMatch: true };
  const name = partType.trim();
  return {
    entry: { id: "other", name, synonyms: [], searchKeywords: [name], oemPreferredDefault: false, notes: [] },
    taxonomyMatch: false,
  };
}
