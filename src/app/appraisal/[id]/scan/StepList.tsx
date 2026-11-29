import { Check, Minus, X } from "lucide-react";
import { Panel, Spinner } from "@/components/ui";

// The visible steps of PLAN.md §10.1; the ids match the scan orchestrator's events.
export const STEPS = [
  ["connect", "Connect adapter"],
  ["handshake", "Talk to the car"],
  ["vin", "Read VIN"],
  ["mil", "Warning light & codes"],
  ["readiness", "Self-tests"],
  ["history", "Reset history"],
  ["freeze", "Snapshot when fault happened"],
  ["live", "Live data"],
  ["enrich", "Vehicle & recalls"],
] as const;

export type StepState = "waiting" | "running" | "done" | "failed" | "skipped";

const ICON = {
  waiting: <span className="h-1.5 w-1.5 rounded-full bg-faint" />,
  running: <Spinner size={20} className="text-peach" />,
  done: <Check size={20} strokeWidth={3} className="text-ok" />,
  failed: <X size={20} strokeWidth={3} className="text-bad" />,
  skipped: <Minus size={20} className="text-faint" />,
};

const LABEL_STYLE = {
  waiting: "text-faint",
  running: "font-semibold",
  done: "text-muted",
  failed: "font-semibold text-bad",
  skipped: "text-faint line-through",
};

export function StepList({ states, found }: { states: StepState[]; found: string[] }) {
  const total = STEPS.length;
  const current = Math.min(states.filter((s) => s === "done").length + 1, total);
  const pad = (n: number) => String(n).padStart(2, "0");
  const active = states.findIndex((s) => s === "running" || s === "failed");
  const announce =
    active === -1
      ? states.every((s) => s === "done" || s === "skipped")
        ? "Scan complete"
        : ""
      : `${states[active] === "failed" ? "Stopped at step" : "Step"} ${active + 1} of ${total}: ${STEPS[active][1]}`;

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <Panel>
        <p className="font-silkscreen tnum text-4xl text-peach" aria-hidden>
          {pad(current)}
          <span className="text-faint">/{pad(total)}</span>
        </p>
        <ol className="mt-5 space-y-1">
          {STEPS.map(([step, label], i) => (
            <li key={step} className="flex min-h-9 items-center gap-3 text-[16px]">
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center">
                {ICON[states[i]]}
              </span>
              <span className={LABEL_STYLE[states[i]]}>{label}</span>
              <span className="sr-only">{states[i]}</span>
            </li>
          ))}
        </ol>
      </Panel>
      {found.length > 0 && (
        <section aria-label="Found so far">
          <ul className="flex flex-wrap gap-2">
            {found.map((text) => (
              <li key={text} className="tnum rounded-full border border-separator bg-surface-2 px-3 py-1.5 text-[13px] font-medium">
                {text}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
