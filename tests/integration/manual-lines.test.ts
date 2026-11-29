// @vitest-environment node
// Protects manual repair lines (issue #50) through the API: saved with the selection, counted in the
// estimate and offer for a car with no fault codes, kept when the diagnosis is run again, and validated.

import { beforeEach, describe, expect, it } from "vitest";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { PUT as selectionRoute } from "@/app/api/appraisals/[id]/selection/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { closeDb } from "@/lib/db/client";
import { getAppraisal } from "@/lib/db/appraisals";
import type { Estimate } from "@/lib/estimate/estimate";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

const tires = { label: "Two front tires", amount: 400 };

async function cleanCivic() {
  const res = await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "clean-civic", baseValueCents: 1500000 }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
  return id;
}
const put = (id: string, body: unknown) => selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, body), ctx({ id }));

describe("manual repair lines", () => {
  it("count in the totals and the offer for a car with no fault codes, and survive a new diagnosis", async () => {
    const id = await cleanCivic();
    expect(getAppraisal(id)?.diagnosis?.diagnosis.findings).toEqual([]);

    const res = await put(id, { selectedCauses: [], manualLines: [tires], includeReserve: false });
    expect(res.status).toBe(200);
    const { estimate } = await readBody<{ estimate: Estimate }>(res);
    expect(estimate.totals.expected).toBe(400);
    expect(estimate.tradeIn).toMatchObject({ base: 15000, suggested: 14600 });
    expect(getAppraisal(id)?.selection?.manualLines).toEqual([tires]);

    await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    const after = getAppraisal(id)!;
    expect(after.selection?.manualLines).toEqual([tires]);
    expect(after.estimate?.lines.filter((l) => l.kind === "manual").map((l) => l.label)).toEqual(["Two front tires"]);
  });

  it("an empty list removes them", async () => {
    const id = await cleanCivic();
    await put(id, { selectedCauses: [], manualLines: [tires], includeReserve: false });
    const { estimate } = await readBody<{ estimate: Estimate }>(await put(id, { selectedCauses: [], manualLines: [], includeReserve: false }));
    expect(estimate.totals.expected).toBe(0);
  });

  it("rejects a blank label or a non-positive amount", async () => {
    const id = await cleanCivic();
    expect((await put(id, { selectedCauses: [], manualLines: [{ label: " ", amount: 10 }] })).status).toBe(400);
    expect((await put(id, { selectedCauses: [], manualLines: [{ label: "Paint", amount: 0 }] })).status).toBe(400);
  });
});
