// Emissions-test readiness (issue #120) for the findings screen and the customer report.
// Icon, colour and words together, so the verdict never relies on colour alone. No hooks: server-safe.
import { CircleCheck, CircleDashed, CircleHelp, OctagonAlert } from "lucide-react";
import { EMISSIONS_NOTE, type EmissionsVerdict } from "@/lib/rules/emissions";
import { Panel } from "./ui";

const VERDICT = {
  ready: { Icon: CircleCheck, color: "var(--ok)" },
  not_ready: { Icon: CircleDashed, color: "var(--warn)" },
  fail: { Icon: OctagonAlert, color: "var(--bad)" },
  unknown: { Icon: CircleHelp, color: "var(--text-muted)" },
} as const;

export function EmissionsReadiness({
  verdict,
  title,
  detail,
  heading = "Emissions test",
  note = EMISSIONS_NOTE,
}: {
  verdict: EmissionsVerdict;
  title: string;
  detail: string;
  heading?: string;
  note?: string;
}) {
  const { Icon, color } = VERDICT[verdict];
  return (
    <Panel title={heading} note={note}>
      <div className="flex items-start gap-3.5">
        <Icon size={28} aria-hidden className="mt-px shrink-0" style={{ color }} />
        <div className="min-w-0">
          <p className="text-headline" style={verdict === "unknown" ? undefined : { color }}>
            {title}
          </p>
          <p className="mt-1 text-[15px] leading-5 text-muted">{detail}</p>
        </div>
      </div>
    </Panel>
  );
}
