// @vitest-environment node
// Protects the raw-log check through the API (issue #47): PUT scan and GET report the check, an edited scan
// is marked with a notice but kept, and a signed report carries the log's hash and the check result.

import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { GET as getRoute } from "@/app/api/appraisals/[id]/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { GET as verifyByIdRoute } from "@/app/api/reports/[reportId]/verify/route";
import { closeDb } from "@/lib/db/client";
import { getDemoScenario } from "@/lib/demo";
import { canonicalize } from "@/lib/report/canonical";
import type { SignedReportPayload } from "@/lib/report/payload";
import type { RawLogCheck } from "@/lib/report/rawLogCheck";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

const heroWithLog = getDemoScenario("cleared-jetta")!.scan!;

async function scanned(scan: unknown) {
  const { id } = await readBody<{ id: string }>(await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890 }), noParams));
  const res = await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, scan), ctx({ id }));
  return { id, res: await readBody<{ notices: string[]; rawLogCheck: RawLogCheck }>(res) };
}
const issue = async (id: string) =>
  readBody<{ reportId: string; payload: SignedReportPayload }>(await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })));

describe("raw adapter log check", () => {
  it("a scan that matches its log is consistent, and the report carries the log's hash", async () => {
    const { id, res } = await scanned(heroWithLog);
    expect(res.rawLogCheck.status).toBe("consistent");
    expect(res.notices.some((n) => /adapter log/.test(n))).toBe(false);
    const got = await readBody<{ rawLogCheck: RawLogCheck }>(await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id })));
    expect(got.rawLogCheck.status).toBe("consistent");

    const r = await issue(id);
    const sha256 = createHash("sha256").update(canonicalize(heroWithLog.rawLog)).digest("hex");
    expect(r.payload.rawLog).toEqual({ sha256, lines: heroWithLog.rawLog!.length, check: "consistent" });
    const verified = await readBody<{ status: string }>(await verifyByIdRoute(request("GET", `/api/reports/${r.reportId}/verify`), ctx({ reportId: r.reportId })));
    expect(verified.status).toBe("verified");
  });

  it("a scan edited after decoding is kept but marked, and its report says the check failed", async () => {
    const edited = { ...heroWithLog, dtcs: [] };
    const { id, res } = await scanned(edited);
    expect(res.rawLogCheck).toMatchObject({ status: "mismatch", mismatches: [{ field: "dtcs.permanent", scan: "none", log: "P0420" }] });
    expect(res.notices).toContain(res.rawLogCheck.message);
    expect((await issue(id)).payload.rawLog?.check).toBe("mismatch");
  });

  it("a scan without a log has no log field in its report", async () => {
    const { id, res } = await scanned({ ...heroWithLog, rawLog: undefined });
    expect(res.rawLogCheck.status).toBe("no_log");
    expect("rawLog" in (await issue(id)).payload).toBe(false);
  });
});
