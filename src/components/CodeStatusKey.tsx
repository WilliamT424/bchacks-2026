// Plain-language key for the code statuses on screen (issue #167). Shows nothing when no status was reported.
import { CODE_STATUS_COPY, reportedStatuses, type CodeStatusCopy } from "@/lib/rules/codeStatus";
import type { DtcKind } from "@/lib/scan/types";
import { Panel } from "./ui";

export function CodeStatusKey({ kinds, copy = CODE_STATUS_COPY }: { kinds: DtcKind[]; copy?: CodeStatusCopy }) {
  const reported = reportedStatuses(kinds);
  if (reported.length === 0) return null;
  return (
    <Panel title={copy.title} note={copy.caveat} flush>
      <dl className="ios-rows">
        {reported.map((kind) => (
          <div key={kind} className="px-4 py-3">
            <dt className="text-headline">{copy.statuses[kind].label}</dt>
            <dd className="mt-0.5 text-[15px] leading-5 text-muted">{copy.statuses[kind].meaning}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
