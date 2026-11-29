// @vitest-environment node
// Protects issue #131: a signed report and a customer link can be shown again after leaving the screen.
import { beforeEach, describe, expect, it } from "vitest";
import { PATCH as editRoute } from "@/app/api/appraisals/[id]/route";
import { GET as latestReportRoute, POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { GET as latestShareRoute, POST as shareRoute } from "@/app/api/appraisals/[id]/share/route";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { DELETE as revokeRoute } from "@/app/api/share/[token]/route";
import { closeDb } from "@/lib/db/client";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function scanned(): Promise<string> {
  const res = await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890 }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
  return id;
}

const latestReport = async (id: string) =>
  readBody<{ report: { reportId: string; url: string } | null }>(
    await latestReportRoute(request("GET", `/api/appraisals/${id}/report`), ctx({ id })),
  );
const latestShare = async (id: string) =>
  readBody<{ share: { token: string; showOffer: boolean } | null }>(
    await latestShareRoute(request("GET", `/api/appraisals/${id}/share`), ctx({ id })),
  );

describe("saved report and share link", () => {
  it("returns the issued report, until the odometer is corrected", async () => {
    const id = await scanned();
    expect(await latestReport(id)).toEqual({ report: null });
    const issued = await readBody<{ reportId: string; url: string }>(
      await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })),
    );
    expect((await latestReport(id)).report).toMatchObject({ reportId: issued.reportId, url: issued.url });
    await editRoute(request("PATCH", `/api/appraisals/${id}`, { userOdometerKm: 190000 }), ctx({ id }));
    expect(await latestReport(id)).toEqual({ report: null });
  });

  it("returns the open link, and nothing once it is turned off", async () => {
    const id = await scanned();
    expect(await latestShare(id)).toEqual({ share: null });
    const { token } = await readBody<{ token: string }>(
      await shareRoute(request("POST", `/api/appraisals/${id}/share`, { showOffer: true }), ctx({ id })),
    );
    expect((await latestShare(id)).share).toMatchObject({ token, showOffer: true });
    await revokeRoute(request("DELETE", `/api/share/${token}`), ctx({ token }));
    expect(await latestShare(id)).toEqual({ share: null });
  });
});
