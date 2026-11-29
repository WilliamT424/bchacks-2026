// Drive rule: a fault code was absent at the start and appeared later in the drive (team update, idea 2).
import type { DriveFinding, DriveRecording } from "../types";

/**
 * PLAN.md §11 – flag a fault code that was absent in the first code check
 * but appears in any later check (i.e. a "code came back" during the drive).
 * Returns null when no such code is found.
 */
export function codesCameBack(recording: DriveRecording): DriveFinding | null {
  const checks = recording.dtcChecks;
  if (checks.length < 2) return null;

  const initial = new Set([...checks[0].pending, ...checks[0].stored]);

  for (let i = 1; i < checks.length; i++) {
    for (const code of [...checks[i].pending, ...checks[i].stored]) {
      if (!initial.has(code)) {
        return {
          id: "DRIVE-CODES-CAME-BACK",
          severity: "high",
          title: "A fault code appeared during the drive",
          detail: `Code ${code} was not present at the start of the drive but was read at t=${checks[i].t} ms.`,
          evidence: [
            { label: "Code", value: code },
            { label: "First seen in check", value: `${i}` },
            { label: "Time", value: `${checks[i].t} ms` },
          ],
        };
      }
    }
  }

  return null;
}
