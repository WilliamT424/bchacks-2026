import type { DriveFinding, DriveRecording } from "../types";

/** Normal charging stays inside these limits while the engine runs. Shared with the live alerts. */
export const CHARGING_MIN_V = 12.8;
export const CHARGING_MAX_V = 15.0;
export const ENGINE_RUNNING_RPM = 500;

const volts = (v: number) => `${v.toFixed(1)} V`;

export function checkCharging(recording: DriveRecording): DriveFinding | null {
  // Only while the engine runs: with it off, the voltage is just the battery's.
  const running = recording.samples.flatMap((s) =>
    s.rpm !== undefined && s.rpm > ENGINE_RUNNING_RPM && s.moduleV !== undefined ? [{ t: s.t, v: s.moduleV }] : [],
  );
  if (running.length < 10) return null;

  const lowest = running.reduce((best, s) => (s.v < best.v ? s : best));
  const max = Math.max(...running.map((s) => s.v));
  const avg = running.reduce((sum, s) => sum + s.v, 0) / running.length;
  const base = { id: "DRIVE-CHARGING", severity: "medium" } as const;

  if (max > CHARGING_MAX_V) {
    return {
      ...base,
      title: "Charging voltage too high",
      detail: `While the engine ran, the voltage reached ${volts(max)}. Normal is 13.5–14.8 V.`,
      likelyCause: "Often a faulty voltage regulator in the alternator.",
      evidence: [{ label: "Highest voltage", value: volts(max) }],
    };
  }
  if (lowest.v < CHARGING_MIN_V) {
    const minutes = Math.round((lowest.t - recording.samples[0].t) / 60000);
    return {
      ...base,
      title: "Battery voltage dropped while driving",
      detail: `The voltage fell to ${volts(lowest.v)} ${minutes} minutes into the drive. Normal is 13.5–14.8 V with the engine running.`,
      likelyCause: "Often a weak alternator or a loose belt.",
      evidence: [
        { label: "Lowest voltage", value: volts(lowest.v) },
        { label: "Average voltage", value: volts(avg) },
      ],
    };
  }
  if (avg < 13.2) {
    return {
      ...base,
      title: "Charging voltage low",
      detail: `While the engine ran, the voltage averaged ${volts(avg)}. Normal is 13.5–14.8 V.`,
      likelyCause: "Often a weak alternator or a worn battery.",
      evidence: [{ label: "Average voltage", value: volts(avg) }],
    };
  }
  return null;
}
