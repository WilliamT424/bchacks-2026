// @vitest-environment node
// Protects POST /api/reports/:reportId/compare (issue #43): a demo handover re-scan lists what changed since
// the hero's signed report, a posted scan works too, and edited or unknown reports are not compared.

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { POST as compareRoute } from "@/app/api/reports/[reportId]/compare/route";
import { closeDb, getDb } from "@/lib/db/client";
import { signedReports } from "@/lib/db/schema";
import type { HandoverComparison } from "@/lib/report/compare";
import type { SignedReportPayload } from "@/lib/report/payload";
import { resetReportKeyForTests } from "@/lib/report/sign";
import { heroScan } from "../helpers/fixtures";
import { ctx, noParams, readBody, request } from "../helpers/api";

type Answer = { status: string; comparison: HandoverComparison | null };

beforeEach(() => closeDb());
afterEach(() => resetReportKeyForTests(undefined));

async function heroReport(): Promise<{ reportId: string; payload: SignedReportPayload }> {
  const { id } = await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta" }), noParams));
  return readBody(await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })));
}
const compare = (reportId: string, body: unknown) => compareRoute(request("POST", `/api/reports/${reportId}/compare`, body), ctx({ reportId }));

describe("POST /api/reports/:reportId/compare", () => {
  it("the demo handover scan shows the reset, the new code and the distance driven", async () => {
    const r = await heroReport();
    const res = await compare(r.reportId, { demo: true });
    expect(res.status).toBe(200);
    const body = await readBody<Answer>(res);
    expect(body.status).toBe("verified");
    expect(body.comparison).toMatchObject({ sameVin: true, newCodes: ["P0456"], goneCodes: [], clearedSince: true, odometerChangeKm: 240 });
  });

  it("compares a posted scan, and the same scan shows no change", async () => {
    const r = await heroReport();
    const body = await readBody<Answer>(await compare(r.reportId, { scan: heroScan }));
    expect(body.comparison).toMatchObject({ sameVin: true, newCodes: [], goneCodes: [], clearedSince: false });
  });

  it("doesn't compare an edited or unknown report, and validates the body", async () => {
    const r = await heroReport();
    const edited = JSON.stringify({ ...r.payload, odometer: { ...r.payload.odometer, userKm: 1 } });
    getDb().update(signedReports).set({ payloadJson: edited }).where(eq(signedReports.id, r.reportId)).run();
    expect(await readBody<Answer>(await compare(r.reportId, { demo: true }))).toMatchObject({ status: "modified", comparison: null });
    expect(await readBody<Answer>(await compare("nope", { demo: true }))).toMatchObject({ status: "not_found", comparison: null });
    expect((await compare(r.reportId, {})).status).toBe(400);
    expect((await compare(r.reportId, { scan: { nope: 1 } })).status).toBe(400);
  });
});
