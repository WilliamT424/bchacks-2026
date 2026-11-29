// @vitest-environment node
// Protects the public demo routes: the scenario list, each scenario's scan (or failure), one-call demo
// appraisals that run the real enrichment and rules and lead into the hero estimate, and signed report
// examples where the valid copy verifies and the edited copy fails, on the server and in WebCrypto.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { POST as partsRoute } from "@/app/api/appraisals/[id]/parts/route";
import { GET as getRoute } from "@/app/api/appraisals/[id]/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { POST as examplesRoute } from "@/app/api/demo/report-examples/route";
import { GET as listRoute } from "@/app/api/demo/scenarios/route";
import { GET as scanRoute } from "@/app/api/demo/scenarios/[id]/scan/route";
import { GET as keyRoute } from "@/app/api/report-key/route";
import { POST as verifyRoute } from "@/app/api/reports/verify/route";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import { getAppraisal } from "@/lib/db/appraisals";
import type { SignedReportPayload } from "@/lib/report/payload";
import { getReportKey } from "@/lib/report/sign";
import { verifyReportInBrowser, type PublicJwk } from "@/lib/report/verifyBrowser";
import { ScanResultSchema } from "@/lib/scan/types";
import { ctx, noParams, readBody, request } from "../helpers/api";

type Signed = { payload: SignedReportPayload; signature: string; kid: string };
type Examples = { demo: boolean; scenarioId: string; valid: Signed; tampered: Signed; change: { field: string; from: number; to: number } };

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

describe("GET /api/demo/scenarios", () => {
  it("lists the seven scenarios with their expected outcome, labelled as demo data", async () => {
    const res = await listRoute(request("GET", "/api/demo/scenarios"), noParams);
    expect(res.status).toBe(200);
    const body = await readBody<{ demo: boolean; notice: string; scenarios: Array<{ id: string; title: string; description: string; expected: { redFlags: string[] } }> }>(res);
    expect(body.demo).toBe(true);
    expect(body.notice).toMatch(/^Demo data/);
    expect(body.scenarios.map((s) => s.id)).toEqual(["cleared-jetta", "misfire-f150", "lean-camry", "clean-civic", "incomplete-scan", "failed-scan", "repaired-jetta"]);
    expect(body.scenarios[0]).toMatchObject({ title: "Recently cleared codes", expected: { outcome: "scan", confidence: "low" } });
    expect(body.scenarios[0]).not.toHaveProperty("scan");
  });
});

describe("GET /api/demo/scenarios/:id/scan", () => {
  it("returns a valid ScanResult stamped as finishing now", async () => {
    const before = Date.now();
    const body = await readBody<{ demo: boolean; scan: unknown; failure: unknown }>(await scanRoute(request("GET", "/api/demo/scenarios/clean-civic/scan"), ctx({ id: "clean-civic" })));
    const scan = ScanResultSchema.parse(body.scan);
    expect(body).toMatchObject({ demo: true, failure: null });
    expect(scan.scenarioId).toBe("clean-civic");
    expect(Date.parse(scan.finishedAt)).toBeGreaterThanOrEqual(before - 1000);
  });

  it("returns the browser's error for failed-scan, and 404 for an unknown id", async () => {
    const body = await readBody(await scanRoute(request("GET", "/api/demo/scenarios/failed-scan/scan"), ctx({ id: "failed-scan" })));
    expect(body).toMatchObject({ demo: true, scenarioId: "failed-scan", scan: null, failure: { step: "handshake", error: { code: "car_not_responding" } } });
    const missing = await scanRoute(request("GET", "/api/demo/scenarios/nope/scan"), ctx({ id: "nope" }));
    expect(missing.status).toBe(404);
    expect((await readBody<{ error: { code: string } }>(missing)).error.code).toBe("scenario_not_found");
  });
});

