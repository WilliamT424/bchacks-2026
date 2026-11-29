// Loads every stored report of one car for its timeline, using only those whose signature checks out.
import "server-only";
import { signedReportIds } from "../db/signedReports";
import type { SignedReportPayload } from "./payload";
import { verifiedPayload } from "./repairData";
import { buildTimeline, type TimelineEntry } from "./timeline";

export type Timeline = {
  vin: string;
  demo: boolean;
  vehicle: SignedReportPayload["vehicle"];
  entries: TimelineEntry[];
};

/** Every verified report with the same VIN from the engine computer, demo and real cars kept apart. */
export function timelineFor(anchor: SignedReportPayload): Timeline | null {
  const vin = anchor.vinFromEcu;
  if (!vin) return null;
  const reports = signedReportIds().flatMap((id) => {
    const payload = verifiedPayload(id);
    return payload && payload.vinFromEcu === vin && payload.demo === anchor.demo ? [payload] : [];
  });
  return { vin, demo: anchor.demo, vehicle: anchor.vehicle, entries: buildTimeline(reports) };
}
