// @vitest-environment node
// Protects the door-jamb VIN through the API (issue #42): saved and compared, shown on GET, kept across a
// re-scan, put in the signed report as an optional field, and reports without it still verify.

import { beforeEach, describe, expect, it } from "vitest";
import { DELETE as deleteRoute, PUT as putRoute } from "@/app/api/appraisals/[id]/body-vin/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { GET as getRoute } from "@/app/api/appraisals/[id]/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { GET as verifyByIdRoute } from "@/app/api/reports/[reportId]/verify/route";
import { closeDb } from "@/lib/db/client";
import { getAppraisal } from "@/lib/db/appraisals";
import type { SignedReportPayload } from "@/lib/report/payload";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

const HERO_VIN = "3VWD17AJ9EM359623";
const hero = async () =>
  (await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta" }), noParams))).id;
const put = (id: string, body: unknown) => putRoute(request("PUT", `/api/appraisals/${id}/body-vin`, body), ctx({ id }));
const issue = async (id: string) =>
  readBody<{ reportId: string; payload: SignedReportPayload }>(await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })));
const verify = async (reportId: string) =>
  readBody<{ status: string }>(await verifyByIdRoute(request("GET", `/api/reports/${reportId}/verify`), ctx({ reportId })));

describe("door-jamb VIN", () => {
  it("a matching barcode shows a match and goes into the signed report", async () => {
    const id = await hero();
    const res = await put(id, { vin: `I${HERO_VIN}`, source: "barcode" });
    expect(res.status).toBe(200);
    expect(await readBody(res)).toMatchObject({ bodyVin: { value: HERO_VIN, source: "barcode" }, check: { status: "match" } });

    const got = await readBody<{ bodyVinCheck: { status: string } }>(await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id })));
    expect(got.bodyVinCheck.status).toBe("match");

    const r = await issue(id);
    expect(r.payload.bodyVin).toEqual({ value: HERO_VIN, source: "barcode", matchesEcu: true });
    expect((await verify(r.reportId)).status).toBe("verified");
  });

  it("a different typed VIN shows a mismatch and is signed as not matching", async () => {
    const id = await hero();
    expect(await readBody(await put(id, { vin: "1HGCM82633A004352", source: "typed" }))).toMatchObject({ check: { status: "mismatch" } });
    const r = await issue(id);
    expect(r.payload.bodyVin).toMatchObject({ matchesEcu: false });
    expect((await verify(r.reportId)).status).toBe("verified");
  });

  it("without a door VIN the report has no bodyVin field and still verifies", async () => {
    const id = await hero();
    const got = await readBody<{ bodyVinCheck: unknown }>(await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id })));
    expect(got.bodyVinCheck).toBeNull();
    const r = await issue(id);
    expect("bodyVin" in r.payload).toBe(false);
    expect((await verify(r.reportId)).status).toBe("verified");
  });

  it("is kept across a re-scan, can be removed, and is validated", async () => {
    const id = await hero();
    await put(id, { vin: HERO_VIN, source: "typed" });
    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    expect(getAppraisal(id)?.bodyVin?.value).toBe(HERO_VIN);

    expect((await deleteRoute(request("DELETE", `/api/appraisals/${id}/body-vin`), ctx({ id }))).status).toBe(204);
    expect(getAppraisal(id)?.bodyVin).toBeNull();

    expect((await put(id, { vin: "TOO-SHORT", source: "typed" })).status).toBe(400);
    expect((await put(id, { vin: HERO_VIN, source: "photo" })).status).toBe(400);
    expect((await put("missing", { vin: HERO_VIN, source: "typed" })).status).toBe(404);
  });
});
