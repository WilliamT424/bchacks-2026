// @vitest-environment node
// Protects PUT /api/appraisals/:id/selection and GET /api/appraisals/:id/order.csv (PLAN.md §18).

import { beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { GET as csvRoute } from "@/app/api/appraisals/[id]/order.csv/route";
import { POST as partsRoute } from "@/app/api/appraisals/[id]/parts/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { PUT as selectionRoute } from "@/app/api/appraisals/[id]/selection/route";
import { getAppraisal } from "@/lib/db/appraisals";
import { closeDb } from "@/lib/db/client";
import type { Estimate } from "@/lib/estimate/estimate";
import type { Order } from "@/lib/order/order";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function heroWithParts(): Promise<string> {
  const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890, baseValueCents: 900000 }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
  await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
  await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id }));
  return id;
}

describe("PUT /api/appraisals/:id/selection", () => {
  it("a parts lookup already stores the default estimate and order", async () => {
    const id = await heroWithParts();
    const a = getAppraisal(id);
    // §15.4: 520 + 300 labor + 15 supplies + the 300 reserve, which RF-CLEARED-RECENT now triggers.
    expect(a?.redFlags?.map((f) => f.id)).toEqual(expect.arrayContaining(["RF-CLEARED-RECENT", "RF-MONITORS-INCOMPLETE"]));
    expect(a?.estimate?.totals).toEqual({ low: 426.75, expected: 1135, high: 2143.75 });
    expect(a?.order?.total).toBe(520);
  });

  it("recomputes and stores the estimate and order", async () => {
    const id = await heroWithParts();
    const body = { selectedCauses: ["P0420:worn-cat"], orderOverrides: {}, includeReserve: true };
    const res = await selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, body), ctx({ id }));
    expect(res.status).toBe(200);
    const out = await readBody<{ estimate: Estimate; order: Order }>(res);
    // Full pipeline with the Appendix C catalog ($48 aftermarket O2 makes the low end cheaper than §15.4).
    expect(out.estimate.totals).toEqual({ low: 426.75, expected: 1135, high: 2143.75 });
    expect(out.estimate.tradeIn).toMatchObject({ base: 9000, suggested: 7865 });
    expect(out.order.groups[0].lines[0].partNumber).toBe("FX-CAT-1418");
    expect(getAppraisal(id)).toMatchObject({ status: "estimated", selection: { includeReserve: true } });
  });

  it("includeReserve: false drops the reserve the flags would add", async () => {
    const id = await heroWithParts();
    const body = { selectedCauses: ["P0420:worn-cat"], orderOverrides: {}, includeReserve: false };
    const out = await readBody<{ estimate: Estimate }>(await selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, body), ctx({ id })));
    expect(out.estimate.totals.expected).toBe(835);
  });

  it("rejects unknown causes and invalid bodies", async () => {
    const id = await heroWithParts();
    const bad = await selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, { selectedCauses: ["P0420:nope"] }), ctx({ id }));
    expect(bad.status).toBe(400);
    expect((await readBody<{ error: { code: string } }>(bad)).error.code).toBe("unknown_cause");
    const invalid = await selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, { selectedCauses: "x" }), ctx({ id }));
    expect(invalid.status).toBe(400);
  });
});

describe("GET /api/appraisals/:id/order.csv", () => {
  it("downloads the order as CSV with a BOM and the header row", async () => {
    const id = await heroWithParts();
    await selectionRoute(
      request("PUT", `/api/appraisals/${id}/selection`, { selectedCauses: ["P0420:worn-cat", "P0420:o2-downstream"], orderOverrides: {} }),
      ctx({ id }),
    );
    const res = await csvRoute(request("GET", `/api/appraisals/${id}/order.csv`), ctx({ id }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="parts-order-3VWD17AJ9EM359623.csv"');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = new TextDecoder().decode(bytes.slice(3)).trim().split("\r\n");
    expect(lines[0].startsWith("line,finding_code,part_type")).toBe(true);
    expect(lines).toHaveLength(3);
  });

  it("needs a diagnosis", async () => {
    const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 1 }), noParams);
    const { id } = await readBody<{ id: string }>(res);
    expect((await csvRoute(request("GET", `/api/appraisals/${id}/order.csv`), ctx({ id }))).status).toBe(409);
  });
});
