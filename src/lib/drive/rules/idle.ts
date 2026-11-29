import type { DriveFinding, DriveRecording } from "../types";

export function checkIdle(recording: DriveRecording): DriveFinding | null {
  const idle = recording.samples.flatMap((s) => (s.speedKph === 0 && s.rpm !== undefined && s.rpm > 400 ? [s.rpm] : []));
  if (idle.length < 20) return null;

  const mean = idle.reduce((sum, rpm) => sum + rpm, 0) / idle.length;
  const sd = Math.sqrt(idle.reduce((sum, rpm) => sum + (rpm - mean) ** 2, 0) / idle.length);
  if (sd <= 80) return null;

  return {
    id: "DRIVE-IDLE",
    severity: "medium",
    title: "Unsteady idle",
    detail: `Stopped with the engine running, the engine speed swung by about ${Math.round(sd)} rpm around ${Math.round(mean)} rpm. A healthy idle holds within about 50 rpm.`,
    likelyCause: "Often a misfire, a vacuum leak or a dirty throttle body.",
    evidence: [
      { label: "Average idle", value: `${Math.round(mean)} rpm` },
      { label: "Variation (standard deviation)", value: `${Math.round(sd)} rpm` },
    ],
  };
}
