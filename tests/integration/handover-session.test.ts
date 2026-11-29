// @vitest-environment node
// Protects the live handover check (issue #162): every viewer gets the same code and scan, an ended, expired or
// unknown session carries neither, and no customer name is exposed.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as endRoute, POST as startRoute } from "@/app/api/appraisals/[id]/handover-session/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { DELETE as deleteRoute } from "@/app/api/appraisals/[id]/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { GET as viewRoute } from "@/app/api/handover/[sessionId]/route";
import { closeDb } from "@/lib/db/client";
import { SESSION_MS } from "@/lib/report/handoverSession";
import type { HandoverAnswer } from "@/lib/report/handoverView";
import { resetReportKeyForTests } from "@/lib/report/sign";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());
afterEach(() => {
  vi.useRealTimers();
  resetReportKeyForTests(undefined);
});

async function demoCar(): Promise<string> {
  const body = { scenarioId: "cleared-jetta", customerFirstName: "Zelda" };
  return (await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", body), noParams))).id;
}
const sign = (id: string) => issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }));
const start = (id: string) => startRoute(request("POST", `/api/appraisals/${id}/handover-session`), ctx({ id }));
const end = (id: string) => endRoute(request("DELETE", `/api/appraisals/${id}/handover-session`), ctx({ id }));
const started = async (id: string) => readBody<{ sessionId: string; url: string }>(await start(id));
const view = async (sessionId: string) =>
  readBody<HandoverAnswer>(await viewRoute(request("GET", `/api/handover/${sessionId}`), ctx({ sessionId })));

describe("live handover session", () => {
  it("needs a signed report", async () => {
    const res = await start(await demoCar());
    expect(res.status).toBe(409);
    expect((await readBody<{ error: { code: string } }>(res)).error.code).toBe("signed_report_required");
  });

  it("shows the same code and signed scan to every viewer, without the customer's name", async () => {
    const id = await demoCar();
    await sign(id);
    const session = await started(id);
    expect(session.url).toBe(`http://localhost:3000/handover/${session.sessionId}`);

    const first = await view(session.sessionId);
    if (first.state !== "live") throw new Error(first.state);
    expect(first.code).toMatch(/^\d{6}$/);
    expect(first.summary).toMatchObject({ demo: true, vin: expect.any(String), scannedAt: expect.any(String) });
    expect(first.summary.selfTests.total).toBeGreaterThan(0);
    expect(JSON.stringify(first)).not.toContain("Zelda");
    expect(await view(session.sessionId)).toMatchObject({ code: first.code, summary: first.summary });
    // Starting again while it runs keeps the same session.
    expect((await started(id)).sessionId).toBe(session.sessionId);
  });

  it("an ended, expired or unknown session carries no code or scan", async () => {
    const id = await demoCar();
    await sign(id);
    const first = await started(id);
    expect((await end(id)).status).toBe(204);
    expect(await view(first.sessionId)).toEqual({ state: "ended" });

    const second = await started(id);
    expect(second.sessionId).not.toBe(first.sessionId);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + SESSION_MS);
    expect(await view(second.sessionId)).toEqual({ state: "expired" });

    expect(await view("nope")).toEqual({ state: "not_found" });
  });

  it("ends when the appraisal is deleted", async () => {
    const id = await demoCar();
    await sign(id);
    const session = await started(id);
    await deleteRoute(request("DELETE", `/api/appraisals/${id}`), ctx({ id }));
    expect(await view(session.sessionId)).toEqual({ state: "ended" });
  });
});
