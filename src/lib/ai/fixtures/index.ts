// AI_MODE=mock diagnoses, chosen by demo scenario id (PLAN.md §13.6). The hero fixture follows
// Appendix C.1; `npm run record:fixtures` can replace it with recorded model output later.
import "server-only";
import clearedJetta from "./diagnosis/cleared-jetta.json";
import clearedJettaMetric from "./diagnosis/cleared-jetta.metric.json";

// Per scenario: the imperial text, and a metric variant (distances in km) for UNITS=metric.
const DIAGNOSIS_FIXTURES: Record<string, { imperial: unknown; metric: unknown }> = {
  "cleared-jetta": { imperial: clearedJetta, metric: clearedJettaMetric },
};

export function diagnosisFixtureFor(scenarioId: string | null | undefined, units: "imperial" | "metric" = "imperial"): unknown | null {
  return scenarioId ? (DIAGNOSIS_FIXTURES[scenarioId]?.[units] ?? null) : null;
}
