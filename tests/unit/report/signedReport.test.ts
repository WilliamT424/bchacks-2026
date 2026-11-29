// @vitest-environment node
// Protects the tamper-evident scan report: canonical JSON, payload contents (no customer name, VIN from
// the ECU only, offer math only on request), ECDSA P-256 signing, and that any edit or wrong key fails,
// both on the server and with browser WebCrypto.

import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalize } from "@/lib/report/canonical";
import { buildSignedPayload, type SignedReportPayload } from "@/lib/report/payload";
import { generateReportKey, keyFromPem, publicJwk, signPayload, verifySignedReport } from "@/lib/report/sign";
import { verifyReportInBrowser } from "@/lib/report/verifyBrowser";
import { heroScan, makeAppraisal } from "../../helpers/fixtures";

const opts = { reportId: "r123", issuedAt: "2026-11-28T03:00:00.000Z", appVersion: "0.1.0", units: "metric" as const, showOffer: false };
const { key } = generateReportKey();
const payload = buildSignedPayload(makeAppraisal(), opts);
const signed = signPayload(payload, key);

function tamper(edit: (p: SignedReportPayload) => void): SignedReportPayload {
  const copy = structuredClone(payload);
  edit(copy);
  return copy;
}

describe("canonicalize", () => {
  it("is stable whatever the key order, with no whitespace", () => {
    const a = { b: 1, a: { d: [3, { z: true, y: null }], c: "x" } };
    const b = { a: { c: "x", d: [3, { y: null, z: true }] }, b: 1 };
    expect(canonicalize(a)).toBe(canonicalize(b));
    expect(canonicalize(a)).toBe('{"a":{"c":"x","d":[3,{"y":null,"z":true}]},"b":1}');
  });

  it("drops undefined members, keeps array order, rejects non-finite numbers", () => {
    expect(canonicalize({ a: undefined, b: [2, 1] })).toBe('{"b":[2,1]}');
    expect(() => canonicalize({ n: Number.NaN })).toThrow();
  });

  it("round-trips through JSON unchanged", () => {
    expect(canonicalize(JSON.parse(signed.canonical))).toBe(signed.canonical);
  });
});

describe("payload", () => {
  it("carries the scan facts and the ECU VIN", () => {
    expect(payload).toMatchObject({
      schemaVersion: 1,
      reportId: "r123",
      scannedAt: heroScan.finishedAt,
      demo: true,
      vinFromEcu: "3VWD17AJ9EM359623",
      vinEnteredByUser: null,
      odometer: { userKm: 180890, pidKm: null },
      mil: { on: false, dtcCount: 0 },
      dtcs: { stored: [], pending: [], permanent: ["P0420"] },
      resetEvidence: { distanceSinceClearedKm: 15, warmupsSinceCleared: 2, minutesSinceCleared: 25, distanceWithMilKm: 0 },
      scanComplete: true,
    });
    expect(payload.monitors).toMatchObject({ catalyst: "incomplete", evap: "incomplete", o2Heater: "complete" });
    expect(payload.redFlags[0]).toMatchObject({ id: "RF-PERMANENT-ONLY", evidence: [{ label: "Permanent code", value: "P0420" }] });
  });

  it("marks a vehicle the appraiser typed in", () => {
    const typed = { year: 2010, make: "Mazda", model: "3", engine: {}, source: "manual" as const };
    expect(buildSignedPayload(makeAppraisal({ vehicle: typed }), opts).vehicle).toEqual({ year: 2010, make: "Mazda", model: "3", typedByHand: true });
    expect(payload.vehicle).not.toHaveProperty("typedByHand");
  });

  it("never contains the customer name, and has offer math only when asked", () => {
    expect(JSON.stringify(payload)).not.toContain("Priya");
    expect(payload.offer).toBeUndefined();
    const estimate = { currency: "CAD", laborRate: 150, lines: [], totals: { low: 0, expected: 1135, high: 0 }, tradeIn: { base: 9000, suggested: 7865, deduction: 1135, explanation: ["x"] } };
    const withEstimate = makeAppraisal({ estimate });
    expect(buildSignedPayload(withEstimate, opts).offer).toBeUndefined();
    expect(buildSignedPayload(withEstimate, { ...opts, showOffer: true }).offer).toEqual({ currency: "CAD", base: 9000, suggested: 7865, deduction: 1135, explanation: ["x"] });
  });

  it("doesn't treat a typed VIN as the car's VIN", () => {
    const typed = makeAppraisal({ scan: { ...heroScan, vin: { value: "3VWD17AJ9EM359623", source: "manual", checkDigitValid: true } } });
    expect(buildSignedPayload(typed, opts)).toMatchObject({ vinFromEcu: null, vinEnteredByUser: "3VWD17AJ9EM359623" });
  });
});

