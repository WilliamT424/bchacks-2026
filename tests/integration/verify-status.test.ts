// @vitest-environment node
// Protects the four verify states (src/lib/report/status.ts) for the QR page and uploaded copies:
// GET /api/reports/:reportId/verify, POST /api/reports/verify and the browser check all map the same
// reasons to verified | modified | not_found | unable_to_verify.

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { GET as keyRoute } from "@/app/api/report-key/route";
import { GET as verifyByIdRoute } from "@/app/api/reports/[reportId]/verify/route";
import { POST as verifyRoute } from "@/app/api/reports/verify/route";
import { closeDb, getDb } from "@/lib/db/client";
import { signedReports } from "@/lib/db/schema";
import type { SignedReportPayload } from "@/lib/report/payload";
import { generateReportKey, getReportKey, resetReportKeyForTests } from "@/lib/report/sign";
import { REASON_STATUS, VERIFY_STATUSES, verifyStatus } from "@/lib/report/status";
import { checkReportInBrowser, type PublicJwk } from "@/lib/report/verifyBrowser";
import { ctx, noParams, readBody, request } from "../helpers/api";

type Signed = { reportId: string; payload: SignedReportPayload; signature: string; kid: string };
type VerifyAnswer = { status: string; reason: string | null; message: string; questions?: Array<{ id: string; text: string }> | null; report?: { payload: SignedReportPayload; signature: string; kid: string } };

beforeEach(() => closeDb());
afterEach(() => resetReportKeyForTests(undefined));

async function issued(): Promise<Signed> {
  const { id } = await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta" }), noParams));
  return readBody<Signed>(await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })));
}

const byId = async (reportId: string) => readBody<VerifyAnswer>(await verifyByIdRoute(request("GET", `/api/reports/${reportId}/verify`), ctx({ reportId })));
const editRow = (reportId: string, set: Partial<typeof signedReports.$inferInsert>) => getDb().update(signedReports).set(set).where(eq(signedReports.id, reportId)).run();

describe("status mapping", () => {
  it("has exactly four statuses and maps every reason", () => {
    expect([...VERIFY_STATUSES]).toEqual(["verified", "modified", "not_found", "unable_to_verify"]);
    expect(REASON_STATUS).toEqual({
      signature_mismatch: "modified",
      invalid_payload: "modified",
      unknown_key: "unable_to_verify",
      malformed_signature: "unable_to_verify",
    });
    expect(verifyStatus(null)).toBe("verified");
  });
});

describe("GET /api/reports/:reportId/verify", () => {
  it("verified, with the report", async () => {
    const r = await issued();
    const answer = await byId(r.reportId);
    expect(answer).toMatchObject({ status: "verified", reason: null, report: { payload: r.payload, signature: r.signature, kid: r.kid } });
    expect(answer.message).toMatch(/hasn't been changed/);
    // What to ask the seller (issue #54), only for a verified report.
    expect(answer.questions?.map((q) => q.id)).toEqual(expect.arrayContaining(["cleared-recent", "code-P0420"]));
  });

  it("gives no seller questions for a report that was changed", async () => {
    const r = await issued();
    editRow(r.reportId, { payloadJson: JSON.stringify({ ...r.payload, odometer: { ...r.payload.odometer, userKm: 1 } }) });
    const answer = await byId(r.reportId);
    expect(answer.status).toBe("modified");
    expect(answer.questions).toBeNull();
  });

  it("not_found for an unknown or absurd id (still 200)", async () => {
    const res = await verifyByIdRoute(request("GET", "/api/reports/nope/verify"), ctx({ reportId: "nope" }));
    expect(res.status).toBe(200);
    expect(await readBody(res)).toEqual({ status: "not_found", reason: "not_found", message: expect.any(String), action: expect.any(String) });
    expect((await byId("x".repeat(500))).status).toBe("not_found");
  });

  it("modified when the stored payload was edited, or no longer parses as a report", async () => {
    const r = await issued();
    const edited = { ...r.payload, odometer: { ...r.payload.odometer, userKm: 100 } };
    editRow(r.reportId, { payloadJson: JSON.stringify(edited) });
    expect(await byId(r.reportId)).toMatchObject({ status: "modified", reason: "signature_mismatch" });

    editRow(r.reportId, { payloadJson: JSON.stringify({ ...r.payload, note: "added" }) });
    expect(await byId(r.reportId)).toMatchObject({ status: "modified", reason: "invalid_payload" });

    editRow(r.reportId, { payloadJson: "{not json" });
    expect(await byId(r.reportId)).toMatchObject({ status: "modified", reason: "invalid_payload" });
  });

  it("unable_to_verify after a key rotation or with a damaged signature", async () => {
    const r = await issued();
    editRow(r.reportId, { signatureB64url: "abc" });
    expect(await byId(r.reportId)).toMatchObject({ status: "unable_to_verify", reason: "malformed_signature" });

    const r2 = await issued();
    resetReportKeyForTests(generateReportKey().key);
    expect(await byId(r2.reportId)).toMatchObject({ status: "unable_to_verify", reason: "unknown_key" });
  });
});

describe("POST /api/reports/verify and the browser check agree", () => {
  it("verified, modified and unable_to_verify", async () => {
    const r = await issued();
    const key = await readBody<{ kid: string; jwk: PublicJwk }>(await keyRoute(request("GET", "/api/report-key"), noParams));
    const copies = {
      verified: { payload: r.payload, signature: r.signature, kid: r.kid },
      signature_mismatch: { payload: { ...r.payload, vinFromEcu: "3VWD17AJ9EM359624" }, signature: r.signature, kid: r.kid },
      invalid_payload: { payload: { ...r.payload, extra: true }, signature: r.signature, kid: r.kid },
      malformed_signature: { payload: r.payload, signature: "abc", kid: r.kid },
      unknown_key: { payload: r.payload, signature: r.signature, kid: "0000000000000000" },
    };
    const expected = {
      verified: "verified",
      signature_mismatch: "modified",
      invalid_payload: "modified",
      malformed_signature: "unable_to_verify",
      unknown_key: "unable_to_verify",
    } as const;
    expect(key.kid).toBe(getReportKey().kid);
    for (const [name, copy] of Object.entries(copies) as Array<[keyof typeof copies, (typeof copies)[keyof typeof copies]]>) {
      const server = await readBody<{ valid: boolean; status: string; reason: string | null }>(await verifyRoute(request("POST", "/api/reports/verify", copy), noParams));
      const browser = await checkReportInBrowser(copy, key);
      expect(server.status, name).toBe(expected[name]);
      expect(server.valid, name).toBe(name === "verified");
      expect({ status: browser.status, reason: browser.reason }, name).toEqual({ status: server.status, reason: server.reason });
    }
  });
});
