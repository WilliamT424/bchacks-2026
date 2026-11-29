// Loads stored reports for the repair comparison, using only those whose signature checks out.
import "server-only";
import { appraisalReportIds, getSignedReportRaw, signedReportIds } from "../db/signedReports";
import { SignedReportPayloadSchema, type SignedReportPayload } from "./payload";
import { repairRefusal } from "./repairProof";
import { verifySignedReport } from "./sign";

export function verifiedPayload(reportId: string): SignedReportPayload | null {
  const row = reportId.length <= 64 ? getSignedReportRaw(reportId) : null;
  if (!row || verifySignedReport({ payload: row.payload, signature: row.signature, kid: row.kid }).status !== "verified") return null;
  const parsed = SignedReportPayloadSchema.safeParse(row.payload);
  return parsed.success ? parsed.data : null;
}

export type EarlierReport = { reportId: string; scannedAt: string; codeCount: number };

/** Earlier verified reports of the same car, newest first, one per scan. */
export function earlierReports(current: SignedReportPayload, limit = 3): EarlierReport[] {
  const byScan = new Map<string, EarlierReport>();
  // Newest signature first, so a scan signed twice keeps its latest report.
  for (const reportId of signedReportIds()) {
    const payload = verifiedPayload(reportId);
    if (!payload || repairRefusal(payload, current) || byScan.has(payload.scannedAt)) continue;
    const { stored, pending, permanent } = payload.dtcs;
    byScan.set(payload.scannedAt, { reportId, scannedAt: payload.scannedAt, codeCount: new Set([...stored, ...pending, ...permanent]).size });
  }
  return [...byScan.values()].sort((a, b) => b.scannedAt.localeCompare(a.scannedAt)).slice(0, limit);
}

/** The newest verified report signed for this appraisal from a scan before the current one, to compare a
 *  handover re-scan with (issue #43). Null when the appraisal was only ever signed on this scan, or not at all. */
export function reportBeforeScan(appraisalId: string, scannedAt: string): { reportId: string; scannedAt: string } | null {
  for (const reportId of appraisalReportIds(appraisalId)) {
    const payload = verifiedPayload(reportId);
    if (payload && payload.scannedAt < scannedAt) return { reportId, scannedAt: payload.scannedAt };
  }
  return null;
}
