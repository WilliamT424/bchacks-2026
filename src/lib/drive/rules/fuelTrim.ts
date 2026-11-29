import type { DriveFinding, DriveRecording } from "../types";

export function checkFuelTrim(recording: DriveRecording): DriveFinding | null {
  const highwaySamples = recording.samples.filter(
    (s) => (s.speedKph ?? 0) >= 80 && s.stftPct != null && s.ltftPct != null,
  );

  if (highwaySamples.length < 20) return null;

  const avg =
    highwaySamples.reduce((sum, s) => sum + (s.stftPct ?? 0) + (s.ltftPct ?? 0), 0) /
    highwaySamples.length;

  if (Math.abs(avg) <= 10) return null;

  const title = avg > 0 ? "Fuel mixture lean at highway speed" : "Fuel mixture rich at highway speed";
  const detail =
    avg > 0
      ? `At highway speed the engine computer added ${avg.toFixed(1)} % extra fuel on average to keep the mixture right. More than 10 % points to a problem.`
      : `At highway speed the engine computer took away ${Math.abs(avg).toFixed(1)} % fuel on average. More than 10 % points to a problem.`;

  const likelyCause =
    avg > 0
      ? "Often a vacuum leak, a weak fuel pump or a dirty airflow (MAF) sensor."
      : "Often a leaking injector, a faulty oxygen sensor or high fuel pressure.";

  return {
    id: "DRIVE-FUEL-TRIM",
    severity: "medium",
    title,
    detail,
    likelyCause,
    evidence: [{ label: "Average fuel trim at highway speed", value: `${avg > 0 ? "+" : ""}${avg.toFixed(1)} %` }],
  };
}
