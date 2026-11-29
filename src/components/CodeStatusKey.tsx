// Plain-language key for the code statuses on screen (issue #167). Shows nothing when no status was reported.
import { CODE_STATUS, CODE_STATUS_CAVEAT, reportedStatuses } from "@/lib/rules/codeStatus";
import type { DtcKind } from "@/lib/scan/types";
import { Panel } from "./ui";

export function CodeStatusKey({ kinds }: { kinds: DtcKind[] }) {
  const reported = reportedStatuses(kinds);
  if (reported.length === 0) return null;
  return (
    <Panel title="What the statuses mean" note={CODE_STATUS_CAVEAT} flush>
      <dl className="ios-rows">
        {reported.map((kind) => (
          <div key={kind} className="px-4 py-3">
            <dt className="text-headline">{CODE_STATUS[kind].label}</dt>
            <dd className="mt-0.5 text-[15px] leading-5 text-muted">{CODE_STATUS[kind].meaning}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
