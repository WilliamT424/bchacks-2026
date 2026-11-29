// What one recorded drive showed: headline numbers, then the findings.
import { CircleCheck } from "lucide-react";
import { speedText, tempText } from "@/components/format";
import { IconTile, Notice, Panel, SectionHeader, SeverityBadge, StatTile } from "@/components/ui";
import { driveFindings } from "@/lib/drive/findings";
import { compareSnapshots } from "@/lib/drive/snapshots";
import { summarizeDrive } from "@/lib/drive/summary";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";
import { KM_PER_MILE } from "@/lib/rules/format";
import type { Units } from "@/lib/rules/types";

// The longest any rule needs before it can speak (the warm-up rule).
const ENOUGH_MS = 10 * 60_000;
const NOT_REPORTED = "—";

/** "83 °C" → a big "83" and a small "°C", the way Health shows a reading. */
export function reading(text: string): { value: string; unit?: string } {
  const space = text.lastIndexOf(" ");
  return space > 0 ? { value: text.slice(0, space), unit: text.slice(space + 1) } : { value: text };
}

const dateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const intoDrive = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

function Snapshots({ recording, units, scannedAt }: { recording: DriveRecording; units: Units; scannedAt: string }) {
  const { idle, rolling, rows, omitted } = compareSnapshots(recording, units);
  const context = (sample: DriveSample) =>
    `${intoDrive(sample.t)} into the drive · ${speedText(sample.speedKph ?? 0, units)} · ${(sample.rpm ?? 0).toLocaleString()} rpm`;

  return (
    <Panel
      title="Idle and rolling"
      flush
      note={`Both readings are from this one drive, started ${dateTime(recording.startedAt)}, after the scan of ${dateTime(scannedAt)}. These values move in normal driving, so a difference on its own isn't a fault.`}
    >
      {!idle || !rolling ? (
        <p className="p-4 text-[15px] leading-5">
          {idle
            ? "Nothing to compare: the car didn't get moving after the stopped reading."
            : "Nothing to compare: there is no reading with the car stopped and the engine running."}
        </p>
      ) : (
        <>
          <dl className="space-y-2 p-4 text-[15px] leading-5">
            <div>
              <dt className="font-semibold">At idle</dt>
              <dd className="tnum text-muted">{context(idle)}</dd>
            </div>
            <div>
              <dt className="font-semibold">Rolling</dt>
              <dd className="tnum text-muted">{context(rolling)}</dd>
            </div>
          </dl>
          <dl>
            {rows.map((row) => (
              <div key={row.label} className="ml-4 border-t-[0.5px] border-separator py-3 pr-4 text-[15px] leading-5">
                <div className="flex items-baseline justify-between gap-4">
                  <dt>{row.label}</dt>
                  <dd className="tnum text-right">{row.change}</dd>
                </div>
                <dd className="tnum mt-0.5 text-muted">
                  Idle {row.idle} · Rolling {row.rolling}
                </dd>
              </div>
            ))}
            {omitted.map((item) => (
              <div key={item.label} className="ml-4 border-t-[0.5px] border-separator py-3 pr-4 text-[15px] leading-5">
                <dt>{item.label}</dt>
                <dd className="mt-0.5 text-muted">{item.reason}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Panel>
  );
}

export function DriveResults({ recording, units, scannedAt }: { recording: DriveRecording; units: Units; scannedAt: string }) {
  const summary = summarizeDrive(recording);
  const findings = driveFindings(recording, units);
  const short = recording.durationMs < ENOUGH_MS;
  const missing = summary.maxSpeedKph === null || summary.maxCoolantC === null;

  return (
    <>
      <Panel title="The drive" note={missing ? "“—” means this car didn't report it." : undefined}>
        <dl className="grid grid-cols-2 gap-3">
          <StatTile label="Length" value={String(summary.minutes)} unit="min" />
          <StatTile
            label="Distance"
            {...(units === "imperial" ? { value: (summary.distanceKm / KM_PER_MILE).toFixed(1), unit: "mi" } : { value: String(summary.distanceKm), unit: "km" })}
          />
          <StatTile label="Top speed" {...reading(summary.maxSpeedKph === null ? NOT_REPORTED : speedText(summary.maxSpeedKph, units))} />
          <StatTile label="Hottest coolant" {...reading(summary.maxCoolantC === null ? NOT_REPORTED : tempText(summary.maxCoolantC, units))} />
        </dl>
        {recording.endedBy === "disconnected" && (
          <div className="mt-3">
            <Notice tone="warn">The connection dropped, so the recording stops there.</Notice>
          </div>
        )}
      </Panel>

      <Snapshots recording={recording} units={units} scannedAt={scannedAt} />

      <section className="space-y-3">
        <SectionHeader title="Findings" aside={findings.length || undefined} />
        {short && (
          <Notice tone="warn">
            This drive was short. Some problems only show after 10 minutes or at highway speed, so they weren&apos;t checked.
          </Notice>
        )}
        {findings.length === 0 && (
          <div className="flex items-center gap-3.5 rounded-lg bg-surface p-4">
            <IconTile color="var(--surface-3)">
              <CircleCheck size={18} aria-hidden />
            </IconTile>
            <p className="text-[15px] leading-5">None of the drive checks found a problem. This is not a full mechanical inspection.</p>
          </div>
        )}
        {findings.map((finding) => (
          <section key={finding.id} className="overflow-hidden rounded-lg bg-surface">
            <div className="p-4">
              <SeverityBadge severity={finding.severity} />
              <h3 className="mt-2.5 text-headline">{finding.title}</h3>
              <p className="mt-1 text-[15px] leading-[21px]">{finding.detail}</p>
              {finding.likelyCause && <p className="mt-1.5 text-[15px] leading-[21px] text-muted">{finding.likelyCause}</p>}
            </div>
            {finding.evidence.length > 0 && (
              <dl className="pb-1">
                {finding.evidence.map((item) => (
                  <div key={item.label} className="ml-4 flex items-baseline justify-between gap-4 border-t-[0.5px] border-separator py-3 pr-4 text-[15px] leading-5">
                    <dt>{item.label}</dt>
                    <dd className="tnum text-right text-muted">{item.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))}
      </section>
    </>
  );
}
