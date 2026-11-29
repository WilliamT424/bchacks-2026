import type { DriveFinding, DriveRecording } from "../types";

/**
 * Flag an unsteady idle. An "idle" reading is one taken while stopped (exactly 0 km/h) with the engine
 * running above 400 rpm; a healthy idle holds its speed within a few tens of rpm. We only report when the
 * spread of those readings is large (population standard deviation over 80 rpm). Wording follows PLAN.md §5:
 * it describes what was measured and never accuses anyone; `likelyCause` says "often", because a symptom
 * isn't a diagnosis.
 */
export function checkIdle(recording: DriveRecording): DriveFinding | null {
  const rpms: number[] = [];
  for (const s of recording.samples) {
    if (s.speedKph === 0 && s.rpm !== undefined && s.rpm > 400) rpms.push(s.rpm);
  }
  if (rpms.length < 20) return null;

  const n = rpms.length;
  const mean = rpms.reduce((sum, r) => sum + r, 0) / n;
  const sd = Math.sqrt(rpms.reduce((sum, r) => sum + (r - mean) ** 2, 0) / n);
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