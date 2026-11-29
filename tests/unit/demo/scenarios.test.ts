// @vitest-environment node
// Protects the demo scenarios (PLAN.md §9.2): every fixture is a valid ScanResult marked as demo data,
// carries the facts §9.2 requires, and produces the expected red flags and confidence when it goes
// through the server's enrichment (mock fixtures) and rules. One snapshot per scenario of the full
// RedFlag[] output (§20.3).

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateRedFlags } from "@/app/api/_lib/redflags";
import { DEMO_SCENARIO_IDS, demoScanAt, getDemoScenario, listDemoScenarios } from "@/lib/demo";
import { enrichScan } from "@/lib/enrich/enrich";
import { confidenceForScan } from "@/lib/rules/confidence";
import { ScanResultSchema, type ScanResult } from "@/lib/scan/types";

const dir = path.join(process.cwd(), "src/lib/demo/scenarios");
const raw = (id: string) => JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), "utf8")) as Record<string, unknown>;
const scanOf = (id: string): ScanResult => getDemoScenario(id)!.scan!;
const codes = (s: ScanResult, kind: string) => s.dtcs.filter((d) => d.kind === kind).map((d) => d.code);
const monitorState = (s: ScanResult) => Object.fromEntries(Object.entries(s.monitors).map(([k, v]) => [k, v?.state]));

// ISO 3779 check digit (position 9).
function vinCheckDigitValid(vin: string): boolean {
  const map: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
  const weights = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = [...vin].reduce((acc, ch, i) => acc + (/\d/.test(ch) ? Number(ch) : map[ch]) * weights[i], 0);
  const check = sum % 11 === 10 ? "X" : String(sum % 11);
  return vin[8] === check;
}

describe("demo scenario fixtures", () => {
  it("has the seven scenarios, in order, with the hero first", () => {
    expect(listDemoScenarios().map((s) => s.id)).toEqual([...DEMO_SCENARIO_IDS]);
    expect(listDemoScenarios().filter((s) => s.hero).map((s) => s.id)).toEqual(["cleared-jetta"]);
  });

  it.each(DEMO_SCENARIO_IDS.filter((id) => id !== "failed-scan"))("%s is a valid ScanResult, marked as demo data", (id) => {
    const json = raw(id);
    expect(String(json._fixture)).toMatch(/^DEMO DATA/);
    const { _fixture, ...rest } = json;
    void _fixture;
    const parsed = ScanResultSchema.parse(rest);
    // No misspelled keys silently dropped by the schema.
    expect(Object.keys(parsed).sort()).toEqual(Object.keys(rest).sort());
    expect(parsed).toMatchObject({ transport: "mock", scenarioId: id });
    if (parsed.vin.value) expect(vinCheckDigitValid(parsed.vin.value), parsed.vin.value).toBe(true);
  });

  it("failed-scan has no scan, only the browser's error", () => {
    const s = getDemoScenario("failed-scan")!;
    expect(String(raw("failed-scan")._fixture)).toMatch(/^DEMO DATA/);
    expect(s.scan).toBeNull();
    expect(s.failure).toEqual({
      step: "handshake",
      error: { code: "car_not_responding", message: "The car isn't answering.", action: "Turn the ignition ON (engine running is best) and try again." },
    });
  });

  it("the sample in docs/scan-format.md is the hero fixture", () => {
    const doc = fs.readFileSync(path.join(process.cwd(), "docs/scan-format.md"), "utf8");
    const block = /```json\n([\s\S]*?)\n```/.exec(doc)?.[1];
    const { _fixture, ...hero } = raw("cleared-jetta");
    void _fixture;
    expect(JSON.parse(block ?? "null")).toEqual(hero);
  });

  it("demoScanAt restamps the times on a copy", () => {
    const s = getDemoScenario("cleared-jetta")!;
    const fresh = demoScanAt(s, new Date("2026-12-01T10:00:00.000Z"))!;
    expect(fresh).toMatchObject({ finishedAt: "2026-12-01T10:00:00.000Z", startedAt: "2026-12-01T09:59:54.800Z" });
    expect(s.scan!.finishedAt).toBe("2026-11-28T02:10:05.200Z");
  });
});

