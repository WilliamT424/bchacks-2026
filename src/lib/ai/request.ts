// Builds the diagnosis request from an appraisal (PLAN.md §13.1). Only vehicle data goes in:
// never the customer's name, the VIN or any id (PLAN.md §5.4).
import "server-only";
import { config } from "../config";
import type { Appraisal } from "../db/appraisals";
import { kbLookup } from "./kb";
import type { DiagnosisRequest } from "./schemas";

// The vehicle as the AI may see it. Explicit fields (not a spread) so nothing unexpected can ride along
// to the AI provider. Shared by every AI task.
export function vehicleForAi(appraisal: Appraisal): DiagnosisRequest["vehicle"] {
  const v = appraisal.vehicle;
  if (!v) return null;
  return {
    year: v.year,
    make: v.make,
    model: v.model,
    trim: v.trim,
    engine: v.engine,
    fuel: v.fuel,
    drive: v.drive,
    body: v.body,
    electrification: v.electrification,
  };
}

export function buildDiagnosisRequest(appraisal: Appraisal): DiagnosisRequest {
  const scan = appraisal.scan;
  if (!scan) throw new Error("buildDiagnosisRequest needs a scan");
  const vehicle = vehicleForAi(appraisal);

  const seen = new Set<string>();
  const dtcs: DiagnosisRequest["dtcs"] = [];
  for (const d of scan.dtcs) {
    const key = `${d.code}:${d.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dtcs.push({ code: d.code, kind: d.kind, kb: kbLookup(d.code) });
  }

  return {
    vehicle,
    odometerKm: appraisal.userOdometerKm,
    dtcs,
    freezeFrame: scan.freezeFrame,
    monitors: scan.monitors,
    sinceCleared: scan.sinceCleared,
    live: scan.live,
    redFlags: (appraisal.redFlags ?? []).map((r) => ({ id: r.id, severity: r.severity, title: r.title })),
    region: appraisal.region,
    units: config.UNITS,
  };
}

// The user message: one compact JSON block (§13.5).
export function diagnosisUserMessage(request: DiagnosisRequest): string {
  const missing = [...new Set(request.dtcs.filter((d) => !d.kb).map((d) => d.code))];
  const lines = [
    "Read-only OBD-II scan data for one vehicle, as JSON. Each trouble code includes its knowledge-base entry when we have one.",
    missing.length
      ? `These codes have no knowledge-base entry; describe them carefully and lower your confidence: ${missing.join(", ")}.`
      : "",
    "```json",
    JSON.stringify(request),
    "```",
    request.units === "metric"
      ? "Write distances in kilometres (km). All distances in the data are in km."
      : "Write distances in miles (1 mile = 1.609 km). All distances in the data are in km.",
    "Call the submit_diagnosis tool with your answer.",
  ];
  return lines.filter(Boolean).join("\n");
}
