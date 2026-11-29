// The demo cars (PLAN.md §9.2). The facts here are the spec: tests check that scanning each one gives them back.
// All VINs are synthetic: valid check digits, not real cars. Values the spec doesn't fix (idle load, run time)
// are plausible for a warm idling engine. Pure TypeScript.

import type { Scenario, ScenarioEcu } from "./scenario";

const MILES_TO_KM = 1.609344;
const km = (miles: number) => Math.round(miles * MILES_TO_KM);

/** A transmission ECU that answers the basics and has no codes; it exercises multi-ECU merging (§9.2). */
const transmission: ScenarioEcu = {
  id: "7E9",
  supportedPids: ["01"],
  supportsPermanent: false,
  mil: false,
  ignition: "spark",
  stored: [],
  pending: [],
  permanent: [],
  monitors: {},
  values: {},
};

/** Hero: looks perfect, codes cleared 9 miles ago, permanent P0420 (§9.2, Appendix B.1). */
const clearedJetta: Scenario = {
  id: "cleared-jetta",
  title: "Looks perfect… or is it?",
  description: "2014 Volkswagen Jetta 1.8T. Warning light off. Codes were cleared 9 miles ago.",
  hero: true,
  adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 14.1 },
  vehicle: { vin: "3VWD17AJ9EM359623", userOdometerKm: 180890, engineRunning: true },
  ecus: [
    {
      id: "7E8",
      // 0100 → BE 3F A8 13, 0120 → 80 01 80 01, 0140 → 40 0C 00 00 (Appendix B.1)
      supportedPids: ["01", "03", "04", "05", "06", "07", "0B", "0C", "0D", "0E", "0F", "10", "11", "13", "15", "1C", "1F", "21", "30", "31", "42", "4D", "4E"],
      supportsPermanent: true,
      mil: false,
      ignition: "spark",
      stored: [],
      pending: [],
      permanent: ["P0420"],
      monitors: {
        misfire: "complete",
        fuelSystem: "complete",
        components: "complete",
        catalyst: "incomplete",
        evap: "incomplete",
        o2Sensor: "incomplete",
        o2Heater: "complete",
      },
      values: {
        loadPct: 20,
        coolantC: 83,
        rpm: 680,
        speedKph: 0,
        runtimeS: 412,
        moduleV: 14.09,
        milDistanceKm: 0,
        milMinutes: 0,
        clearedDistanceKm: 15,
        clearedWarmups: 2,
        clearedMinutes: 25,
      },
    },
  ],
  fixtures: { vpic: "cleared-jetta", recalls: "cleared-jetta", diagnosis: "cleared-jetta", parts: "cleared-jetta" },
};

/** Obvious misfire, warning light on (§9.2, Appendix B.2). */
const misfireF150: Scenario = {
  id: "misfire-f150",
  title: "Rough idle, light on",
  description: "2012 Ford F-150 5.0 V8 with a cylinder 1 misfire.",
  adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 14.2 },
  vehicle: { vin: "1FTFW1EFXCFA27431", userOdometerKm: km(141000), engineRunning: true },
  ecus: [
    {
      id: "7E8",
      supportedPids: ["01", "03", "04", "05", "06", "07", "0C", "0D", "0E", "0F", "10", "11", "13", "15", "1C", "1F", "21", "2F", "30", "31", "42", "4D", "4E"],
      supportsPermanent: true,
      mil: true,
      ignition: "spark",
      stored: ["P0301", "P0300"],
      pending: ["P0301"],
      permanent: ["P0301"],
      monitors: {
        misfire: "complete",
        fuelSystem: "complete",
        components: "complete",
        catalyst: "complete",
        evap: "incomplete",
        o2Sensor: "complete",
        o2Heater: "complete",
        egrVvt: "complete",
      },
      values: {
        loadPct: 24,
        coolantC: 88,
        rpm: 640,
        speedKph: 0,
        runtimeS: 300,
        fuelPct: 55,
        moduleV: 14.18,
        milDistanceKm: 140,
        milMinutes: 260,
        clearedDistanceKm: 4200,
        clearedWarmups: 255,
        clearedMinutes: 9000,
      },
      freezeFrame: { dtc: "P0301", rpm: 1850, coolantC: 90, speedKph: 56, loadPct: 42 },
    },
    transmission,
  ],
  fixtures: { vpic: "misfire-f150", recalls: "misfire-f150", diagnosis: "misfire-f150", parts: "misfire-f150" },
};

