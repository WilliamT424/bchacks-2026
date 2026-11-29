// Driving that may finish the unfinished self-tests (issues #49, #168). All the words come from the server.
import { Panel } from "@/components/ui";
import type { DrivingGuidance } from "@/lib/rules/monitorHints";

export function DrivingHelp({ guidance }: { guidance: DrivingGuidance }) {
  const unknown = guidance.status === "unknown";
  return (
    <Panel title="Driving to finish self-tests" aside="General guidance" note={guidance.note}>
      <div className="space-y-3 text-[15px] leading-5">
        {unknown ? (
          <p>This car didn&apos;t report its self-tests, so we can&apos;t say which driving may help.</p>
        ) : (
          <>
            <p className="text-muted">{guidance.vehicleNote}</p>
            <p>{guidance.driveCycle}</p>
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center text-[17px] text-accent">Tips for each unfinished test</summary>
              <dl className="space-y-2">
                {guidance.hints.map((h) => (
                  <div key={h.monitor}>
                    <dt className="font-semibold">{h.label}</dt>
                    <dd className="text-muted">{h.hint}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-muted">{guidance.tipsNote}</p>
            </details>
          </>
        )}
        <ul>
          {guidance.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-accent">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
