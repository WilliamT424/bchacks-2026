// The appraisal steps for the step bar (issue #36): which steps exist, where each one goes, and which are
// available yet. Pure, so it is easy to test. A step is available when its page has something to show:
// the same conditions the pages check before they show their "nothing here yet" state.

export type StepId = "scan" | "findings" | "repairs" | "estimate" | "order" | "share";

export type StepFacts = {
  scanned: boolean;
  // The scan found fault codes. A clean car shares straight from findings, with no repairs to price.
  hasCodes: boolean;
  diagnosed: boolean;
  estimated: boolean;
  ordered: boolean;
};

export type Step = { id: StepId; label: string; href: string; available: boolean };

export const STEP_LABELS: ReadonlyArray<readonly [StepId, string]> = [
  ["scan", "Scan"],
  ["findings", "Findings"],
  ["repairs", "Repairs"],
  ["estimate", "Estimate"],
  ["order", "Order"],
  ["share", "Share"],
];

export const NO_FACTS: StepFacts = { scanned: false, hasCodes: false, diagnosed: false, estimated: false, ordered: false };

// From GET /api/appraisals/:id.
export function factsFor(a: { scan: { dtcs: unknown[] } | null; diagnosis: unknown; estimate: unknown; order: unknown }): StepFacts {
  return {
    scanned: a.scan !== null,
    hasCodes: (a.scan?.dtcs.length ?? 0) > 0,
    diagnosed: a.diagnosis !== null,
    estimated: a.estimate !== null,
    ordered: a.order !== null,
  };
}

export function appraisalSteps(id: string, facts: StepFacts): Step[] {
  const base = `/appraisal/${id}`;
  // The customer report panel is on findings for a clean car, and on the estimate otherwise.
  const shareHref = facts.hasCodes ? `${base}/estimate#share` : `${base}/findings#share`;
  const available: Record<StepId, boolean> = {
    scan: true,
    findings: facts.scanned,
    repairs: facts.scanned,
    estimate: facts.estimated,
    order: facts.ordered,
    share: facts.scanned && (!facts.hasCodes || facts.estimated),
  };
  const href: Record<StepId, string> = {
    scan: `${base}/connect`,
    findings: `${base}/findings`,
    repairs: `${base}/diagnosis`,
    estimate: `${base}/estimate`,
    order: `${base}/order`,
    share: shareHref,
  };
  return STEP_LABELS.map(([stepId, label]) => ({ id: stepId, label, href: href[stepId], available: available[stepId] }));
}
