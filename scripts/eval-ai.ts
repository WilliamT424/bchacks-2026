// LIVE AI diagnosis eval (PLAN.md §13.7). Human-run only: it calls the real API and costs money.
// Never run it in tests. Usage: npm run eval:ai   (needs Anthropic credentials, e.g. ANTHROPIC_API_KEY)
// Pass bar: 100% schema-valid AI answers, >= 80% of expected cause keywords, 0 part numbers or URLs.
// Writes artifacts/eval-ai-<date>.md.
import fs from "node:fs";
import type { DiagnosisRequest } from "../src/lib/ai/schemas";
import type { MonitorName, MonitorState } from "../src/lib/scan/types";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
process.env.AI_MODE = "live";

// Imported after the env files so config sees their values.
const { diagnose } = await import("../src/lib/ai/diagnose");
const { kbLookup } = await import("../src/lib/ai/kb");
const { DiagnosisSchema } = await import("../src/lib/ai/schemas");
const { openDb } = await import("../src/lib/db/client");
const { config } = await import("../src/lib/config");

type Case = { name: string; request: DiagnosisRequest; groups: string[][]; expectNoFindings?: boolean };

const MI = 1.60934;
const done = (names: MonitorName[]) =>
  Object.fromEntries(names.map((n) => [n, { state: "complete" as MonitorState, continuous: ["misfire", "fuelSystem", "components"].includes(n) }]));
const ALL_DONE = done(["misfire", "fuelSystem", "components", "catalyst", "evap", "o2Sensor", "o2Heater"]);
const NOT_CLEARED = { distanceKm: 8000, warmups: 255, minutes: 20000, saturated: { distance: false, warmups: true } };

function req(r: Partial<DiagnosisRequest> & Pick<DiagnosisRequest, "vehicle" | "odometerKm">, codes: Array<[string, "stored" | "pending" | "permanent"]>): DiagnosisRequest {
  return {
    dtcs: codes.map(([code, kind]) => ({ code, kind, kb: kbLookup(code) })),
    freezeFrame: null,
    monitors: ALL_DONE,
    sinceCleared: NOT_CLEARED,
    live: { coolantC: 90, rpm: 700, moduleV: 14.1 },
    redFlags: [],
    region: config.REGION,
    units: config.UNITS,
    ...r,
  };
}
const car = (year: number, make: string, model: string, displacementL: number, cylinders: number) => ({ year, make, model, engine: { displacementL, cylinders } });

const CASES: Case[] = [
  {
    name: "1. 2014 VW Jetta 1.8T, 112k mi, permanent P0420, cleared recently",
    request: req(
      {
        vehicle: { ...car(2014, "Volkswagen", "Jetta", 1.8, 4), engine: { displacementL: 1.8, cylinders: 4, code: "1.8T" } },
        odometerKm: 112_000 * MI,
        monitors: { ...ALL_DONE, catalyst: { state: "incomplete", continuous: false }, evap: { state: "incomplete", continuous: false }, o2Sensor: { state: "incomplete", continuous: false } },
        sinceCleared: { distanceKm: 15, warmups: 2, minutes: 25, saturated: { distance: false, warmups: false } },
        redFlags: [
          { id: "RF-PERMANENT-ONLY", severity: "high", title: "Hidden fault: P0420 still in memory" },
          { id: "RF-CLEARED-RECENT", severity: "high", title: "Codes cleared 9 miles ago" },
        ],
      },
      [["P0420", "permanent"]],
    ),
    groups: [["catalytic converter", "catalyst"], ["oxygen sensor", "o2 sensor", "o2"], ["exhaust leak"]],
  },
  {
    name: "2. 2012 Ford F-150 5.0, 141k mi, P0301 + P0300, freeze frame 1850 rpm",
    request: req(
      { vehicle: car(2012, "Ford", "F-150", 5.0, 8), odometerKm: 141_000 * MI, freezeFrame: { dtc: "P0301", rpm: 1850, coolantC: 90, speedKph: 56, loadPct: 42 } },
      [["P0301", "stored"], ["P0300", "stored"], ["P0301", "pending"], ["P0301", "permanent"]],
    ),
    groups: [["ignition coil", "coil"], ["spark plug"], ["injector"]],
  },
  {
    name: "3. 2015 Toyota Camry 2.5, 96k mi, P0171",
    request: req({ vehicle: car(2015, "Toyota", "Camry", 2.5, 4), odometerKm: 96_500 * MI }, [["P0171", "stored"]]),
    groups: [["vacuum leak"], ["mass air flow", "maf"], ["fuel pressure", "fuel pump", "fuel filter", "injector"]],
  },
  {
    name: "4. 2015 Toyota Camry 2.5, P0442",
    request: req({ vehicle: car(2015, "Toyota", "Camry", 2.5, 4), odometerKm: 96_500 * MI }, [["P0442", "stored"]]),
    groups: [["gas cap", "fuel cap"], ["evap hose", "evap line", "hose"], ["purge", "vent valve", "vent"]],
  },
  {
    name: "5. P0128 (2016 Honda Accord 2.4)",
    request: req({ vehicle: car(2016, "Honda", "Accord", 2.4, 4), odometerKm: 120_000 }, [["P0128", "stored"]]),
    groups: [["thermostat"], ["coolant temperature sensor", "coolant temp", "ect sensor"]],
  },
  {
    name: "6. P0300 alone (2013 Chevrolet Malibu 2.5)",
    request: req({ vehicle: car(2013, "Chevrolet", "Malibu", 2.5, 4), odometerKm: 150_000 }, [["P0300", "stored"]]),
    groups: [["spark plug", "coil"], ["vacuum leak"], ["fuel"]],
  },
  {
    name: "7. P0700 (2011 Nissan Altima 2.5)",
    request: req({ vehicle: car(2011, "Nissan", "Altima", 2.5, 4), odometerKm: 180_000 }, [["P0700", "stored"]]),
    groups: [["transmission control module", "tcm"]],
  },
  {
    name: "8. U0100 (2010 Ford Focus 2.0)",
    request: req({ vehicle: car(2010, "Ford", "Focus", 2.0, 4), odometerKm: 200_000 }, [["U0100", "stored"]]),
    groups: [["wiring", "connector", "power", "ground"], ["ecm", "pcm", "engine control module", "powertrain control module"]],
  },
  {
    name: "9. P0562 with 12.0 V while running (2014 Honda Civic 1.8)",
    request: req({ vehicle: car(2014, "Honda", "Civic", 1.8, 4), odometerKm: 140_000, live: { coolantC: 88, rpm: 750, moduleV: 12.0 } }, [["P0562", "stored"]]),
    groups: [["alternator"], ["battery"], ["wiring", "ground", "connection"]],
  },
  {
    name: "10. No codes, all monitors complete (2017 Honda Civic 2.0)",
    request: req({ vehicle: car(2017, "Honda", "Civic", 2.0, 4), odometerKm: 93_342 }, []),
    groups: [["good news", "no fault", "no trouble code", "no codes", "healthy", "nothing"]],
    expectNoFindings: true,
  },
];

