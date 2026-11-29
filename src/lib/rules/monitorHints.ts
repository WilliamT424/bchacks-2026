// How to finish an unfinished self-test (readiness monitor), for the findings screen (issue #49).
// General guidance only: real drive cycles differ between makers, models and years, and a technician or
// dealer can give the exact one. Pure and isomorphic.
//
// Sources (the generic drive cycle and the "a few days of normal driving" advice):
// - New York DMV, "What do you mean my car's not ready?": https://dmv.ny.gov/what-do-you-mean-my-cars-not-ready
// - Colorado CDPHE, "Make sure your vehicle is ready for an OBD inspection":
//   https://cdphe.colorado.gov/make-sure-your-vehicle-is-ready-for-an-obd-inspection
import type { MonitorName, ScanResult } from "../scan/types";
import { MONITOR_PLAIN } from "./plain";

export type MonitorHint = { monitor: MonitorName; label: string; hint: string };

export const MONITOR_HINT_NOTE =
  "General guidance: the exact drive cycle differs between makers, so a dealer or technician can give the one for this car. Usually a few days of normal city and highway driving finishes these. Don't clear codes or disconnect the battery meanwhile, as that restarts them. Follow speed limits.";

export const MONITOR_HINT_SOURCES = [
  { title: "New York DMV: What do you mean my car's not ready?", url: "https://dmv.ny.gov/what-do-you-mean-my-cars-not-ready" },
  { title: "Colorado CDPHE: Make sure your vehicle is ready for an OBD inspection", url: "https://cdphe.colorado.gov/make-sure-your-vehicle-is-ready-for-an-obd-inspection" },
] as const;

const HINTS: Record<MonitorName, string> = {
  misfire: "Checked during normal driving. A mix of city and highway driving usually finishes it.",
  fuelSystem: "Checked during normal driving once the engine is warm.",
  components: "Checked during normal driving once the engine is warm.",
  catalyst: "Drive at a steady highway speed for several minutes once the engine is fully warm.",
  heatedCatalyst: "Start the car cold, then drive at a steady speed once it warms up.",
  evap: "Often needs the car parked overnight (a cold start the next morning) with the fuel tank between a quarter and three quarters full.",
  secondaryAir: "Start the car cold (parked for several hours) and let it idle for a couple of minutes.",
  acRefrigerant: "Run the air conditioning during a normal drive.",
  o2Sensor: "Drive at a steady speed for a few minutes, then let the warm engine idle for a minute.",
  o2Heater: "Start the car cold and let it idle for a couple of minutes.",
  egrVvt: "Once warm, ease off the accelerator and coast down from highway speed without braking a few times.",
  nmhcCatalyst: "Diesel: drive at a steady highway speed for several minutes once fully warm.",
  noxScr: "Diesel: a longer steady drive once fully warm, with diesel exhaust fluid topped up.",
  boostPressure: "Diesel or turbo: normal driving with some steady acceleration once warm.",
  exhaustGasSensor: "Diesel: a longer steady drive once fully warm.",
  pmFilter: "Diesel: a longer highway drive lets the particulate filter clean itself and finish the test.",
};

export function monitorHint(monitor: MonitorName): MonitorHint {
  return { monitor, label: MONITOR_PLAIN[monitor].label, hint: HINTS[monitor] };
}

// Hints for every unfinished self-test in a scan, in scan order. Empty when all are finished.
export function monitorHintsForScan(scan: Pick<ScanResult, "monitors">): MonitorHint[] {
  return (Object.entries(scan.monitors) as Array<[MonitorName, { state: string } | undefined]>)
    .filter(([, status]) => status?.state === "incomplete")
    .map(([name]) => monitorHint(name));
}
