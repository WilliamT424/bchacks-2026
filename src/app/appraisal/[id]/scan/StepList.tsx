import { Panel } from "@/components/ui";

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
  waiting: <span className="text-[var(--text-faint)]">·</span>,
  running: <span className="h-3 w-3 animate-spin border-2 border-[var(--peach)] border-t-transparent" />,
  done: <span className="text-[var(--ok)]">✓</span>,
  failed: <span className="text-[var(--bad)]">✕</span>,
  skipped: <span className="text-[var(--text-faint)]">–</span>,
};

export function StepList({ states, found }: { states: StepState[]; found: string[] }) {
  const total = STEPS.length;
  const current = Math.min(states.filter((s) => s === "done").length + 1, total);
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <>
      <Panel>
        <p className="font-silkscreen text-3xl text-[var(--peach)]" aria-live="polite">
          {pad(current)}/{pad(total)}
        </p>
        <ol className="mt-4 space-y-3">
          {STEPS.map(([step, label], i) => (
            <li key={step} className="flex items-center gap-3 text-sm">
              <span aria-hidden className="flex h-5 w-5 items-center justify-center font-bold">
                {ICON[states[i]]}
              </span>
              <span className={states[i] === "waiting" ? "text-[var(--text-faint)]" : ""}>{label}</span>
              <span className="sr-only">{states[i]}</span>
            </li>
          ))}
        </ol>
      </Panel>
      {found.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {found.map((text) => (
            <li key={text} className="border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono-code text-xs">
              {text}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
