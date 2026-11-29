// GET /api/demo/scenarios → { demo, notice, scenarios: [{ id, title, description, hero, vehicleLabel,
// userOdometerKm, expected }] }. Public demo data (no PIN).
import { config } from "@/lib/config";
import { listDemoScenarios } from "@/lib/demo";
import { distanceText } from "@/lib/rules/format";
import { demoLabel } from "../../_lib/demo";
import { handler, json } from "../../_lib/http";

// The descriptions are written in km; show them in the configured units.
const inUnits = (text: string) => text.replace(/(\d[\d,]*) km\b/g, (_, n: string) => distanceText(Number(n.replaceAll(",", "")), config.UNITS));

export const GET = handler(async () =>
  json({
    ...demoLabel(),
    scenarios: listDemoScenarios().map((s) => ({
      id: s.id,
      title: s.title,
      description: inUnits(s.description),
      hero: s.hero,
      vehicleLabel: s.vehicleLabel,
      userOdometerKm: s.userOdometerKm,
      expected: s.expected,
    })),
  }),
);
