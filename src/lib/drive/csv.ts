// Drive recording as CSV, so the team can look at a real drive in a spreadsheet (team update, idea 2).
// Pure TypeScript.
import type { DriveRecording, DriveSample } from "./types";

const COLUMNS: Array<keyof DriveSample | "t"> = [
  "t",
  "speedKph",
  "rpm",
  "coolantC",
  "moduleV",
  "loadPct",
  "throttlePct",
  "stftPct",
  "ltftPct",
  "mafGs",
];

const HEADER = "seconds,speedKph,rpm,coolantC,moduleV,loadPct,throttlePct,stftPct,ltftPct,mafGs";

/** A missing reading is an empty cell; `0` is a real reading and is kept. */
function cell(sample: DriveSample, key: keyof DriveSample): string {
  const value = sample[key];
  return typeof value === "number" ? String(value) : "";
}

export function driveToCsv(recording: DriveRecording): string {
  const rows = recording.samples.map((sample) => COLUMNS.map((key) => (key === "t" ? (sample.t / 1000).toFixed(1) : cell(sample, key))).join(","));
  return [HEADER, ...rows].join("\n") + "\n";
}
