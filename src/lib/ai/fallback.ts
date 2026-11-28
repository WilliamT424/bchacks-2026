// Deterministic KB-only diagnosis (PLAN.md §13.3, §13.6): standard titles and common causes from
// kb/dtc.json, with no AI ranking. Used when AI is unavailable or in mock mode without a fixture.
import "server-only";
import { kbLookup } from "./kb";
import type { Cause, Diagnosis, DiagnosisRequest, Finding } from "./schemas";

const KIND_ORDER = { stored: 0, pending: 1, permanent: 2 } as const;

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function kbCauses(code: string): Cause[] {
  const kb = kbLookup(code);
  const names = kb ? kb.commonCauses : ["Needs a technician to diagnose"];
  const seen = new Set<string>();
  return names.slice(0, 5).map((name, i) => {
    let id = slug(name) || `cause-${i + 1}`;
    if (seen.has(id)) id = `${id}-${i + 1}`;
    seen.add(id);
    return {
      id,
      title: sentenceCase(name).slice(0, 80),
      // All "medium": the KB lists common causes but doesn't rank them for this vehicle.
      likelihood: "medium",
      why: "A common cause for this code. Standard description only, not ranked for this vehicle.",
      confirmBy: ["Confirm with a hands-on inspection and a scan tool before replacing parts."],
      repair: `Inspect, then repair or replace as needed: ${name}`.slice(0, 200),
      parts: [],
      laborHours: { low: 0, high: 0 },
    };
  });
}

export function kbFallbackDiagnosis(request: DiagnosisRequest): Diagnosis {
  const kinds = new Map<string, Set<Finding["kinds"][number]>>();
  for (const d of request.dtcs) kinds.set(d.code, (kinds.get(d.code) ?? new Set()).add(d.kind));

  const findings: Finding[] = [...kinds].map(([code, set]) => {
    const kb = kbLookup(code);
    const urgency = kb?.urgency ?? "monitor";
    return {
      code,
      kinds: [...set].sort((a, b) => KIND_ORDER[a] - KIND_ORDER[b]),
      title: (kb?.description ?? `Code ${code}`).slice(0, 100),
      plainEnglish: kb
        ? `The car's computer reported "${kb.description}". A technician should confirm the cause before any repair.`.slice(0, 500)
        : `The car's computer reported code ${code}. It isn't in our standard code list, so a technician should look it up for this vehicle.`,
      urgency,
      driveable: urgency === "safety" ? "yes-with-caution" : "yes",
      causes: kbCauses(code),
      relatedCodes: (kb?.relatedCodes ?? []).slice(0, 6),
    };
  });

  const codes = findings.map((f) => f.code).join(", ");
  return {
    summaryForDealer: findings.length
      ? `Standard code descriptions only, without AI ranking: ${codes}. Diagnose before pricing repairs.`
      : "No stored, pending or permanent fault codes.",
    summaryForCustomer: findings.length
      ? `The car's computer reported ${findings.length === 1 ? "one code" : `${findings.length} codes`}. Below are the standard descriptions and common causes. A technician should confirm the cause.`
      : "Good news: the car's computer didn't report any fault codes.",
    findings,
    generalNotes: [],
    disclaimer: "Based on read-only scan data. Confirm with a hands-on inspection before repairs.",
  };
}
