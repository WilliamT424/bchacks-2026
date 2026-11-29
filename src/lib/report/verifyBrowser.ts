// Client-side verification with WebCrypto (ECDSA P-256 / SHA-256, raw r||s signature), for the buyer's
// verify page. Works in old Android Chrome and iPhone Safari; needs a secure context (HTTPS).
// Fetch the key from GET /api/report-key and the report from GET /api/reports/:reportId.
import { base64urlToBytes, canonicalize } from "./canonical";
import { SignedReportPayloadSchema } from "./payload";
import { actionForStatus, VERIFY_MESSAGES, verifyStatus, type VerifyReason, type VerifyStatus } from "./status";

export type PublicJwk = { kty: "EC"; crv: "P-256"; x: string; y: string };

export async function verifyReportInBrowser(
  payload: unknown,
  signatureB64url: string,
  jwk: PublicJwk,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<boolean> {
  const key = await subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const signature = base64urlToBytes(signatureB64url);
  if (signature.length !== 64) return false;
  const data = new TextEncoder().encode(canonicalize(payload));
  return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, data);
}

// The same check as the server's (same order, same reasons), giving one of the verify statuses.
// `key` is the GET /api/report-key response.
export async function checkReportInBrowser(
  report: { payload: unknown; signature: string; kid: string },
  key: { kid: string; jwk: PublicJwk },
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<{ status: Exclude<VerifyStatus, "not_found">; reason: VerifyReason | null; message: string; action: string | null }> {
  const answer = (reason: VerifyReason | null) => {
    const status = verifyStatus(reason) as Exclude<VerifyStatus, "not_found">;
    return { status, reason, message: VERIFY_MESSAGES[reason ?? "verified"], action: actionForStatus(status) };
  };
  if (report.kid !== key.kid) return answer("unknown_key");
  let signature: Uint8Array;
  try {
    signature = base64urlToBytes(report.signature);
  } catch {
    return answer("malformed_signature");
  }
  if (signature.length !== 64) return answer("malformed_signature");
  if (!SignedReportPayloadSchema.safeParse(report.payload).success) return answer("invalid_payload");
  try {
    return answer((await verifyReportInBrowser(report.payload, report.signature, key.jwk, subtle)) ? null : "signature_mismatch");
  } catch {
    return answer("invalid_payload");
  }
}
