// @vitest-environment node
// Protects the signed report routes: issue (PIN-gated), fetch, public key, server verify, and a
// round trip that also verifies with browser WebCrypto.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { GET as keyRoute } from "@/app/api/report-key/route";
import { GET as getReportRoute } from "@/app/api/reports/[reportId]/route";
import { POST as verifyRoute } from "@/app/api/reports/verify/route";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import type { SignedReportPayload } from "@/lib/report/payload";
import { verifyReportInBrowser, type PublicJwk } from "@/lib/report/verifyBrowser";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

type Signed = { reportId: string; url: string; payload: SignedReportPayload; signature: string; kid: string };

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

async function scanned(): Promise<string> {
  const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890, customerFirstName: "Priya" }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
  return id;
}

describe("signed report routes", () => {
  it("round trip: issue → fetch → key → verify on the server and in WebCrypto", async () => {
    const id = await scanned();
    const issued = await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }));
    expect(issued.status).toBe(201);
    const report = await readBody<Signed>(issued);
    expect(report.url).toBe(`http://localhost:3000/verify/${report.reportId}`);
    expect(report.reportId).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(JSON.stringify(report.payload)).not.toContain("Priya");

    const fetched = await readBody<Omit<Signed, "reportId" | "url">>(await getReportRoute(request("GET", `/api/reports/${report.reportId}`), ctx({ reportId: report.reportId })));
    expect(fetched).toEqual({ payload: report.payload, signature: report.signature, kid: report.kid });

    const key = await readBody<{ kid: string; alg: string; jwk: PublicJwk }>(await keyRoute(request("GET", "/api/report-key"), noParams));
    expect(key.kid).toBe(report.kid);
    expect(key.alg).toBe("ES256");

    const ok = await verifyRoute(request("POST", "/api/reports/verify", fetched), noParams);
    expect(await readBody(ok)).toEqual({ valid: true, status: "verified", reason: null, message: expect.any(String), action: null });
    expect(await verifyReportInBrowser(fetched.payload, fetched.signature, key.jwk)).toBe(true);

    const edited = { ...fetched, payload: { ...fetched.payload, odometer: { ...fetched.payload.odometer, userKm: 80890 } } };
    const bad = await readBody<{ valid: boolean; reason: string }>(await verifyRoute(request("POST", "/api/reports/verify", edited), noParams));
    expect(bad).toMatchObject({ valid: false, status: "modified", reason: "signature_mismatch" });
    expect(await verifyReportInBrowser(edited.payload, edited.signature, key.jwk)).toBe(false);
  });

  it("carries the server's red flags, not ones from the client", async () => {
    const id = await scanned();
    const report = await readBody<Signed>(await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })));
    expect(report.payload.redFlags.map((f) => [f.id, f.severity])).toEqual([
      ["RF-PERMANENT-ONLY", "high"],
      ["RF-CLEARED-RECENT", "high"],
      ["RF-MONITORS-INCOMPLETE", "medium"],
      ["RF-RECALLS", "info"],
    ]);
    expect(report.payload.redFlags[1]).toMatchObject({ title: "Codes cleared 9 miles ago", evidence: expect.arrayContaining([{ label: "Distance since codes cleared", value: "15 km (9 mi)" }]) });
  });

  it("issuing is PIN-gated; reading, the key and verifying are public", async () => {
    const id = await scanned();
    config.APP_PIN = "4321";
    expect((await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }))).status).toBe(401);
    const issued = await issueRoute(request("POST", `/api/appraisals/${id}/report`, undefined, { "x-app-pin": "4321" }), ctx({ id }));
    const report = await readBody<Signed>(issued);
    expect((await getReportRoute(request("GET", `/api/reports/${report.reportId}`), ctx({ reportId: report.reportId }))).status).toBe(200);
    expect((await keyRoute(request("GET", "/api/report-key"), noParams)).status).toBe(200);
    const verified = await verifyRoute(request("POST", "/api/reports/verify", { payload: report.payload, signature: report.signature, kid: report.kid }), noParams);
    expect((await readBody<{ valid: boolean }>(verified)).valid).toBe(true);
  });

  it("needs a scan, 404s unknown reports, and validates the verify body", async () => {
    const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 1 }), noParams);
    const { id } = await readBody<{ id: string }>(res);
    expect((await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }))).status).toBe(409);
    expect((await getReportRoute(request("GET", "/api/reports/nope"), ctx({ reportId: "nope" }))).status).toBe(404);
    expect((await verifyRoute(request("POST", "/api/reports/verify", { payload: "x" }), noParams)).status).toBe(400);
  });
});
