// @vitest-environment node
// Protects the enrichment routes (PLAN.md §12, §18): PUT scan enriches, /api/vin, /api/recalls, manual vehicle.

import { beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { PUT as vehicleRoute } from "@/app/api/appraisals/[id]/vehicle/route";
import { POST as recallsRoute } from "@/app/api/recalls/route";
import { POST as vinRoute } from "@/app/api/vin/route";
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { closeDb } from "@/lib/db/client";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function newAppraisal(): Promise<string> {
  const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890 }), noParams);
  return (await readBody<{ id: string }>(res)).id;
}

describe("PUT /api/appraisals/:id/scan enrichment", () => {
  it("decodes the hero VIN and attaches fixture recalls", async () => {
    const id = await newAppraisal();
    const res = await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    const body = await readBody<{ vehicle: { make: string; model: string; year: number }; recalls: Array<{ campaignNumber: string }>; notices: string[] }>(res);
    expect(body.vehicle).toMatchObject({ year: 2014, make: "Volkswagen", model: "Jetta" });
    expect(body.recalls.map((r) => r.campaignNumber)).toEqual(["FIXTURE-0001"]);
    expect(body.notices).toEqual([]);
    expect(getAppraisal(id)?.recalls).toHaveLength(1);
  });
});

describe("recalls that were never checked", () => {
  it("are stored as null, not as an empty list", async () => {
    const id = await newAppraisal();
    const noVinScan = { ...heroScan, vin: { value: null, source: null, checkDigitValid: null } };
    const res = await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, noVinScan), ctx({ id }));
    expect((await readBody<{ recalls: unknown }>(res)).recalls).toBeNull();
    expect(getAppraisal(id)?.recalls).toBeNull();
  });
});

describe("POST /api/vin", () => {
  it("returns the vehicle for a demo VIN (lowercase accepted)", async () => {
    const res = await vinRoute(request("POST", "/api/vin", { vin: "3vwd17aj9em359623" }), noParams);
    expect(res.status).toBe(200);
    expect(await readBody(res)).toMatchObject({ make: "Volkswagen", model: "Jetta", source: "fixture" });
  });

  it("rejects malformed VINs and 404s unknown ones", async () => {
    expect((await vinRoute(request("POST", "/api/vin", { vin: "IOQ" }), noParams)).status).toBe(400);
    const unknown = await vinRoute(request("POST", "/api/vin", { vin: "1HGCM82633A004352" }), noParams);
    expect(unknown.status).toBe(404);
    expect((await readBody<{ error: { code: string } }>(unknown)).error.code).toBe("vin_not_decoded");
  });
});

describe("POST /api/recalls", () => {
  it("returns recalls with the official VIN lookup link", async () => {
    const res = await recallsRoute(request("POST", "/api/recalls", { make: "Volkswagen", model: "Jetta", year: 2014 }), noParams);
    const body = await readBody<{ recalls: unknown[]; lookupUrl: string }>(res);
    expect(body.recalls).toHaveLength(1);
    expect(body.lookupUrl).toBe("https://www.nhtsa.gov/recalls");
  });
});

describe("PUT /api/appraisals/:id/vehicle", () => {
  it("stores a hand-entered vehicle that later scans keep", async () => {
    const id = await newAppraisal();
    const manual = { year: 2014, make: "Volkswagen", model: "Jetta", engine: { displacementL: 1.8 } };
    const res = await vehicleRoute(request("PUT", `/api/appraisals/${id}/vehicle`, manual), ctx({ id }));
    expect(res.status).toBe(200);
    expect((await readBody<{ vehicle: { source: string } }>(res)).vehicle.source).toBe("manual");

    const noVinScan = { ...heroScan, vin: { value: null, source: null, checkDigitValid: null } };
    const scanRes = await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, noVinScan), ctx({ id }));
    const body = await readBody<{ vehicle: { source: string }; notices: string[] }>(scanRes);
    expect(body.vehicle.source).toBe("manual");
    expect(body.notices).toEqual([]);
  });

  it("says recalls were not checked when mock mode has no data for the vehicle, and drops stale results", async () => {
    const id = await newAppraisal();
    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    const tradeIn = { base: 9000, suggested: 7865, deduction: 1135, explanation: ["x"] };
    updateAppraisal(id, { estimate: { currency: "CAD", laborRate: 150, lines: [], totals: { low: 0, expected: 1135, high: 0 }, tradeIn } });
    expect(getAppraisal(id)?.estimate).not.toBeNull();
    const other = { year: 2010, make: "Mazda", model: "3", engine: {} };
    const res = await vehicleRoute(request("PUT", `/api/appraisals/${id}/vehicle`, other), ctx({ id }));
    expect((await readBody<{ recalls: unknown }>(res)).recalls).toBeNull();
    expect(getAppraisal(id)?.estimate).toBeNull();
  });

  it("validates the vehicle", async () => {
    const id = await newAppraisal();
    const res = await vehicleRoute(request("PUT", `/api/appraisals/${id}/vehicle`, { year: 1900, make: "", model: "x", engine: {} }), ctx({ id }));
    expect(res.status).toBe(400);
  });
});
