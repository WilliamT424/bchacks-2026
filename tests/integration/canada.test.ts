// @vitest-environment node
// Protects the Canada-first setup (CURRENCY=CAD, UNITS=metric): nothing in the hero flow assumes USD or
// miles. CAD fixture prices, metric diagnosis text, CAD estimate and CSV, metric report and signed payload.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { GET as csvRoute } from "@/app/api/appraisals/[id]/order.csv/route";
import { POST as partsRoute } from "@/app/api/appraisals/[id]/parts/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { PUT as selectionRoute } from "@/app/api/appraisals/[id]/selection/route";
import { POST as shareRoute } from "@/app/api/appraisals/[id]/share/route";
import type { DiagnosisResult } from "@/lib/ai/schemas";
import { config } from "@/lib/config";
import { closeDb } from "@/lib/db/client";
import { buildReportData } from "@/lib/db/report";
import type { Estimate } from "@/lib/estimate/estimate";
import type { PartsResult } from "@/lib/parts/types";
import type { SignedReportPayload } from "@/lib/report/payload";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

const original = { CURRENCY: config.CURRENCY, UNITS: config.UNITS };
beforeEach(() => {
  closeDb();
  config.CURRENCY = "CAD";
  config.UNITS = "metric";
});
afterEach(() => {
  config.CURRENCY = original.CURRENCY;
  config.UNITS = original.UNITS;
});

describe("hero flow in CAD and kilometres", () => {
  it("never falls back to USD or miles", async () => {
    const created = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890, baseValueCents: 1200000, region: "CA-BC" }), noParams);
    const { id } = await readBody<{ id: string }>(created);
    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));

    const diagnosis = await readBody<DiagnosisResult>(await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id })));
    expect(diagnosis.source).toBe("fixture");
    expect(JSON.stringify(diagnosis.diagnosis)).not.toMatch(/\bmiles?\b|-mile\b/);
    expect(diagnosis.diagnosis.generalNotes[0]).toContain("80 km");

    const { parts } = await readBody<{ parts: PartsResult[] }>(await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id })));
    expect(parts[0].recommended?.price).toEqual({ amount: 712, currency: "CAD" });
    expect(parts[0].priceRange).toEqual({ low: 712, high: 1987, currency: "CAD" });

    const body = { selectedCauses: ["P0420:worn-cat"], includeReserve: true };
    const { estimate } = await readBody<{ estimate: Estimate }>(await selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, body), ctx({ id })));
    expect(estimate.currency).toBe("CAD");
    expect(estimate.totals).toEqual({ low: 444.75, expected: 1327, high: 2680.75 });
    expect(estimate.tradeIn?.explanation[0]).toBe("P0420 repair (worn catalytic converter): about CA$1,012");

    const csv = await (await csvRoute(request("GET", `/api/appraisals/${id}/order.csv`), ctx({ id }))).text();
    expect(csv).toContain(",712.00,712.00,CAD,");
    expect(csv).not.toContain("USD");

    const { token } = await readBody<{ token: string }>(await shareRoute(request("POST", `/api/appraisals/${id}/share`, { showOffer: true }), ctx({ id })));
    const report = buildReportData(token);
    if (!report.ok) throw new Error("expected a report");
    expect(report.report).toMatchObject({ units: "metric", currency: "CAD", offer: { base: 12000 } });

    const signed = await readBody<{ payload: SignedReportPayload }>(await issueRoute(request("POST", `/api/appraisals/${id}/report`, { showOffer: true }), ctx({ id })));
    expect(signed.payload).toMatchObject({ units: "metric", odometer: { userKm: 180890 }, offer: { currency: "CAD" } });
  });
});