describe("signing and verification", () => {
  it("a valid report verifies, and the kid is 16 hex chars", () => {
    expect(signed.kid).toMatch(/^[0-9a-f]{16}$/);
    expect(Buffer.from(signed.signature, "base64url")).toHaveLength(64);
    expect(verifySignedReport({ payload, signature: signed.signature, kid: signed.kid }, key)).toMatchObject({ valid: true, status: "verified", reason: null });
  });

  it.each([
    ["one odometer digit", (p: SignedReportPayload) => (p.odometer.userKm = 180891)],
    ["one DTC removed", (p: SignedReportPayload) => (p.dtcs.permanent = [])],
    ["the VIN", (p: SignedReportPayload) => (p.vinFromEcu = "3VWD17AJ9EM359624")],
    ["a red flag removed", (p: SignedReportPayload) => (p.redFlags = [])],
    ["reset distance", (p: SignedReportPayload) => (p.resetEvidence.distanceSinceClearedKm = 1500)],
  ])("changing %s fails", (_label, edit) => {
    const result = verifySignedReport({ payload: tamper(edit), signature: signed.signature, kid: signed.kid }, key);
    expect(result).toMatchObject({ valid: false, reason: "signature_mismatch" });
  });

  it("an added field fails", () => {
    const extra = { ...payload, note: "trust me" };
    expect(verifySignedReport({ payload: extra, signature: signed.signature, kid: signed.kid }, key).valid).toBe(false);
  });

  it("a wrong key fails", () => {
    const other = generateReportKey().key;
    expect(verifySignedReport({ payload, signature: signed.signature, kid: signed.kid }, other)).toMatchObject({ valid: false, reason: "unknown_key" });
    expect(verifySignedReport({ payload, signature: signed.signature, kid: other.kid }, other)).toMatchObject({ valid: false, reason: "signature_mismatch" });
  });

  it("a malformed signature fails", () => {
    expect(verifySignedReport({ payload, signature: "abc", kid: signed.kid }, key)).toMatchObject({ valid: false, reason: "malformed_signature" });
  });

  it("verifies in WebCrypto with the public JWK (what the browser does)", async () => {
    const jwk = publicJwk(key);
    expect(jwk).toEqual({ kty: "EC", crv: "P-256", x: expect.any(String), y: expect.any(String) });
    const wire = JSON.parse(JSON.stringify(payload));
    expect(await verifyReportInBrowser(wire, signed.signature, jwk)).toBe(true);
    expect(await verifyReportInBrowser(tamper((p) => (p.odometer.userKm = 1)), signed.signature, jwk)).toBe(false);
    expect(await verifyReportInBrowser(payload, signed.signature, publicJwk(generateReportKey().key))).toBe(false);
  });
});

describe("keys", () => {
  it("loads a PKCS8 PEM (also with escaped newlines) and keeps the kid", () => {
    const { key: k, pem } = generateReportKey();
    expect(keyFromPem(pem).kid).toBe(k.kid);
    expect(keyFromPem(pem.replace(/\n/g, "\\n")).kid).toBe(k.kid);
  });

  it("rejects keys that aren't P-256", () => {
    const p384 = generateKeyPairSync("ec", { namedCurve: "P-384" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect(() => keyFromPem(p384)).toThrow(/P-256/);
  });
});
