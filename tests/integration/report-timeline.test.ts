// @vitest-environment node
// One car's scan history (issue #164), from signed demo scans.
import { beforeEach, describe, expect, it } from "vitest";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { POST as demoRoute } from "@/app/api/demo/appraisals/route";
import { GET as timelineRoute } from "@/app/api/reports/[reportId]/timeline/route";
import { closeDb } from "@/lib/db/client";
import type { Timeline } from "@/lib/report/timelineData";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function signedDemo(scenarioId: string) {
  const res = await demoRoute(request("POST", "/api/demo/appraisals", { scenarioId }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  const issued = await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }));
  const { reportId } = await readBody<{ reportId: string }>(issued);
  // Demo scans are stamped "now": keep the next one strictly later.
  await new Promise((resolve) => setTimeout(resolve, 5));
  return reportId;
}

const timelineOf = async (reportId: string) =>
  readBody<{ timeline: Timeline | null; message: string | null }>(
    await timelineRoute(request("GET", `/api/reports/${reportId}/timeline`), ctx({ reportId })),
  );

describe("scan timeline", () => {
  it("lists the same car's reports oldest first and never another VIN", async () => {
    const before = await signedDemo("cleared-jetta");
    const civic = await signedDemo("clean-civic");
    const after = await signedDemo("repaired-jetta");

    const { timeline } = await timelineOf(before);
    expect(timeline?.entries.map((e) => e.reportId)).toEqual([before, after]);
    expect(timeline?.entries[1].changes).toMatchObject({ missing: ["P0420"] });
    expect((await timelineOf(civic)).timeline?.entries.map((e) => e.reportId)).toEqual([civic]);
  });

  it("gives no history for an unknown report", async () => {
    expect(await timelineOf("nope")).toMatchObject({ timeline: null, message: expect.any(String) });
  });
});
