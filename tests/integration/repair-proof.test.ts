// @vitest-environment node
// Before and after a repair (issue #115): two signed demo scans of the Jetta, and the cases that must be refused.
import { beforeEach, describe, expect, it } from "vitest";
import { GET as earlierRoute } from "@/app/api/appraisals/[id]/earlier-reports/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { POST as demoRoute } from "@/app/api/demo/appraisals/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { handoverDemoScanAt } from "@/lib/demo";
import { GET as proofRoute } from "@/app/api/reports/[reportId]/repair-proof/route";
import { closeDb } from "@/lib/db/client";
import type { SignedReportPayload } from "@/lib/report/payload";
import { repairProof, repairRefusal, type RepairProof } from "@/lib/report/repairProof";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function signedDemo(scenarioId: string) {
  const res = await demoRoute(request("POST", "/api/demo/appraisals", { scenarioId }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  const issued = await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }));
  const report = await readBody<{ reportId: string; payload: SignedReportPayload }>(issued);
  // Demo scans are stamped "now": keep the next one strictly later.
  await new Promise((resolve) => setTimeout(resolve, 5));
  return { id, ...report };
}

const proofOf = async (after: string, before: string) =>
  readBody<{ proof: RepairProof | null; message: string | null }>(
    await proofRoute(request("GET", `/api/reports/${after}/repair-proof?before=${before}`), ctx({ reportId: after })),
  );

describe("handover lookup", () => {
  it("offers the report signed before a re-scan, and nothing before that", async () => {
    const first = await signedDemo("cleared-jetta");
    const lookUp = async () =>
      readBody<{ handover: { reportId: string } | null }>(
        await earlierRoute(request("GET", `/api/appraisals/${first.id}/earlier-reports`), ctx({ id: first.id })),
      );
    expect((await lookUp()).handover).toBeNull();

    const res = await scanRoute(
      request("PUT", `/api/appraisals/${first.id}/scan`, handoverDemoScanAt(new Date(Date.now() + 1000))),
      ctx({ id: first.id }),
    );
    expect(res.status).toBe(200);
    expect((await lookUp()).handover?.reportId).toBe(first.reportId);
  });
});

describe("repair proof", () => {
  it("shows P0420 gone and the self-tests finished after the demo repair", async () => {
    const before = await signedDemo("cleared-jetta");
    const after = await signedDemo("repaired-jetta");

    const earlier = await readBody<{ reports: Array<{ reportId: string; codeCount: number }> }>(
      await earlierRoute(request("GET", `/api/appraisals/${after.id}/earlier-reports`), ctx({ id: after.id })),
    );
    expect(earlier.reports).toMatchObject([{ reportId: before.reportId, codeCount: 1 }]);

    const { proof } = await proofOf(after.reportId, before.reportId);
    expect(proof).toMatchObject({ proven: true, demo: true, goneCodes: ["P0420"], newCodes: [] });
    const text = proof!.lines.join(" ");
    expect(text).toContain("Every self-test has finished.");
    expect(text).toContain("reset between the two scans");
    for (const word of BANNED_WORDS) expect(text.toLowerCase()).not.toContain(word);
  });

  it("refuses a different VIN, a report in the wrong order and an unknown report", async () => {
    const jetta = await signedDemo("cleared-jetta");
    const civic = await signedDemo("clean-civic");
    expect(repairRefusal(jetta.payload, civic.payload)).toBe("different_vin");
    expect(await proofOf(civic.reportId, jetta.reportId)).toMatchObject({ proof: null, message: expect.stringContaining("VINs") });

    const repaired = await signedDemo("repaired-jetta");
    expect((await proofOf(jetta.reportId, repaired.reportId)).proof).toBeNull();
    expect((await proofOf(repaired.reportId, "nope")).proof).toBeNull();
  });

  it("does not call it a repair when codes vanished by a fresh reset", async () => {
    const before = await signedDemo("cleared-jetta");
    const wiped: SignedReportPayload = {
      ...before.payload,
      scannedAt: new Date(Date.parse(before.payload.scannedAt) + 1000).toISOString(),
      dtcs: { stored: [], pending: [], permanent: [] },
    };
    const proof = repairProof(before.payload, wiped);
    expect(proof).toMatchObject({ proven: false, goneCodes: ["P0420"] });
    expect(proof.lines.join(" ")).toContain("a fault may not show yet");
  });
});
