// @vitest-environment node
// Protects GET /api/appraisals/:id/suggestions: rule-based chips (no AI) for the demo cars named in the
// AI handoff (cleared-jetta, clean-civic, failed-scan), the 3-5 count, the PIN gate and 404.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as suggestionsRoute } from "@/app/api/appraisals/[id]/suggestions/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { ALWAYS, CLEAN_CAR_QUESTION, notYetAsked, starterSuggestions } from "@/lib/ai/suggestions";
import { config } from "@/lib/config";
import { getAppraisal } from "@/lib/db/appraisals";
import { closeDb } from "@/lib/db/client";
import { DEMO_SCENARIO_IDS } from "@/lib/demo";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

async function demo(scenarioId: string): Promise<string> {
  const res = await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId }), noParams);
  return (await readBody<{ id: string }>(res)).id;
}

async function chips(id: string): Promise<string[]> {
  const res = await suggestionsRoute(request("GET", `/api/appraisals/${id}/suggestions`), ctx({ id }));
  expect(res.status).toBe(200);
  return (await readBody<{ suggestions: string[] }>(res)).suggestions;
}

describe("GET /api/appraisals/:id/suggestions", () => {
  it("cleared-jetta: the reset, the permanent code and how to confirm it", async () => {
    expect(await chips(await demo("cleared-jetta"))).toEqual([
      "What does 'codes cleared recently' mean for this car?",
      "Why does the car still remember P0420?",
      "How would a mechanic confirm the cause of P0420?",
      ...ALWAYS,
    ]);
  });

  it("clean-civic: the always-on questions plus what a scan can't check", async () => {
    expect(await chips(await demo("clean-civic"))).toEqual([CLEAN_CAR_QUESTION, ...ALWAYS]);
  });

  it("failed-scan: no chips, because the chat needs a scan", async () => {
    expect(await chips(await demo("failed-scan"))).toEqual([]);
  });

  it("gives 3 to 5 questions for every scanned demo car", async () => {
    for (const id of DEMO_SCENARIO_IDS.filter((s) => s !== "failed-scan")) {
      const list = await chips(await demo(id));
      expect(list.length, id).toBeGreaterThanOrEqual(3);
      expect(list.length, id).toBeLessThanOrEqual(5);
    }
  });

  it("asks about the repair cost once an estimate exists, still at most 5", async () => {
    const a = getAppraisal(await demo("cleared-jetta"))!;
    const list = starterSuggestions({ ...a, estimate: { currency: "USD", laborRate: 150, lines: [], totals: { low: 900, expected: 1135, high: 1400 } } });
    expect(list).toContain("What will the repair cost?");
    expect(list).toHaveLength(5);
    expect(list.slice(-2)).toEqual([...ALWAYS]);
  });

  it("needs the PIN when one is set, and 404s for an unknown appraisal", async () => {
    const id = await demo("clean-civic");
    config.APP_PIN = "1234";
    expect((await suggestionsRoute(request("GET", `/api/appraisals/${id}/suggestions`), ctx({ id }))).status).toBe(401);
    config.APP_PIN = undefined;
    expect((await suggestionsRoute(request("GET", "/api/appraisals/nope/suggestions"), ctx({ id: "nope" }))).status).toBe(404);
  });
});

describe("notYetAsked", () => {
  it("drops questions already asked, ignoring case and spacing", () => {
    expect(notYetAsked(["Is it safe to drive?", "What should I ask the seller?"], ["  is it  SAFE to drive? "])).toEqual(["What should I ask the seller?"]);
  });
});
