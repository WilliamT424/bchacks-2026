// Issues a signed scan report for an appraisal: build the payload, sign it, store it.
import "server-only";
import { createHash } from "node:crypto";
import packageJson from "../../../package.json";
import { config } from "../config";
import type { Appraisal } from "../db/appraisals";
import { newShareToken } from "../db/ids";
import { listPhotos } from "../db/photos";
import { getSignedReport, latestSignedReportId, saveSignedReport } from "../db/signedReports";
import { canonicalize } from "./canonical";
import { buildSignedPayload, type SignedReportPayload } from "./payload";
import { checkRawLog } from "./rawLogCheck";
import { signPayload } from "./sign";

// Frontend page a buyer lands on from the QR code.
export const VERIFY_PAGE_PATH = "/verify";

export type IssuedReport = { reportId: string; payload: SignedReportPayload; signature: string; kid: string };

export function issueSignedReport(appraisal: Appraisal, opts: { showOffer: boolean; now?: Date }): IssuedReport {
  // Report ids are public links, so they get a 128-bit random token like share links (§17.2).
  const reportId = newShareToken();
  const issuedAt = (opts.now ?? new Date()).toISOString();
  const payload = buildSignedPayload(appraisal, {
    reportId,
    issuedAt,
    appVersion: packageJson.version,
    units: config.UNITS,
    showOffer: opts.showOffer,
    rawLog: rawLogEvidence(appraisal),
    // Every condition photo stored for the appraisal right now, oldest first (issue #46).
    photos: listPhotos(appraisal.id).map((p) => ({ id: p.id, sha256: p.sha256, mediaType: p.mediaType, ...(p.label ? { label: p.label } : {}) })),
  });
  const { canonical, signature, kid } = signPayload(payload);
  saveSignedReport({ reportId, appraisalId: appraisal.id, canonical, signature, kid, createdAt: issuedAt });
  return { reportId, payload, signature, kid };
}

/** The newest signed report, if it still describes the appraisal: a re-scan or a corrected odometer or vehicle
 *  makes an earlier one out of date. */
export function currentSignedReport(appraisal: Appraisal): IssuedReport | null {
  const reportId = latestSignedReportId(appraisal.id);
  if (!reportId || !appraisal.scan) return null;
  const stored = getSignedReport(reportId);
  if (!stored) return null;
  const { payload, signature, kid } = stored;
  const same =
    payload.scannedAt === appraisal.scan.finishedAt &&
    payload.odometer.userKm === appraisal.userOdometerKm &&
    payload.vehicle?.year === appraisal.vehicle?.year &&
    payload.vehicle?.make === appraisal.vehicle?.make &&
    payload.vehicle?.model === appraisal.vehicle?.model;
  return same ? { reportId, payload, signature, kid } : null;
}

// Hash of the adapter log and the result of re-deriving the scan from it (issue #47). Left out without a log.
function rawLogEvidence(appraisal: Appraisal): { sha256: string; lines: number; check: "consistent" | "mismatch" } | undefined {
  const scan = appraisal.scan;
  if (!scan?.rawLog?.length) return undefined;
  const result = checkRawLog(scan);
  if (result.status === "no_log") return undefined;
  const sha256 = createHash("sha256").update(canonicalize(scan.rawLog)).digest("hex");
  return { sha256, lines: scan.rawLog.length, check: result.status };
}
