// Cause selection on the estimate screen. Pure.
import type { Diagnosis } from "@/lib/ai/schemas";
import { causeKey } from "@/lib/estimate/estimate";
import { listNeeds } from "@/lib/parts/needs";
import type { PartsResult } from "@/lib/parts/types";

// Ticks or unticks a cause. A finding always keeps one: the estimate would otherwise fall back to the
// top cause while the parts order left it out.
export function toggleCause(selected: string[], findingCode: string, causeId: string): string[] {
  const key = causeKey(findingCode, causeId);
  if (!selected.includes(key)) return [...selected, key];
  const sameFinding = selected.filter((k) => k.startsWith(`${findingCode}:`));
  return sameFinding.length > 1 ? selected.filter((k) => k !== key) : selected;
}

// Parts of the selected causes that were never looked up (the first lookup skips unlikely causes).
export function missingNeedKeys(diagnosis: Diagnosis, selected: string[], parts: PartsResult[]): string[] {
  const found = new Set(parts.map((p) => p.needKey));
  return listNeeds(diagnosis)
    .filter((n) => selected.includes(causeKey(n.findingCode, n.causeId)) && !found.has(n.needKey))
    .map((n) => n.needKey)
    .slice(0, 50);
}
