// GET /api/report-key → { kid, jwk, alg }: the public key for checking signed reports in the browser
// (WebCrypto: importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }), verify with SHA-256).
import { getReportKey, publicJwk } from "@/lib/report/sign";
import { handler, json } from "../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  const key = getReportKey();
  return json({ kid: key.kid, alg: "ES256", jwk: publicJwk(key) });
});
