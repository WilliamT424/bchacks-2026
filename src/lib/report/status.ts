// The four answers a signed-report check can give, for the QR verify page and uploaded copies.
// Pure and isomorphic: the server routes and the browser check (verifyBrowser.ts) map reasons the same way.
//
//   verified          the signature matches the payload, made with this server's key
//   modified          the payload was changed after signing (signature_mismatch), or it no longer has the
//                     shape the server signs (invalid_payload): the server only ever signs valid payloads
//   not_found         no report with this id (verify by id only)
//   unable_to_verify  we can't run the check: signed with a key this server doesn't know (unknown_key, e.g.
//                     after a key rotation or from another server) or the signature itself is damaged or
//                     truncated (malformed_signature). Not proof of an edit, and not a pass either.

import { APP_NAME } from "../brand";
import { ERROR_CATALOG, type ErrorCode } from "../errors/catalog";

export const VERIFY_STATUSES = ["verified", "modified", "not_found", "unable_to_verify"] as const;
export type VerifyStatus = (typeof VERIFY_STATUSES)[number];

export type VerifyReason = "unknown_key" | "malformed_signature" | "invalid_payload" | "signature_mismatch";

export const REASON_STATUS: Record<VerifyReason, VerifyStatus> = {
  signature_mismatch: "modified",
  invalid_payload: "modified",
  unknown_key: "unable_to_verify",
  malformed_signature: "unable_to_verify",
};

// Each failed status has an entry in the error catalog with its general message and the next step.
export const STATUS_ERROR_CODE = { modified: "report_modified", not_found: "report_not_found", unable_to_verify: "report_unverifiable" } as const satisfies Record<
  Exclude<VerifyStatus, "verified">,
  ErrorCode
>;

export function actionForStatus(status: VerifyStatus): string | null {
  return status === "verified" ? null : ERROR_CATALOG[STATUS_ERROR_CODE[status]].action;
}

// Reason-level detail for the message line.
export const VERIFY_MESSAGES: Record<VerifyReason | "verified" | "not_found", string> = {
  verified: "This report matches its signature. It hasn't been changed since the server signed it.",
  not_found: ERROR_CATALOG.report_not_found.message,
  unknown_key: "This report was signed with a key this server doesn't know.",
  malformed_signature: "The signature isn't in the expected format.",
  invalid_payload: `The report data isn't a valid ${APP_NAME} report.`,
  signature_mismatch: "The report was changed after it was signed, or the signature doesn't belong to it.",
};

export function verifyStatus(reason: VerifyReason | null): VerifyStatus {
  return reason === null ? "verified" : REASON_STATUS[reason];
}
