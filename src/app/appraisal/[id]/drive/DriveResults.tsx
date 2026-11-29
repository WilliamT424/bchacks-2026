// What one recorded drive showed: headline numbers, then the findings.
import { speedText, tempText } from "@/components/format";
import { Panel, SeverityBadge, severityColor, Stat } from "@/components/ui";
import { driveFindings } from "@/lib/drive/findings";
import { summarizeDrive } from "@/lib/drive/summary";
import type { DriveRecording } from "@/lib/drive/types";
import { KM_PER_MILE } from "@/lib/rules/format";
import type { Units } from "@/lib/rules/types";

// The longest any rule needs before it can speak (the warm-up rule).
const ENOUGH_MS = 10 * 60_000;

export function DriveResults({ recording, units }: { recording: DriveRecording; units: Units }) {
  const summary = summarizeDrive(recording);
  const findings = driveFindings(recording, units);
  const short = recording.durationMs < ENOUGH_MS;

  return (
    <>
      <Panel title="The drive">
        <dl className="grid grid-cols-2 gap-3">
          <Stat label="LENGTH" value={`${summary.minutes} min`} />
          <Stat label="DISTANCE" value={units === "imperial" ? `${(summary.distanceKm / KM_PER_MILE).toFixed(1)} mi` : `${summary.distanceKm} km`} />
          <Stat label="TOP SPEED" value={summary.maxSpeedKph === null ? "Not reported" : speedText(summary.maxSpeedKph, units)} />
          <Stat label="HOTTEST COOLANT" value={summary.maxCoolantC === null ? "Not reported" : tempText(summary.maxCoolantC, units)} />
        </dl>
        {recording.endedBy === "disconnected" && (
          <p className="mt-3 text-sm text-[var(--warn)]">The connection dropped, so the recording stops there.</p>
        )}
      </Panel>

      <h2 className="font-display text-xl font-bold">Findings</h2>
      {short && (
        <p className="text-sm text-[var(--warn)]">
          This drive was short. Some problems only show after 10 minutes or at highway speed, so they weren&apos;t checked.
        </p>
      )}
      {findings.length === 0 && <p>None of the drive checks found a problem. This is not a full mechanical inspection.</p>}
      {findings.map((finding) => (
        <section key={finding.id} className="border bg-[var(--surface)] p-4" style={{ borderColor: severityColor(finding.severity) }}>
          <SeverityBadge severity={finding.severity} />
          <h3 className="font-display mt-2 text-lg font-bold">{finding.title}</h3>
          <p className="mt-2 text-sm leading-6">{finding.detail}</p>
          {finding.likelyCause && <p className="mt-2 text-sm text-[var(--text-muted)]">{finding.likelyCause}</p>}
          <dl className="mt-3 grid gap-2">
            {finding.evidence.map((item) => (
              <Stat key={item.label} label={item.label.toUpperCase()} value={item.value} />
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
