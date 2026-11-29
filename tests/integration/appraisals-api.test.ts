// @vitest-environment node
// Protects the appraisal API contract (PLAN.md §18): validation, error shape, scan storage, PIN gate.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as listRoute, POST as createRoute } from "@/app/api/appraisals/route";
import { GET as getRoute } from "@/app/api/appraisals/[id]/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { GET as pinStatusRoute, POST as pinRoute } from "@/app/api/pin/route";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

type ErrorBody = { error: { code: string; message: string } };

async function createAppraisal(body: unknown = { userOdometerKm: 180890, customerFirstName: "Priya" }) {
  const res = await createRoute(request("POST", "/api/appraisals", body), noParams);
  expect(res.status).toBe(201);
  return (await readBody<{ id: string }>(res)).id;
}

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

describe("POST /api/appraisals", () => {
  it("creates a draft and returns its id", async () => {
    const id = await createAppraisal();
    const res = await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id }));
    expect(res.status).toBe(200);
    expect(await readBody(res)).toMatchObject({ id, status: "draft", userOdometerKm: 180890, region: config.REGION });
  });

  it("rejects a missing odometer with the standard error shape", async () => {
    const res = await createRoute(request("POST", "/api/appraisals", { customerFirstName: "Priya" }), noParams);
    expect(res.status).toBe(400);
    const body = await readBody<ErrorBody>(res);
    expect(body.error.code).toBe("invalid_request");
    expect(body.error.message).toContain("userOdometerKm");
  });

  it("rejects a body that isn't JSON", async () => {
    const res = await createRoute(request("POST", "/api/appraisals", "{nope"), noParams);
    expect(res.status).toBe(400);
    expect((await readBody<ErrorBody>(res)).error.code).toBe("invalid_json");
  });
});

describe("GET /api/appraisals", () => {
  it("lists appraisals as summaries", async () => {
    const a = await createAppraisal();
    const b = await createAppraisal({ userOdometerKm: 1000 });
    const res = await listRoute(request("GET", "/api/appraisals"), noParams);
    const body = await readBody<{ appraisals: Array<{ id: string; customerFirstName: string | null }> }>(res);
    expect(body.appraisals.map((x) => x.id).sort()).toEqual([a, b].sort());
    // The dealer's own list (PIN-gated) shows the first name, so it is useful (issue #29).
    const byId = new Map(body.appraisals.map((x) => [x.id, x.customerFirstName]));
    expect(byId.get(a)).toBe("Priya");
    expect(byId.get(b)).toBeNull();
  });
});

describe("GET /api/appraisals/:id", () => {
  it("returns 404 for an unknown id", async () => {
    const res = await getRoute(request("GET", "/api/appraisals/missing"), ctx({ id: "missing" }));
    expect(res.status).toBe(404);
    expect((await readBody<ErrorBody>(res)).error.code).toBe("not_found");
  });
});

