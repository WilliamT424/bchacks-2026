// The 10 LIVE eval cases (PLAN.md §13.7), shared by scripts/eval-ai.ts and the skill-selection unit tests.
// Pure data: importing this calls nothing. Region and units come from the caller (config in the eval).
import { kbLookup } from "../src/lib/ai/kb";
import type { DiagnosisRequest } from "../src/lib/ai/schemas";
import type { MonitorName, MonitorState } from "../src/lib/scan/types";

export type EvalCase = { name: string; request: DiagnosisRequest; groups: string[][]; expectNoFindings?: boolean };

type Env = { region: string; units: "imperial" | "metric" };

const MI = 1.60934;
const done = (names: MonitorName[]) =>
  Object.fromEntries(names.map((n) => [n, { state: "complete" as MonitorState, continuous: ["misfire", "fuelSystem", "components"].includes(n) }]));
const ALL_DONE = done(["misfire", "fuelSystem", "components", "catalyst", "evap", "o2Sensor", "o2Heater"]);
const NOT_CLEARED = { distanceKm: 8000, warmups: 255, minutes: 20000, saturated: { distance: false, warmups: true } };

function req(env: Env, r: Partial<DiagnosisRequest> & Pick<DiagnosisRequest, "vehicle" | "odometerKm">, codes: Array<[string, "stored" | "pending" | "permanent"]>): DiagnosisRequest {
  return {
    dtcs: codes.map(([code, kind]) => ({ code, kind, kb: kbLookup(code) })),
    freezeFrame: null,
    monitors: ALL_DONE,
    sinceCleared: NOT_CLEARED,
    live: { coolantC: 90, rpm: 700, moduleV: 14.1 },
    redFlags: [],
    region: env.region,
    units: env.units,
    ...r,
  };
}
const car = (year: number, make: string, model: string, displacementL: number, cylinders: number) => ({ year, make, model, engine: { displacementL, cylinders } });

export function evalCases(env: Env): EvalCase[] {
  return [
    {
      name: "1. 2014 VW Jetta 1.8T, 112k mi, permanent P0420, cleared recently",
      request: req(env,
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
      request: req(env,
        { vehicle: car(2012, "Ford", "F-150", 5.0, 8), odometerKm: 141_000 * MI, freezeFrame: { dtc: "P0301", rpm: 1850, coolantC: 90, speedKph: 56, loadPct: 42 } },
        [["P0301", "stored"], ["P0300", "stored"], ["P0301", "pending"], ["P0301", "permanent"]],
      ),
      groups: [["ignition coil", "coil"], ["spark plug"], ["injector"]],
    },
    {
      name: "3. 2015 Toyota Camry 2.5, 96k mi, P0171",
      request: req(env, { vehicle: car(2015, "Toyota", "Camry", 2.5, 4), odometerKm: 96_500 * MI }, [["P0171", "stored"]]),
      groups: [["vacuum leak"], ["mass air flow", "maf"], ["fuel pressure", "fuel pump", "fuel filter", "injector"]],
    },
    {
      name: "4. 2015 Toyota Camry 2.5, P0442",
      request: req(env, { vehicle: car(2015, "Toyota", "Camry", 2.5, 4), odometerKm: 96_500 * MI }, [["P0442", "stored"]]),
      groups: [["gas cap", "fuel cap"], ["evap hose", "evap line", "hose"], ["purge", "vent valve", "vent"]],
    },
    {
      name: "5. P0128 (2016 Honda Accord 2.4)",
      request: req(env, { vehicle: car(2016, "Honda", "Accord", 2.4, 4), odometerKm: 120_000 }, [["P0128", "stored"]]),
      groups: [["thermostat"], ["coolant temperature sensor", "coolant temp", "ect sensor"]],
    },
    {
      name: "6. P0300 alone (2013 Chevrolet Malibu 2.5)",
      request: req(env, { vehicle: car(2013, "Chevrolet", "Malibu", 2.5, 4), odometerKm: 150_000 }, [["P0300", "stored"]]),
      groups: [["spark plug", "coil"], ["vacuum leak"], ["fuel"]],
    },
    {
      name: "7. P0700 (2011 Nissan Altima 2.5)",
      request: req(env, { vehicle: car(2011, "Nissan", "Altima", 2.5, 4), odometerKm: 180_000 }, [["P0700", "stored"]]),
      groups: [["transmission control module", "tcm"]],
    },
    {
      name: "8. U0100 (2010 Ford Focus 2.0)",
      request: req(env, { vehicle: car(2010, "Ford", "Focus", 2.0, 4), odometerKm: 200_000 }, [["U0100", "stored"]]),
      groups: [["wiring", "connector", "power", "ground"], ["ecm", "pcm", "engine control module", "powertrain control module"]],
    },
    {
      name: "9. P0562 with 12.0 V while running (2014 Honda Civic 1.8)",
      request: req(env, { vehicle: car(2014, "Honda", "Civic", 1.8, 4), odometerKm: 140_000, live: { coolantC: 88, rpm: 750, moduleV: 12.0 } }, [["P0562", "stored"]]),
      groups: [["alternator"], ["battery"], ["wiring", "ground", "connection"]],
    },
    {
      name: "10. No codes, all monitors complete (2017 Honda Civic 2.0)",
      request: req(env, { vehicle: car(2017, "Honda", "Civic", 2.0, 4), odometerKm: 93_342 }, []),
      groups: [["good news", "no fault", "no trouble code", "no codes", "healthy", "nothing"]],
      expectNoFindings: true,
    },
  ];
}
