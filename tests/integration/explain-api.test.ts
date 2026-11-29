// @vitest-environment node
// Protects the public explanation routes: GET /api/reports/:reportId/explain (verify page) and
// GET /api/report/:token/explain (customer report), plus POST /api/appraisals/:id/drive/narrate.
// Mock mode: the standard text, never an AI error.

import { beforeEach, describe, expect, it } from "vitest";
import { POST as narrateRoute } from "@/app/api/appraisals/[id]/drive/narrate/route";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { POST as shareRoute } from "@/app/api/appraisals/[id]/share/route";
import { GET as customerExplainRoute } from "@/app/api/report/[token]/explain/route";
import { GET as reportExplainRoute } from "@/app/api/reports/[reportId]/explain/route";
import { DELETE as revokeRoute } from "@/app/api/share/[token]/route";
import { EXPLAIN_LABELS } from "@/lib/ai/explainReport";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

type Explained = { source: string; label: string; explanation: { summary: string; points: string[]; askTheSeller: string[] } };

beforeEach(() => closeDb());

async function appraisal(scan = true): Promise<string> {
  const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890, customerFirstName: "Priya" }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  if (scan) await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
  return id;
}

describe("GET /api/reports/:reportId/explain", () => {
  it("explains a stored signed report", async () => {
    const id = await appraisal();
    const { reportId } = await readBody<{ reportId: string }>(await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })));
    const res = await reportExplainRoute(request("GET", `/api/reports/${reportId}/explain`), ctx({ reportId }));
    expect(res.status).toBe(200);
    const body = await readBody<Explained>(res);
    expect(body.source).toBe("template");
    expect(body.label).toBe(EXPLAIN_LABELS.template);
    expect(body.explanation.points.join(" ")).toMatch(/still remembers a problem/);
  });

  it("404s for an unknown report", async () => {
    const res = await reportExplainRoute(request("GET", "/api/reports/nope/explain"), ctx({ reportId: "nope" }));
    expect(res.status).toBe(404);
    expect((await readBody<{ error: { code: string } }>(res)).error.code).toBe("report_not_found");
  });
});

describe("GET /api/report/:token/explain", () => {
  it("explains the customer report, and stops working once revoked", async () => {
    const id = await appraisal();
    const { token } = await readBody<{ token: string }>(await shareRoute(request("POST", `/api/appraisals/${id}/share`, {}), ctx({ id })));
    const res = await customerExplainRoute(request("GET", `/api/report/${token}/explain`), ctx({ token }));
    expect(res.status).toBe(200);
    const body = await readBody<Explained>(res);
    expect(body.explanation.summary.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toContain("Priya");

    await revokeRoute(request("DELETE", `/api/share/${token}`), ctx({ token }));
    expect((await customerExplainRoute(request("GET", `/api/report/${token}/explain`), ctx({ token }))).status).toBe(410);
  });

  it("404s for an unknown link", async () => {
    expect((await customerExplainRoute(request("GET", "/api/report/nope/explain"), ctx({ token: "nope" }))).status).toBe(404);
  });

  it("409s before a scan", async () => {
    const id = await appraisal(false);
    const { token } = await readBody<{ token: string }>(await shareRoute(request("POST", `/api/appraisals/${id}/share`, {}), ctx({ id })));
    const res = await customerExplainRoute(request("GET", `/api/report/${token}/explain`), ctx({ token }));
    expect(res.status).toBe(409);
  });
});

describe("POST /api/appraisals/:id/drive/narrate", () => {
  const body = {
    summary: { minutes: 12, distanceKm: 9.4, maxSpeedKph: 72, maxCoolantC: 70, codesSeen: [] },
    findings: [{ id: "DRIVE-WARMUP", severity: "medium", title: "Engine never reached normal temperature", detail: "The coolant only reached 70 °C.", likelyCause: "Often a thermostat stuck open.", evidence: [] }],
  };

  it("narrates the drive findings (mock: the standard summary)", async () => {
    const id = await appraisal();
    const res = await narrateRoute(request("POST", `/api/appraisals/${id}/drive/narrate`, body), ctx({ id }));
    expect(res.status).toBe(200);
    const out = await readBody<{ source: string; narration: { points: Array<{ findingId: string }> } }>(res);
    expect(out.source).toBe("template");
    expect(out.narration.points.map((p) => p.findingId)).toEqual(["DRIVE-WARMUP"]);
  });

  it("rejects a malformed body and an unknown appraisal", async () => {
    const id = await appraisal();
    const bad = await narrateRoute(request("POST", `/api/appraisals/${id}/drive/narrate`, { findings: "nope" }), ctx({ id }));
    expect(bad.status).toBe(400);
    expect((await narrateRoute(request("POST", "/api/appraisals/missing/drive/narrate", body), ctx({ id: "missing" }))).status).toBe(404);
  });

  it("needs the PIN when one is set", async () => {
    const id = await appraisal();
    config.APP_PIN = "1234";
    try {
      expect((await narrateRoute(request("POST", `/api/appraisals/${id}/drive/narrate`, body), ctx({ id }))).status).toBe(401);
    } finally {
      config.APP_PIN = undefined;
    }
  });
});
