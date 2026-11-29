// DEMO DATA: records a scripted demo drive with the real recorder, over the mock car, on a sped-up clock.
// Pure TypeScript, so it runs in the browser.
import { MockTransport } from "../obd/transports/mock";
import { attachDemoDrive, DEMO_DRIVES, demoClock, type DemoDrive } from "../sim/drives";
import { getScenario } from "../sim/scenarios";
import { recordDrive, type RecordOptions } from "./recorder";
import type { DriveRecording } from "./types";

/** The scripted drive for a demo car, found by the VIN its demo scan read. */
export function demoDriveForVin(vin: string | null | undefined): DemoDrive | undefined {
  return DEMO_DRIVES.find((drive) => getScenario(drive.scenarioId)?.vehicle.vin === vin);
}

export async function recordDemoDrive(
  drive: DemoDrive,
  options: Pick<RecordOptions, "signal" | "onSample" | "onDtcCheck"> & {
    /** How many times faster than real time the drive plays. */
    speed: number;
    /** Real pause between rounds of readings. */
    intervalMs?: number;
  },
): Promise<DriveRecording> {
  const scenario = getScenario(drive.scenarioId);
  if (!scenario) throw new Error(`Unknown demo car ${drive.scenarioId}`);

  const transport = new MockTransport(scenario, { latencyMs: [0, 1], fragment: false });
  await transport.connect();
  // As the scan would have left the adapter: echo off, protocol already found.
  transport.ecu.respond("ATE0");
  transport.ecu.respond("0100");

  const clock = demoClock(options.speed);
  const stopFollowing = attachDemoDrive(transport.ecu, drive, clock);
  try {
    return await recordDrive({
      transport,
      supportedPids: Object.fromEntries(scenario.ecus.map((ecu) => [ecu.id, ecu.supportedPids])),
      signal: options.signal,
      onSample: options.onSample,
      onDtcCheck: options.onDtcCheck,
      intervalMs: options.intervalMs ?? 100,
      maxDurationMs: drive.durationMs,
      now: clock,
    });
  } finally {
    stopFollowing();
    await transport.disconnect();
  }
}
