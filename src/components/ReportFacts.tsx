// What a signed report says the car's computer reported (docs/signed-report.md).
import { CircleCheck, CircleDashed } from "lucide-react";
import { odometerText } from "@/lib/rules/format";
import { MONITOR_PLAIN, plainForCode } from "@/lib/rules/plain";
import type { SignedReportPayload } from "@/lib/report/payload";
import { MONITOR_NAMES } from "@/lib/scan/types";
import { CodeChip, Field, Notice, Panel, Pill, Row, Rows, SeverityBadge, VinDisplay } from "./ui";

const KINDS = [
  ["stored", "Stored"],
  ["pending", "Pending"],
  ["permanent", "Permanent"],
] as const;

const MONITOR_STATE = {
  complete: { label: "Complete", Icon: CircleCheck, color: "var(--ok)" },
  incomplete: { label: "Not finished", Icon: CircleDashed, color: "var(--warn)" },
} as const;

export function ReportFacts({ report }: { report: SignedReportPayload }) {
  const { units, vehicle, resetEvidence: reset } = report;
  const distance = (km: number | null) => (km === null ? "Not reported" : odometerText(km, units));
  const codes = KINDS.flatMap(([kind, label]) => report.dtcs[kind].map((code) => ({ code, kind, label })));
  const monitors = MONITOR_NAMES.flatMap((name) => {
    const state = report.monitors[name];
    return state && state !== "unsupported" ? [{ name, state }] : [];
  });

  return (
    <>
      {report.demo && <Notice tone="warn">Demo data: a synthetic scan of a demo car, not a real vehicle.</Notice>}

      <Panel title={vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() : "Vehicle not identified"} flush>
        {vehicle?.typedByHand && (
          <div className="border-b border-separator p-3">
            <Notice tone="warn">Year, make and model were typed in by the appraiser, not read from the car.</Notice>
          </div>
        )}
        <dl className="divide-y divide-separator">
          <Field label="VIN read from the car" value={report.vinFromEcu ? <VinDisplay vin={report.vinFromEcu} /> : "Not reported"} />
          {report.vinEnteredByUser && <Field label="VIN typed in (not from the car)" value={<VinDisplay vin={report.vinEnteredByUser} />} />}
          <Field label="Scanned" value={new Date(report.scannedAt).toLocaleString()} />
          <Field label="Odometer (typed in)" value={distance(report.odometer.userKm)} />
          <Field label="Odometer (from the car)" value={distance(report.odometer.pidKm)} />
          <Field label="Check-engine light" value={report.mil.on ? "On" : "Off"} />
          <Field label="Scan" value={report.scanComplete ? "Complete" : "Incomplete: some checks did not run"} />
        </dl>
      </Panel>

      <Panel title="What stood out" flush={report.redFlags.length > 0}>
        {report.redFlags.length === 0 ? (
          <p className="text-muted">No warnings from this scan.</p>
        ) : (
          <ul className="divide-y divide-separator">
            {report.redFlags.map((flag) => (
              <li key={flag.id} className="p-4">
                <SeverityBadge severity={flag.severity} />
                <p className="mt-2 font-semibold">{flag.title}</p>
                <ul className="mt-1 space-y-0.5 text-[15px] text-muted">
                  {flag.evidence.map((e) => (
                    <li key={e.label}>
                      {e.label}: <span className="tnum font-medium text-fg">{e.value}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Fault codes" aside={codes.length || undefined} flush={codes.length > 0}>
        {codes.length === 0 ? (
          <p className="text-muted">No fault codes reported.</p>
        ) : (
          <Rows>
            {codes.map(({ code, kind, label }) => (
              <Row
                key={`${kind}-${code}`}
                icon={<CodeChip code={code} />}
                label={<span className="block first-letter:uppercase">{plainForCode(code).title}</span>}
                value={<Pill tone={kind === "permanent" ? "bad" : kind === "pending" ? "info" : "warn"}>{label}</Pill>}
              />
            ))}
          </Rows>
        )}
      </Panel>

      <Panel title="Reset history" flush>
        <dl className="divide-y divide-separator">
          <Field label="Distance since codes cleared" value={distance(reset.distanceSinceClearedKm)} />
          <Field label="Warm-ups since cleared" value={reset.warmupsSinceCleared?.toString() ?? "Not reported"} />
          <Field label="Distance with light on" value={distance(reset.distanceWithMilKm)} />
        </dl>
      </Panel>

      <Panel title="Self-tests" flush={monitors.length > 0}>
        {monitors.length === 0 ? (
          <p className="text-muted">This car did not report its self-tests.</p>
        ) : (
          <ul className="divide-y divide-separator">
            {monitors.map(({ name, state }) => {
              const { label, Icon, color } = MONITOR_STATE[state];
              return (
                <li key={name} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
                  <span>{MONITOR_PLAIN[name].label}</span>
                  <span className="flex items-center gap-1.5 whitespace-nowrap text-[15px]" style={{ color }}>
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
