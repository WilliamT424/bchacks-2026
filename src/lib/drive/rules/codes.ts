import type { DriveFinding, DriveRecording } from "../types";

export function checkCodesDuringDrive(recording: DriveRecording): DriveFinding | null {
  const [first, ...later] = recording.dtcChecks;
  if (!first || later.length === 0) return null;

  const baseline = new Set([...first.pending, ...first.stored]);
  // Code → when it first appeared; a Map keeps that order.
  const appeared = new Map<string, number>();
  for (const check of later) {
    for (const code of [...check.pending, ...check.stored]) {
      if (!baseline.has(code) && !appeared.has(code)) appeared.set(code, check.t);
    }
  }
  if (appeared.size === 0) return null;

  const codes = [...appeared.keys()];
  const minute = (t: number) => Math.round((t - first.t) / 60000);
  const one = codes.length === 1;
  return {
    id: "DRIVE-CODES",
    severity: "high",
    title: one ? "A warning code came back during the drive" : "Warning codes came back during the drive",
    detail: `${codes.join(", ")} appeared during the drive, the first ${minute(appeared.get(codes[0])!)} minutes in. The car hadn't reported ${one ? "it" : "them"} at the start.`,
    evidence: codes.map((code) => ({ label: code, value: `first seen at ${minute(appeared.get(code)!)} min` })),
  };
}
