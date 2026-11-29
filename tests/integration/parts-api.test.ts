// @vitest-environment node
// Protects POST /api/appraisals/:id/parts (PLAN.md §18): needs a diagnosis, default needs, needKeys, merge.

import { beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { POST as partsRoute } from "@/app/api/appraisals/[id]/parts/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { getAppraisal } from "@/lib/db/appraisals";
import { closeDb } from "@/lib/db/client";
import type { PartsResult } from "@/lib/parts/types";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function scannedAppraisal(): Promise<string> {
  const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890 }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
  return id;
}

describe("POST /api/appraisals/:id/parts", () => {
  it("refuses before a diagnosis exists", async () => {
    const id = await scannedAppraisal();
    const res = await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id }));
    expect(res.status).toBe(409);
    expect((await readBody<{ error: { code: string } }>(res)).error.code).toBe("diagnosis_required");
  });

  it("finds default needs, then adds a requested low-likelihood need", async () => {
    const id = await scannedAppraisal();
    await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));

    const first = await readBody<{ parts: PartsResult[] }>(await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id })));
    expect(first.parts.map((p) => p.causeId)).toEqual(["worn-cat", "o2-downstream"]);
    expect(first.parts[0].recommended?.price?.amount).toBe(520);

    const second = await readBody<{ parts: PartsResult[] }>(
      await partsRoute(request("POST", `/api/appraisals/${id}/parts`, { needKeys: ["P0420:exhaust-leak:exhaust-gasket:"] }), ctx({ id })),
    );
    expect(second.parts.map((p) => p.causeId)).toEqual(["worn-cat", "o2-downstream", "exhaust-leak"]);
    expect(getAppraisal(id)?.parts).toHaveLength(3);

    // Re-diagnosing invalidates the parts.
    await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    expect(getAppraisal(id)?.parts).toBeNull();
  });

  it("validates the body", async () => {
    const id = await scannedAppraisal();
    await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
    const res = await partsRoute(request("POST", `/api/appraisals/${id}/parts`, { needKeys: "nope" }), ctx({ id }));
    expect(res.status).toBe(400);
  });
});
