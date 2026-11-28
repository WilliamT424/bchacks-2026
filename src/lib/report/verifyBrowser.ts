// Client-side verification with WebCrypto (ECDSA P-256 / SHA-256, raw r||s signature), for the buyer's
// verify page. Works in old Android Chrome and iPhone Safari; needs a secure context (HTTPS).
// Fetch the key from GET /api/report-key and the report from GET /api/reports/:reportId.
import { base64urlToBytes, canonicalize } from "./canonical";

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
