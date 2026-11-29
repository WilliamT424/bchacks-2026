// What a signed report says the car's computer reported (docs/signed-report.md).
import { odometerText } from "@/lib/rules/format";
import { MONITOR_PLAIN, plainForCode } from "@/lib/rules/plain";
import type { SignedReportPayload } from "@/lib/report/payload";
import { MONITOR_NAMES } from "@/lib/scan/types";
import { CodeChip, Panel, SeverityBadge, Stat } from "./ui";

const KINDS = [
  ["stored", "Stored"],
  ["pending", "Pending"],
  ["permanent", "Permanent"],
] as const;

const STATE_LABEL = { complete: "✓ Complete", incomplete: "◔ Not finished", unsupported: "– Not supported" } as const;

export function ReportFacts({ report }: { report: SignedReportPayload }) {
  const { units, vehicle, resetEvidence: reset } = report;
  const distance = (km: number | null) => (km === null ? "Not reported" : odometerText(km, units));
  const codes = KINDS.flatMap(([kind, label]) => report.dtcs[kind].map((code) => ({ code, label })));
  const monitors = MONITOR_NAMES.flatMap((name) => {
    const state = report.monitors[name];
    return state && state !== "unsupported" ? [{ name, state }] : [];
  });

  return (
    <>
      {report.demo && (
        <p className="border border-[var(--warn)] p-3 text-sm font-semibold">
          Demo data: a synthetic scan of a demo car, not a real vehicle.
        </p>
      )}

      <Panel title={vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() : "Vehicle not identified"}>
        {vehicle?.typedByHand && (
          <p className="mb-3 text-sm font-semibold text-[var(--warn)]">
            Year, make and model were typed in by the appraiser, not read from the car.
          </p>
        )}
        <dl className="grid gap-3 sm:grid-cols-2">
          <Stat label="VIN READ FROM THE CAR" value={report.vinFromEcu ?? "Not reported"} />
          {report.vinEnteredByUser && <Stat label="VIN TYPED IN (NOT FROM THE CAR)" value={report.vinEnteredByUser} />}
          <Stat label="SCANNED" value={new Date(report.scannedAt).toLocaleString()} />
          <Stat label="ODOMETER (TYPED IN)" value={distance(report.odometer.userKm)} />
          <Stat label="ODOMETER (FROM THE CAR)" value={distance(report.odometer.pidKm)} />
          <Stat label="CHECK-ENGINE LIGHT" value={report.mil.on ? "On" : "Off"} />
          <Stat label="SCAN" value={report.scanComplete ? "Complete" : "Incomplete: some checks did not run"} />
        </dl>
      </Panel>

      <Panel title="What stood out">
        {report.redFlags.length === 0 ? (
          <p className="text-[var(--text-muted)]">No warnings from this scan.</p>
        ) : (
          <ul className="space-y-4">
            {report.redFlags.map((flag) => (
              <li key={flag.id}>
                <SeverityBadge severity={flag.severity} />
                <p className="mt-1 font-semibold">{flag.title}</p>
                <ul className="mt-1 text-sm text-[var(--text-muted)]">
                  {flag.evidence.map((e) => (
                    <li key={e.label}>
                      {e.label}: {e.value}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Fault codes">
        {codes.length === 0 ? (
          <p className="text-[var(--text-muted)]">No fault codes reported.</p>
        ) : (
          <ul className="space-y-3">
            {codes.map(({ code, label }) => (
              <li key={`${label}-${code}`} className="flex flex-wrap items-center gap-3">
                <CodeChip code={code} />
                <span className="font-mono-code text-xs text-[var(--text-muted)]">{label}</span>
                <span className="w-full text-sm first-letter:uppercase">{plainForCode(code).title}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Reset history">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Stat label="DISTANCE SINCE CODES CLEARED" value={distance(reset.distanceSinceClearedKm)} />
          <Stat label="WARM-UPS SINCE CLEARED" value={reset.warmupsSinceCleared?.toString() ?? "Not reported"} />
          <Stat label="DISTANCE WITH LIGHT ON" value={distance(reset.distanceWithMilKm)} />
        </dl>
      </Panel>

      <Panel title="Self-tests">
        <ul className="grid gap-x-8 sm:grid-cols-2">
          {monitors.map(({ name, state }) => (
            <li key={name} className="flex items-center justify-between gap-4 border-b border-[var(--border)] py-3">
              <span className="text-sm leading-5">{MONITOR_PLAIN[name].label}</span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 font-mono-code text-[11px] ${
                  state === "complete"
                    ? "bg-[color:var(--ok)]/10 text-[var(--ok)]"
                    : state === "incomplete"
                      ? "bg-[color:var(--warn)]/10 text-[var(--warn)]"
                      : "bg-[var(--surface-2)] text-[var(--text-faint)]"
                }`}
              >
                {state === "complete" ? "Complete" : state === "incomplete" ? "Incomplete" : "Unsupported"}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
