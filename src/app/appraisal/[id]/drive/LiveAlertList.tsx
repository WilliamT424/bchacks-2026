// The alerts shown while the drive records. Nothing here needs a tap, a sound or a reply from the driver.
import { useEffect, useState } from "react";
import { Notice, Panel, SeverityBadge } from "@/components/ui";
import { ALERT_STALE_MS, liveAlerts } from "@/lib/drive/alerts";
import type { DriveSample } from "@/lib/drive/types";
import type { Units } from "@/lib/rules/types";

export function LiveAlertList({ samples, units }: { samples: DriveSample[]; units: Units }) {
  const [staleSamples, setStaleSamples] = useState<DriveSample[] | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setStaleSamples(samples), ALERT_STALE_MS);
    return () => clearTimeout(timer);
  }, [samples]);

  const stale = samples.length > 0 && staleSamples === samples;
  const { alerts, unchecked } = liveAlerts(samples, units);

  return (
    <Panel
      title="Live alerts"
      note="For a passenger, or when parked. General guidance, not this car maker's limits, and not a diagnosis."
    >
      {stale ? (
        <Notice tone="warn">No new readings, so there are no current alerts.</Notice>
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div key={alert.id}>
              <SeverityBadge severity={alert.severity} />
              <h3 className="mt-2 text-headline">{alert.title}</h3>
              <p className="mt-1 text-[15px] leading-[21px]">{alert.observed}</p>
              <p className="mt-1 text-[15px] leading-[21px] text-muted">{alert.basis}</p>
            </div>
          ))}
          {alerts.length === 0 && (
            <p className="text-[15px] leading-5 text-muted">
              {unchecked.length === 2 ? "Nothing to check in the latest readings." : "No alerts from the latest readings."}
            </p>
          )}
          {unchecked.length > 0 && <p className="text-[13px] leading-[18px] text-muted">Not checked: {unchecked.join(" and ")}.</p>}
        </div>
      )}
    </Panel>
  );
}