/** Two common, cheap-ish faults (§9.2, Appendix B.3). */
const leanCamry: Scenario = {
  id: "lean-camry",
  title: "Running lean, small EVAP leak",
  description: "2015 Toyota Camry 2.5 with a lean condition and an EVAP leak.",
  adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 13.9 },
  vehicle: { vin: "4T1BF1FK8FU918274", userOdometerKm: km(96500), engineRunning: true },
  ecus: [
    {
      id: "7E8",
      supportedPids: ["01", "03", "04", "05", "06", "07", "0C", "0D", "0E", "0F", "10", "11", "13", "15", "1C", "1F", "21", "2F", "30", "31", "42", "4D", "4E"],
      supportsPermanent: true,
      mil: true,
      ignition: "spark",
      stored: ["P0171", "P0442"],
      pending: [],
      permanent: ["P0171"],
      monitors: {
        misfire: "complete",
        fuelSystem: "complete",
        components: "complete",
        catalyst: "complete",
        evap: "incomplete",
        o2Sensor: "complete",
        o2Heater: "complete",
        egrVvt: "complete",
      },
      values: {
        loadPct: 22,
        coolantC: 90,
        rpm: 700,
        speedKph: 0,
        runtimeS: 540,
        fuelPct: 40,
        moduleV: 13.86,
        milDistanceKm: 610,
        milMinutes: 1100,
        clearedDistanceKm: 2500,
        clearedWarmups: 255,
        clearedMinutes: 8000,
      },
    },
    transmission,
  ],
  fixtures: { vpic: "lean-camry", recalls: "lean-camry", diagnosis: "lean-camry", parts: "lean-camry" },
};

const civicEngine: ScenarioEcu = {
  id: "7E8",
  supportedPids: ["01", "03", "04", "05", "06", "07", "0C", "0D", "0E", "0F", "10", "11", "13", "15", "1C", "1F", "21", "2F", "30", "31", "42", "4D", "4E", "A6"],
  supportsPermanent: true,
  mil: false,
  ignition: "spark",
  stored: [],
  pending: [],
  permanent: [],
  monitors: {
    misfire: "complete",
    fuelSystem: "complete",
    components: "complete",
    catalyst: "complete",
    evap: "complete",
    o2Sensor: "complete",
    o2Heater: "complete",
    egrVvt: "complete",
  },
  values: {
    loadPct: 18,
    coolantC: 86,
    rpm: 720,
    speedKph: 0,
    runtimeS: 380,
    fuelPct: 62,
    moduleV: 14.28,
    odometerKm: 93342,
    milDistanceKm: 0,
    milMinutes: 0,
    clearedDistanceKm: 12000,
    clearedWarmups: 255,
    clearedMinutes: 30000,
  },
};

/** A clean car, so the app isn't only ever finding problems (§9.2, Appendix B.3). */
const cleanCivic: Scenario = {
  id: "clean-civic",
  title: "Clean bill of health",
  description: "2017 Honda Civic 2.0. No codes, every self-test finished, odometer matches.",
  adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 14.3 },
  vehicle: { vin: "2HGFC2F55HH512345", userOdometerKm: 93342, engineRunning: true },
  ecus: [civicEngine],
  fixtures: { vpic: "clean-civic", recalls: "clean-civic", diagnosis: "clean-civic", parts: "clean-civic" },
};

/** The same Civic, but the engine computer's odometer disagrees with the dashboard (§9.2, P1). */
const odoMismatchCivic: Scenario = {
  ...cleanCivic,
  id: "odo-mismatch-civic",
  title: "Odometer doesn't add up",
  description: "2017 Honda Civic 2.0. The engine computer remembers far more kilometres than the dashboard shows.",
  ecus: [{ ...civicEngine, values: { ...civicEngine.values, odometerKm: 141200 } }],
};

/** Ignition off: the car never answers (§9.2). */
const noConnect: Scenario = {
  id: "no-connect",
  title: "Ignition off",
  description: "The adapter works, but the car doesn't answer. Tests the error screen.",
  adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 12.4, behavior: { failInit: "UNABLE_TO_CONNECT" } },
  vehicle: { vin: null, userOdometerKm: 100000, engineRunning: false },
  ecus: [],
  fixtures: { vpic: "none", recalls: "none", diagnosis: "none", parts: "none" },
};

/** The hero car, but Bluetooth drops after 12 commands (§9.2). Tests partial results and resume. */
const dropMidScan: Scenario = {
  ...clearedJetta,
  id: "drop-mid-scan",
  title: "Bluetooth drops mid-scan",
  description: "The hero Jetta, but the connection is lost partway through the scan.",
  hero: false,
  adapter: { ...clearedJetta.adapter, behavior: { disconnectAfterCommands: 12 } },
};

export const SCENARIOS: readonly Scenario[] = [
  clearedJetta,
  misfireF150,
  leanCamry,
  cleanCivic,
  odoMismatchCivic,
  noConnect,
  dropMidScan,
];

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id);
}