describe("POST /api/demo/appraisals", () => {
  it("creates the hero appraisal with its scan, flags and vehicle in one call, even with APP_PIN set", async () => {
    config.APP_PIN = "4321";
    const res = await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta", baseValueCents: 900000 }), noParams);
    expect(res.status).toBe(201);
    const { id, status, demo } = await readBody<{ id: string; status: string; demo: boolean }>(res);
    expect({ status, demo }).toEqual({ status: "scanned", demo: true });

    const a = getAppraisal(id)!;
    expect(a).toMatchObject({ status: "scanned", scenarioId: "cleared-jetta", userOdometerKm: 180890, vehicle: { make: "Volkswagen", model: "Jetta", source: "fixture" } });
    expect(a.redFlags?.map((f) => f.id)).toEqual(["RF-PERMANENT-ONLY", "RF-CLEARED-RECENT", "RF-MONITORS-INCOMPLETE", "RF-RECALLS"]);
    expect(a.scan?.odometer.userKm).toBe(a.userOdometerKm);
    // Dealer routes stay behind the PIN.
    expect((await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id }))).status).toBe(401);
  });

  it("leads into the hero estimate with the reserve: expected 1,135", async () => {
    const { id } = await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta" }), noParams));
    await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id }));
    expect(getAppraisal(id)?.estimate?.totals).toEqual({ low: 426.75, expected: 1135, high: 2143.75 });
  });

  it("with no value entered, estimates one from the vehicle and keeps it off shared reports (issue #17)", async () => {
    const { id } = await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta" }), noParams));
    await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id }));
    const t = getAppraisal(id)?.estimate?.tradeIn;
    expect(t?.baseSource).toBe("estimated");
    expect(t?.base).toBeGreaterThan(1000);
    expect(t?.baseRange!.low).toBeLessThan(t!.base);
    expect(t?.explanation[0]).toContain("rough estimate");
    // A value the dealer typed wins.
    const typed = await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta", baseValueCents: 900000 }), noParams));
    await diagnoseRoute(request("POST", `/api/appraisals/${typed.id}/diagnose`), ctx({ id: typed.id }));
    await partsRoute(request("POST", `/api/appraisals/${typed.id}/parts`), ctx({ id: typed.id }));
    expect(getAppraisal(typed.id)?.estimate?.tradeIn).toMatchObject({ base: 9000 });
    expect(getAppraisal(typed.id)?.estimate?.tradeIn?.baseSource).toBeUndefined();
  });

  it("an incomplete scan saves with no vehicle; unknown scenarios 404; bad bodies 400", async () => {
    const { id } = await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "incomplete-scan" }), noParams));
    expect(getAppraisal(id)).toMatchObject({ status: "scanned", vehicle: null, scan: { complete: false } });
    expect((await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "nope" }), noParams)).status).toBe(404);
    expect((await demoAppraisalRoute(request("POST", "/api/demo/appraisals", {}), noParams)).status).toBe(400);
  });
});

describe("POST /api/demo/report-examples", () => {
  it("valid verifies and the edited copy fails, with the current key, on the server and in WebCrypto", async () => {
    const res = await examplesRoute(request("POST", "/api/demo/report-examples"), noParams);
    expect(res.status).toBe(200);
    const body = await readBody<Examples>(res);
    expect(body).toMatchObject({ demo: true, scenarioId: "cleared-jetta", change: { field: "odometer.userKm", from: 180890, to: 140890 } });
    expect(body.valid.kid).toBe(getReportKey().kid);
    expect(body.valid.payload).toMatchObject({ demo: true, vinFromEcu: "3VWD17AJ9EM359623", dtcs: { permanent: ["P0420"] } });
    expect(body.valid.payload.redFlags.map((f) => f.id)).toContain("RF-CLEARED-RECENT");
    expect(body.tampered.payload.odometer.userKm).toBe(140890);
    expect(body.tampered.signature).toBe(body.valid.signature);

    const verify = async (s: Signed) => readBody<{ valid: boolean; reason: string | null }>(await verifyRoute(request("POST", "/api/reports/verify", s), noParams));
    expect(await verify(body.valid)).toMatchObject({ valid: true, reason: null });
    expect(await verify(body.tampered)).toMatchObject({ valid: false, reason: "signature_mismatch" });

    const { jwk } = await readBody<{ jwk: PublicJwk }>(await keyRoute(request("GET", "/api/report-key"), noParams));
    expect(await verifyReportInBrowser(body.valid.payload, body.valid.signature, jwk)).toBe(true);
    expect(await verifyReportInBrowser(body.tampered.payload, body.tampered.signature, jwk)).toBe(false);
  });

  it("takes a scenario; failed-scan has no report", async () => {
    const civic = await readBody<Examples>(await examplesRoute(request("POST", "/api/demo/report-examples", { scenarioId: "clean-civic" }), noParams));
    expect(civic.valid.payload).toMatchObject({ redFlags: [], odometer: { userKm: 93342, pidKm: 93342 } });
    const failed = await examplesRoute(request("POST", "/api/demo/report-examples", { scenarioId: "failed-scan" }), noParams);
    expect(failed.status).toBe(409);
  });
});
