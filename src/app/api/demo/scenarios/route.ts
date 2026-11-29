// GET /api/demo/scenarios → { demo, notice, scenarios: [{ id, title, description, hero, vehicleLabel,
// userOdometerKm, expected }] }. Public demo data (no PIN).
import { listDemoScenarios } from "@/lib/demo";
import { demoLabel } from "../../_lib/demo";
import { handler, json } from "../../_lib/http";

export const GET = handler(async () =>
  json({
    ...demoLabel(),
    scenarios: listDemoScenarios().map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      hero: s.hero,
      vehicleLabel: s.vehicleLabel,
      userOdometerKm: s.userOdometerKm,
      expected: s.expected,
    })),
  }),
);