describe("§9.2 facts", () => {
  it("cleared-jetta (hero)", () => {
    const s = scanOf("cleared-jetta");
    expect(s.vin.value).toBe("3VWD17AJ9EM359623");
    expect(s.odometer).toEqual({ pidKm: null, userKm: 180890 });
    expect(s.mil.on).toBe(false);
    expect([codes(s, "stored"), codes(s, "pending"), codes(s, "permanent")]).toEqual([[], [], ["P0420"]]);
    expect(monitorState(s)).toMatchObject({ catalyst: "incomplete", evap: "incomplete", o2Sensor: "incomplete", o2Heater: "complete", misfire: "complete", fuelSystem: "complete", components: "complete", egrVvt: "unsupported" });
    expect(s.sinceCleared).toMatchObject({ distanceKm: 15, warmups: 2, minutes: 25 });
    expect(s.withMil.distanceKm).toBe(0);
    expect(s).toMatchObject({ engineRunning: true, live: { coolantC: 83, rpm: 680, moduleV: 14.09 }, adapter: { voltage: 14.1 }, freezeFrame: null });
    expect(s.rawLog?.some((line) => /^>04$/.test(line))).toBe(false);
  });

  it("misfire-f150", () => {
    const s = scanOf("misfire-f150");
    expect(s.vin.value).toBe("1FTFW1EFXCFA27431");
    expect(s.mil.on).toBe(true);
    expect([codes(s, "stored"), codes(s, "pending"), codes(s, "permanent")]).toEqual([["P0301", "P0300"], ["P0301"], ["P0301"]]);
    expect(Object.entries(s.monitors).filter(([, m]) => m?.state === "incomplete").map(([k]) => k)).toEqual(["evap"]);
    expect(s.withMil.distanceKm).toBe(140);
    expect(s.sinceCleared).toMatchObject({ distanceKm: 4200, warmups: 255, minutes: 9000 });
    expect(s.freezeFrame).toEqual({ dtc: "P0301", rpm: 1850, coolantC: 90, speedKph: 56, loadPct: 42 });
    expect(s.adapter.voltage).toBe(14.2);
    expect(s.ecus).toEqual(["7E8", "7E9"]);
    expect(s.dtcs.every((d) => d.ecu === "7E8")).toBe(true);
  });

  it("lean-camry", () => {
    const s = scanOf("lean-camry");
    expect(s.vin.value).toBe("4T1BF1FK8FU918274");
    expect(s.mil.on).toBe(true);
    expect([codes(s, "stored"), codes(s, "pending"), codes(s, "permanent")]).toEqual([["P0171", "P0442"], [], ["P0171"]]);
    expect(Object.entries(s.monitors).filter(([, m]) => m?.state === "incomplete").map(([k]) => k)).toEqual(["evap"]);
    expect(s.withMil.distanceKm).toBe(610);
    expect(s.sinceCleared).toMatchObject({ distanceKm: 2500, warmups: 255, minutes: 8000 });
    expect(s.adapter.voltage).toBe(13.9);
    expect(s.ecus).toEqual(["7E8", "7E9"]);
  });

  it("clean-civic", () => {
    const s = scanOf("clean-civic");
    expect(s.vin.value).toBe("2HGFC2F55HH512345");
    expect(s.mil.on).toBe(false);
    expect(s.dtcs).toEqual([]);
    expect(Object.values(s.monitors).every((m) => m?.state !== "incomplete")).toBe(true);
    expect(s.sinceCleared).toMatchObject({ distanceKm: 12000, warmups: 255, minutes: 30000 });
    expect(s.odometer).toEqual({ pidKm: 93342, userKm: 93342 });
    expect(s.supportedPids["7E8"]).toContain("A6");
    expect(s.adapter.voltage).toBe(14.3);
  });

  it("incomplete-scan: VIN unreadable, reset counters unsupported, stopped early", () => {
    const s = scanOf("incomplete-scan");
    expect(s.complete).toBe(false);
    expect(s.vin.value).toBeNull();
    expect(s.sinceCleared).toMatchObject({ distanceKm: null, warmups: null, minutes: null });
    expect(s.errors.map((e) => e.code)).toEqual(["vin_unreadable", "disconnected"]);
  });
});

describe("through the server's enrichment and rules", () => {
  it.each(listDemoScenarios().filter((s) => s.scan).map((s) => [s.id, s] as const))("%s gives the expected flags and confidence", async (_id, s) => {
    const scan = s.scan!;
    const { vehicle, recalls } = await enrichScan(scan, null, { mode: "mock" });
    const flags = evaluateRedFlags(scan, vehicle, recalls);
    expect(flags.map((f) => f.id)).toEqual(s.expected.redFlags);
    expect(confidenceForScan(scan, flags).level).toBe(s.expected.confidence);
    expect(flags).toMatchSnapshot();
  });

  it("the hero rule fires for cleared-jetta", async () => {
    const scan = scanOf("cleared-jetta");
    const { vehicle, recalls } = await enrichScan(scan, null, { mode: "mock" });
    const flags = evaluateRedFlags(scan, vehicle, recalls);
    expect(flags.slice(0, 2).map((f) => f.title)).toEqual(["Hidden fault: P0420 still in memory", "Codes cleared 9 miles ago"]);
  });
});
