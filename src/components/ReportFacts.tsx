// What a signed report says the car's computer reported (docs/signed-report.md).
import { CircleCheck, CircleDashed } from "lucide-react";
import { CODE_STATUS } from "@/lib/rules/codeStatus";
import { odometerText } from "@/lib/rules/format";
import { MONITOR_PLAIN, plainForCode } from "@/lib/rules/plain";
import { flaggedCodesUnread } from "@/lib/rules/unread";
import type { SignedReportPayload } from "@/lib/report/payload";
import { MONITOR_NAMES } from "@/lib/scan/types";
import { CodeStatusKey } from "./CodeStatusKey";
import { ReadOnlyNote } from "./ReadOnlyNote";
import { CodeChip, Field, Notice, Panel, Pill, Row, Rows, SeverityBadge, VinDisplay } from "./ui";

const KINDS = ["stored", "pending", "permanent"] as const;

const MONITOR_STATE = {
  complete: { label: "Complete", Icon: CircleCheck, className: "text-ok" },
  incomplete: { label: "Not finished", Icon: CircleDashed, className: "text-warn" },
} as const;

// A mismatch has innocent causes too (a replaced engine computer, a mis-read label), so the words stay neutral.
const DOOR_MATCH = { true: "Match", false: "Different: check the paperwork", null: "Not compared" } as const;

export function ReportFacts({ report }: { report: SignedReportPayload }) {
  const { units, vehicle, resetEvidence: reset } = report;
  const unread = flaggedCodesUnread(report.redFlags);
  const distance = (km: number | null) => (km === null ? "Not reported" : odometerText(km, units));
  const codes = KINDS.flatMap((kind) => report.dtcs[kind].map((code) => ({ code, kind })));
  const monitors = MONITOR_NAMES.flatMap((name) => {
    const state = report.monitors[name];
    return state && state !== "unsupported" ? [{ name, state }] : [];
  });

  return (
    <>
      {report.demo && <Notice tone="warn">Demo data: a synthetic scan of a demo car, not a real vehicle.</Notice>}
      {unread && <Notice tone="warn">Some checks couldn&apos;t be read. Ask for a second scan.</Notice>}
      <ReadOnlyNote />

      <Panel title={vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() : "Vehicle not identified"} flush>
        {vehicle?.typedByHand && (
          <div className="p-3 pb-0">
            <Notice tone="warn">Year, make and model were typed in by the appraiser, not read from the car.</Notice>
          </div>
        )}
        <dl className="ios-rows">
          <Field label="VIN read from the car" value={report.vinFromEcu ? <VinDisplay vin={report.vinFromEcu} /> : "Not reported"} />
          {report.vinEnteredByUser && <Field label="VIN typed in (not from the car)" value={<VinDisplay vin={report.vinEnteredByUser} />} />}
          {report.bodyVin && (
            <>
              <Field label={`VIN on the door label (${report.bodyVin.source === "barcode" ? "barcode" : "typed in"})`} value={<VinDisplay vin={report.bodyVin.value} />} />
              <Field label="Door label and car's computer" value={DOOR_MATCH[String(report.bodyVin.matchesEcu) as keyof typeof DOOR_MATCH]} />
            </>
          )}
          <Field label="Scanned" value={new Date(report.scannedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} />
          <Field label="Odometer (typed in)" value={distance(report.odometer.userKm)} />
          <Field label="Odometer (from the car)" value={distance(report.odometer.pidKm)} />
          <Field label="Check-engine light" value={report.mil.on ? "On" : unread ? "Not confirmed" : "Off"} />
          <Field label="Scan" value={!report.scanComplete ? "Incomplete: some checks did not run" : unread ? "Finished, but some checks couldn't be read" : "Complete"} />
        </dl>
      </Panel>

      <Panel title="What stood out" aside={report.redFlags.length || undefined} flush={report.redFlags.length > 0}>
        {report.redFlags.length === 0 ? (
          <p className="text-[17px] text-muted">No warnings from this scan.</p>
        ) : (
          <ul className="ios-rows">
            {report.redFlags.map((flag) => (
              <li key={flag.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-headline">{flag.title}</p>
                  <SeverityBadge severity={flag.severity} />
                </div>
                <dl className="mt-1.5 space-y-0.5 text-[15px] leading-5">
                  {flag.evidence.map((e) => (
                    <div key={e.label} className="flex justify-between gap-3">
                      <dt className="text-muted">{e.label}</dt>
                      <dd className="tnum shrink-0 text-right font-medium">{e.value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Fault codes" aside={codes.length || undefined} flush={codes.length > 0}>
        {codes.length === 0 ? (
          <p className="text-[17px] text-muted">{unread ? "Fault codes weren't fully read." : "No fault codes reported."}</p>
        ) : (
          <Rows>
            {codes.map(({ code, kind }) => (
              <Row
                key={`${kind}-${code}`}
                icon={<CodeChip code={code} />}
                label={<span className="block first-letter:uppercase">{plainForCode(code).title}</span>}
                value={<Pill tone={kind === "permanent" ? "bad" : kind === "pending" ? "info" : "warn"}>{CODE_STATUS[kind].label}</Pill>}
              />
            ))}
          </Rows>
        )}
      </Panel>

      <CodeStatusKey kinds={codes.map((c) => c.kind)} />

      <Panel title="Reset history" flush>
        <dl className="ios-rows">
          <Field label="Distance since codes cleared" value={distance(reset.distanceSinceClearedKm)} />
          <Field label="Warm-ups since cleared" value={reset.warmupsSinceCleared?.toString() ?? "Not reported"} />
          <Field label="Distance with light on" value={distance(reset.distanceWithMilKm)} />
        </dl>
      </Panel>

      <Panel title="Self-tests" flush={monitors.length > 0}>
        {monitors.length === 0 ? (
          <p className="text-[17px] text-muted">This car did not report its self-tests.</p>
        ) : (
          <ul className="ios-rows">
            {monitors.map(({ name, state }) => {
              const { label, Icon, className } = MONITOR_STATE[state];
              return (
                <li key={name} className="flex min-h-12 items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[17px] leading-[22px]">{MONITOR_PLAIN[name].label}</span>
                  <span className={`flex items-center gap-1.5 whitespace-nowrap text-[15px] font-medium ${className}`}>
                    <Icon size={18} aria-hidden />
                    {label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