describe("PUT /api/appraisals/:id/scan", () => {
  it("stores the hero scan and returns red flags, vehicle and recalls", async () => {
    const id = await createAppraisal();
    const res = await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    expect(res.status).toBe(200);
    const body = await readBody<{ redFlags: unknown[]; recalls: unknown[] }>(res);
    expect(Array.isArray(body.redFlags)).toBe(true);
    expect(Array.isArray(body.recalls)).toBe(true);

    const saved = await readBody<{ status: string; scenarioId: string; scan: { dtcs: Array<{ code: string }> } }>(
      await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id })),
    );
    expect(saved.status).toBe("scanned");
    expect(saved.scenarioId).toBe("cleared-jetta");
    expect(saved.scan.dtcs[0].code).toBe("P0420");
  });

  it("runs the red-flag rules on the server and returns confidence and the headline", async () => {
    const id = await createAppraisal();
    type Verdict = { redFlags: Array<{ id: string; severity: string; title: string }>; confidence: { level: string; why: string[] }; headline: { dealer: string } };
    const body = await readBody<Verdict>(await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id })));
    // The fixture recall for the 2014 Jetta adds the info flag.
    expect(body.redFlags.map((f) => f.id)).toEqual(["RF-PERMANENT-ONLY", "RF-CLEARED-RECENT", "RF-MONITORS-INCOMPLETE", "RF-RECALLS"]);
    expect(body.redFlags[1].title).toBe("Codes cleared 9 miles ago");
    expect(body.confidence).toMatchObject({ level: "low", why: ["Hidden fault: P0420 still in memory", "Codes cleared 9 miles ago"] });
    expect(body.headline.dealer).toBe("Codes cleared 9 mi ago. P0420 still in permanent memory, so the fault was likely not repaired.");

    const saved = await readBody<Verdict>(await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id })));
    expect(saved.redFlags).toEqual(body.redFlags);
    expect(saved.confidence).toEqual(body.confidence);
    // Hints for the hero car's unfinished self-tests (issue #49).
    const hints = (saved as unknown as { monitorHints: { hints: Array<{ monitor: string; hint: string }>; note: string; sources: unknown[] } }).monitorHints;
    expect(hints.hints.map((h) => h.monitor)).toContain("catalyst");
    expect(hints.note).toMatch(/General guidance/);
    expect(hints.sources.length).toBeGreaterThan(0);
    const list = await readBody<{ appraisals: Array<{ id: string; flagCounts: object; confidence: { level: string } }> }>(
      await listRoute(request("GET", "/api/appraisals"), noParams),
    );
    expect(list.appraisals.find((a) => a.id === id)).toMatchObject({ flagCounts: { high: 2, medium: 1, info: 1 }, confidence: { level: "low" } });
  });

  it("a draft has no confidence yet", async () => {
    const id = await createAppraisal();
    expect(await readBody(await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id })))).toMatchObject({ confidence: null, headline: null, redFlags: null, monitorHints: null });
  });

  it("rejects an invalid scan", async () => {
    const id = await createAppraisal();
    const res = await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, { ...heroScan, schemaVersion: 2 }), ctx({ id }));
    expect(res.status).toBe(400);
    expect((await readBody<ErrorBody>(res)).error.code).toBe("invalid_request");
  });

  it("returns 404 for an unknown appraisal", async () => {
    const res = await scanRoute(request("PUT", "/api/appraisals/missing/scan", heroScan), ctx({ id: "missing" }));
    expect(res.status).toBe(404);
  });
});

describe("APP_PIN gate", () => {
  it("is open when APP_PIN is unset", async () => {
    expect(await readBody(await pinStatusRoute(request("GET", "/api/pin"), noParams))).toEqual({ required: false });
    expect((await listRoute(request("GET", "/api/appraisals"), noParams)).status).toBe(200);
  });

  it("requires the PIN by header or cookie when set", async () => {
    config.APP_PIN = "4321";
    const denied = await listRoute(request("GET", "/api/appraisals"), noParams);
    expect(denied.status).toBe(401);
    expect((await readBody<ErrorBody>(denied)).error.code).toBe("pin_required");
    expect((await listRoute(request("GET", "/api/appraisals", undefined, { "x-app-pin": "0000" }), noParams)).status).toBe(401);
    expect((await listRoute(request("GET", "/api/appraisals", undefined, { "x-app-pin": "4321" }), noParams)).status).toBe(200);
    expect((await listRoute(request("GET", "/api/appraisals", undefined, { cookie: "a=b; app_pin=4321" }), noParams)).status).toBe(200);
  });

  it("sets the cookie only for the right PIN", async () => {
    config.APP_PIN = "4321";
    expect((await pinRoute(request("POST", "/api/pin", { pin: "1111" }), noParams)).status).toBe(401);
    const ok = await pinRoute(request("POST", "/api/pin", { pin: "4321" }), noParams);
    expect(ok.status).toBe(204);
    expect(ok.headers.get("set-cookie")).toContain("app_pin=4321");
    expect(ok.headers.get("set-cookie")).toContain("HttpOnly");
  });
});
