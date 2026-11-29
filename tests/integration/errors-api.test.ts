// @vitest-environment node
// Protects the API error shape from the catalog: { error: { code, message, action } } with the catalog's
// HTTP status, a route-specific message where one is given, and the report-generation failure.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { GET as getRoute } from "@/app/api/appraisals/[id]/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { GET as reportRoute } from "@/app/api/reports/[reportId]/route";
import { closeDb } from "@/lib/db/client";
import { ERROR_CATALOG } from "@/lib/errors/catalog";
import { generateReportKey, resetReportKeyForTests } from "@/lib/report/sign";
import { ctx, noParams, readBody, request } from "../helpers/api";

type ErrorBody = { error: { code: string; message: string; action: string } };

beforeEach(() => closeDb());
afterEach(() => resetReportKeyForTests(undefined));

describe("error responses", () => {
  it("carry the code, a message and the catalog's action", async () => {
    const res = await getRoute(request("GET", "/api/appraisals/missing"), ctx({ id: "missing" }));
    expect(res.status).toBe(404);
    expect(await readBody(res)).toEqual({ error: { code: "not_found", message: "Appraisal not found.", action: ERROR_CATALOG.not_found.action } });

    const report = await reportRoute(request("GET", "/api/reports/nope"), ctx({ reportId: "nope" }));
    expect(report.status).toBe(404);
    expect(await readBody<ErrorBody>(report)).toEqual({ error: { code: "report_not_found", ...pick(ERROR_CATALOG.report_not_found) } });
  });

  it("a signing failure is report_generation_failed (500)", async () => {
    const { id } = await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta" }), noParams));
    const good = generateReportKey().key;
    // A public key can't sign, so issuing throws inside node:crypto.
    resetReportKeyForTests({ ...good, privateKey: good.publicKey });
    const res = await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }));
    expect(res.status).toBe(500);
    expect((await readBody<ErrorBody>(res)).error).toEqual({ code: "report_generation_failed", ...pick(ERROR_CATALOG.report_generation_failed) });
  });
});

function pick(e: { message: string; action: string }) {
  return { message: e.message, action: e.action };
}
