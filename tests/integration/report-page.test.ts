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

const render = async (token: string, lang?: string) =>
  renderToStaticMarkup(await ReportPage({ params: Promise.resolve({ token }), searchParams: Promise.resolve({ lang }) }));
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

  // Issue #53: the French version.
  it("shows the report in French with ?lang=fr, labelling the English explanations", async () => {
    const token = share(await hero(), true);
    const html = await render(token, "fr");
    for (const expected of [
      'lang="fr"',
      "Votre vérification de véhicule",
      "Ce que nous n&#x27;avons pas pu vérifier",
      "efficacité du convertisseur catalytique sous la normale",
      "en débranchant la batterie",
      "Confiance pour la reprise",
      "données de démonstration",
      "(en anglais)",
      'lang="en"',
      'href="?lang=en"',
    ]) {
      expect(html).toContain(expected);
    }
    expect(html).toMatch(/7\s865\s\$/);
    // The fixed English text is gone, and the red flags were all translated.
    for (const english of ["What we couldn&#x27;t check", "Worth knowing", "These self-tests had not finished", "Trade-in confidence"]) {
      expect(html).not.toContain(english);
    }
    expect(html).not.toContain("Priya");
    // The English page links to French and is unchanged otherwise.
    expect(await render(token)).toContain('href="?lang=fr"');
  });

  it("translates the sections added after the first French version", async () => {
    const html = await render(share(await hero(), false), "fr");
    for (const expected of ["Lecture seulement", "État du code", "Ce que signifient les états", "Test d&#x27;émissions", "Pas encore prête"]) {
      expect(html).toContain(expected);
    }
    for (const english of ["Read-only scan", "What the statuses mean", "Code status", "Emissions test", "Likely fix"]) {
      expect(html).not.toContain(english);
    }
  });

  it("explains a dead link in French too", async () => {
    const id = await hero();
    const revoked = share(id, false);
    revokeShareToken(revoked);
    expect(await render(revoked, "fr")).toContain("désactivé par le concessionnaire");
  });
});
