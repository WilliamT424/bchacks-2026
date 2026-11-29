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

// A native iOS progress list: an activity indicator for the running step, a filled check once done.
// The cut-out glyphs use the card colour, like SF Symbols' `checkmark.circle.fill`.
const disc = "flex h-[22px] w-[22px] items-center justify-center rounded-full animate-[appear_200ms_ease-out]";
const ICON = {
  waiting: <span className="h-[22px] w-[22px] rounded-full border-[1.5px] border-surface-3" />,
  running: <Spinner size={20} className="text-muted" />,
  done: (
    <span className={`${disc} bg-ok text-surface`}>
      <Check size={14} strokeWidth={3.5} />
    </span>
  ),
  failed: (
    <span className={`${disc} bg-bad text-surface`}>
      <X size={14} strokeWidth={3.5} />
    </span>
  ),
  skipped: (
    <span className={`${disc} bg-fill-strong text-muted`}>
      <Minus size={14} strokeWidth={3} />
    </span>
  ),
};

const LABEL_STYLE = {
  waiting: "text-muted",
  running: "font-semibold",
  done: "",
  failed: "font-semibold",
  skipped: "text-muted",
};

// Shown on the right so a stopped or skipped step never relies on colour alone.
const VALUE = {
  failed: <span className="text-[15px] font-medium text-bad">Stopped</span>,
  skipped: <span className="text-[15px] text-muted">Skipped</span>,
};

export function StepList({ states, found }: { states: StepState[]; found: string[] }) {
  const total = STEPS.length;
  const finished = states.filter((s) => s === "done" || s === "skipped").length;
  const current = Math.min(states.filter((s) => s === "done").length + 1, total);
  const active = states.findIndex((s) => s === "running" || s === "failed");
  const complete = active === -1 && states.every((s) => s === "done" || s === "skipped");
  const announce =
    active === -1
      ? complete
        ? "Scan complete"
        : ""
      : `${states[active] === "failed" ? "Stopped at step" : "Step"} ${active + 1} of ${total}: ${STEPS[active][1]}`;
  const caption = complete
    ? "All steps finished"
    : active === -1
      ? "Waiting to start"
      : states[active] === "failed"
        ? `Stopped at ${STEPS[active][1]}`
        : `${STEPS[active][1]}…`;

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div className="rounded-lg bg-surface p-5">
        <div aria-hidden>
          <p className="font-rounded tnum flex items-baseline gap-1.5">
            <span className="text-large-title">{complete ? total : current}</span>
            <span className="text-title3 text-muted">of {total}</span>
          </p>
          <p className="mt-0.5 truncate text-[15px] text-muted">{caption}</p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-fill">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ease-out ${complete ? "bg-ok" : "bg-accent"}`}
              style={{ width: `${(finished / total) * 100}%` }}
            />
          </div>
        </div>
        {found.length > 0 && (
          <section aria-label="Found so far" className="mt-4">
            <ul className="flex flex-wrap gap-2">
              {found.map((text) => (
                <li
                  key={text}
                  className="tnum animate-[appear_250ms_ease-out] rounded-full bg-fill px-3 py-1.5 text-[13px] font-medium leading-[18px]"
                >
                  {text}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <Panel title="Steps" flush>
        <ol className="ios-rows ios-rows-icons">
          {STEPS.map(([step, label], i) => {
            const state = states[i];
            return (
              <li key={step} className="flex min-h-[44px] items-center gap-3.5 px-4 py-2.5 text-[17px] leading-[22px]">
                <span aria-hidden className="flex h-[30px] w-[30px] shrink-0 items-center justify-center">
                  {ICON[state]}
                </span>
                <span className={`min-w-0 flex-1 ${LABEL_STYLE[state]}`}>{label}</span>
                {state === "failed" || state === "skipped" ? VALUE[state] : null}
                <span className="sr-only">{state}</span>
              </li>
            );
          })}
        </ol>
      </Panel>
    </>
  );
}
