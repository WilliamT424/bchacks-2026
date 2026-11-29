// How to finish an unfinished self-test (readiness monitor), for the findings screen (issues #49 and #168).
// General guidance only: there is no per-vehicle drive-cycle data here, and real drive cycles differ between
// makers, models and years. Nothing here promises a distance or a time. Pure and isomorphic.
//
// What the sources support: DRIVE_CYCLE and the "depends on make and model" wording follow the New York DMV
// page, which gives one generic drive cycle and no steps per self-test. The per-test tips in HINTS are general
// guidance and are not taken from a cited page. Say so wherever they are shown.
// - New York DMV, "What do you mean my car's not ready?": https://dmv.ny.gov/what-do-you-mean-my-cars-not-ready
// - Colorado CDPHE, "Make sure your vehicle is ready for an OBD inspection":
//   https://cdphe.colorado.gov/make-sure-your-vehicle-is-ready-for-an-obd-inspection
import type { MonitorName, ScanResult } from "../scan/types";
import { MONITOR_PLAIN } from "./plain";

export type MonitorHint = { monitor: MonitorName; label: string; hint: string };

export const MONITOR_HINT_NOTE =
  "General guidance: the exact drive cycle differs between makes and models, so a dealer or technician can give the one for this car. A few days of normal city and highway driving often finishes self-tests, but no distance or time is guaranteed. Don't clear codes or disconnect the battery meanwhile, as that restarts them. Follow traffic laws and speed limits.";

export const DRIVE_CYCLE =
  "The New York DMV's generic drive cycle starts with a cold engine and mixes idling, steady highway speed and coasting without braking, with the fuel tank between half and three quarters full. It often has to be done twice, with a cool-down in between, and it may not work for every vehicle.";

export const TIPS_NOTE = "The tips for each self-test are general guidance. They aren't specific to this car or taken from the sources below.";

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

export type DrivingGuidance = {
  /** "unknown": the car reported no self-tests, so nothing can be said about which driving would help. */
  status: "guidance" | "unknown";
  /** Always general: there is no vehicle-specific drive-cycle data. */
  scope: "general";
  vehicleNote: string;
  hints: MonitorHint[];
  driveCycle: string;
  tipsNote: string;
  note: string;
  sources: typeof MONITOR_HINT_SOURCES;
};

/** Guidance for a scan, or null when every self-test the car supports has finished. */
export function drivingGuidance(
  scan: Pick<ScanResult, "monitors">,
  vehicle: { year: number; make: string; model: string } | null,
): DrivingGuidance | null {
  const supported = Object.values(scan.monitors).filter((status) => status && status.state !== "unsupported");
  const hints = monitorHintsForScan(scan);
  if (supported.length > 0 && hints.length === 0) return null;
  return {
    status: supported.length === 0 ? "unknown" : "guidance",
    scope: "general",
    vehicleNote: vehicle
      ? `No drive cycle specific to the ${vehicle.year} ${vehicle.make} ${vehicle.model} is available here. The owner's manual or a dealer may have it.`
      : "The vehicle isn't identified, so no drive cycle specific to it can be given.",
    hints,
    driveCycle: DRIVE_CYCLE,
    tipsNote: TIPS_NOTE,
    note: MONITOR_HINT_NOTE,
    sources: MONITOR_HINT_SOURCES,
  };
}
