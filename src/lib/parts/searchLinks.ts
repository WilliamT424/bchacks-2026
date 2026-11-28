// Deterministic fallback search links (PLAN.md §14.8). They are searches, never presented as listings.
import type { TaxonomyEntry, VehicleForParts } from "./types";

export function searchLinksFor(
  vehicle: VehicleForParts | null,
  partType: TaxonomyEntry,
  position?: string,
): Array<{ label: string; url: string }> {
  const engine = vehicle?.engine.displacementL ? `${vehicle.engine.displacementL}L` : "";
  const query = [vehicle?.year, vehicle?.make, vehicle?.model, engine, partType.searchKeywords[0] ?? partType.name, position]
    .filter((p) => p !== undefined && p !== null && p !== "")
    .join(" ");
  return [{ label: "Search the web for this part", url: `https://www.google.com/search?q=${encodeURIComponent(query)}` }];
}
