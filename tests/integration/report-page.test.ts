// @vitest-environment node
// What the customer sees at /r/[token]: the findings, nothing dealer-only, and a clear dead-link page.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as demoRoute } from "@/app/api/demo/appraisals/route";
import { POST as diagnoseRoute } from "@/app/api/appraisals/[id]/diagnose/route";
import { POST as partsRoute } from "@/app/api/appraisals/[id]/parts/route";
import { PUT as selectionRoute } from "@/app/api/appraisals/[id]/selection/route";
import ReportPage from "@/app/r/[token]/page";
import { closeDb } from "@/lib/db/client";
import { createShareToken, revokeShareToken } from "@/lib/db/share";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());

async function hero(): Promise<string> {
  const res = await demoRoute(
    request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta", customerFirstName: "Priya", baseValueCents: 900000 }),
    noParams,
  );
  const { id } = await readBody<{ id: string }>(res);
  await diagnoseRoute(request("POST", `/api/appraisals/${id}/diagnose`), ctx({ id }));
  await partsRoute(request("POST", `/api/appraisals/${id}/parts`), ctx({ id }));
  return id;
}

const render = async (token: string) => renderToStaticMarkup(await ReportPage({ params: Promise.resolve({ token }) }));
const share = (id: string, showOffer: boolean, now?: Date) => createShareToken(id, { showOffer, ttlDays: 30, now }).token;

describe("customer report page", () => {
  it("is readable and leaves out dealer-only details", async () => {
    const html = await render(share(await hero(), false));
    for (const expected of ["catalytic converter", "What we couldn&#x27;t check", "had not finished", "demo data", "$1,135", "Read-only scan: this app can&#x27;t clear codes"]) {
      expect(html).toContain(expected);
    }
    for (const forbidden of ["Priya", "3VWD17AJ9EM359623", "$9,000", "$7,865", "suggested offer"]) {
      expect(html).not.toContain(forbidden);
    }
    for (const word of BANNED_WORDS) expect(html.toLowerCase()).not.toMatch(new RegExp(`\\b${word}\\b`));
  });

  it("gives the status of each code and explains it", async () => {
    const html = await render(share(await hero(), false));
    expect(html).toContain("Code status: Permanent");
    expect(html).toContain("a scan tool can&#x27;t erase");
    expect(html).not.toContain("has not confirmed it");
  });

  it("names the repair the dealer chose, not just the top cause", async () => {
    const id = await hero();
    await selectionRoute(request("PUT", `/api/appraisals/${id}/selection`, { selectedCauses: ["P0420:o2-downstream"] }), ctx({ id }));
    const html = await render(share(id, false));
    expect(html).toContain("Replace downstream O2 sensor");
    expect(html).not.toContain("Replace catalytic converter");
  });

  it("shows the offer only when the dealer shared it", async () => {
    const html = await render(share(await hero(), true));
    expect(html).toContain("$7,865");
  });

  it("explains expired, revoked and unknown links without any report content", async () => {
    const id = await hero();
    const expired = share(id, false, new Date("2020-01-01T00:00:00Z"));
    const revoked = share(id, false);
    revokeShareToken(revoked);
    for (const [token, message] of [
      [expired, "has expired"],
      [revoked, "turned off by the dealer"],
      ["nope", "doesn&#x27;t exist"],
    ]) {
      const html = await render(token);
      expect(html).toContain(message);
      expect(html).not.toContain("P0420");
    }
  });
});
