// Signing and server-side verification of scan reports: ECDSA P-256 / SHA-256 with IEEE P1363 (raw r||s)
// signatures, so browsers can verify with WebCrypto. See docs/signed-report.md for what this proves.
import "server-only";
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config";
import { canonicalize } from "./canonical";
import { SignedReportPayloadSchema } from "./payload";
import { REASON_STATUS, VERIFY_MESSAGES, type VerifyReason, type VerifyStatus } from "./status";
import type { PublicJwk } from "./verifyBrowser";

export const DEV_KEY_FILE = "./data/report-signing-key.pem";

export type ReportKey = { privateKey: KeyObject; publicKey: KeyObject; kid: string };

// kid = first 16 hex chars of SHA-256 over the DER SubjectPublicKeyInfo.
export function kidFor(publicKey: KeyObject): string {
  return createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex").slice(0, 16);
}

export function keyFromPem(pem: string): ReportKey {
  // Env files often carry the PEM with literal "\n".
  const privateKey = createPrivateKey(pem.includes("\\n") ? pem.replace(/\\n/g, "\n") : pem);
  if (privateKey.asymmetricKeyType !== "ec" || privateKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") {
    throw new Error("REPORT_SIGNING_KEY must be an ECDSA P-256 private key (PKCS8 PEM)");
  }
  const publicKey = createPublicKey(privateKey);
  return { privateKey, publicKey, kid: kidFor(publicKey) };
}

export function generateReportKey(): { key: ReportKey; pem: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  return { key: { privateKey, publicKey, kid: kidFor(publicKey) }, pem };
}

const holder = globalThis as typeof globalThis & { __tradeInTruthReportKey?: ReportKey };

// REPORT_SIGNING_KEY if set; in tests an ephemeral key; otherwise a key generated once into ./data/.
export function getReportKey(): ReportKey {
  if (holder.__tradeInTruthReportKey) return holder.__tradeInTruthReportKey;
  let key: ReportKey;
  if (config.REPORT_SIGNING_KEY) {
    key = keyFromPem(config.REPORT_SIGNING_KEY);
  } else if (process.env.VITEST || process.env.NODE_ENV === "test") {
    key = generateReportKey().key;
  } else if (fs.existsSync(DEV_KEY_FILE)) {
    key = keyFromPem(fs.readFileSync(DEV_KEY_FILE, "utf8"));
  } else {
    const generated = generateReportKey();
    fs.mkdirSync(path.dirname(DEV_KEY_FILE), { recursive: true });
    fs.writeFileSync(DEV_KEY_FILE, generated.pem, { mode: 0o600, flag: "wx" });
    console.warn(`[report] REPORT_SIGNING_KEY is not set; generated a signing key in ${DEV_KEY_FILE}`);
    key = generated.key;
  }
  holder.__tradeInTruthReportKey = key;
  return key;
}

export function resetReportKeyForTests(key?: ReportKey): void {
  holder.__tradeInTruthReportKey = key;
}

export function publicJwk(key: ReportKey = getReportKey()): PublicJwk {
  const jwk = key.publicKey.export({ format: "jwk" });
  return { kty: "EC", crv: "P-256", x: String(jwk.x), y: String(jwk.y) };
}

export function signPayload(payload: unknown, key: ReportKey = getReportKey()): { canonical: string; signature: string; kid: string } {
  const canonical = canonicalize(payload);
  const signature = sign("sha256", Buffer.from(canonical, "utf8"), { key: key.privateKey, dsaEncoding: "ieee-p1363" });
  return { canonical, signature: signature.toString("base64url"), kid: key.kid };
}

export type { VerifyReason, VerifyStatus } from "./status";

type FailStatus = Exclude<VerifyStatus, "verified" | "not_found">;

// `status` is what the UI shows (see status.ts); `reason` says why a check didn't pass.
export type VerifyResult =
  | { valid: true; status: "verified"; reason: null; message: string }
  | { valid: false; status: FailStatus; reason: VerifyReason; message: string };

// Verifies the payload exactly as received (no parsing or stripping before canonicalization).
export function verifySignedReport(
  input: { payload: unknown; signature: string; kid: string },
  key: ReportKey = getReportKey(),
): VerifyResult {
  const fail = (reason: VerifyReason): VerifyResult => ({
    valid: false,
    status: REASON_STATUS[reason] as FailStatus,
    reason,
    message: VERIFY_MESSAGES[reason],
  });
  if (input.kid !== key.kid) return fail("unknown_key");
  const signature = Buffer.from(input.signature, "base64url");
  if (signature.length !== 64 || signature.toString("base64url") !== input.signature) return fail("malformed_signature");
  if (!SignedReportPayloadSchema.safeParse(input.payload).success) return fail("invalid_payload");
  let canonical: string;
  try {
    canonical = canonicalize(input.payload);
  } catch {
    return fail("invalid_payload");
  }
  const ok = verify("sha256", Buffer.from(canonical, "utf8"), { key: key.publicKey, dsaEncoding: "ieee-p1363" }, signature);
  return ok ? { valid: true, status: "verified", reason: null, message: VERIFY_MESSAGES.verified } : fail("signature_mismatch");
}
