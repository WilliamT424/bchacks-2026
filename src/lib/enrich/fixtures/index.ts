// Mock-mode (NET_MODE=mock) data for the demo vehicles (PLAN.md §12.3). Every file is marked as a fixture,
// the VINs are synthetic and the recall campaign numbers are FIXTURE-nnnn.
import "server-only";
import cleanCivicRecalls from "./recalls/clean-civic.json";
import clearedJettaRecalls from "./recalls/cleared-jetta.json";
import leanCamryRecalls from "./recalls/lean-camry.json";
import misfireF150Recalls from "./recalls/misfire-f150.json";
import cleanCivicVpic from "./vpic/clean-civic.json";
import clearedJettaVpic from "./vpic/cleared-jetta.json";
import leanCamryVpic from "./vpic/lean-camry.json";
import misfireF150Vpic from "./vpic/misfire-f150.json";

type VpicFixture = { Results: Array<Record<string, string>> };
type RecallFixture = { make: string; model: string; modelYear: string; results: unknown[] };

const VPIC: VpicFixture[] = [clearedJettaVpic, misfireF150Vpic, leanCamryVpic, cleanCivicVpic];
const RECALLS: RecallFixture[] = [clearedJettaRecalls, misfireF150Recalls, leanCamryRecalls, cleanCivicRecalls];

export function recallKey(make: string, model: string, year: number | string): string {
  return `${make.trim().toLowerCase()}|${model.trim().toLowerCase()}|${String(year).trim()}`;
}

export function vpicFixtureFor(vin: string): VpicFixture | null {
  return VPIC.find((f) => f.Results[0]?.VIN === vin.toUpperCase()) ?? null;
}

export function recallFixtureFor(make: string, model: string, year: number): RecallFixture | null {
  const key = recallKey(make, model, year);
  return RECALLS.find((f) => recallKey(f.make, f.model, f.modelYear) === key) ?? null;
}
