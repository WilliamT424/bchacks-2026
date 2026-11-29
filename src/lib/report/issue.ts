// Issues a signed scan report for an appraisal: build the payload, sign it, store it.
import "server-only";
import packageJson from "../../../package.json";
import { config } from "../config";
import type { Appraisal } from "../db/appraisals";
import { newShareToken } from "../db/ids";
import { listPhotos } from "../db/photos";
import { saveSignedReport } from "../db/signedReports";
import { buildSignedPayload, type SignedReportPayload } from "./payload";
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
    // Every condition photo stored for the appraisal right now, oldest first (issue #46).
    photos: listPhotos(appraisal.id).map((p) => ({ id: p.id, sha256: p.sha256, mediaType: p.mediaType, ...(p.label ? { label: p.label } : {}) })),
  });
  const { canonical, signature, kid } = signPayload(payload);
  saveSignedReport({ reportId, appraisalId: appraisal.id, canonical, signature, kid, createdAt: issuedAt });
  return { reportId, payload, signature, kid };
}
