// @vitest-environment node
// Protects share links and customer report data (PLAN.md §5.4, §16.6 S8, §17.2, §18): the full hero
// flow, 30-day expiry, revoke, and that dealer offer math is absent unless showOffer is set.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { POST as partsRoute } from "@/app/api/appraisals/[id]/parts/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { PUT as selectionRoute } from "@/app/api/appraisals/[id]/selection/route";
import { POST as shareRoute } from "@/app/api/appraisals/[id]/share/route";
import { GET as reportRoute } from "@/app/api/report/[token]/route";
import { DELETE as revokeRoute } from "@/app/api/share/[token]/route";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import { buildReportData } from "@/lib/db/report";
import { checkShareToken, createShareToken } from "@/lib/db/share";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

async function heroFlow(): Promise<string> {
  const res = await createRoute(
    request("POST", "/api/appraisals", { userOdometerKm: 180890, customerFirstName: "Priya", baseValueCents: 900000 }),
    noParams,
  );
  const { id } = await readBody<{ id: string }>(res);
  await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
  await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
  await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id }));
  await selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, { selectedCauses: ["P0420:worn-cat"], includeReserve: true }), ctx({ id }));
  return id;
}

async function share(id: string, showOffer: boolean): Promise<{ url: string; token: string; expiresAt: string }> {
  const res = await shareRoute(request("POST", `/api/appraisals/${id}/share`, { showOffer }), ctx({ id }));
  expect(res.status).toBe(201);
  return readBody(res);
}

describe("share tokens", () => {
  it("are 22-char base64url and expire after SHARE_TTL_DAYS", async () => {
    const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 1 }), noParams);
    const { id } = await readBody<{ id: string }>(res);
    const now = new Date("2026-11-28T00:00:00Z");
    const t = createShareToken(id, { showOffer: false, ttlDays: 30, now });
    expect(t.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(t.expiresAt).toBe("2026-12-28T00:00:00.000Z");
    expect(checkShareToken(t.token, new Date("2026-12-27T23:59:59Z")).ok).toBe(true);
    expect(checkShareToken(t.token, new Date("2026-12-28T00:00:00Z"))).toEqual({ ok: false, reason: "expired" });
    expect(checkShareToken("nope")).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("hero flow → customer report", () => {
  it("shares a link whose report has the key facts", async () => {
    const id = await heroFlow();
    const { url, token } = await share(id, false);
    expect(url).toBe(`http://localhost:3000/r/${token}`);

    const res = await reportRoute(request("GET", `/api/report/${token}`), ctx({ token }));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("P0420");
    expect(text.toLowerCase()).toContain("catalytic");
    const report = JSON.parse(text);
    expect(report.costs.totals).toEqual({ low: 426.75, expected: 1135, high: 2143.75 });
    expect(report.findings[0]).toMatchObject({ code: "P0420", urgencyText: "Keep an eye on it", cost: { expected: 820 } }); // parts + labor; supplies and reserve are not per finding
    expect(report.couldntCheck.unfinishedSelfTests).toEqual(["Catalytic converter", "Fuel vapor (EVAP) system", "Oxygen sensors"]);
    // Issue #120: three unfinished self-tests on a 2014 car is more than the one allowed.
    expect(report.emissions).toMatchObject({ verdict: "not_ready", title: "Not ready for an emissions test yet" });
    expect(report.demoData).toBe(true);
    expect(report.recalls.lookupUrl).toBe("https://www.nhtsa.gov/recalls");
  });

  it("has no dealer offer math, customer name, VIN or dealer text unless the offer is shared", async () => {
    const id = await heroFlow();
    const { token } = await share(id, false);
    const result = buildReportData(token);
    if (!result.ok) throw new Error("expected a report");
    expect(result.report.offer).toBeUndefined();
    const text = JSON.stringify(result.report);
    for (const forbidden of ["Priya", "3VWD17AJ9EM359623", "9000", "7865", "suggested", "summaryForDealer", "dealerText", "rawLog"]) {
      expect(text).not.toContain(forbidden);
    }
  });

  it("includes the offer math when showOffer is set", async () => {
    const id = await heroFlow();
    const { token } = await share(id, true);
    const result = buildReportData(token);
    if (!result.ok) throw new Error("expected a report");
    expect(result.report.offer).toMatchObject({ base: 9000, suggested: 7865, deduction: 1135 });
    expect(result.report.offer?.explanation).toHaveLength(3);
    // Fix it yourself or take the deduction (issue #51): both numbers together, no promised value.
    const choice = result.report.offer!.repairChoice;
    expect(choice).toMatchObject({ low: result.report.costs!.totals.low, high: result.report.costs!.totals.high, deduction: 1135 });
    expect(choice.note).toContain("$1,135");
    expect(choice.note).toMatch(/doesn't guarantee/);
    expect(choice.note).not.toMatch(/\.\d\d/);
  });

  it("is public even with APP_PIN set, and revoking turns it off", async () => {
    const id = await heroFlow();
    const { token } = await share(id, false);
    config.APP_PIN = "4321";
    expect((await reportRoute(request("GET", `/api/report/${token}`), ctx({ token }))).status).toBe(200);
    expect((await revokeRoute(request("DELETE", `/api/share/${token}`), ctx({ token }))).status).toBe(401);

    const revoked = await revokeRoute(request("DELETE", `/api/share/${token}`, undefined, { "x-app-pin": "4321" }), ctx({ token }));
    expect(revoked.status).toBe(204);
    const gone = await reportRoute(request("GET", `/api/report/${token}`), ctx({ token }));
    expect(gone.status).toBe(410);
    expect((await readBody<{ error: { code: string } }>(gone)).error.code).toBe("revoked");

    const missing = await revokeRoute(request("DELETE", "/api/share/nope", undefined, { "x-app-pin": "4321" }), ctx({ token: "nope" }));
    expect(missing.status).toBe(404);
  });
});
