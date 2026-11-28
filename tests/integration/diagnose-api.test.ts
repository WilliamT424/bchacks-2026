// @vitest-environment node
// Protects POST /api/appraisals/:id/diagnose (PLAN.md §18): needs a scan, stores the result, re-scan clears it.

import { beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { getAppraisal } from "@/lib/db/appraisals";
import { closeDb } from "@/lib/db/client";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function newAppraisal(): Promise<string> {
  const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890, customerFirstName: "Priya" }), noParams);
  return (await readBody<{ id: string }>(res)).id;
}

describe("POST /api/appraisals/:id/diagnose", () => {
  it("refuses before a scan exists", async () => {
    const id = await newAppraisal();
    const res = await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    expect(res.status).toBe(409);
    expect((await readBody<{ error: { code: string } }>(res)).error.code).toBe("scan_required");
  });

  it("diagnoses the hero scan from the mock fixture and stores it", async () => {
    const id = await newAppraisal();
    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    const res = await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    expect(res.status).toBe(200);
    const body = await readBody<{ source: string; diagnosis: { findings: Array<{ code: string; causes: Array<{ title: string }> }> } }>(res);
    expect(body.source).toBe("fixture");
    expect(body.diagnosis.findings[0].code).toBe("P0420");
    expect(body.diagnosis.findings[0].causes[0].title).toMatch(/catalytic/i);

    const saved = getAppraisal(id);
    expect(saved?.status).toBe("diagnosed");
    expect(saved?.diagnosis?.source).toBe("fixture");

    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    expect(getAppraisal(id)?.diagnosis).toBeNull();
  });

  it("404s for an unknown appraisal", async () => {
    const res = await diagnoseRoute(request("POST", "/api/appraisals/missing/diagnose"), ctx({ id: "missing" }));
    expect(res.status).toBe(404);
  });
});
