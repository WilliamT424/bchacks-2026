// AI_MODE=mock diagnoses, chosen by demo scenario id (PLAN.md §13.6). The hero fixture follows
// Appendix C.1; `npm run record:fixtures` can replace it with recorded model output later.
import "server-only";
import clearedJetta from "./diagnosis/cleared-jetta.json";

const DIAGNOSIS_FIXTURES: Record<string, unknown> = {
  "cleared-jetta": clearedJetta,
};

export function diagnosisFixtureFor(scenarioId: string | null | undefined): unknown | null {
  return scenarioId ? (DIAGNOSIS_FIXTURES[scenarioId] ?? null) : null;
}
