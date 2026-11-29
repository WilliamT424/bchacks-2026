// @vitest-environment node
// The link preview for a verify link (issue #114): the facts of a signed demo report, and nothing for a bad one.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { POST as demoRoute } from "@/app/api/demo/appraisals/route";
import { generateMetadata } from "@/app/verify/[reportId]/layout";
import { closeDb, getDb } from "@/lib/db/client";
import { signedReports } from "@/lib/db/schema";
import { getSignedReportRaw } from "@/lib/db/signedReports";
import { linkCard } from "@/lib/report/card";
import { loadLinkCard } from "@/lib/report/loadCard";
import { ctx, noParams, readBody, request } from "../helpers/api";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "trust-the-trade-in.example", "x-forwarded-proto": "https" }) }));

beforeEach(() => closeDb());

async function demoReport(): Promise<string> {
  const res = await demoRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta", customerFirstName: "Priya" }), noParams);
  const { id } = await readBody<{ id: string }>(res);
  const issued = await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id }));
  return (await readBody<{ reportId: string }>(issued)).reportId;
}

const metadata = (reportId: string) => generateMetadata({ params: Promise.resolve({ reportId }) });

describe("verify link preview", () => {
  it("describes a signed demo report, marked as demo data and without the customer's name", async () => {
    const reportId = await demoReport();
    const meta = await metadata(reportId);
    expect(meta.metadataBase?.origin).toBe("https://trust-the-trade-in.example");
    expect(meta.openGraph?.title).toMatch(/^Demo data · 2014 Volkswagen Jetta · 1 fault code · Codes or battery reset recently · \w{3} \d{1,2}, \d{4}$/);
    expect(loadLinkCard(reportId)).toMatchObject({ badge: "Signed scan", demo: true, title: "2014 Volkswagen Jetta" });
    expect(JSON.stringify([meta, loadLinkCard(reportId)])).not.toContain("Priya");
  });

  it("claims nothing for an edited report", async () => {
    const reportId = await demoReport();
    const payload = getSignedReportRaw(reportId)!.payload as { dtcs: object };
    getDb().update(signedReports).set({ payloadJson: JSON.stringify({ ...payload, dtcs: { stored: [], pending: [], permanent: [] } }) }).run();

    expect(loadLinkCard(reportId)).toEqual(linkCard(null));
    const words = JSON.stringify([await metadata(reportId), loadLinkCard(reportId)]);
    expect(words).not.toMatch(/Jetta|Signed scan|Verified|fault code/);
  });

  it("gives the generic card for a report that doesn't exist", async () => {
    expect(loadLinkCard("nope")).toEqual(linkCard(null));
    expect((await metadata("nope")).openGraph?.title).toBe("Trust The Trade-in vehicle scan report");
  });
});
