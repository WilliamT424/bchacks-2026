import type { DriveFinding, DriveRecording } from "../types";
  const voltages = runningSamples.map((s) => s.moduleV);
    (s) => s.rpm !== undefined && s.rpm > 500 && s.moduleV !== undefined
    return null;
export function checkCharging(recording: DriveRecording): DriveFinding | null {
  if (runningSamples.length < 10) {

  const min = Math.min(...voltages);
  );
  const avg = voltages.reduce((a, b) => a + b, 0) / voltages.length;
  const max = Math.max(...voltages);

