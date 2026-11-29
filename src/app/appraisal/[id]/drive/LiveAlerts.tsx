// The live alerts under the readings while a test drive records. Nothing here asks for a tap: it is for a
// passenger, or to read once parked.
import { SectionHeader, SeverityBadge } from "@/components/ui";
import type { LiveCheck } from "@/lib/drive/alerts";
import { joinList } from "@/lib/rules/format";

export function LiveAlerts({ check, waiting }: { check: LiveCheck; waiting: boolean }) {
  const { alerts, unchecked } = check;
  return (
    <section className="space-y-3">
      <SectionHeader title="Live alerts" />
      <div aria-live="polite" className="space-y-3">
        {alerts.map((alert) => (
          <div key={alert.id} className="rounded-lg bg-surface p-4">
            <SeverityBadge severity={alert.severity} />
            <h3 className="mt-2.5 text-headline">{alert.title}</h3>
            <p className="mt-1 text-[15px] leading-[21px]">{alert.detail}</p>
          </div>
        ))}
        {alerts.length === 0 && (
          <p className="rounded-lg bg-surface p-4 text-[15px] leading-5">
            {waiting
              ? "Waiting for current readings."
              : unchecked.length === 2
                ? "No live check can run on the current readings."
                : "Nothing flagged in the current readings."}
          </p>
        )}
      </div>
      <p className="px-4 text-[13px] leading-[18px] text-muted">
        {!waiting && unchecked.length > 0 && `Not checked right now: ${joinList(unchecked)}. `}
        General guidance, not this car&apos;s specification or a diagnosis. For a passenger, or to read once parked.
      </p>
    </section>
  );
}
