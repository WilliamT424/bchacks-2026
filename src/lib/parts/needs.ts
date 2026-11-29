// Part needs from a diagnosis (PLAN.md §14.2, §14.9). Pure.
import type { Diagnosis, Likelihood } from "../ai/schemas";
import { normalizePartType } from "./taxonomy";
import type { TaxonomyEntry } from "./types";

export type PartNeedRef = {
  needKey: string;
  findingCode: string;
  causeId: string;
  causeTitle: string;
  causeRank: number;
  likelihood: Likelihood;
  partIndex: number;
  partType: TaxonomyEntry;
  taxonomyMatch: boolean;
  aiPartType: string;
  position?: string;
  qty: number;
  preferOem: boolean;
  notes?: string;
};

// `${findingCode}:${causeId}:${taxonomyId}:${position ?? ""}` (§14.8).
export function needKeyFor(findingCode: string, causeId: string, taxonomyId: string, position?: string): string {
  return `${findingCode}:${causeId}:${taxonomyId}:${position ?? ""}`;
}

// Every searchable need in the diagnosis, in diagnosis order. Labor-only (pseudo) types are skipped.
export function listNeeds(diagnosis: Diagnosis): PartNeedRef[] {
  const needs: PartNeedRef[] = [];
  const keys = new Set<string>();
  for (const f of diagnosis.findings) {
    f.causes.forEach((cause, causeRank) => {
      cause.parts.forEach((part, partIndex) => {
        const { entry, taxonomyMatch } = normalizePartType(part.partType, part.position);
        if (entry.pseudo) return;
        let needKey = needKeyFor(f.code, cause.id, entry.id, part.position);
        // Two unknown ("other") parts in one cause would collide.
        if (keys.has(needKey)) needKey = `${needKey}#${partIndex}`;
        keys.add(needKey);
        needs.push({
          needKey,
          findingCode: f.code,
          causeId: cause.id,
          causeTitle: cause.title,
          causeRank,
          likelihood: cause.likelihood,
          partIndex,
          partType: entry,
          taxonomyMatch,
          aiPartType: part.partType,
          position: part.position,
          qty: part.qty,
          preferOem: part.oemPreferred,
          notes: part.notes,
        });
      });
    });
  }
  return needs;
}

// §14.9: only high/medium causes, only the first 2 causes per finding, at most `max` needs.
export function defaultNeeds(needs: PartNeedRef[], max: number): PartNeedRef[] {
  return needs.filter((n) => n.likelihood !== "low" && n.causeRank < 2).slice(0, max);
}