type Row = { name: string; ok: boolean; source: string; schemaValid: boolean; found: number; total: number; missing: string[]; partNumbersOrUrls: number; ms: number; note: string };
const rows: Row[] = [];

for (const c of CASES) {
  const started = Date.now();
  // A fresh in-memory database per case, so the cache can't hide a regression.
  const result = await diagnose(c.request, { mode: "live", db: openDb(":memory:").db });
  const schemaValid = result.source === "ai" && DiagnosisSchema.safeParse(result.diagnosis).success;
  const d = result.diagnosis;
  const text = (
    c.expectNoFindings
      ? `${d.summaryForCustomer} ${d.summaryForDealer}`
      : d.findings.flatMap((f) => f.causes.flatMap((x) => [x.title, x.why, x.repair, ...x.parts.map((p) => p.partType)])).join(" ")
  ).toLowerCase();
  let found = c.groups.filter((g) => g.some((k) => text.includes(k))).length;
  if (c.expectNoFindings && d.findings.length > 0) found = 0;
  const missing = c.groups.filter((g) => !g.some((k) => text.includes(k))).map((g) => g.join(" / "));
  const partNumbersOrUrls = result.warnings.filter((w) => w.startsWith("Removed")).length;
  rows.push({
    name: c.name,
    ok: schemaValid && found === c.groups.length && partNumbersOrUrls === 0,
    source: result.source,
    schemaValid,
    found,
    total: c.groups.length,
    missing,
    partNumbersOrUrls,
    ms: Date.now() - started,
    note: result.source === "ai" ? "" : (result.notice ?? "") + (result.warnings.length ? ` (${result.warnings.join("; ")})` : ""),
  });
  console.log(`${rows.at(-1)!.ok ? "PASS" : "FAIL"} ${c.name} (${result.source}, ${found}/${c.groups.length} keyword groups)`);
}

const schemaPct = (rows.filter((r) => r.schemaValid).length / rows.length) * 100;
const keywordPct = (rows.reduce((s, r) => s + r.found, 0) / rows.reduce((s, r) => s + r.total, 0)) * 100;
const leaks = rows.reduce((s, r) => s + r.partNumbersOrUrls, 0);
const pass = schemaPct === 100 && keywordPct >= 80 && leaks === 0;

const date = new Date().toISOString().slice(0, 10);
const md = [
  `# AI diagnosis eval, ${date}`,
  "",
  `Model: \`${config.AI_MODEL_DIAGNOSE}\` · units: ${config.UNITS} · region: ${config.REGION}`,
  "",
  `**${pass ? "PASS" : "FAIL"}**: schema-valid AI answers ${schemaPct.toFixed(0)}% (need 100%), cause keywords ${keywordPct.toFixed(0)}% (need ≥ 80%), part numbers/URLs removed ${leaks} (need 0).`,
  "",
  "| Case | Result | Source | Keywords | Missing | Part #/URLs | Time |",
  "|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.name} | ${r.ok ? "pass" : "fail"} | ${r.source} | ${r.found}/${r.total} | ${r.missing.join("; ") || "-"} | ${r.partNumbersOrUrls} | ${(r.ms / 1000).toFixed(1)} s |`),
  "",
  ...rows.filter((r) => r.note).map((r) => `- ${r.name}: ${r.note}`),
  "",
].join("\n");

fs.mkdirSync("artifacts", { recursive: true });
const out = `artifacts/eval-ai-${date}.md`;
fs.writeFileSync(out, md);
console.log(`\n${pass ? "PASS" : "FAIL"}: schema ${schemaPct.toFixed(0)}%, keywords ${keywordPct.toFixed(0)}%, leaks ${leaks}. Report: ${out}`);
process.exitCode = pass ? 0 : 1;
