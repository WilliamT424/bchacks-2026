// @vitest-environment node
// Protects the one-tap demo reset (issue #40): demo appraisals go with their share links, real cars stay,
// one fresh demo appraisal is left, and the route needs the PIN because it deletes data.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute, GET as listRoute } from "@/app/api/appraisals/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { POST as shareRoute } from "@/app/api/appraisals/[id]/share/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { POST as resetRoute } from "@/app/api/demo/reset/route";
import { GET as reportRoute } from "@/app/api/report/[token]/route";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import { getAppraisal } from "@/lib/db/appraisals";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

type Summary = { id: string; scenarioId: string | null };
const list = async () => (await readBody<{ appraisals: Summary[] }>(await listRoute(request("GET", "/api/appraisals"), noParams))).appraisals;
const demo = async (scenarioId: string) =>
  (await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId }), noParams))).id;

// A real car: a scan without a scenarioId.
async function realCar() {
  const { id } = await readBody<{ id: string }>(await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890 }), noParams));
  const scan: Record<string, unknown> = { ...heroScan, transport: "webbluetooth" };
  delete scan.scenarioId;
  expect((await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, scan), ctx({ id }))).status).toBe(200);
  expect(getAppraisal(id)?.scenarioId).toBeNull();
  return id;
}

describe("POST /api/demo/reset", () => {
  it("leaves one fresh hero demo plus every real car", async () => {
    const real = await realCar();
    const blank = (await readBody<{ id: string }>(await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 5 }), noParams))).id;
    const oldHero = await demo("cleared-jetta");
    await demo("misfire-f150");
    await demo("failed-scan");
    const { token } = await readBody<{ token: string }>(await shareRoute(request("POST", `/api/appraisals/${oldHero}/share`, {}), ctx({ id: oldHero })));

    const res = await resetRoute(request("POST", "/api/demo/reset"), noParams);
    expect(res.status).toBe(200);
    const body = await readBody<{ demo: boolean; removed: number; id: string; status: string }>(res);
    expect(body).toMatchObject({ demo: true, removed: 3, status: "scanned" });

    const after = await list();
    expect(after.map((a) => a.id).sort()).toEqual([real, blank, body.id].sort());
    expect(getAppraisal(body.id)).toMatchObject({ scenarioId: "cleared-jetta", status: "scanned" });
    expect(getAppraisal(oldHero)).toBeNull();
    expect((await reportRoute(request("GET", `/api/report/${token}`), ctx({ token }))).status).toBeGreaterThanOrEqual(400);
  });

  it("takes another scenario, and rejects an unknown one without deleting anything", async () => {
    const before = await demo("cleared-jetta");
    expect((await resetRoute(request("POST", "/api/demo/reset", { scenarioId: "nope" }), noParams)).status).toBe(404);
    expect(getAppraisal(before)).not.toBeNull();

    const body = await readBody<{ id: string }>(await resetRoute(request("POST", "/api/demo/reset", { scenarioId: "clean-civic" }), noParams));
    expect(getAppraisal(body.id)?.scenarioId).toBe("clean-civic");
    expect(getAppraisal(before)).toBeNull();
  });

  it("needs the PIN when one is set", async () => {
    const before = await demo("cleared-jetta");
    config.APP_PIN = "4321";
    expect((await resetRoute(request("POST", "/api/demo/reset"), noParams)).status).toBe(401);
    expect(getAppraisal(before)).not.toBeNull();
    expect((await resetRoute(request("POST", "/api/demo/reset", undefined, { "x-app-pin": "4321" }), noParams)).status).toBe(200);
  });
});
