// @vitest-environment node
// Protects editing and deleting an appraisal (issue #25): a corrected odometer updates the saved scan and
// the red flags, a new base value refreshes the estimate, and a delete takes its share links and signed
// reports with it.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { POST as partsRoute } from "@/app/api/appraisals/[id]/parts/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { DELETE as deleteRoute, GET as getRoute, PATCH as patchRoute } from "@/app/api/appraisals/[id]/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { POST as shareRoute } from "@/app/api/appraisals/[id]/share/route";
import { GET as listRoute } from "@/app/api/appraisals/route";
import { GET as reportRoute } from "@/app/api/report/[token]/route";
import { GET as signedRoute } from "@/app/api/reports/[reportId]/route";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import { getAppraisal } from "@/lib/db/appraisals";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

// The car reports 180,890 km; the dealer mistyped 18,089.
async function mistypedAppraisal(extra: object = {}) {
  const created = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 18089, ...extra }), noParams);
  const { id } = await readBody<{ id: string }>(created);
  const scan = { ...heroScan, odometer: { pidKm: 180890, userKm: 18089 } };
  await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, scan), ctx({ id }));
  return id;
}
const patch = (id: string, body: unknown) => patchRoute(request("PATCH", `/api/appraisals/${id}`, body), ctx({ id }));
const flagIds = (id: string) => (getAppraisal(id)?.redFlags ?? []).map((f) => f.id);

describe("PATCH /api/appraisals/:id", () => {
  it("fixing a mistyped odometer updates the saved scan and clears the false mismatch flag", async () => {
    const id = await mistypedAppraisal();
    expect(flagIds(id)).toContain("RF-ODO-MISMATCH");

    const res = await patch(id, { userOdometerKm: 180890 });
    expect(res.status).toBe(200);
    const body = await readBody<{ userOdometerKm: number; scan: { odometer: { userKm: number } }; redFlags: Array<{ id: string }> }>(res);
    expect(body.userOdometerKm).toBe(180890);
    expect(body.scan.odometer.userKm).toBe(180890);
    expect(body.redFlags.map((f) => f.id)).not.toContain("RF-ODO-MISMATCH");
    expect(flagIds(id)).not.toContain("RF-ODO-MISMATCH");
    // The other flags are untouched.
    expect(flagIds(id)).toContain("RF-CLEARED-RECENT");
  });

  it("an odometer that really disagrees with the car raises the flag", async () => {
    const created = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890 }), noParams);
    const { id } = await readBody<{ id: string }>(created);
    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, { ...heroScan, odometer: { pidKm: 180890, userKm: 180890 } }), ctx({ id }));
    expect(flagIds(id)).not.toContain("RF-ODO-MISMATCH");
    await patch(id, { userOdometerKm: 90000 });
    expect(flagIds(id)).toContain("RF-ODO-MISMATCH");
  });

  it("edits the odometer before any scan, and the first name, which null clears", async () => {
    const created = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 1000, customerFirstName: "Priya" }), noParams);
    const { id } = await readBody<{ id: string }>(created);
    expect(await readBody(await patch(id, { userOdometerKm: 2000 }))).toMatchObject({ userOdometerKm: 2000, scan: null, customerFirstName: "Priya" });
    expect(await readBody(await patch(id, { customerFirstName: null }))).toMatchObject({ customerFirstName: null });
    expect(await readBody(await patch(id, { customerFirstName: "  Sam " }))).toMatchObject({ customerFirstName: "Sam" });
  });

  it("changing the base value refreshes a saved estimate", async () => {
    const id = await mistypedAppraisal({ baseValueCents: 900000 });
    await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id }));
    expect(getAppraisal(id)?.estimate?.tradeIn?.base).toBe(9000);

    await patch(id, { baseValueCents: 1200000 });
    expect(getAppraisal(id)?.estimate?.tradeIn?.base).toBe(12000);
    await patch(id, { baseValueCents: null });
    expect(getAppraisal(id)?.baseValueCents).toBeNull();
    // With no entered value, the trade-in falls back to an estimate that says so (issue #17).
    expect(getAppraisal(id)?.estimate?.tradeIn?.baseSource).toBe("estimated");
  });

  it("rejects an empty or invalid body, an unknown id, and a missing PIN", async () => {
    const id = await mistypedAppraisal();
    expect((await patch(id, {})).status).toBe(400);
    expect((await patch(id, { userOdometerKm: -5 })).status).toBe(400);
    expect((await patch(id, { userOdometerKm: "lots" })).status).toBe(400);
    expect((await patch("missing", { userOdometerKm: 5 })).status).toBe(404);
    expect(getAppraisal(id)?.userOdometerKm).toBe(18089);
    config.APP_PIN = "4321";
    expect((await patch(id, { userOdometerKm: 5 })).status).toBe(401);
  });
});

describe("DELETE /api/appraisals/:id", () => {
  it("removes the appraisal from the list and the API, with its share links and signed reports", async () => {
    const id = await mistypedAppraisal();
    const { token } = await readBody<{ token: string }>(await shareRoute(request("POST", `/api/appraisals/${id}/share`, {}), ctx({ id })));
    const issued = await readBody<{ reportId: string }>(await issueRoute(request("POST", `/api/appraisals/${id}/report`, {}), ctx({ id })));
    expect((await reportRoute(request("GET", `/api/report/${token}`), ctx({ token }))).status).toBe(200);

    const res = await deleteRoute(request("DELETE", `/api/appraisals/${id}`), ctx({ id }));
    expect(res.status).toBe(204);

    expect((await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id }))).status).toBe(404);
    const list = await readBody<{ appraisals: Array<{ id: string }> }>(await listRoute(request("GET", "/api/appraisals"), noParams));
    expect(list.appraisals.map((a) => a.id)).not.toContain(id);
    expect((await reportRoute(request("GET", `/api/report/${token}`), ctx({ token }))).status).toBeGreaterThanOrEqual(400);
    expect((await signedRoute(request("GET", `/api/reports/${issued.reportId}`), ctx({ reportId: issued.reportId }))).status).toBe(404);
  });

  it("404s for an unknown id and needs the PIN", async () => {
    expect((await deleteRoute(request("DELETE", "/api/appraisals/missing"), ctx({ id: "missing" }))).status).toBe(404);
    const id = await mistypedAppraisal();
    config.APP_PIN = "4321";
    expect((await deleteRoute(request("DELETE", `/api/appraisals/${id}`), ctx({ id }))).status).toBe(401);
    expect(getAppraisal(id)).not.toBeNull();
  });
});
